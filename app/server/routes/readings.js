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
import { randomUUID } from 'node:crypto'
import { PassThrough } from 'node:stream'
import { HttpError } from '../forms.js'
import { CODE, designerOnly } from '../designer.js'
import { extractText } from '../docText.js'
import { readDocument } from '../docReader.js'
import { ReadError, readMessage } from '../readErrors.js'

const MAX_DOC_BYTES = 10 * 1024 * 1024
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const KINDS = new Set(['flow', 'form'])
// The first bytes of each format; the content type alone is only what the browser claims.
const MAGIC = { pdf: Buffer.from('%PDF-'), docx: Buffer.from('PK\x03\x04', 'latin1') }
const DOC_KIND = { 'application/pdf': 'pdf', [DOCX]: 'docx' }
const NAME_MAX = 120

function fileName(header) {
  let name = String(header ?? '')
  try { name = decodeURIComponent(name) } catch { /* a malformed escape keeps the raw header, which is cleaned below */ }
  // Format characters go too: a bidi override or zero-width space would spoof the name shown in the audit label.
  // Counted in code points so a cut never leaves half of a surrogate pair.
  name = [...name.replace(/[\p{Cc}\p{Cf}]/gu, '')].slice(0, NAME_MAX).join('')
  return name || 'tai-lieu'
}

export default async function readingRoutes(app, { gw, bffToken, readerChat, readerConfig: config }) {
  // Registered here, not in index.js, so the citizen upload route never takes Word files.
  app.addContentTypeParser(DOCX, { parseAs: 'buffer', bodyLimit: MAX_DOC_BYTES }, (_req, body, done) => done(null, body))

  // shortcut: in memory, so a second BFF process would allow a second reading; move to the database if the BFF is ever scaled out.
  const reading = new Set()

  app.post('/api/designer/services/:code/readings', {
    bodyLimit: MAX_DOC_BYTES,
    ...designerOnly,
    config: { rateLimit: { max: 6, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } },
  }, async (req, reply) => {
    const { code } = req.params
    if (!CODE.test(code)) throw new HttpError(404, 'Không tìm thấy thủ tục')
    const { kind } = req.query
    if (!KINDS.has(kind)) throw new HttpError(400, 'Hãy chọn đọc quy trình (flow) hoặc tờ khai (form)')
    const docKind = DOC_KIND[String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()]
    if (!Buffer.isBuffer(req.body) || !docKind) throw new HttpError(415, 'Chỉ nhận tệp PDF hoặc Word (.docx)')
    if (!req.body.length) throw new HttpError(400, 'Tệp rỗng')
    if (!req.body.subarray(0, MAGIC[docKind].length).equals(MAGIC[docKind])) throw new HttpError(415, 'Nội dung tệp không khớp với kiểu PDF hoặc Word đã khai')
    const user = req.user.username
    if (reading.has(user)) throw new HttpError(409, 'Đang đọc một tài liệu')
    reading.add(user)

    const name = fileName(req.headers['x-file-name'])
    const body = req.body
    const gone = new AbortController()
    // The request's own 'close' fires once its body is read, so the reply is what tells that the page left.
    reply.raw.on('close', () => { if (!reply.raw.writableFinished) gone.abort() })
    const out = new PassThrough()
    const line = (obj) => {
      if (!gone.signal.aborted && !out.destroyed && !out.writableEnded) out.write(`${JSON.stringify(obj)}\n`)
    }
    const fail = (code, params) => line({ t: 'error', code, message: readMessage(code, params) })

    const work = async () => {
      const doc = await extractText(body, docKind, { timeoutMs: config.extractTimeoutMs, maxPages: config.maxPages })
      if (gone.signal.aborted) return
      const id = randomUUID()
      line({ t: 'text', id, name, pages: doc.pages, chars: doc.chars, lines: doc.lines })
      if (doc.chars > config.maxChars) return fail('too-long', { chars: doc.chars, max: config.maxChars })
      const result = await readDocument({
        kind, lines: doc.lines, signal: gone.signal, chat: readerChat,
        onItem: (item) => line({ t: 'item', ...item }),
        onReset: () => line({ t: 'reset' }),
      })
      if (gone.signal.aborted) return
      await gw(await bffToken(), '/data/service_readings', {
        method: 'POST',
        prefer: 'return=minimal',
        body: {
          id, service_code: code, kind, file_name: name, file_sha256: doc.sha256, file_bytes: body.length, pages: doc.pages,
          chars: doc.chars, model: result.model, lines: doc.lines, items: result.items, created_by: user,
        },
      })
      line({ t: 'done', model: result.model, seconds: result.seconds, promptTokens: result.promptTokens, count: result.items.length })
    }

    reply.header('Cache-Control', 'no-store').header('X-Accel-Buffering', 'no').type('application/x-ndjson').send(out)
    work()
      .catch((err) => {
        // Once the page has left, an abort or a reading failure is the expected end; anything else is still a fault to log.
        if (gone.signal.aborted && (err instanceof ReadError || err?.name === 'AbortError')) return
        if (err instanceof ReadError) return fail(err.code, err.params)
        // The message and cause of an unknown error can quote the document or the model's answer, so only its kind is logged.
        req.log.error({ code: err?.code, name: err?.name }, 'document reading failed')
        fail('reader-failed')
      })
      .finally(() => {
        reading.delete(user)
        out.end()
      })
    return reply
  })
}
