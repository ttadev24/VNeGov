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
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose'
import { bffToken, createClientVerifier, ensureBucket, getFile, putFile, setCredentials } from './platform.js'

test('verifyClient: 401 without or with a bad token, 403 for another client, the payload for vnegov-mcp', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256')
  const other = await generateKeyPair('RS256')
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), alg: 'RS256', kid: 'k' }] })
  const verifyClient = createClientVerifier({ keys, issuer: () => 'http://kc/realms/vnegov' })
  const sign = (azp, { key = privateKey, iss = 'http://kc/realms/vnegov', exp = '5m' } = {}) =>
    new SignJWT({ azp }).setProtectedHeader({ alg: 'RS256', kid: 'k' }).setIssuer(iss).setExpirationTime(exp).sign(key)
  const status = (p) => p.then(() => 200, (e) => e.status)
  assert.equal(await status(verifyClient(undefined, 'vnegov-mcp')), 401)
  assert.equal(await status(verifyClient('Basic abc', 'vnegov-mcp')), 401)
  assert.equal(await status(verifyClient('Bearer junk', 'vnegov-mcp')), 401)
  assert.equal(await status(verifyClient(`Bearer ${await sign('vnegov-mcp', { key: other.privateKey })}`, 'vnegov-mcp')), 401)
  assert.equal(await status(verifyClient(`Bearer ${await sign('vnegov-mcp', { iss: 'http://evil' })}`, 'vnegov-mcp')), 401)
  assert.equal(await status(verifyClient(`Bearer ${await sign('vnegov-mcp', { exp: '-1m' })}`, 'vnegov-mcp')), 401)
  assert.equal(await status(verifyClient(`Bearer ${await sign('vnegov-bff')}`, 'vnegov-mcp')), 403)
  assert.equal((await verifyClient(`Bearer ${await sign('vnegov-mcp')}`, 'vnegov-mcp')).azp, 'vnegov-mcp')
})

test('storage refuses keys with dot, empty or encoded-separator segments before any request', async () => {
  for (const key of ['x/..', './documents%2Fa.pdf', '%2E/documents%2Fa.pdf', 'x/..%2Fdocuments%2Fa.pdf', 'a//b', '', 'a/%E0']) {
    await assert.rejects(getFile(key), (e) => e.status === 404, key)
    await assert.rejects(putFile(key, Buffer.from('x'), 'text/plain'), (e) => e.status === 404, key)
  }
})

test('without the secrets from OpenBao nothing calls storage or asks for a service token', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => assert.fail('no request before the secrets are loaded'))
  await assert.rejects(putFile('documents/a.pdf', Buffer.from('x'), 'application/pdf'), /OpenBao/)
  await assert.rejects(ensureBucket(), /OpenBao/)
  await assert.rejects(bffToken(), /OpenBao/)
})

test('incomplete secrets are refused', () => {
  assert.throws(() => setCredentials({ bffClientSecret: 'a', s3AccessKey: 'b', s3SecretKey: '' }), /chưa đủ/)
})

test('storage calls are signed with the S3 identity and the key is escaped in the path', async (t) => {
  setCredentials({ bffClientSecret: 'bff', s3AccessKey: 'AK', s3SecretKey: 'SK' })
  const sent = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => { sent.push({ url, ...opts }); return new Response('ok', { status: 200 }) })
  await putFile('abc/Giấy tờ.pdf', Buffer.from('x'), 'application/pdf')
  await getFile('documents/a.pdf')
  await ensureBucket()
  assert.equal(sent[0].url, 'http://storage:8333/attachments/abc/Gi%E1%BA%A5y%20t%E1%BB%9D.pdf')
  assert.deepEqual(sent.map((s) => s.method), ['PUT', 'GET', 'PUT'])
  for (const s of sent) {
    assert.match(s.headers.Authorization, /^AWS4-HMAC-SHA256 Credential=AK\/\d{8}\/us-east-1\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/)
    assert.ok(!JSON.stringify(s.headers).includes('SK'))
  }
  assert.equal(sent[0].headers['Content-Type'], 'application/pdf')
})
