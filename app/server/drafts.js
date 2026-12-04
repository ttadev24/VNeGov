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
import { HttpError, isCalendarDate, isRecord } from './forms.js'
import { startProcess, findTask, completeTask, deleteProcess } from './workflow.js'
import { validateRuleSet } from './rules.js'
import { validateService, publish, CODE } from './designer.js'
import { buildDraft, approvedContent, claim, moveAndComplete, loadLawMaps } from './questions.js'
import { contentHash } from './knowledge.js'
import { lawStatus, todayVN } from './lawTime.js'
import { storeBlank } from './toKhai.js'
import { AI_TASKS, sourcedTime, structureErrors } from './luong.js'
import { evidence } from './readerChecks.js'
import { redact } from './redact.js'
import { parseTime } from './qtnb.js'
import { USERNAME_PREFIX } from './mcpAccess.js'

const enc = encodeURIComponent
export const PROCESS_KEY = 'duyet-ban-thao'
export const KINDS = ['quy-tac', 'thu-tuc', 'tri-thuc', 'quy-trinh']
export const STATUSES = ['nhap', 'cho-duyet', 'tra-ve', 'da-duyet']
// The tabs of the bundle page a Lãnh đạo can point the drafter at when sending it back.
export const RETURN_PARTS = ['to-khai', 'giay-to', 'quy-trinh', 'quy-tac']
export const COLUMNS = 'id,kind,ref,body,effective_from,status,drafted_by,approved_by,return_reason,return_part,process_instance_id,bundle,created_at,updated_at'
// The kinds that take effect on a day of their own; a bundle holds exactly these.
const DATED = ['thu-tuc', 'quy-tac', 'quy-trinh']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ITEM_ID = /^KT-\d{4,6}$/
export const ARTICLE_ID = /^[\w./-]+$/
const SAME_PERSON = 'Người duyệt phải khác người soạn'
// An MCP account is named after the email of the person it was granted to, so that person drafting through Claude and approving on the web would be one person.
export function isOwnDraft(row, user) {
  if (row.drafted_by === user.username) return true
  const email = typeof user.email === 'string' ? user.email.trim().toLowerCase() : ''
  return Boolean(email) && row.drafted_by?.startsWith(USERNAME_PREFIX) && row.drafted_by.slice(USERNAME_PREFIX.length).toLowerCase() === email
}
const TAKEN = 'Mục này đang có bản cập nhật của người khác'
// A revision in one of these states is still on its way: its entry takes no second one.
const OPEN_REVISION = ['nhap', 'tra-ve', 'cho-duyet']
const NOT_FOUND = 'Không tìm thấy bản thảo'
const CHECK_TEXT = {
  citations: 'Căn cứ chưa đủ hoặc có căn cứ không có trong kho',
  numbers: 'Có số liệu không nằm trong căn cứ đã trích',
  inForce: 'Có căn cứ trích luật đã hết hiệu lực',
}
const NOT_YET = 'Có căn cứ trích luật chưa có hiệu lực'

/** What the page sees of a draft row; the workflow instance id stays on the server. */
export const draftView = (row) => ({
  id: row.id,
  kind: row.kind,
  ref: row.ref,
  body: row.body,
  effectiveFrom: row.effective_from ?? null,
  status: row.status,
  draftedBy: row.drafted_by,
  approvedBy: row.approved_by ?? null,
  returnReason: row.return_reason ?? null,
  returnPart: row.return_part ?? null,
  bundle: row.bundle ?? null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

export async function loadDraft(gw, token, id) {
  if (!UUID.test(id)) throw new HttpError(404, NOT_FOUND)
  const [row] = await gw(token, `/data/drafts?id=eq.${enc(id)}&select=${COLUMNS}`)
  if (!row) throw new HttpError(404, NOT_FOUND)
  return row
}

export async function listDrafts({ gw, token, status }) {
  const filter = status ? `&status=eq.${enc(status)}` : ''
  const rows = await gw(token, `/data/drafts?select=${COLUMNS}${filter}&order=updated_at.desc`)
  return rows.map(draftView)
}


export const unprocessable = (errors) => Object.assign(new HttpError(422, 'Bản thảo chưa qua được phép kiểm'), { errors })

const DRAFT_STEP = { table: 'drafts', busy: 'Bản thảo đã được xử lý ở bước khác, hãy tải lại', noStep: 'Quy trình của bản thảo chưa ở bước này' }
const touch = (patch) => ({ ...patch, updated_at: new Date().toISOString() })
const claimDraft = (gw, token, row, from, patch) => claim(gw, token, row, from, touch(patch), '', DRAFT_STEP)
const moveAndCompleteDraft = (args) => moveAndComplete({ ...args, patch: touch(args.patch), ...DRAFT_STEP })

function checkShape(kind, body) {
  if (!isRecord(body)) throw new HttpError(400, 'Nội dung bản thảo không hợp lệ')
  if (kind === 'quy-tac' && !Array.isArray(body.rules)) throw new HttpError(400, 'Bộ quy tắc cần có danh sách rules')
  if (kind === 'thu-tuc' && typeof body.identifier !== 'string') throw new HttpError(400, 'Thủ tục cần có mã identifier')
  if (kind === 'quy-trinh' && !(Array.isArray(body.steps) && Array.isArray(body.lanes))) throw new HttpError(400, 'Quy trình cần có danh sách steps và lanes')
  if (kind === 'quy-trinh' && body.sources !== undefined) {
    const sources = Array.isArray(body.sources) ? body.sources : null
    const ok = sources && sources.every((s) => isRecord(s) && /^s\d+$/.test(s.id) && /^[0-9a-f]{64}$/.test(s.sha256)) && new Set(sources.map((s) => s.id)).size === sources.length
    if (!ok) throw new HttpError(400, 'Danh sách tệp nguồn của quy trình không hợp lệ')
  }
}

// An officer's edit of a step's time is text; the numbers come from the same reader the sketch uses, never from the page.
const readTimes = (kind, body) => {
  if (kind !== 'quy-trinh') return body
  const read = (s) => {
    if (s?.status !== 'edited') return s
    const text = typeof s.time?.text === 'string' ? s.time.text.trim() : ''
    return { ...s, time: text ? { text, ...parseTime(text) } : null }
  }
  return { ...body, steps: body.steps.map(read) }
}

function checkRef(kind, ref) {
  if (kind === 'tri-thuc' ? !ITEM_ID.test(ref ?? '') : !CODE.test(ref ?? '')) throw new HttpError(400, kind === 'tri-thuc' ? 'Mã mục tri thức không hợp lệ' : 'Mã thủ tục không hợp lệ')
}

async function revisableItem(gw, token, id) {
  const [item] = await gw(token, `/data/knowledge_items?id=eq.${enc(id)}&select=id,title,answer,citations,service_code,replaced_by`)
  if (!item) throw new HttpError(404, 'Không tìm thấy mục tri thức')
  if (item.replaced_by) throw new HttpError(409, `Mục tri thức này đã được thay bằng ${item.replaced_by}`)
  return item
}

const insertDraft = async (gw, token, fields) => {
  let rows
  try {
    rows = await gw(token, '/data/drafts', { method: 'POST', prefer: 'return=representation', body: fields })
  } catch (err) {
    // The unique index drafts_one_open_workflow: one open sketch per procedure.
    if (/23505/.test(err.detail ?? '')) throw new HttpError(409, 'Thủ tục đã có một bản phác đang mở')
    throw err
  }
  return draftView(rows[0])
}

export async function createDraft({ gw, token, kind, ref, body, effectiveFrom, user, now = new Date() }) {
  if (!KINDS.includes(kind)) throw new HttpError(400, 'Loại bản thảo không hợp lệ')
  checkRef(kind, ref)
  checkShape(kind, body)
  if (effectiveFrom != null && !isCalendarDate(effectiveFrom)) throw new HttpError(400, 'Ngày hiệu lực không hợp lệ')
  let stored = readTimes(kind, body)
  if (kind === 'tri-thuc') {
    await revisableItem(gw, token, ref)
    stored = (await buildDraft({ gw, token, body, now })).draft
  }
  return insertDraft(gw, token, { kind, ref, body: stored, effective_from: DATED.includes(kind) ? effectiveFrom ?? null : null, drafted_by: user.username })
}

/**
 * The tri-thuc draft that revises an item. An entry has one open revision: its own drafter gets it back, anyone else is refused
 * (409). With none open, a new draft starts from the item as it is stored; the officer edits it, the checks run at submit.
 */
export async function reviseItem({ gw, token, id, user }) {
  const item = await revisableItem(gw, token, id)
  const open = await gw(token, `/data/drafts?kind=eq.tri-thuc&ref=eq.${enc(item.id)}&status=in.(${OPEN_REVISION.join(',')})&select=${COLUMNS}&order=updated_at.desc`)
  const own = open.find((row) => row.drafted_by === user.username)
  if (own) return draftView(own)
  if (open.length) throw new HttpError(409, TAKEN)
  const citations = (item.citations ?? []).map((c) => ({ id: c.kind === 'law' ? `article:${c.id}` : `service:${c.id}`, uri: '', label: c.id }))
  const body = { title: item.title, text: item.answer, citations, ...(item.service_code ? { serviceCode: item.service_code } : {}) }
  return insertDraft(gw, token, { kind: 'tri-thuc', ref: item.id, body, drafted_by: user.username })
}

/** Saves the body and makes the saver the drafter: the one who must not approve it. */
export async function updateDraft({ gw, token, row, body, effectiveFrom, user, now = new Date() }) {
  if (!['nhap', 'tra-ve'].includes(row.status)) throw new HttpError(409, 'Bản thảo đang chờ duyệt hoặc đã duyệt, không sửa được')
  checkShape(row.kind, body)
  if (effectiveFrom != null && !isCalendarDate(effectiveFrom)) throw new HttpError(400, 'Ngày hiệu lực không hợp lệ')
  const stored = row.kind === 'tri-thuc' ? (await buildDraft({ gw, token, body, now })).draft : readTimes(row.kind, body)
  const patch = { body: stored, drafted_by: user.username }
  if (DATED.includes(row.kind)) patch.effective_from = effectiveFrom ?? null
  const saved = await claimDraft(gw, token, row, row.status, patch)
  return draftView(saved)
}

export const safeIds = (ids) => [...new Set(ids.filter((id) => typeof id === 'string' && ARTICLE_ID.test(id)))]

// `service` is the procedure body the rules are checked against when it is not the live one (a bundle's own).
async function ruleErrors({ gw, token, row, service: given }) {
  const rules = row.body
  const errors = []
  const service = given ? { jsonld: given } : (await gw(token, `/data/services?code=eq.${enc(row.ref)}&select=jsonld`))[0]
  if (!service) return [`Không tìm thấy thủ tục ${row.ref}`]
  if (rules.service !== undefined && rules.service !== row.ref) errors.push(`Bộ quy tắc ghi thủ tục ${rules.service}, không khớp ${row.ref}`)
  const ids = safeIds((rules.rules ?? []).map((r) => r?.basis?.article))
  const found = ids.length ? await gw(token, `/data/law_articles?id=in.${enc(`(${ids.join(',')})`)}&select=id,text`) : []
  const articles = Object.fromEntries(found.map((a) => [a.id, a]))
  try {
    errors.push(...validateRuleSet(rules, { service: service.jsonld, articles }))
  } catch (err) {
    // A rule missing a part the checker reads (a fact without options, an add-doc without doc) is a malformed set, not a server fault.
    if (!(err instanceof TypeError)) throw err
    errors.push('Bộ quy tắc sai cấu trúc, hãy kiểm tra từng quy tắc')
  }
  return errors
}

async function serviceErrors({ gw, token, row, now }) {
  const [codes, articles] = await Promise.all([gw(token, '/data/services?select=code'), gw(token, '/data/law_articles?select=id')])
  const errors = validateService(row.body, codes.map((r) => r.code).filter((c) => c !== row.ref), articles.map((a) => a.id))
  if (row.body.identifier !== row.ref) errors.push(`Mã thủ tục trong nội dung (${row.body.identifier}) không khớp ${row.ref}`)
  // A version already in force and dated after this draft would hide it at the next promotion, so the draft is refused instead of silently undone.
  const today = todayVN(now)
  const day = row.effective_from ?? today
  const [newer] = await gw(token, `/data/service_versions?code=eq.${enc(row.ref)}&effective_from=gt.${day}&effective_from=lte.${today}&select=effective_from&order=effective_from.desc&limit=1`)
  if (newer) errors.push(`Đã có phiên bản mới hơn của thủ tục này đang có hiệu lực từ ${newer.effective_from}; bản thảo ghi ngày hiệu lực ${day} sẽ không bao giờ được áp dụng. Hãy đặt ngày hiệu lực sau ngày đó`)
  return errors
}

async function knowledgeErrors({ gw, token, row, now }) {
  const item = await revisableItem(gw, token, row.ref).catch((err) => { if (err instanceof HttpError) return err; throw err })
  if (item instanceof HttpError) return [item.message]
  let built
  try {
    built = await buildDraft({ gw, token, body: row.body, now })
  } catch (err) {
    if (err instanceof HttpError && err.status === 400) return [err.message]
    throw err
  }
  const failed = Object.entries(built.checks).filter(([, ok]) => !ok).map(([name]) => name)
  const lapsed = failed.includes('inForce') ? await lapsedErrors({ gw, token, citations: built.draft.citations, now }) : []
  return failed.flatMap((name) => (name === 'inForce' ? lapsed : [CHECK_TEXT[name] ?? name]))
}

// Why the cited laws fail the inForce check: one still waiting for its day has not expired. A law that is not loaded reads as expired.
async function lapsedErrors({ gw, token, citations, now }) {
  const { laws } = await loadLawMaps(gw, token)
  const today = todayVN(now)
  const states = new Set(citations.filter((c) => c.id.startsWith('article:')).map((c) => {
    const law = laws.get(c.id.slice('article:'.length).split('/')[0])
    return law ? lawStatus(law, today) : 'expired'
  }))
  return [states.has('expired') && CHECK_TEXT.inForce, states.has('pending') && NOT_YET].filter(Boolean)
}

async function workflowErrors({ gw, token, row }) {
  const errors = structureErrors(row.body)
  const steps = Array.isArray(row.body.steps) ? row.body.steps : []
  const open = steps.filter((s) => s?.status === 'ai' || s?.status === 'unsourced').length
  if (open) errors.push(`Còn ${open} bước chưa giữ`)
  // The quote comes from the drafter's browser: it must be found in the stored document, on the same redacted lines the sketch matched (a step without a quote or without any line range claims no source and is allowed).
  // An ai step's time is the catalogue's estimate, whatever the body says (the web reducer always writes it).
  for (const s of steps) {
    if (s?.kind !== 'ai' || !Object.hasOwn(AI_TASKS, s.does)) continue
    if (s.time?.text !== AI_TASKS[s.does].estimate || s.time.hours != null || s.time.days != null) errors.push(`Bước «${s.title}»: thời gian của bước AI phải là ước lượng của danh mục.`)
  }
  const quoted = steps.filter((s) => typeof s?.src?.quote === 'string' && s.src.quote.trim() && (s.src.from != null || s.src.to != null))
  if (!quoted.length) return errors
  const sources = Array.isArray(row.body.sources) ? row.body.sources : []
  const lanes = Array.isArray(row.body.lanes) ? row.body.lanes : []
  const hashes = [...new Set(sources.map((x) => x?.sha256).filter((h) => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h)))]
  const rows = hashes.length ? await gw(token, `/data/workflow_sources?sha256=in.(${hashes.join(',')})&select=sha256,lines`) : []
  const docs = new Map(sources.map((x) => [x?.id, rows.find((r) => r.sha256 === x?.sha256)?.lines?.map((l) => ({ ...l, text: redact(l.text) }))]))
  for (const s of quoted) {
    const lines = docs.get(s.src.source)
    const found = lines && evidence(s.src.quote, lines)
    // The sentence must sit on the lines the step points at: a real quote with a forged line range is as wrong as a forged quote.
    const there = found?.span && s.src.from != null && s.src.to != null && found.span.from <= s.src.to && found.span.to >= s.src.from
    if (!there) { errors.push(`Bước «${s.title}»: câu gốc không có trong tài liệu nguồn ở dòng đã ghi`); continue }
    // A step the officer did not edit keeps the time the server read from its line; numbers forged in the body are refused.
    if (s.status === 'edited' || s.kind === 'ai') continue // an ai step's time is an estimate, not a line of the source
    const rowsText = lines.filter((l) => l.n >= s.src.from && l.n <= s.src.to).map((l) => l.text)
    const want = sourcedTime(lanes.find((l) => l?.id === s.lane)?.name, rowsText)
    const got = s.time ?? { text: null, hours: null, days: null }
    if (got.text !== want.text || got.hours !== want.hours || got.days !== want.days) errors.push(`Bước «${s.title}»: thời gian không khớp dòng gốc trong tài liệu`)
  }
  return errors
}

/** The checks that gate a submission and an approval, one list of Vietnamese messages; empty when the draft may go on. */
export const draftErrors = ({ gw, token, row, now, service }) => ({ 'quy-tac': ruleErrors, 'thu-tuc': serviceErrors, 'tri-thuc': knowledgeErrors, 'quy-trinh': workflowErrors })[row.kind]({ gw, token, row, now, service })

export async function submitDraft({ gw, token, row, user, now = new Date(), log, service }) {
  if (!['nhap', 'tra-ve'].includes(row.status)) throw new HttpError(409, 'Bản thảo chưa ở bước soạn')
  const errors = await draftErrors({ gw, token, row, now, service })
  if (errors.length) throw unprocessable(errors)
  if (row.status === 'tra-ve' && row.process_instance_id) {
    await moveAndCompleteDraft({ gw, token, row, from: 'tra-ve', patch: { status: 'cho-duyet' }, taskKey: 'sua', variables: {}, log })
    return { status: 'cho-duyet' }
  }
  await claimDraft(gw, token, row, row.status, { status: 'cho-duyet' })
  let started = null
  try {
    started = await startProcess({ gw, token, key: PROCESS_KEY, businessKey: row.id, variables: { kind: row.kind, ref: row.ref, draftedBy: user.username } })
    await gw(token, `/data/drafts?id=eq.${enc(row.id)}`, { method: 'PATCH', body: { process_instance_id: started.id } })
  } catch (err) {
    // An instance whose id could not be recorded would sit with an open task nobody can find.
    if (started) await deleteProcess({ gw, token, id: started.id }).catch((e) => log?.error({ err: e, detail: e.detail }, 'could not cancel the process of a draft'))
    await gw(token, `/data/drafts?id=eq.${enc(row.id)}`, { method: 'PATCH', body: { status: row.status } })
      .catch((e) => log?.error({ err: e, detail: e.detail }, 'could not put the draft back'))
    throw err
  }
  return { status: 'cho-duyet' }
}

export async function returnDraft({ gw, token, row, reason, part = null, log }) {
  const why = typeof reason === 'string' ? reason.trim() : ''
  if (why.length < 5 || why.length > 500) throw new HttpError(400, 'Lý do trả lại cần từ 5 đến 500 ký tự')
  if (part !== null && !RETURN_PARTS.includes(part)) throw new HttpError(400, 'Phần cần sửa không hợp lệ')
  if (row.status !== 'cho-duyet') throw new HttpError(409, 'Bản thảo chưa chờ duyệt')
  await moveAndCompleteDraft({ gw, token, row, from: 'cho-duyet', patch: { status: 'tra-ve', return_reason: why, return_part: part }, taskKey: 'duyet', variables: { decision: 'return' }, log })
  return { status: 'tra-ve' }
}

// What the ledger stores: the hash of the content that goes live, not of the draft envelope.
const ledgerHash = (row) => (row.kind === 'tri-thuc' ? approvedContent(row.body).content_hash : contentHash(row.body))

/**
 * Approves a draft: four eyes (409) before any write, the checks again (422), then one database call that applies the
 * change and writes the ledger row, then what only the BFF can do (publish a procedure, rebuild retrieval chunks), and last
 * the Flowable task. A second call on an approved draft only finishes a task a first call left open.
 */
export async function approveDraft({ gw, token, row, user, now = new Date(), sync, putFile, log, service, onRulesLive }) {
  if (isOwnDraft(row, user)) throw new HttpError(409, SAME_PERSON)
  const finishTask = async () => {
    const task = row.process_instance_id ? await findTask({ gw, token, processInstanceId: row.process_instance_id, taskKey: 'duyet' }) : null
    if (task) await completeTask({ gw, token, id: task.id, variables: { decision: 'approve' } })
  }
  if (row.status === 'da-duyet') {
    await finishTask()
    return { status: 'da-duyet', effectiveFrom: row.effective_from ?? null }
  }
  if (row.status !== 'cho-duyet') throw new HttpError(409, 'Bản thảo chưa chờ duyệt')
  // A submission whose process could not be recorded yet: approving now would leave its task open.
  if (!row.process_instance_id) throw new HttpError(409, 'Bản thảo chưa sẵn sàng để duyệt, thử lại sau ít giây')
  const errors = await draftErrors({ gw, token, row, now, service })
  if (errors.length) throw unprocessable(errors)

  const today = todayVN(now)
  const effectiveFrom = DATED.includes(row.kind) ? row.effective_from ?? today : null
  const afterPublish = putFile && ((published) => storeBlank({ service: published, putFile })
    .catch((err) => log?.warn({ err, code: published.identifier }, 'blank form not stored')))
  const goLive = () => publish(token, row.body, user.username, { gw, sync, afterPublish })
  // A version row references api.services, so a code the province has never had gets its row first, as a draft ('nhap', which citizens never read), the way the designer's first save does.
  if (row.kind === 'thu-tuc' && !(await gw(token, `/data/services?code=eq.${enc(row.ref)}&select=code`)).length) {
    await gw(token, '/data/services', { method: 'POST', body: [{ code: row.ref, name: row.body.name, jsonld: row.body, jurisdiction: row.body['x:jurisdiction'], status: 'nhap', updated_by: user.username, updated_at: new Date().toISOString() }] })
  }

  let result
  try {
    result = await gw(token, '/data/rpc/approve_draft', { method: 'POST', body: { p: {
      draft_id: row.id, approved_by: user.username, updated_at: row.updated_at, today, content_hash: ledgerHash(row),
      ...(row.kind === 'tri-thuc' ? { citations: approvedContent(row.body).citations } : {}),
    } } })
  } catch (err) {
    if (/P0403/.test(err.detail ?? '')) throw new HttpError(409, SAME_PERSON)
    if (/P0409/.test(err.detail ?? '')) throw new HttpError(409, 'Bản thảo hoặc mục tri thức đã thay đổi, hãy tải lại')
    throw err
  }

  let published = null
  if (row.kind === 'thu-tuc') {
    published = false
    if (effectiveFrom <= today) {
      // The approval is already recorded; the hourly promotion of due versions publishes it if this fails.
      published = await goLive().then(() => true, (err) => { log?.error({ err, detail: err.detail, code: row.ref }, 'approved procedure not published, the next promotion retries'); return false })
    }
  }
  // The new item reaches retrieval a moment later; the approval does not wait for the embedding model.
  if (row.kind === 'tri-thuc') (async () => sync({ gw, svc: token }))().catch((err) => log?.error({ err }, 'chunk sync after a knowledge revision failed'))
  // Files held as "Chưa đủ căn cứ" are checked against rules that are in force now; the approval does not wait for it.
  if (row.kind === 'quy-tac' && effectiveFrom <= today) Promise.resolve().then(() => onRulesLive?.(row.ref)).catch((err) => log?.error({ err, code: row.ref }, 're-check after approving rules failed'))
  await finishTask()
  return { status: 'da-duyet', ref: result.ref, ...(row.kind === 'thu-tuc' ? { effectiveFrom, published } : effectiveFrom ? { effectiveFrom } : {}) }
}
