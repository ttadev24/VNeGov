// ============================================================================
// VNeGov — Trợ Lý Thủ Tục Số
// Copyright (C) 2026  HUTECH-FOSS 2026
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0
// For more information, visit: https://github.com/ttadev24/VNeGov
// ============================================================================
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createVault, vaultFromEnv, VaultError } from './vault.js'

const json = (status, body) => ({ status, ok: status < 400, json: async () => body ?? {} })
const login = () => json(200, { auth: { client_token: 'tok-secret-1' } })

// Fake fetch: answers from a queue of responses (or Errors) and records every call.
function fake(...queue) {
  const calls = []
  const f = async (url, opts) => {
    calls.push({ url, ...opts })
    const r = queue.shift()
    if (r instanceof Error) throw r
    return r
  }
  return { f, calls }
}
const make = (f) => createVault({ url: 'http://bao:8200', roleId: 'rid', secretId: 'sid-secret', fetch: f })

test('logs in with AppRole once and sends the token', async () => {
  const { f, calls } = fake(login(), json(200, { data: { a: 1 } }), json(200, { data: { b: 2 } }))
  const v = make(f)
  assert.deepEqual((await v.read('secret/x')).data, { a: 1 })
  await v.read('secret/y')
  assert.equal(calls.length, 3)
  assert.equal(calls[0].url, 'http://bao:8200/v1/auth/approle/login')
  assert.equal(calls[0].method, 'POST')
  assert.deepEqual(JSON.parse(calls[0].body), { role_id: 'rid', secret_id: 'sid-secret' })
  for (const c of calls.slice(1)) {
    assert.equal(c.method, 'GET')
    assert.equal(c.headers['X-Vault-Token'], 'tok-secret-1')
  }
  assert.equal(calls[1].url, 'http://bao:8200/v1/secret/x')
})

test('concurrent calls share one login', async () => {
  const { f, calls } = fake(login(), json(200), json(200))
  const v = make(f)
  await Promise.all([v.read('a'), v.read('b')])
  assert.equal(calls.filter((c) => c.url.endsWith('/login')).length, 1)
})

test('read returns null on 404', async () => {
  const { f } = fake(login(), json(404))
  assert.equal(await make(f).read('nope'), null)
})

test('write sends {} without a body and returns {} on 204', async () => {
  const { f, calls } = fake(login(), { status: 204, ok: true, json: async () => { throw new Error('no body') } })
  assert.deepEqual(await make(f).write('kv/data/example'), {})
  assert.equal(calls[1].method, 'POST')
  assert.equal(calls[1].body, '{}')
})

test('logs in again once on 403, then retries the call', async () => {
  const { f, calls } = fake(login(), json(403), login(), json(200, { data: { ok: true } }))
  assert.deepEqual((await make(f).read('x')).data, { ok: true })
  assert.equal(calls.filter((c) => c.url.endsWith('/login')).length, 2)
  assert.equal(calls.length, 4)
})

test('a second 403 after a fresh login throws VaultError with status 403', async () => {
  const { f } = fake(login(), json(403), login(), json(403))
  await assert.rejects(make(f).read('x'), (e) => e instanceof VaultError && e.status === 403)
})

test('a 403 from the login call throws at once', async () => {
  const { f, calls } = fake(json(403))
  await assert.rejects(make(f).read('x'), (e) => e instanceof VaultError && e.status === 403)
  assert.equal(calls.length, 1)
})

test('other errors throw VaultError with the HTTP status', async () => {
  const { f } = fake(login(), json(500))
  await assert.rejects(make(f).write('x', { k: 1 }), (e) => e instanceof VaultError && e.status === 500)
})

test('network failure throws VaultError with status null', async () => {
  const { f } = fake(new Error('connect ECONNREFUSED'))
  await assert.rejects(make(f).read('x'), (e) => e instanceof VaultError && e.status === null)
})

test('VaultError message never contains the token or the secret id', async () => {
  const cases = [
    fake(login(), json(500)),
    fake(login(), json(403), login(), json(403)),
    fake(new Error('boom sid-secret tok-secret-1')),
  ]
  for (const { f } of cases) {
    await assert.rejects(make(f).write('x', { secret: 'sid-secret' }), (e) => {
      assert.ok(e instanceof VaultError)
      assert.doesNotMatch(e.message, /tok-secret-1|sid-secret/)
      return true
    })
  }
})

test('vaultFromEnv names the missing variables', () => {
  assert.throws(() => vaultFromEnv({}), /BAO_APP_ROLE_ID và BAO_APP_SECRET_ID phải có trong \.env: chạy scripts\/init-env\.sh/)
  assert.ok(vaultFromEnv({ BAO_APP_ROLE_ID: 'a', BAO_APP_SECRET_ID: 'b' }).read)
})

test('login answering non-JSON throws VaultError, not SyntaxError', async () => {
  const bad = { status: 200, ok: true, json: async () => { throw new SyntaxError('Unexpected token <') } }
  const { f } = fake(bad)
  await assert.rejects(make(f).read('x'), (e) => e instanceof VaultError && !(e instanceof SyntaxError))
})

test('login without auth.client_token throws VaultError', async () => {
  const { f } = fake(json(200, {}))
  await assert.rejects(make(f).read('x'), (e) => e instanceof VaultError && /client token/.test(e.message))
})

test('two concurrent 403s log in once and keep the fresh token', async () => {
  const calls = []
  let logins = 0
  let release
  const held = new Promise((r) => { release = r })
  const f = async (url, opts) => {
    calls.push({ url, ...opts })
    if (url.endsWith('/login')) return json(200, { auth: { client_token: `tok-${++logins}` } })
    const stale = opts.headers['X-Vault-Token'] === 'tok-1' // the token the server has since revoked
    if (url.endsWith('/slow') && stale) { await held; return json(403) } // answers late
    if (url.endsWith('/fast') && stale) return json(403)
    return json(200, { data: {} })
  }
  const v = make(f)
  await v.read('warm')
  const slow = v.read('slow') // sent with tok-1, its 403 is held back
  await v.read('fast') // 403 at once, logs in again, token is now tok-2
  assert.equal(logins, 2)
  release()
  await slow
  assert.equal(logins, 2, 'the late 403 must not trigger another login')
  await v.read('after')
  assert.equal(logins, 2)
  assert.equal(calls.at(-1).headers['X-Vault-Token'], 'tok-2')
})
