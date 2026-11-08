// ============================================================================
// VNeGov — Chính Quyền Số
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
import { buildApp } from '../index.js'
import { signedSample, testTree } from '../testPki.js'

const tree = await testTree()
const signed = Buffer.from(await signedSample(tree))
const PDF = { 'content-type': 'application/pdf' }

const OK = { check: async () => ({ state: 'ok' }) }

async function setup(t, { pki = { rootPems: [tree.rootPem] }, maxMb, crl = OK } = {}) {
  const was = process.env.VERIFY_PDF_MAX_MB
  if (maxMb === undefined) delete process.env.VERIFY_PDF_MAX_MB
  else process.env.VERIFY_PDF_MAX_MB = String(maxMb)
  const app = await buildApp({ logger: false, bffToken: async () => 'service', crl })
  t.after(async () => {
    await app.close()
    if (was === undefined) delete process.env.VERIFY_PDF_MAX_MB
    else process.env.VERIFY_PDF_MAX_MB = was
  })
  app.pki = pki
  return app
}

test('a signed PDF is checked by its signatures alone', async (t) => {
  const res = await (await setup(t)).inject({ method: 'POST', url: '/public/verify-pdf', headers: PDF, payload: signed })
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.equal(res.json().verdict, 'hop-le')
  assert.equal(res.json().label, 'Gốc tin cậy mô phỏng')
})

test('a signed PDF from another root is not valid', async (t) => {
  const other = await testTree()
  const res = await (await setup(t, { pki: { rootPems: [other.rootPem] } })).inject({ method: 'POST', url: '/public/verify-pdf', headers: PDF, payload: signed })
  assert.equal(res.json().verdict, 'khong-hop-le')
})

test('anything that is not a PDF is refused', async (t) => {
  const app = await setup(t)
  const res = await app.inject({ method: 'POST', url: '/public/verify-pdf', headers: PDF, payload: Buffer.from('not a pdf') })
  assert.equal(res.statusCode, 400)
  assert.match(res.json().message, /tối đa 5 MB/)
  assert.equal((await app.inject({ method: 'POST', url: '/public/verify-pdf', payload: {} })).statusCode, 400)
})

test('the size limit comes from VERIFY_PDF_MAX_MB and defaults to 5 MB', async (t) => {
  const big = (mb) => Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(mb * 1024 * 1024)])
  const one = await setup(t, { maxMb: 1 })
  assert.equal((await one.inject({ method: 'POST', url: '/public/verify-pdf', headers: PDF, payload: big(2) })).statusCode, 413)
  const def = await setup(t)
  assert.equal((await def.inject({ method: 'POST', url: '/public/verify-pdf', headers: PDF, payload: big(6) })).statusCode, 413)
  assert.equal((await def.inject({ method: 'POST', url: '/public/verify-pdf', headers: PDF, payload: big(4) })).statusCode, 200)
})

test('answers 503 until the certificate tree is built', async (t) => {
  const res = await (await setup(t, { pki: null })).inject({ method: 'POST', url: '/public/verify-pdf', headers: PDF, payload: signed })
  assert.equal(res.statusCode, 503)
})

test('is rate limited to 10 a minute', async (t) => {
  const app = await setup(t)
  let last
  for (let i = 0; i < 11; i++) last = await app.inject({ method: 'POST', url: '/public/verify-pdf', headers: PDF, payload: signed })
  assert.equal(last.statusCode, 429)
})

test('a revoked signer makes the file not valid, and a list nobody can read is only a warning', async (t) => {
  const revoked = await setup(t, { crl: { check: async () => ({ state: 'revoked', name: 'Nguyễn Văn A', revokedAt: new Date('2026-11-01T03:00:00Z') }) } })
  const a = (await revoked.inject({ method: 'POST', url: '/public/verify-pdf', headers: PDF, payload: signed })).json()
  assert.equal(a.verdict, 'khong-hop-le')
  assert.equal(a.messages[0], 'Chứng thư của Nguyễn Văn A đã bị thu hồi ngày 01/11/2026')
  const unknown = await setup(t, { crl: { check: async () => ({ state: 'unknown' }) } })
  const b = (await unknown.inject({ method: 'POST', url: '/public/verify-pdf', headers: PDF, payload: signed })).json()
  assert.deepEqual([b.verdict, b.messages], ['canh-bao', ['Chưa kiểm được thu hồi']])
})
