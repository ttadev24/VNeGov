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
import { HttpError } from './forms.js'

export const PAPER_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const OFF = 'Chưa bật đọc giấy tờ'
const TIMEOUT_MS = 120_000

// What the service says is for logs; the citizen gets these sentences.
const REFUSALS = {
  413: 'Tệp quá lớn, hãy chụp lại nhỏ hơn hoặc chọn tệp dưới 10 MB',
  415: 'Chỉ đọc được ảnh JPEG, PNG, WebP hoặc tệp PDF',
  422: 'Không đọc được tệp này, hãy chụp lại rõ hơn hoặc chọn tệp khác',
}
export const BLANK = 'Không đọc được chữ trên ảnh'

/**
 * Sends the file to the OCR service (services/ocr/server.py) and returns { pages: [{ width, height, lines: [{ text, box }] }] }.
 * The buffer lives only for this call. Throws HttpError: 503 when reading is switched off or the service does not answer,
 * the service's own 413/415/422 with a Vietnamese message, 422 when no page holds any text unless allowBlank is set
 * (a vision model can still read handwriting or tell that a photo is not a paper).
 */
const PREVIEW_PREFIX = 'data:image/jpeg;base64,'

export async function readPages(buf, type, { maxPages = 2, signal, fetch: send = globalThis.fetch, allowBlank = false } = {}) {
  if (process.env.OCR_ENABLED === 'false') throw new HttpError(503, OFF)
  const base = (process.env.OCR_URL || 'http://ocr:8000').replace(/\/+$/, '')
  let res
  try {
    res = await send(`${base}/read?maxPages=${maxPages}`, {
      method: 'POST',
      headers: { 'Content-Type': type },
      body: buf,
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]) : AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (err) {
    if (signal?.aborted) throw err
    throw Object.assign(new HttpError(503, OFF), { detail: err.message })
  }
  if (REFUSALS[res.status]) throw new HttpError(res.status, REFUSALS[res.status])
  if (!res.ok) throw Object.assign(new HttpError(503, OFF), { detail: `OCR HTTP ${res.status}` })
  // A parse error would quote the start of the body, which is recognized text from the citizen's paper.
  const { pages } = await res.json().catch(() => { throw Object.assign(new HttpError(503, OFF), { detail: 'OCR body is not JSON' }) })
  if (!Array.isArray(pages) || (!allowBlank && !pages.some((page) => page.lines?.some((line) => line.text?.trim())))) throw new HttpError(422, BLANK)
  return {
    pages: pages.map(({ width, height, lines, preview }) => ({
      width,
      height,
      // Only a PDF page has one: a small JPEG so the browser can draw it. Nothing else of the service's answer is passed on.
      ...(typeof preview === 'string' && preview.startsWith(PREVIEW_PREFIX) && { preview }),
      lines: (lines ?? []).filter((line) => line.text?.trim()).map(({ text, box }) => ({ text, box })),
    })),
  }
}
