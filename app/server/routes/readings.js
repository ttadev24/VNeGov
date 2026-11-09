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
import { HttpError, refuse } from '../forms.js'
import { CODE, DURATION, designerAny, designerOnly, fieldErrors } from '../designer.js'
import { extractText } from '../docText.js'
import { readDocument } from '../docReader.js'
import { FLOW_ROLES, flowErrors } from '../layers.js'
import { cleanText, fieldIds, hasExpression, stepCodes } from '../readerChecks.js'
import { ReadError, readMessage } from '../readErrors.js'

const MAX_DOC_BYTES = 10 * 1024 * 1024
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const KINDS = new Set(['flow', 'form'])
// The first bytes of each format; the content type alone is only what the browser claims.
const MAGIC = { pdf: Buffer.from('%PDF-'), docx: Buffer.from('PK\x03\x04', 'latin1') }
const DOC_KIND = { 'application/pdf': 'pdf', [DOCX]: 'docx' }
const NAME_MAX = 120

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ACTIONS = ['accept', 'edit', 'reject']
const STEP_NAME_MAX = 80
const FIELD_TEXT_MAX = 200
const HOLDER_TYPES = { holderName: 'text', holderBirthDate: 'date' }
const EXPRESSION = 'không được chứa "${" hoặc "#{"'
const BRANCH_MOVED = 'Nhánh xác minh gắn lại vào bước Công chức đầu tiên vì bước cũ không còn trong luồng'
const LIST_MAX = 50
const LIST_COLUMNS = ['id', 'kind', 'file_name', 'pages', 'chars', 'model', 'created_by', 'created_at', 'applied_at']
const enc = encodeURIComponent

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isText = (v) => typeof v === 'string'
const isHours = (v) => typeof v === 'number' && Number.isFinite(v)
// What a designer may change on each kind of item, with its type; the rules on values are flowErrors and fieldErrors.
const EDITABLE = {
  step: { ten: isText, vai: (v) => FLOW_ROLES.includes(v), so_gio: isHours },
  field: { label: isText, type: isText, required: (v) => typeof v === 'boolean', options: (v) => Array.isArray(v) && v.every(isText) },
  branch: { so_gio: isHours, buoc: (v) => v === null || isText(v) },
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

function flowContext(context) {
  if (!isRecord(context) || !isText(context.processingTime)) throw badRequest()
  if (context.verificationTime !== undefined && !isText(context.verificationTime)) throw badRequest()
  const x = context.xacMinh
  // Only the branch's own keys come back from the page's value; flowErrors judges them.
  const xacMinh = isRecord(x) ? { vai: x.vai, so_gio: x.so_gio, ...(x.buoc === undefined || x.buoc === null ? {} : { buoc: x.buoc }) } : x ?? null
  return { processingTime: context.processingTime, xacMinh, verificationTime: context.verificationTime }
}

function applyFlow(stored, decided, context) {
  const { processingTime, xacMinh: current, verificationTime } = flowContext(context)
  const kept = stored.filter((it) => it.kind === 'step' && decided.get(it.key).value)
  const errors = DURATION.test(processingTime) ? [] : ['Thời hạn giải quyết phải theo ISO 8601, ví dụ P3D']
  kept.forEach((it, i) => {
    if (hasExpression(decided.get(it.key).value.ten)) errors.push(`Bước ${i + 1}: tên bước ${EXPRESSION}`)
  })
  const names = kept.map((it) => cleanText(decided.get(it.key).value.ten, STEP_NAME_MAX).text)
  const codes = stepCodes(names)
  const codeOf = new Map(kept.map((it, i) => [it.key, codes[i]]))
  const flow = kept.map((it, i) => {
    const { vai, so_gio } = decided.get(it.key).value
    return { ma: codes[i], ten: names[i], vai, so_gio }
  })

  const notes = []
  let xacMinh = current
  const branch = stored.find((it) => it.kind === 'branch' && decided.get(it.key).value)
  if (branch) {
    // The page names the step by its item key; the step's code is only known once the codes are rebuilt here.
    const { so_gio, buoc } = decided.get(branch.key).value
    if (buoc === null || buoc === undefined) errors.push('Nhánh xác minh: hãy chọn bước Công chức gắn nhánh')
    else if (!codeOf.has(buoc)) errors.push('Nhánh xác minh: bước được chọn không có trong luồng')
    xacMinh = { vai: 'cong-chuc', so_gio, ...(codeOf.has(buoc) ? { buoc: codeOf.get(buoc) } : {}) }
  } else if (isRecord(current) && current.buoc !== undefined && !codes.includes(current.buoc)) {
    const { buoc: _, ...rest } = current
    xacMinh = rest
    notes.push(BRANCH_MOVED)
  }
  errors.push(...flowErrors(flow, processingTime, xacMinh, verificationTime))
  if (errors.length) throw unapplied(errors)
  const after = new Map([...codeOf.keys()].map((key, i) => [key, flow[i]]))
  if (branch) after.set(branch.key, xacMinh)
  return { result: { kind: 'flow', flow, xacMinh, notes }, after }
}

function formContext(context, holder) {
  const ok = isRecord(context) && Array.isArray(context.fields) && context.fields.every(isRecord)
    && Array.isArray(context.stepCodes) && context.stepCodes.every(isText)
    && (context.issuesCertificate === undefined || typeof context.issuesCertificate === 'boolean')
    && (holder === undefined || isRecord(holder))
  if (!ok) throw badRequest()
  return { fields: context.fields, stepCodes: context.stepCodes, issuesCertificate: context.issuesCertificate === true }
}

function holderOf(holder, kept, issuesCertificate) {
  const entries = Object.entries(holder ?? {})
  const errors = []
  if (entries.length && !issuesCertificate) errors.push('Chỉ thủ tục cấp giấy mới chọn trường cho người được cấp giấy')
  const keys = new Set(kept.map((it) => it.key))
  const byItem = new Map()
  for (const [id, key] of entries) {
    if (!Object.hasOwn(HOLDER_TYPES, id)) errors.push('Chỉ chọn được trường họ tên (holderName) và ngày sinh (holderBirthDate) của người được cấp giấy')
    else if (!keys.has(key)) errors.push(`Trường ${id}: mục được chọn không có hoặc đã bị bỏ`)
    else if (byItem.has(key)) errors.push(`Mục ${key} không thể vừa là họ tên vừa là ngày sinh`)
    else byItem.set(key, id)
  }
  return { byItem, errors }
}

function applyForm(stored, decided, context, holder) {
  const { fields: current, stepCodes: steps, issuesCertificate } = formContext(context, holder)
  const kept = stored.filter((it) => it.kind === 'field' && decided.get(it.key).value)
  const { byItem, errors } = holderOf(holder, kept, issuesCertificate)
  const built = kept.map((it) => {
    const { label, type, required, options } = decided.get(it.key).value
    if ([label, ...(Array.isArray(options) ? options : [])].some(hasExpression)) errors.push(`Mục ${it.key}: nhãn và lựa chọn ${EXPRESSION}`)
    const field = { label: cleanText(label, FIELD_TEXT_MAX).text, type, required }
    if (type === 'choice' && Array.isArray(options)) field.options = options.map((o) => cleanText(o, FIELD_TEXT_MAX).text)
    return { key: it.key, field }
  })
  // One call for every new id, so two new fields with the same label still get different ids, none taken by a hand-made field.
  const others = built.filter((b) => !byItem.has(b.key))
  const ids = fieldIds(others.map((b) => b.field.label), current.map((f) => f.id))
  others.forEach((b, i) => { b.field = { id: ids[i], ...b.field } })
  const fields = [...current]
  for (const b of built) {
    const id = byItem.get(b.key)
    if (!id) { fields.push(b.field); continue }
    b.field = { id, label: b.field.label, type: HOLDER_TYPES[id], required: true }
    const at = fields.findIndex((f) => f.id === id)
    if (at < 0) fields.push(b.field)
    else fields[at] = b.field
  }
  // Each built field is checked alone, so a hand-made field with the same problem at the same place cannot hide it;
  // the whole-form rules (holder fields present) come from an empty form and are left to the diff below.
  const formRules = new Set(fieldErrors([], issuesCertificate, steps))
  for (const b of built) {
    const at = fields.indexOf(b.field) + 1
    for (const e of fieldErrors([b.field], issuesCertificate, steps)) {
      if (!formRules.has(e)) errors.push(e.replace(/^Trường thứ 1(?=[ :])/, `Trường thứ ${at}`))
    }
  }
  // Only problems this apply brings in block it: a hand-made field that was already wrong is the page's to fix.
  const before = new Set(fieldErrors(current, issuesCertificate, steps))
  errors.push(...fieldErrors(fields, issuesCertificate, steps).filter((e) => !before.has(e)))
  if (errors.length) throw unapplied(errors)
  return { result: { kind: 'form', fields }, after: new Map(built.map((b) => [b.key, b.field])) }
}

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
    ...designerAny,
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

  app.post('/api/designer/services/:code/readings/:id/apply', {
    ...designerOnly,
    config: { rateLimit: { max: 20, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } },
  }, async (req) => {
    const { code, id } = req.params
    const user = req.user.username
    const notFound = new HttpError(404, 'Không tìm thấy lần đọc này')
    if (!CODE.test(code) || !UUID.test(id)) throw notFound
    // Only the designer who read the file applies it; another designer's reading answers as missing.
    const where = `id=eq.${enc(id)}&service_code=eq.${enc(code)}&created_by=eq.${enc(user)}`
    const svc = await bffToken()
    const [row] = await gw(svc, `/data/service_readings?${where}&select=id,kind,file_name,items,applied`)
    if (!row) throw notFound
    const body = isRecord(req.body) ? req.body : {}
    const decided = decide(row.items, body.items)
    const { result, after } = row.kind === 'flow' ? applyFlow(row.items, decided, body.context) : applyForm(row.items, decided, body.context, body.holder)
    const at = new Date().toISOString()
    const round = row.items.map((it) => ({ key: it.key, action: decided.get(it.key).action, before: it.value, after: after.get(it.key) ?? null, by: user, at }))
    // A new apply goes in front of the earlier ones, which stay as the trail of who confirmed what before.
    // shortcut: read then write, so two applies at the same moment keep only one of them; move to an RPC appending in SQL if that matters.
    const applied = [...round, ...(Array.isArray(row.applied) ? row.applied : [])]
    await gw(svc, `/data/service_readings?${where}`, { method: 'PATCH', prefer: 'return=minimal', body: { applied, applied_at: at } })
    return { ...result, fileName: row.file_name, appliedBy: user, appliedAt: at }
  })
}
