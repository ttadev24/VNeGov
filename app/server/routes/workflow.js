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
import { HttpError } from '../forms.js'
import { CODE } from '../designer.js'
import { staffAny, cvOnly } from '../roles.js'
import { extractText } from '../docText.js'
import { ReadError } from '../readErrors.js'
import { draftView } from '../drafts.js'
import { MAX_DOC_BYTES, DOCX, MAGIC, DOC_KIND, fileName } from './readings.js'

const enc = encodeURIComponent
const SHA = /^[0-9a-f]{64}$/
const PROMPT_MAX = 500
const rate = (max) => ({ max, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username })

const checkCode = (code) => { if (!CODE.test(code)) throw new HttpError(404, 'Không tìm thấy thủ tục') }
export const checkPrompt = (prompt) => {
  const text = typeof prompt === 'string' ? prompt.trim() : ''
  if (!text || text.length > PROMPT_MAX) throw new HttpError(400, `Yêu cầu cần từ 1 đến ${PROMPT_MAX} ký tự`)
  return text
}
export const charsOf = (sources) => sources.reduce((n, s) => n + s.lines.map((l) => l.text).join('\n').length, 0)

/** Keeps the lines of a source file under its hash, so a step can be shown its sentence later; a file stored once stays as it was. */
export async function storeSource({ gw, token, name, doc, user }) {
  await gw(token, '/data/workflow_sources', {
    method: 'POST',
    prefer: 'resolution=ignore-duplicates,return=minimal',
    body: { sha256: doc.sha256, name, lines: doc.lines, created_by: user.username },
  })
}

/** Rows of workflow_sources by hash, in the order asked; an unknown hash is a 400. */
export async function loadSources({ gw, token, hashes }) {
  const rows = await Promise.all(hashes.map(async (h) => (await gw(token, `/data/workflow_sources?sha256=eq.${h}&select=sha256,name,lines`))[0]))
  if (rows.some((r) => !r)) throw new HttpError(400, 'Có tệp nguồn chưa được tải lên')
  return rows
}

export default async function workflowRoutes(app, { gw, bffToken, readerConfig: config }) {
  // Registered here, not in index.js, so the citizen upload route never takes Word files.
  app.addContentTypeParser(DOCX, { parseAs: 'buffer', bodyLimit: MAX_DOC_BYTES }, (_req, body, done) => done(null, body))

  app.post('/api/designer/services/:code/workflow/sources', {
    bodyLimit: MAX_DOC_BYTES,
    preHandler: cvOnly,
    config: { rateLimit: rate(20) },
  }, async (req) => {
    checkCode(req.params.code)
    const docKind = DOC_KIND[String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()]
    if (!Buffer.isBuffer(req.body) || !docKind) throw new HttpError(415, 'Chỉ nhận tệp PDF hoặc Word (.docx)')
    if (!req.body.length) throw new HttpError(400, 'Tệp rỗng')
    if (!req.body.subarray(0, MAGIC[docKind].length).equals(MAGIC[docKind])) throw new HttpError(415, 'Nội dung tệp không khớp với kiểu PDF hoặc Word đã khai')
    let doc
    try {
      doc = await extractText(req.body, docKind, { timeoutMs: config.extractTimeoutMs, maxPages: config.maxPages })
    } catch (err) {
      if (err instanceof ReadError) throw new HttpError(422, err.message)
      throw err
    }
    const name = fileName(req.headers['x-file-name'])
    await storeSource({ gw, token: await bffToken(), name, doc, user: req.user })
    return { sha256: doc.sha256, name, pages: doc.pages, chars: doc.chars, lines: doc.lines.length }
  })

  app.get('/api/designer/workflow/sources/:sha256', { preHandler: staffAny, config: { rateLimit: rate(60) } }, async (req) => {
    if (!SHA.test(req.params.sha256)) throw new HttpError(404, 'Không tìm thấy tệp nguồn')
    const [row] = await gw(await bffToken(), `/data/workflow_sources?sha256=eq.${req.params.sha256}&select=sha256,name,lines`)
    if (!row) throw new HttpError(404, 'Không tìm thấy tệp nguồn')
    return row
  })

  app.get('/api/designer/services/:code/workflow', { preHandler: staffAny, config: { rateLimit: rate(60) } }, async (req) => {
    const { code } = req.params
    checkCode(code)
    const svc = await bffToken()
    const [[approved], [draft]] = await Promise.all([
      gw(svc, `/data/service_workflows?service_code=eq.${enc(code)}&select=body,approved_at`),
      gw(svc, `/data/drafts?kind=eq.quy-trinh&ref=eq.${enc(code)}&status=neq.da-duyet&select=id,kind,ref,body,effective_from,status,drafted_by,approved_by,return_reason,created_at,updated_at&order=updated_at.desc&limit=1`),
    ])
    return {
      approved: approved?.body ?? null,
      approvedAt: approved?.approved_at ?? null,
      draft: draft ? draftView(draft) : null,
    }
  })
}
