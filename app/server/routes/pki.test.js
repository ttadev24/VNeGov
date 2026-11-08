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

const PKI = { rootPems: ['-----ROOT-----\n', '-----OTHER-----\n'], provinceCa: { certPem: '-----PROVINCE-----\n', chainPems: [] }, publisher: { certPem: 'x', chainPems: [] } }

async function setup(t) {
  const app = await buildApp({ logger: false, bffToken: async () => 'service' })
  t.after(() => app.close())
  return app
}

test('serves the first root and the province CA as PEM downloads', async (t) => {
  const app = await setup(t)
  app.pki = PKI
  const root = await app.inject('/pki/goc.crt')
  assert.equal(root.statusCode, 200)
  assert.equal(root.body, PKI.rootPems[0])
  assert.match(root.headers['content-type'], /^application\/x-pem-file/)
  assert.equal(root.headers['content-disposition'], 'attachment; filename="goc-vnegov-mo-phong.crt"')
  const province = await app.inject('/pki/tinh.crt')
  assert.equal(province.statusCode, 200)
  assert.equal(province.body, PKI.provinceCa.certPem)
})

test('answers 503 until the certificate tree is built', async (t) => {
  const app = await setup(t)
  for (const url of ['/pki/goc.crt', '/pki/tinh.crt']) {
    const res = await app.inject(url)
    assert.equal(res.statusCode, 503)
    assert.deepEqual(res.json(), { error: 'Hạ tầng chữ ký chưa sẵn sàng' })
  }
})

test('is rate limited to 60 a minute', async (t) => {
  const app = await setup(t)
  app.pki = PKI
  let last
  for (let i = 0; i < 61; i++) last = await app.inject('/pki/goc.crt')
  assert.equal(last.statusCode, 429)
})

test('serves the province list from OpenBao and refuses the root list on an instance that does not own the root', async (t) => {
  const seen = []
  const app = await buildApp({ logger: false, bffToken: async () => 'service', fetch: async (url) => { seen.push(url); return new Response(Buffer.from([1, 2, 3])) } })
  t.after(() => app.close())
  const own = await app.inject('/pki/crl/tinh.crl')
  assert.equal(own.statusCode, 200)
  assert.match(own.headers['content-type'], /^application\/pkix-crl/)
  assert.deepEqual([...own.rawPayload], [1, 2, 3])
  assert.deepEqual(seen, ['http://openbao:8200/v1/pki-tinh/crl'])
  const was = process.env.OPENBAO_OWNS_ROOT
  t.after(() => { if (was === undefined) delete process.env.OPENBAO_OWNS_ROOT; else process.env.OPENBAO_OWNS_ROOT = was })
  process.env.OPENBAO_OWNS_ROOT = 'false'
  assert.equal((await app.inject('/pki/crl/goc.crl')).statusCode, 404)
  process.env.OPENBAO_OWNS_ROOT = 'true'
  assert.equal((await app.inject('/pki/crl/goc.crl')).statusCode, 200)
  assert.equal(seen.at(-1), 'http://openbao:8200/v1/pki-root/crl')
})

test('answers 503 when OpenBao cannot give the list', async (t) => {
  const app = await buildApp({ logger: false, bffToken: async () => 'service', fetch: async () => new Response('x', { status: 500 }) })
  t.after(() => app.close())
  assert.equal((await app.inject('/pki/crl/tinh.crl')).statusCode, 503)
})
