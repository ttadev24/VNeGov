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

import { createHash, createHmac } from 'node:crypto'

// AWS Signature Version 4 for the app's own S3 calls (SeaweedFS identity config, no SDK). It signs host,
// x-amz-content-sha256 and x-amz-date; Content-Type travels unsigned, which S3 allows.
// shortcut: requests without a query string only (the app lists nothing); add canonical query handling if that changes.

const hmac = (key, data) => createHmac('sha256', key).update(data).digest()
const hex = (data) => createHash('sha256').update(data).digest('hex')

// S3 canonical paths escape everything but unreserved characters and "/".
export const encodePath = (path) => path.split('/')
  .map((segment) => encodeURIComponent(segment).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`))
  .join('/')

export function signS3({ method, url, body = '', accessKey, secretKey, region = 'us-east-1', now = new Date() }) {
  const target = new URL(url)
  if (target.search) throw new Error('signS3 does not sign query strings')
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const day = amzDate.slice(0, 8)
  const payloadHash = hex(body)
  const headers = { host: target.host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate }
  const names = Object.keys(headers).sort()
  const signedHeaders = names.join(';')
  const canonical = [method, target.pathname, '', names.map((n) => `${n}:${headers[n]}\n`).join(''), signedHeaders, payloadHash].join('\n')
  const scope = `${day}/${region}/s3/aws4_request`
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, hex(canonical)].join('\n')
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${secretKey}`, day), region), 's3'), 'aws4_request')
  const signature = hmac(signingKey, toSign).toString('hex')
  return {
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  }
}
