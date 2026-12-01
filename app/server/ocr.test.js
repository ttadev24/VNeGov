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

test('passes a JPEG preview of a PDF page on and drops anything else that is not one', async () => {
  const preview = 'data:image/jpeg;base64,/9j/4AAQ'
  const fetch = answer(200, { pages: [{ ...page([{ text: 'a', box: [1, 2, 3, 4] }]), preview }, { ...page([{ text: 'b', box: [1, 2, 3, 4] }]), preview: 'http://evil.example/x.jpg' }] })
  const out = await readPages(Buffer.from('x'), 'application/pdf', { fetch })
  assert.equal(out.pages[0].preview, preview)
  assert.equal('preview' in out.pages[1], false)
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

test('readPages with allowBlank returns pages without lines', async () => {
  const result = await readPages(Buffer.from('x'), 'image/png', { allowBlank: true, fetch: answer(200, { pages: [{ width: 800, height: 1000, lines: [] }] }) })
  assert.deepEqual(result.pages[0].lines, [])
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

// The error handler logs a 5xx error with its message; a JSON parse error would quote the recognized text.
test('a service answer that is not JSON gives 503 and quotes none of it', async () => {
  const fetch = async () => new Response('Họ tên: Nguyễn Văn Bình, số 079123456789', { status: 200 })
  await assert.rejects(readPages(Buffer.from('x'), 'image/png', { fetch }), (err) => {
    assert.ok(err instanceof HttpError)
    assert.equal(err.status, 503)
    assert.ok(!JSON.stringify({ ...err, message: err.message, stack: err.stack }).includes('Họ tên'))
    return true
  })
})
