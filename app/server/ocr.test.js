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
import { HttpError } from './forms.js'
import { readPages, BLANK } from './ocr.js'

const answer = (status, body) => async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const page = (lines) => ({ width: 100, height: 200, lines })

test('sends the raw file with its type and maxPages, and returns text with boxes only', async () => {
  let seen
  const fetch = async (url, init) => {
    seen = { url, init }
    return new Response(JSON.stringify({ engine: 'tesseract', pages: [page([{ text: 'Số: 1', box: [1, 2, 3, 4], conf: 90 }])] }))
  }
  const out = await readPages(Buffer.from('x'), 'image/png', { maxPages: 3, fetch })
  assert.match(seen.url, /\/read\?maxPages=3$/)
  assert.equal(seen.init.headers['Content-Type'], 'image/png')
  assert.deepEqual(out, { pages: [page([{ text: 'Số: 1', box: [1, 2, 3, 4] }])] })
})

test('turns 413, 415 and 422 from the service into Vietnamese HttpErrors with the same code', async () => {
  for (const status of [413, 415, 422]) {
    await assert.rejects(readPages(Buffer.from('x'), 'image/png', { fetch: answer(status, { error: 'english detail' }) }), (err) => {
      assert.ok(err instanceof HttpError)
      assert.equal(err.status, status)
      assert.match(err.message, /^(Tệp|Chỉ|Không)/)
      assert.doesNotMatch(err.message, /english/)
      return true
    })
  }
})

test('a page with no text gives 422 "Không đọc được chữ trên ảnh"', async () => {
  await assert.rejects(readPages(Buffer.from('x'), 'image/png', { fetch: answer(200, { pages: [page([]), page([{ text: '  ', box: [0, 0, 1, 1] }])] }) }), (err) => err.status === 422 && err.message === BLANK)
})

test('an unreachable service gives 503 "Chưa bật đọc giấy tờ"', async () => {
  const fetch = async () => { throw new TypeError('fetch failed') }
  await assert.rejects(readPages(Buffer.from('x'), 'image/png', { fetch }), (err) => err.status === 503 && err.message === 'Chưa bật đọc giấy tờ')
})

test('OCR_ENABLED=false gives 503 without calling the service', async () => {
  const before = process.env.OCR_ENABLED
  process.env.OCR_ENABLED = 'false'
  try {
    const fetch = async () => assert.fail('the service must not be called')
    await assert.rejects(readPages(Buffer.from('x'), 'image/png', { fetch }), (err) => err.status === 503 && err.message === 'Chưa bật đọc giấy tờ')
  } finally {
    if (before === undefined) delete process.env.OCR_ENABLED
    else process.env.OCR_ENABLED = before
  }
})
