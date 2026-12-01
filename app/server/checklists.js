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
import { newCode, normalizeCode } from './codes.js'
import { evaluateChecklist } from './rules.js'
import { withPaths } from './basisSources.js'
import { issueText, mergeIssues, nextStep, sheetIssues } from './sheetState.js'
import { portalHref } from './blocks.js'
import { formFieldIds, layoutFor } from './toKhai.js'
import { DOC_TYPES, GENERIC } from './paperCatalog.js'
import { cleanForm, cleanOthers, cleanUnknownPapers, precheckFields, precheckReady, precheckResult, questionsOf, ruleFacts } from './precheck.js'
import { mailOn, validAddress } from './mail.js'

const enc = encodeURIComponent
// A generic paper's printed title stays in the citizen's tab: the sheet stores and names only its type.
const DOC_TYPE_NAMES = new Map([...DOC_TYPES, GENERIC].map((t) => [t.code, t.name]))
const SOURCE = /^(anh-\d{1,2}|tai-xuong)$/
const DOC_TYPE = /^[a-z0-9-]{1,40}$/
const MAX_CONFIRMED = 40
const BAD_CONFIRMED = 'Danh sách giấy tờ đã có không hợp lệ'
const NOT_ON_SHEET = 'Giấy tờ không thuộc phiếu này'
export const BAD_ADDRESS = 'Địa chỉ email không hợp lệ.'
const ATTEMPTS = 3
const DAY = 86_400_000
const SHEET_COLUMNS = 'code,service_code,ward_code,facts,confirmed,ticked,issues,form,others,unknown_papers,outcome,checked_at,rechecked_at,question_code,notify_email,updated_at,created_at'

/** How many days a sheet lives after its last update: CHECKLIST_TTL_DAYS, or 30 when it is not a positive number. Read per call so a deployment can change it. */
export function checklistTtlDays() {
  const days = Number(process.env.CHECKLIST_TTL_DAYS)
  return Number.isFinite(days) && days > 0 ? days : 30
}

// A row written before the update columns existed has no updated_at; its creation time stands in, and null when neither is known.
const expiryOf = (row, ttlDays) => {
  const last = row.updated_at ?? row.created_at
  return last ? new Date(new Date(last).getTime() + ttlDays * DAY).toISOString() : null
}

// Only {docType, source} survives: a stored row must never carry a value read from a paper.
export function cleanConfirmed(confirmed) {
  if (!Array.isArray(confirmed) || confirmed.length > MAX_CONFIRMED) throw new HttpError(400, BAD_CONFIRMED)
  return confirmed.filter((c) => {
    const keys = c && typeof c === 'object' ? Object.keys(c) : []
    return keys.length === 2 && keys.includes('docType') && keys.includes('source') && typeof c.docType === 'string' && DOC_TYPE.test(c.docType) && typeof c.source === 'string' && SOURCE.test(c.source)
  })
}

// Answers are kept only if the procedure's rule set declares the fact and the value is one of its options, so an
// ID number or a name sent as an "answer" is dropped, never stored.
export function cleanFacts(facts, ruleSet) {
  if (!facts || typeof facts !== 'object' || Array.isArray(facts)) throw new HttpError(400, 'Câu trả lời không hợp lệ')
  const kept = {}
  for (const fact of ruleSet?.facts ?? []) {
    if (!Object.hasOwn(facts, fact.id)) continue
    if ((fact.options ?? []).some((o) => o.value === facts[fact.id])) kept[fact.id] = facts[fact.id]
  }
  return kept
}

export async function loadProcedure({ gw, svc, serviceCode }) {
  const [service] = await gw(svc, `/data/services?code=eq.${enc(serviceCode)}&status=eq.xuat-ban&select=jsonld`)
  if (!service) throw new HttpError(404, 'Không tìm thấy thủ tục')
  const [rules] = await gw(svc, `/data/service_rules?service_code=eq.${enc(serviceCode)}&select=body`)
  return { service: service.jsonld, ruleSet: rules?.body }
}

// The form is secondary to the sheet: a layout file that cannot be read gives a blank form, not a failed sheet.
async function formFieldsOf(service, layoutOf, log) {
  try {
    return formFieldIds(await layoutOf(service))
  } catch (err) {
    log?.warn({ err, code: service.identifier }, 'declaration form layout not read; the sheet offers the blank form')
    return []
  }
}

/** The name of the ward a file is for, or undefined when it names none or the area is unknown. */
export async function wardNameOf({ gw, svc, wardCode }) {
  const [area] = wardCode ? await gw(svc, `/data/areas?code=eq.${enc(wardCode)}&select=name`) : []
  return area?.name
}

// What a sheet needs from the platform, read once so an update can build the sheet twice without asking again.
async function gather({ gw, svc, serviceCode, wardCode, loaded, layoutOf = layoutFor, log }) {
  const { service, ruleSet } = loaded ?? await loadProcedure({ gw, svc, serviceCode })
  const ward = await wardNameOf({ gw, svc, wardCode })
  // Field ids only, never a value: the page compares them with the values in its own tab to say "điền sẵn" or a blank form.
  const formFields = await formFieldsOf(service, layoutOf, log)
  return { service, ruleSet, ward, formFields }
}

// issues are the stored warnings: kind, field and papers, never a value. The sheet shows their sentences only.
function sheetOf({ gathered: { service, ruleSet, ward, formFields }, facts, confirmed, ticked, issues, catalog }) {
  // The link comes from the procedure's own record and is checked as a https dichvucong.gov.vn address; null when it has none.
  const checklist = evaluateChecklist({ service, ruleSet, facts, confirmed, ticked, ward, typeNames: DOC_TYPE_NAMES })
  const portalUrl = portalHref(service)
  const next = nextStep({ items: checklist.items, issues, portalUrl, place: checklist.place, catalog })
  // A paper the citizen confirmed but no row takes (no rule asked for it yet) stays visible instead of vanishing from the sheet.
  const extraPapers = confirmed.filter((c) => !checklist.items.some((i) => i.docType === c.docType))
    .map((c) => ({ docType: c.docType, name: DOC_TYPE_NAMES.get(c.docType) ?? c.docType, source: c.source }))
  return {
    ...checklist,
    issues: issues.map((i) => ({ text: issueText(i, catalog), seen: i.seen === true, papers: i.papers })),
    next,
    summary: checklistSummary({ ...checklist, next }),
    portalUrl,
    formFields,
    extraPapers,
  }
}

/** Sentences for reading the sheet aloud: papers ready and missing (named), the next step, and where to file unless the step already says. Only the computed checklist feeds it. */
export function checklistSummary({ items, requiredDone, requiredTotal, place, next }) {
  const missing = items.filter((i) => i.required === 'yes' && i.status !== 'have').map((i) => i.title)
  const head = requiredTotal === 0 ? 'Thủ tục này không có giấy bắt buộc.'
    : missing.length === 0 ? `Đã đủ ${requiredTotal} giấy bắt buộc.`
    : `Đã có ${requiredDone} trên ${requiredTotal} giấy bắt buộc. Còn thiếu: ${missing.join(', ')}.`
  // The submit step ends with its own full stop.
  const step = ` Việc tiếp theo: ${next.text.replace(/\.$/, '')}.`
  return next.step !== 'submit' && place ? `${head}${step} Nộp tại ${place}.` : `${head}${step}`
}

// An other case counts only for a question the rules use: one for any other question would leave the file without grounds,
// with nothing on the page to clear.
const cleanCases = (others, ruleSet) => cleanOthers(others, { facts: questionsOf(ruleSet) })

function storedCell(form, field) {
  try {
    return cleanForm(form, [field])
  } catch (err) {
    if (err instanceof HttpError) return {}
    throw err
  }
}

// A row read against the procedure and rules in force now: an answer, a case or a cell they no longer take is left out.
// A row written before the pre-check has none of its columns.
function filedOf(row, service, ruleSet) {
  const used = new Set(questionsOf(ruleSet).map((q) => q.id))
  return {
    facts: cleanFacts(row.facts ?? {}, ruleSet),
    others: Object.fromEntries(Object.entries(row.others ?? {}).filter(([id]) => used.has(id))),
    form: Object.assign({}, ...precheckFields(service).map((field) => storedCell(row.form ?? {}, field))),
    unknownPapers: row.unknown_papers ?? [],
  }
}

// The one way a row, stored or not, becomes a sheet and its pre-check (null for a procedure that cannot be pre-checked),
// so checking, saving, opening and checking again never differ.
function evaluate({ gathered, row, catalog }) {
  const { service, ruleSet } = gathered
  const sheet = (facts, issues) => sheetOf({ gathered, facts, confirmed: row.confirmed ?? [], ticked: row.ticked ?? [], issues, catalog })
  const stored = row.issues ?? []
  // An expiry warning belongs to the pre-check: the plain list drops one left from when the procedure had its declaration.
  if (!precheckReady(service, ruleSet)) return { checklist: sheet(row.facts ?? {}, stored.filter((i) => i.kind !== 'expired')), precheck: null }
  const { facts, others, form, unknownPapers } = filedOf(row, service, ruleSet)
  const checklist = sheet(ruleFacts(facts, others), stored)
  const fields = precheckFields(service)
  // "Seen" only moves the next step on: an expired paper stays something left to do.
  const issues = checklist.issues.map((issue, i) => ({ ...issue, seen: issue.seen && stored[i].kind !== 'expired' }))
  const precheck = {
    ready: true,
    name: service.name,
    fields,
    questions: questionsOf(ruleSet, facts, others),
    form,
    others,
    unknownPapers,
    result: precheckResult({ checklist: { ...checklist, issues }, fields, form, others, unknownPapers, ruleSet }),
    questionCode: row.question_code ?? null,
    checkedAt: row.checked_at ?? null,
    recheckedAt: row.rechecked_at ?? null,
  }
  return { checklist, precheck }
}

/**
 * The sheet and pre-check of a row already read, with its procedure already loaded as { service, ruleSet }. Nothing is
 * read from the platform or written, so the place names a ward only when its name is given as ward.
 */
export async function evaluateRow({ row, loaded, ward, catalog = [], layoutOf = layoutFor, log }) {
  return evaluate({ gathered: { ...loaded, ward, formFields: await formFieldsOf(loaded.service, layoutOf, log) }, row, catalog })
}

// The pre-check values a request sends, cleaned. A key not sent is left out, so an update keeps what is stored; a procedure
// that cannot be pre-checked takes none of them.
function filedColumns({ others, form, unknownPapers }, { service, ruleSet }) {
  if (!precheckReady(service, ruleSet)) return {}
  return {
    ...(others !== undefined && { others: cleanCases(others, ruleSet) }),
    ...(form !== undefined && { form: cleanForm(form, precheckFields(service)) }),
    ...(unknownPapers !== undefined && { unknown_papers: cleanUnknownPapers(unknownPapers) }),
  }
}

const expiryCheck = ({ service, ruleSet }, now) => (precheckReady(service, ruleSet) ? { expiredAt: now() } : {})

// The address is checked even when mail is off, but kept only by a server that can write to it.
function addressColumn(email, env) {
  if (email === undefined) return {}
  if (!validAddress(email)) throw new HttpError(400, BAD_ADDRESS)
  return mailOn(env) ? { notify_email: email } : {}
}

// A saved pre-check keeps what it was found to be, and when.
function stamp(precheck, now) {
  if (!precheck) return { columns: {}, precheck }
  const at = now().toISOString()
  return { columns: { outcome: precheck.result.outcome, checked_at: at }, precheck: { ...precheck, checkedAt: at } }
}

const keysOnSheet = (checklist) => new Set(checklist.items.map((i) => i.key))

// The warnings a saved file of this procedure holds. A code that is malformed, unknown or of another procedure gives none
// and no error, so a check says nothing about such a file.
async function storedWarnings({ gw, svc, code, serviceCode }) {
  const saved = normalizeCode(code)
  if (!saved?.startsWith('PCB-')) return []
  const row = await checklistRow({ gw, svc, code: saved })
  return row?.service_code === serviceCode ? row.issues ?? [] : []
}

// The row a new file would be, with its sheet and pre-check. The values in papers only feed the checks here: the row keeps
// the warnings, which name a kind, a field and the papers.
async function draftRow({ gw, svc, serviceCode, code, wardCode, facts, confirmed, papers, ticked, others, form, unknownPapers, catalog, now, layoutOf, log }) {
  const cleanedConfirmed = cleanConfirmed(confirmed ?? [])
  const loaded = await loadProcedure({ gw, svc, serviceCode })
  const row = {
    service_code: serviceCode,
    ward_code: wardCode ?? null,
    facts: cleanFacts(facts, loaded.ruleSet),
    confirmed: cleanedConfirmed,
    ticked: [...new Set(ticked)],
    issues: mergeIssues(await storedWarnings({ gw, svc, code, serviceCode }), sheetIssues(papers, catalog, expiryCheck(loaded, now)), papers.map((p) => p.docType)),
    ...filedColumns({ others, form, unknownPapers }, loaded),
  }
  const gathered = await gather({ gw, svc, serviceCode, wardCode, loaded, layoutOf, log })
  const evaluated = evaluate({ gathered, row, catalog })
  // Answering a question differently takes papers off the list, so a tick sent for one is dropped rather than refused.
  const keys = keysOnSheet(evaluated.checklist)
  row.ticked = row.ticked.filter((key) => keys.has(key))
  return { row, loaded, ...evaluated }
}

/**
 * The sheet and pre-check of a file as sent, written nowhere. code names the saved file it was reopened from: the warnings
 * stored there are kept as an update would keep them. 404 when there is no such published procedure.
 */
export async function checkPrecheck({ gw, svc, serviceCode, code, wardCode, facts = {}, others = {}, confirmed = [], papers = [], ticked = [], form = {}, unknownPapers = [], catalog = [], now = () => new Date(), layoutOf, log }) {
  const { loaded, checklist, precheck } = await draftRow({ gw, svc, serviceCode, code, wardCode, facts, confirmed, papers, ticked, others, form, unknownPapers, catalog, now, layoutOf, log })
  return { checklist, precheck: await withPaths({ gw, svc, loaded, checklist, precheck, now: now(), log }) }
}

// A duplicate key comes back from the platform as a 409, which gw reports in the error detail.
const isDuplicate = (err) => /-> 409 /.test(err?.detail ?? '')

/** Stores a new file under a new code. Of what a paper says, only what the citizen confirmed into form is stored. */
export async function createChecklist({ gw, svc, serviceCode, wardCode, facts, confirmed, papers = [], ticked = [], others, form, unknownPapers, email, env = process.env, catalog = [], ttlDays = checklistTtlDays(), now = () => new Date(), layoutOf, log }) {
  const address = addressColumn(email, env)
  const draft = await draftRow({ gw, svc, serviceCode, wardCode, facts, confirmed, papers, ticked, others, form, unknownPapers, catalog, now, layoutOf, log })
  const { columns, precheck } = stamp(draft.precheck, now)
  const row = { ...draft.row, ...columns, ...address }
  // Shown on the page only: a path is worked out at each reading and never stored.
  const explained = await withPaths({ gw, svc, loaded: draft.loaded, checklist: draft.checklist, precheck, now: now(), log })
  for (let attempt = 1; ; attempt++) {
    const code = newCode('PCB', [4, 2])
    try {
      await gw(svc, '/data/checklists', { method: 'POST', body: { code, ...row } })
      return { code, checklist: draft.checklist, precheck: explained, expiresAt: expiryOf({ updated_at: now() }, ttlDays) }
    } catch (err) {
      if (!isDuplicate(err) || attempt === ATTEMPTS) throw err
    }
  }
}

// The procedure was withdrawn since the sheet was saved: the sheet is gone for the citizen too.
async function loadOrNull(args) {
  try {
    return await loadProcedure(args)
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) return null
    throw err
  }
}

/** A stored row as it is, every column, or undefined. It holds the address, so it never goes to a page or a log as it is. */
export const checklistRow = async ({ gw, svc, code }) => (await gw(svc, `/data/checklists?code=eq.${enc(code)}&select=${SHEET_COLUMNS}`))[0]

// Recomputed from the procedure and rules in force now, so a stored sheet never shows an out-of-date list.
export async function loadChecklist({ gw, svc, code, catalog = [], ttlDays = checklistTtlDays(), now = () => new Date(), withBasis = true, layoutOf, log }) {
  const row = await checklistRow({ gw, svc, code })
  if (!row) return null
  const loaded = await loadOrNull({ gw, svc, serviceCode: row.service_code })
  if (!loaded) return null
  const gathered = await gather({ gw, svc, serviceCode: row.service_code, wardCode: row.ward_code, loaded, layoutOf, log })
  const { checklist, precheck } = evaluate({ gathered, row, catalog })
  // Only a page shows the basis paths: a caller that prints or mails the sheet does without reading them.
  const explained = withBasis ? await withPaths({ gw, svc, loaded, checklist, precheck, now: now(), log }) : precheck
  return { code, checklist, precheck: explained, expiresAt: expiryOf(row, ttlDays) }
}

// A paper of a catalogue type is one per type (the new photo replaces the old); generic papers are one per photo, since each is its own paper.
const paperKey = (c) => (c.docType === GENERIC.code ? `${c.docType}|${c.source}` : c.docType)

/**
 * Updates a stored sheet in place, so one sheet keeps one code. Answers, confirmed papers and warnings merge into what is
 * stored: answers by id, confirmed papers by type, generic ones by photo (the one sent wins). ticked, others, form and
 * unknownPapers replace what is stored when sent; tick and untick then add and remove ticks by key. papers (readings with
 * values) are used in memory to work out warnings and are never written. Returns null when the code does not exist.
 */
export async function updateChecklist({ gw, svc, code, wardCode, facts = {}, confirmed = [], papers = [], ticked, tick = [], untick = [], seen = false, others, form, unknownPapers, email, env = process.env, catalog = [], ttlDays = checklistTtlDays(), now = () => new Date(), layoutOf, log }) {
  const sent = cleanConfirmed(confirmed)
  const address = addressColumn(email, env)
  const row = await checklistRow({ gw, svc, code })
  if (!row) return null
  const loaded = await loadOrNull({ gw, svc, serviceCode: row.service_code })
  if (!loaded) return null
  const mergedFacts = { ...(row.facts ?? {}), ...cleanFacts(facts, loaded.ruleSet) }
  const mergedConfirmed = [...new Map([...(row.confirmed ?? []), ...sent].map((c) => [paperKey(c), c])).values()]
  // The cap holds for the stored list, not only for one request, or repeated updates would grow the row without end.
  if (mergedConfirmed.length > MAX_CONFIRMED) throw new HttpError(400, BAD_CONFIRMED)
  const filed = filedColumns({ others, form, unknownPapers }, loaded)
  const ward = wardCode ?? row.ward_code
  const gathered = await gather({ gw, svc, serviceCode: row.service_code, wardCode: ward, loaded, layoutOf, log })
  const computed = mergeIssues(row.issues ?? [], sheetIssues(papers, catalog, expiryCheck(loaded, now)), papers.map((p) => p.docType))
  const issues = seen ? computed.map((i) => ({ ...i, seen: true })) : computed
  const changed = { ward_code: ward ?? null, facts: mergedFacts, confirmed: mergedConfirmed, issues, ...filed }

  const { checklist: unticked } = evaluate({ gathered, row: { ...row, ...changed, ticked: [] }, catalog })
  const keys = keysOnSheet(unticked)
  if ([...tick, ...untick].some((key) => !keys.has(key))) throw new HttpError(400, NOT_ON_SHEET)
  // A stored tick for a paper the sheet no longer has is dropped here, on the first write after it stopped belonging.
  // So is one sent in ticked.
  changed.ticked = [...new Set([...(ticked ?? row.ticked ?? []), ...tick])].filter((key) => keys.has(key) && !untick.includes(key))

  const evaluated = evaluate({ gathered, row: { ...row, ...changed }, catalog })
  const { columns, precheck } = stamp(evaluated.precheck, now)
  const updatedAt = now()
  await gw(svc, `/data/checklists?code=eq.${enc(code)}`, { method: 'PATCH', body: { ...changed, ...columns, ...address, updated_at: updatedAt.toISOString() } })
  const explained = await withPaths({ gw, svc, loaded, checklist: evaluated.checklist, precheck, now: updatedAt, log })
  return { code, checklist: evaluated.checklist, precheck: explained, expiresAt: expiryOf({ updated_at: updatedAt }, ttlDays) }
}

export async function purgeChecklists({ gw, svc, ttlDays, now = () => new Date() }) {
  const cutoff = new Date(now().getTime() - ttlDays * DAY).toISOString()
  await gw(svc, `/data/checklists?updated_at=lt.${enc(cutoff)}`, { method: 'DELETE' })
}
