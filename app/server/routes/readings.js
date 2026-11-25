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
import { isDeepStrictEqual } from 'node:util'
import { HttpError, isRecord, refuse } from '../forms.js'
import { CODE, fieldErrors } from '../designer.js'
import { staffAny, cvOnly } from '../roles.js'
import { extractText } from '../docText.js'
import { readDocument } from '../docReader.js'
import { cleanText, fieldIds, hasExpression } from '../readerChecks.js'
import { ReadError, readMessage } from '../readErrors.js'

export const MAX_DOC_BYTES = 10 * 1024 * 1024
export const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const KINDS = new Set(['form'])
// The first bytes of each format; the content type alone is only what the browser claims.
export const MAGIC = { pdf: Buffer.from('%PDF-'), docx: Buffer.from('PK\x03\x04', 'latin1') }
export const DOC_KIND = { 'application/pdf': 'pdf', [DOCX]: 'docx' }
const SOURCE_TYPE = { pdf: 'application/pdf', docx: DOCX }
const NAME_MAX = 120

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ACTIONS = ['accept', 'edit', 'reject']
const FIELD_TEXT_MAX = 200
const EXPRESSION = 'không được chứa "${" hoặc "#{"'
const LIST_MAX = 50
const LIST_COLUMNS = ['id', 'kind', 'file_name', 'pages', 'chars', 'model', 'created_by', 'created_at', 'applied_at', 'dismissed_at']
const enc = encodeURIComponent

const isText = (v) => typeof v === 'string'
// What a designer may change on each kind of item, with its type; the rules on values are fieldErrors.
const EDITABLE = {
  field: { label: isText, type: isText, required: (v) => typeof v === 'boolean', options: (v) => Array.isArray(v) && v.every(isText) },
}
const badRequest = () => new HttpError(400, 'Yêu cầu áp dụng không hợp lệ')
const unapplied = (errors) => Object.assign(refuse([...new Set(errors)], 'Chưa áp dụng được'), { status: 422 })

/**
 * The value each stored item ends with: the stored one when accepted, null when rejected, the stored one with the
 * edited keys when edited. The page sends the whole value back, so a key it may not edit passes only unchanged.
 */
function decide(stored, items) {
  // More entries than items cannot be right, and would otherwise cost one error message each.
  if (!Array.isArray(items) || items.length > stored.length) throw badRequest()
  const byKey = new Map(stored.map((it) => [it.key, it]))
  const decided = new Map()
  const errors = []
  items.forEach((entry, i) => {
    const item = byKey.get(entry?.key)
    if (!item) return errors.push(`Mục thứ ${i + 1} không có trong lần đọc này`)
    if (decided.has(item.key)) return errors.push(`Mục ${item.key} có hơn một hành động`)
    if (!ACTIONS.includes(entry.action)) return errors.push(`Mục ${item.key}: hành động phải là accept, edit hoặc reject`)
    decided.set(item.key, { action: entry.action, edit: entry.value })
  })
  const open = stored.length - decided.size
  if (open > 0 && !errors.length) errors.push(`Còn ${open} mục chưa xác nhận hoặc bỏ`)
  if (errors.length) throw unapplied(errors)

  for (const item of stored) {
    const d = decided.get(item.key)
    if (d.action === 'reject') { d.value = null; continue }
    d.value = structuredClone(item.value)
    if (d.action === 'accept') continue
    if (!isRecord(d.edit)) { errors.push(`Mục ${item.key}: thiếu giá trị đã sửa`); continue }
    const editable = EDITABLE[item.kind] ?? {}
    for (const [k, v] of Object.entries(d.edit)) {
      if (Object.hasOwn(editable, k)) {
        if (editable[k](v)) d.value[k] = v
        else errors.push(`Mục ${item.key}: giá trị "${k}" không hợp lệ`)
      } else if (!isDeepStrictEqual(v, item.value?.[k])) errors.push(`Mục ${item.key}: có giá trị không được sửa`)
    }
  }
  if (errors.length) throw unapplied(errors)
  return decided
}

function formContext(context) {
  if (!isRecord(context) || !Array.isArray(context.fields) || !context.fields.every(isRecord)) throw badRequest()
  return { fields: context.fields }
}

function applyForm(stored, decided, context) {
  const { fields: current } = formContext(context)
  const kept = stored.filter((it) => it.kind === 'field' && decided.get(it.key).value)
  const errors = []
  const built = kept.map((it) => {
    const { label, type, required, options } = decided.get(it.key).value
    if ([label, ...(Array.isArray(options) ? options : [])].some(hasExpression)) errors.push(`Mục ${it.key}: nhãn và lựa chọn ${EXPRESSION}`)
    const field = { label: cleanText(label, FIELD_TEXT_MAX).text, type, required }
    if (type === 'choice' && Array.isArray(options)) field.options = options.map((o) => cleanText(o, FIELD_TEXT_MAX).text)
    return { key: it.key, field }
  })
  // One call for every new id, so two new fields with the same label still get different ids, none taken by a hand-made field.
  const ids = fieldIds(built.map((b) => b.field.label), current.map((f) => f.id))
  built.forEach((b, i) => { b.field = { id: ids[i], ...b.field } })
  const fields = [...current, ...built.map((b) => b.field)]
  // Each built field is checked alone, so a hand-made field with the same problem at the same place cannot hide it.
  for (const b of built) {
    const at = fields.indexOf(b.field) + 1
    for (const e of fieldErrors([b.field])) errors.push(e.replace(/^Trường thứ 1(?=[ :])/, `Trường thứ ${at}`))
  }
  // Only problems this apply brings in block it: a hand-made field that was already wrong is the page's to fix.
  const before = new Set(fieldErrors(current))
  errors.push(...fieldErrors(fields).filter((e) => !before.has(e)))
  if (errors.length) throw unapplied(errors)
  return { result: { kind: 'form', fields }, after: new Map(built.map((b) => [b.key, b.field])) }
}

export function fileName(header) {
  let name = String(header ?? '')
  try { name = decodeURIComponent(name) } catch { /* a malformed escape keeps the raw header, which is cleaned below */ }
  // Format characters go too: a bidi override or zero-width space would spoof the name shown in the audit label.
  // Counted in code points so a cut never leaves half of a surrogate pair.
  name = [...name.replace(/[\p{Cc}\p{Cf}]/gu, '')].slice(0, NAME_MAX).join('')
  return name || 'tai-lieu'
}

/**
 * Reads the fields of a form: extracts the text, asks the model, then stores the file and one row of service_readings,
 * dismissing this officer's older open reading of the procedure. `token` is a function, asked only once the model has
 * answered, so a long reading never writes with an expired token. onText gets the document before the length check;
 * onItem and onReset follow the model; beforeStore runs before the first write and may refuse it. A document over the
 * reader's limit throws ReadError('too-long'); an aborted signal throws AbortError and stores nothing.
 */
export async function readForm({ gw, token, putFile, chat, config, code, user, name, body, docKind, signal, onText, onItem, onReset, beforeStore }) {
  const doc = await extractText(body, docKind, { timeoutMs: config.extractTimeoutMs, maxPages: config.maxPages })
  signal?.throwIfAborted()
  const id = randomUUID()
  onText?.({ id, name, pages: doc.pages, chars: doc.chars, lines: doc.lines })
  if (doc.chars > config.maxChars) throw new ReadError('too-long', { chars: doc.chars, max: config.maxChars })
  const result = await readDocument({ kind: 'form', lines: doc.lines, signal, chat, onItem, onReset })
  signal?.throwIfAborted()
  await beforeStore?.()
  // Named by its hash, so the same file read twice is stored once. The row below points at it by file_sha256.
  await putFile(`nguon/${doc.sha256}.${docKind}`, body, SOURCE_TYPE[docKind])
  // A new reading replaces the designer's older ones not yet applied, so only one open reading is left to reopen.
  await gw(await token(), `/data/service_readings?service_code=eq.${enc(code)}&created_by=eq.${enc(user.username)}&kind=eq.form&applied_at=is.null&dismissed_at=is.null`, {
    method: 'PATCH', prefer: 'return=minimal', body: { dismissed_at: new Date().toISOString() },
  })
  await gw(await token(), '/data/service_readings', {
    method: 'POST',
    prefer: 'return=minimal',
    body: {
      id, service_code: code, kind: 'form', file_name: name, file_sha256: doc.sha256, file_bytes: body.length, pages: doc.pages,
      chars: doc.chars, model: result.model, lines: doc.lines, items: result.items, created_by: user.username,
    },
  })
  return { id, items: result.items, model: result.model, seconds: result.seconds, promptTokens: result.promptTokens, sha256: doc.sha256 }
}

export default async function readingRoutes(app, { gw, bffToken, putFile, getFile, readerChat, readerConfig: config }) {
  // Registered here, not in index.js, so the citizen upload route never takes Word files.
  app.addContentTypeParser(DOCX, { parseAs: 'buffer', bodyLimit: MAX_DOC_BYTES }, (_req, body, done) => done(null, body))

  // shortcut: in memory, so a second BFF process would allow a second reading; move to the database if the BFF is ever scaled out.
  const reading = new Set()

  app.post('/api/designer/services/:code/readings', {
    bodyLimit: MAX_DOC_BYTES,
    preHandler: cvOnly,
    config: { rateLimit: { max: 6, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } },
  }, async (req, reply) => {
    const { code } = req.params
    if (!CODE.test(code)) throw new HttpError(404, 'Không tìm thấy thủ tục')
    const { kind } = req.query
    if (!KINDS.has(kind)) throw new HttpError(400, 'Chỉ đọc được tờ khai (kind=form)')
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
      const result = await readForm({
        gw, token: bffToken, putFile, chat: readerChat, config, code, user: req.user, name, body, docKind, signal: gone.signal,
        onText: (doc) => line({ t: 'text', ...doc }),
        onItem: (item) => line({ t: 'item', ...item }),
        onReset: () => line({ t: 'reset' }),
      })
      line({ t: 'done', model: result.model, seconds: result.seconds, promptTokens: result.promptTokens, count: result.items.length })
    }

    reply.header('Cache-Control', 'no-store').header('X-Accel-Buffering', 'no').type('application/x-ndjson').send(out)
    work()
      .catch((err) => {
        // Once the page has left, an abort or a reading failure is the expected end; anything else is still a fault to log.
        if (gone.signal.aborted && (err instanceof ReadError || err?.name === 'AbortError')) return
        // A missing model or a wrong OLLAMA_URL must show in the operator's log; the HTTP status is all that is kept of the cause.
        if (err instanceof ReadError && (err.code === 'ai-unavailable' || err.code === 'ai-no-model')) {
          req.log.error({ code: err.code, status: err.cause?.status }, 'document reader AI unavailable')
        }
        if (err instanceof ReadError) return fail(err.code, err.params)
        // The message and cause of an unknown error can quote the document or the model's answer, so only its kind is logged.
        req.log.error({ code: err?.code, name: err?.name }, 'document reading failed')
        fail('reading-failed')
      })
      .finally(() => {
        reading.delete(user)
        out.end()
      })
    return reply
  })
  // A designer sees only their own readings, as apply only takes their own.
  app.get('/api/designer/services/:code/readings', {
    preHandler: staffAny,
    config: { rateLimit: { max: 60, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } },
  }, async (req) => {
    const { code } = req.params
    if (!CODE.test(code)) throw new HttpError(404, 'Không tìm thấy thủ tục')
    const where = `service_code=eq.${enc(code)}&created_by=eq.${enc(req.user.username)}`
    // The newest apply is first in `applied`, so its first entry names who applied last, without sending the whole trail.
    const select = [...LIST_COLUMNS, 'applied_by:applied->0->>by'].join(',')
    const rows = await gw(await bffToken(), `/data/service_readings?${where}&select=${select}&order=created_at.desc&limit=${LIST_MAX}`)
    return rows.map((row) => ({ ...Object.fromEntries(LIST_COLUMNS.map((c) => [c, row[c] ?? null])), applied_by: row.applied_by ?? null }))
  })

  // The open reading of this designer, so the page can show it again after a reload. One that is applied or dismissed is gone.
  app.get('/api/designer/services/:code/readings/:id', {
    preHandler: staffAny,
    config: { rateLimit: { max: 60, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } },
  }, async (req) => {
    const { code, id } = req.params
    const notFound = new HttpError(404, 'Không tìm thấy lần đọc này')
    if (!CODE.test(code) || !UUID.test(id)) throw notFound
    const where = `id=eq.${enc(id)}&service_code=eq.${enc(code)}&created_by=eq.${enc(req.user.username)}`
    const [row] = await gw(await bffToken(), `/data/service_readings?${where}&select=id,file_name,pages,lines,items,applied_at,dismissed_at`)
    if (!row) throw notFound
    if (row.applied_at || row.dismissed_at) throw new HttpError(409, 'Lần đọc này đã được áp dụng hoặc đã bỏ')
    return { id: row.id, name: row.file_name, pages: row.pages, lines: row.lines, items: row.items }
  })

  app.post('/api/designer/services/:code/readings/:id/dismiss', {
    preHandler: cvOnly,
    config: { rateLimit: { max: 20, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } },
  }, async (req) => {
    const { code, id } = req.params
    const notFound = new HttpError(404, 'Không tìm thấy lần đọc này')
    if (!CODE.test(code) || !UUID.test(id)) throw notFound
    const where = `id=eq.${enc(id)}&service_code=eq.${enc(code)}&created_by=eq.${enc(req.user.username)}`
    const svc = await bffToken()
    const [row] = await gw(svc, `/data/service_readings?${where}&select=applied_at,dismissed_at`)
    if (!row) throw notFound
    if (row.applied_at) throw new HttpError(409, 'Lần đọc này đã được áp dụng')
    if (row.dismissed_at) return { dismissedAt: row.dismissed_at }
    const dismissedAt = new Date().toISOString()
    await gw(svc, `/data/service_readings?${where}`, { method: 'PATCH', prefer: 'return=minimal', body: { dismissed_at: dismissedAt } })
    return { dismissedAt }
  })

  // The original file of a reading, for the officers to compare with what was read. The extension is not stored, so it is
  // taken from the file name first and the other kind is tried when the file is not there.
  app.get('/api/readings/:id/source', {
    preHandler: staffAny,
    config: { rateLimit: { max: 30, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } },
  }, async (req, reply) => {
    const { id } = req.params
    const notFound = new HttpError(404, 'Không tìm thấy tệp gốc')
    if (!UUID.test(id)) throw notFound
    const [row] = await gw(await bffToken(), `/data/service_readings?id=eq.${enc(id)}&select=file_name,file_sha256`)
    if (!row?.file_sha256) throw notFound
    const named = /\.(pdf|docx)$/i.exec(row.file_name ?? '')?.[1].toLowerCase()
    for (const kind of [...new Set([named, 'pdf', 'docx'].filter(Boolean))]) {
      let res
      try {
        res = await getFile(`nguon/${row.file_sha256}.${kind}`)
      } catch (err) {
        if (err instanceof HttpError && err.status === 404) continue
        throw err
      }
      // The name as uploaded when it ends in an extension; the upload route's fallback "tai-lieu" has none.
      const name = /\.[A-Za-z0-9]{1,5}$/.test(row.file_name ?? '') ? row.file_name : `tai-lieu.${kind}`
      return reply.header('Content-Type', SOURCE_TYPE[kind]).header('Content-Disposition', `attachment; filename*=UTF-8''${enc(name)}`).header('Cache-Control', 'no-store').send(Buffer.from(await res.arrayBuffer()))
    }
    throw notFound
  })

  app.post('/api/designer/services/:code/readings/:id/apply', {
    preHandler: cvOnly,
    config: { rateLimit: { max: 20, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } },
  }, async (req) => {
    const { code, id } = req.params
    const user = req.user.username
    const notFound = new HttpError(404, 'Không tìm thấy lần đọc này')
    if (!CODE.test(code) || !UUID.test(id)) throw notFound
    // Only the designer who read the file applies it; another designer's reading answers as missing.
    const where = `id=eq.${enc(id)}&service_code=eq.${enc(code)}&created_by=eq.${enc(user)}`
    const svc = await bffToken()
    const [row] = await gw(svc, `/data/service_readings?${where}&select=id,kind,file_name,items,applied,dismissed_at`)
    if (!row) throw notFound
    if (row.dismissed_at) throw new HttpError(409, 'Lần đọc này đã bỏ, hãy đọc lại tài liệu')
    // Readings of a flow, made before the workshop dropped them, can no longer be applied.
    if (row.kind !== 'form') throw new HttpError(410, 'Loại lần đọc này không còn được hỗ trợ')
    const body = isRecord(req.body) ? req.body : {}
    const decided = decide(row.items, body.items)
    const { result, after } = applyForm(row.items, decided, body.context)
    const at = new Date().toISOString()
    const round = row.items.map((it) => ({ key: it.key, action: decided.get(it.key).action, before: it.value, after: after.get(it.key) ?? null, by: user, at }))
    // A new apply goes in front of the earlier ones, which stay as the trail of who confirmed what before.
    // shortcut: read then write, so two applies at the same moment keep only one of them; move to an RPC appending in SQL if that matters.
    const applied = [...round, ...(Array.isArray(row.applied) ? row.applied : [])]
    await gw(svc, `/data/service_readings?${where}`, { method: 'PATCH', prefer: 'return=minimal', body: { applied, applied_at: at } })
    return { ...result, fileName: row.file_name, appliedBy: user, appliedAt: at }
  })
}
