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
