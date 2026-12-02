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
import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { HttpError, isRecord, refuse } from '../forms.js'
import { CODE, fieldErrors, documentErrors, stepErrors } from '../designer.js'
import { staffAny, cvOnly } from '../roles.js'
import { extractText } from '../docText.js'
import { readDocument } from '../docReader.js'
import { cleanText, fieldIds, hasExpression, sameName } from '../readerChecks.js'
import { ReadError } from '../readErrors.js'

export const MAX_DOC_BYTES = 10 * 1024 * 1024
export const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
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
  paper: { name: isText, required: (v) => typeof v === 'boolean', docType: isText },
  step: { title: isText, note: isText },
}
const STEPS_MAX = 10
const KINDS = ['form', 'papers', 'steps']
const badRequest = () => new HttpError(400, 'Yêu cầu áp dụng không hợp lệ')
const unapplied = (errors) => Object.assign(refuse([...new Set(errors)], 'Chưa áp dụng được'), { status: 422 })

const actionError = (item, entry) => ACTIONS.includes(entry?.action) ? null : `Mục ${item.key}: hành động phải là accept, edit hoặc reject`

/**
 * The value an item ends with under `d` ({ action, edit }): the stored one when accepted, null when rejected, the stored
 * one with the edited keys when edited. Sets d.value and returns what is wrong with it. The page sends the whole value
 * back, so a key it may not edit passes only unchanged.
 */
function valueErrors(item, d) {
  if (d.action === 'reject') { d.value = null; return [] }
  d.value = structuredClone(item.value)
  if (d.action === 'accept') return []
  if (!isRecord(d.edit)) return [`Mục ${item.key}: thiếu giá trị đã sửa`]
  const errors = []
  const editable = EDITABLE[item.kind] ?? {}
  for (const [k, v] of Object.entries(d.edit)) {
    if (Object.hasOwn(editable, k)) {
      if (editable[k](v)) d.value[k] = v
      else errors.push(`Mục ${item.key}: giá trị "${k}" không hợp lệ`)
    } else if (!isDeepStrictEqual(v, item.value?.[k])) errors.push(`Mục ${item.key}: có giá trị không được sửa`)
  }
  return errors
}

/** One decision on one stored item, checked the way apply checks it: { action, value } or an unapplied error. */
export function checkDecision(item, entry) {
  const errors = []
  const bad = actionError(item, entry)
  if (bad) errors.push(bad)
  const d = { action: entry?.action, edit: entry?.value }
  if (!bad) errors.push(...valueErrors(item, d))
  if (errors.length) throw unapplied(errors)
  return { action: d.action, value: d.value }
}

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
    const bad = actionError(item, entry)
    if (bad) return errors.push(bad)
    decided.set(item.key, { action: entry.action, edit: entry.value })
  })
  const open = stored.length - decided.size
  if (open > 0 && !errors.length) errors.push(`Còn ${open} mục chưa xác nhận hoặc bỏ`)
  if (errors.length) throw unapplied(errors)

  for (const item of stored) {
    const d = decided.get(item.key)
    errors.push(...valueErrors(item, d))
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

const slug = (name) => name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'giay-to'

function applyPapers(stored, decided, context) {
  if (!isRecord(context) || !Array.isArray(context.documentsRequired) || !context.documentsRequired.every(isRecord)) throw badRequest()
  const current = context.documentsRequired
  const taken = new Set(current.map((d) => d.key))
  const names = current.map((d) => String(d.name ?? ''))
  const added = []
  const after = new Map()
  for (const it of stored.filter((it) => it.kind === 'paper')) {
    const v = decided.get(it.key).value
    if (!v) continue
    const name = cleanText(v.name, 1000).text
    // A paper already on the list (same name, ignoring case) is not added twice, not even within this apply.
    if (names.some((n) => sameName(n, name))) continue
    names.push(name)
    const base = slug(name)
    let key = base
    for (let n = 2; taken.has(key); n++) key = `${base.slice(0, 40 - String(n).length - 1)}-${n}`
    taken.add(key)
    const doc = { key, name, required: v.required, ...(typeof v.docType === 'string' && v.docType.trim() ? { docType: cleanText(v.docType, 100).text } : {}) }
    added.push(doc)
    after.set(it.key, doc)
  }
  const errors = documentErrors(added)
  if (errors.length) throw unapplied(errors)
  return { result: { kind: 'papers', documentsRequired: [...current, ...added] }, after }
}

function applySteps(stored, decided, context) {
  if (!isRecord(context) || !Array.isArray(context.steps)) throw badRequest()
  const kept = stored.filter((it) => decided.get(it.key).value)
  // Every suggestion dropped: the steps the officer has stay as they are.
  if (!kept.length) return { result: { kind: 'steps', steps: context.steps }, after: new Map() }
  if (kept.length > STEPS_MAX) throw unapplied([`Tối đa ${STEPS_MAX} bước`])
  const steps = kept.map((it) => {
    const { title, note } = decided.get(it.key).value
    return { title: cleanText(title, 120).text, ...(typeof note === 'string' && note.trim() ? { note: cleanText(note, 300).text } : {}) }
  })
  const errors = stepErrors(steps)
  if (errors.length) throw unapplied(errors)
  return { result: { kind: 'steps', steps }, after: new Map(kept.map((it, i) => [it.key, steps[i]])) }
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
 * answered, so a long reading never writes with an expired token. onItem and onReset follow the model; beforeStore
 * runs before the first write and may refuse it. A document over the reader's limit throws ReadError('too-long'); an
 * aborted signal throws AbortError and stores nothing.
 */
export async function readForm({ gw, token, putFile, chat, config, code, user, name, body, docKind, signal, onItem, onReset, beforeStore }) {
  const doc = await extractText(body, docKind, { timeoutMs: config.extractTimeoutMs, maxPages: config.maxPages })
  signal?.throwIfAborted()
  const id = randomUUID()
  if (doc.chars > config.maxChars) throw new ReadError('too-long', { chars: doc.chars, max: config.maxChars })
  const result = await readDocument({ kind: 'form', lines: doc.lines, signal, chat, onItem, onReset })
  signal?.throwIfAborted()
  await beforeStore?.()
  // Named by its hash, so the same file read twice is stored once. The row below points at it by file_sha256.
  await putFile(`nguon/${doc.sha256}.${docKind}`, body, SOURCE_TYPE[docKind])
  await gw(await token(), '/data/service_readings', {
    method: 'POST',
    prefer: 'return=minimal',
    body: {
      id, service_code: code, kind: 'form', file_name: name, file_sha256: doc.sha256, file_bytes: body.length, pages: doc.pages,
      chars: doc.chars, model: result.model, lines: doc.lines, items: result.items, created_by: user.username,
    },
  })
  // A new reading replaces the designer's older ones not yet applied, so only one open reading is left to reopen. They are
  // dismissed once the new one is stored, so a failed write leaves the older reading open.
  await gw(await token(), `/data/service_readings?service_code=eq.${enc(code)}&created_by=eq.${enc(user.username)}&kind=eq.form&id=neq.${id}&applied_at=is.null&dismissed_at=is.null`, {
    method: 'PATCH', prefer: 'return=minimal', body: { dismissed_at: new Date().toISOString() },
  })
  return { id, items: result.items, sha256: doc.sha256 }
}

/**
 * Reads the papers to hand in from the "Thành phần hồ sơ" part of a procedure's document, stored as a `papers` reading
 * beside the form ones. `documents` holds the names already on the list, so a repeat is flagged. The rest is as readForm.
 */
export async function readPapers({ gw, token, putFile, chat, config, code, user, name, body, docKind, documents = [], signal, onItem, onReset, beforeStore }) {
  const doc = await extractText(body, docKind, { timeoutMs: config.extractTimeoutMs, maxPages: config.maxPages })
  signal?.throwIfAborted()
  const id = randomUUID()
  if (doc.chars > config.maxChars) throw new ReadError('too-long', { chars: doc.chars, max: config.maxChars })
  const result = await readDocument({ kind: 'papers', lines: doc.lines, context: { documents }, signal, chat, onItem, onReset })
  signal?.throwIfAborted()
  // A document without a list of papers is a valid answer: nothing is stored, and the caller skips the step.
  if (!result.items.length) return { id: null, items: [], sha256: doc.sha256 }
  await beforeStore?.()
  await putFile(`nguon/${doc.sha256}.${docKind}`, body, SOURCE_TYPE[docKind])
  await gw(await token(), '/data/service_readings', {
    method: 'POST',
    prefer: 'return=minimal',
    body: {
      id, service_code: code, kind: 'papers', file_name: name, file_sha256: doc.sha256, file_bytes: body.length, pages: doc.pages,
      chars: doc.chars, model: result.model, lines: doc.lines, items: result.items, created_by: user.username,
    },
  })
  // The older open readings are dismissed only once the new one is stored, so a failed write leaves the designer's reading open.
  await gw(await token(), `/data/service_readings?service_code=eq.${enc(code)}&created_by=eq.${enc(user.username)}&kind=eq.papers&id=neq.${id}&applied_at=is.null&dismissed_at=is.null`, {
    method: 'PATCH', prefer: 'return=minimal', body: { dismissed_at: new Date().toISOString() },
  })
  return { id, items: result.items, sha256: doc.sha256 }
}

/**
 * Stores the steps a citizen sees as a `steps` reading (from the drafted workflow, so without a file), then dismisses this
 * officer's older open ones, as readPapers does. `items` are { title, note? }; returns the stored id.
 */
export async function storeSteps({ gw, token, code, user, model, items }) {
  const id = randomUUID()
  const few = items.length < 3 ? [{ code: 'too-few', message: 'Nên có từ 3 đến 5 bước; bạn thêm bước còn thiếu' }] : []
  await gw(await token(), '/data/service_readings', {
    method: 'POST',
    prefer: 'return=minimal',
    body: { id, service_code: code, kind: 'steps', model, lines: [], items: items.map((value, i) => ({ key: `s${i + 1}`, kind: 'step', value, flags: few })), created_by: user.username },
  })
  await gw(await token(), `/data/service_readings?service_code=eq.${enc(code)}&created_by=eq.${enc(user.username)}&kind=eq.steps&id=neq.${id}&applied_at=is.null&dismissed_at=is.null`, {
    method: 'PATCH', prefer: 'return=minimal', body: { dismissed_at: new Date().toISOString() },
  })
  return id
}

export default async function readingRoutes(app, { gw, bffToken, getFile }) {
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
    const [row] = await gw(await bffToken(), `/data/service_readings?${where}&select=id,kind,file_name,pages,lines,items,decisions,applied_at,dismissed_at`)
    if (!row) throw notFound
    if (row.applied_at || row.dismissed_at) throw new HttpError(409, 'Lần đọc này đã được áp dụng hoặc đã bỏ')
    return { id: row.id, kind: row.kind, name: row.file_name, pages: row.pages, lines: row.lines, items: row.items, decisions: row.decisions ?? {} }
  })

  // One cell of the open reading, saved as the designer decides it, so a reload or another tab finds it there.
  app.put('/api/designer/services/:code/readings/:id/decisions/:key', {
    preHandler: cvOnly,
    bodyLimit: 16384,
    config: { rateLimit: { max: 240, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } },
  }, async (req) => {
    const { code, id, key } = req.params
    const user = req.user.username
    const notFound = new HttpError(404, 'Không tìm thấy lần đọc này')
    if (!CODE.test(code) || !UUID.test(id)) throw notFound
    const body = req.body
    if (!isRecord(body) || (body.action !== null && !ACTIONS.includes(body.action))) throw unapplied([`Mục ${key}: hành động phải là accept, edit, reject hoặc null (null là bỏ quyết định)`])
    const svc = await bffToken()
    const [row] = await gw(svc, `/data/service_readings?id=eq.${enc(id)}&service_code=eq.${enc(code)}&created_by=eq.${enc(user)}&select=items`)
    if (!row) throw notFound
    const item = row.items.find((it) => it.key === key)
    if (!item) throw unapplied([`Mục ${key} không có trong lần đọc này`])
    // Only the action and, for an edit, the value are kept; whatever else the page sends (such as what the cell was) is not.
    let decision = null
    if (body.action !== null) {
      const { action, value } = checkDecision(item, body)
      decision = action === 'edit' ? { action, value } : { action }
    }
    try {
      const decisions = await gw(svc, '/data/rpc/decide_reading_item', { method: 'POST', body: { p_id: id, p_user: user, p_key: key, p_decision: decision } })
      return { decisions }
    } catch (err) {
      if (/P0002/.test(err.detail ?? '')) throw notFound
      if (/P0409/.test(err.detail ?? '')) throw new HttpError(409, 'Lần đọc này đã được áp dụng hoặc đã bỏ')
      if (/22023/.test(err.detail ?? '')) throw unapplied([`Mục ${key} không có trong lần đọc này`])
      throw err
    }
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
    if (!KINDS.includes(row.kind)) throw new HttpError(410, 'Loại lần đọc này không còn được hỗ trợ')
    const body = isRecord(req.body) ? req.body : {}
    const decided = decide(row.items, body.items)
    const { result, after } = { form: applyForm, papers: applyPapers, steps: applySteps }[row.kind](row.items, decided, body.context)
    const at = new Date().toISOString()
    const round = row.items.map((it) => ({ key: it.key, action: decided.get(it.key).action, before: it.value, after: after.get(it.key) ?? null, by: user, at }))
    // A new apply goes in front of the earlier ones, which stay as the trail of who confirmed what before.
    // shortcut: read then write, so two applies at the same moment keep only one of them; move to an RPC appending in SQL if that matters.
    const applied = [...round, ...(Array.isArray(row.applied) ? row.applied : [])]
    await gw(svc, `/data/service_readings?${where}`, { method: 'PATCH', prefer: 'return=minimal', body: { applied, applied_at: at } })
    return { ...result, fileName: row.file_name, appliedBy: user, appliedAt: at }
  })
}
