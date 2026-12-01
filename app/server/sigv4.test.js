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
import { encodePath, signS3 } from './sigv4.js'

const KEYS = { accessKey: 'AKIDEXAMPLE', secretKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY' }
const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

test('the signature equals the one curl --aws-sigv4 computes for the same request', () => {
  // Captured from `curl --aws-sigv4 aws:amz:us-east-1:s3 --user AKIDEXAMPLE:... http://127.0.0.1:18999/attachments/documents/a%20b.pdf`.
  const headers = signS3({ method: 'GET', url: 'http://127.0.0.1:18999/attachments/documents/a%20b.pdf', ...KEYS, now: new Date('2026-11-08T02:23:32Z') })
  assert.equal(headers['x-amz-date'], '20261108T022332Z')
  assert.equal(headers['x-amz-content-sha256'], EMPTY_SHA256)
  assert.equal(headers.Authorization,
    'AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20261108/us-east-1/s3/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, '
    + 'Signature=56706d3fba72f232e929ccdef35dbdb9e567466c74e6285edc53b2f0acd9bc4f')
})

test('the body is part of the signature through its SHA-256', () => {
  const at = new Date('2026-11-08T02:23:32Z')
  const a = signS3({ method: 'PUT', url: 'http://storage:8333/attachments/k', body: Buffer.from('a'), ...KEYS, now: at })
  const b = signS3({ method: 'PUT', url: 'http://storage:8333/attachments/k', body: Buffer.from('b'), ...KEYS, now: at })
  assert.notEqual(a['x-amz-content-sha256'], b['x-amz-content-sha256'])
  assert.notEqual(a.Authorization, b.Authorization)
})

test('a wrong secret gives another signature and the secret never appears in the headers', () => {
  const at = new Date('2026-11-08T02:23:32Z')
  const good = signS3({ method: 'GET', url: 'http://storage:8333/attachments/k', ...KEYS, now: at })
  const bad = signS3({ method: 'GET', url: 'http://storage:8333/attachments/k', ...KEYS, secretKey: 'other', now: at })
  assert.notEqual(good.Authorization, bad.Authorization)
  assert.ok(!JSON.stringify(good).includes(KEYS.secretKey))
})

test('a query string is refused instead of being signed wrongly', () => {
  assert.throws(() => signS3({ method: 'GET', url: 'http://storage:8333/attachments?list-type=2', ...KEYS }), /query/)
})

test('paths escape everything but unreserved characters and slashes', () => {
  assert.equal(encodePath('/attachments/ab/Giấy tờ (1)!.pdf'), '/attachments/ab/Gi%E1%BA%A5y%20t%E1%BB%9D%20%281%29%21.pdf')
})
