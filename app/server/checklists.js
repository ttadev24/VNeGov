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
import { HttpError } from './forms.js'
import { newCode } from './codes.js'
import { evaluateChecklist } from './rules.js'
import { issueText, mergeIssues, nextStep, sheetIssues } from './sheetState.js'
import { portalHref } from './blocks.js'
import { formFieldIds, layoutFor } from './toKhai.js'
import { DOC_TYPES, GENERIC } from './paperCatalog.js'

const enc = encodeURIComponent
// A generic paper's printed title stays in the citizen's tab: the sheet stores and names only its type.
const DOC_TYPE_NAMES = new Map([...DOC_TYPES, GENERIC].map((t) => [t.code, t.name]))
const SOURCE = /^(anh-\d{1,2}|tai-xuong)$/
const DOC_TYPE = /^[a-z0-9-]{1,40}$/
const MAX_CONFIRMED = 40
const BAD_CONFIRMED = 'Danh sách giấy tờ đã có không hợp lệ'
const ATTEMPTS = 3
const DAY = 86_400_000
const SHEET_COLUMNS = 'service_code,ward_code,facts,confirmed,ticked,issues,updated_at,created_at'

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

async function load({ gw, svc, serviceCode }) {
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

// What a sheet needs from the platform, read once so an update can build the sheet twice without asking again.
async function gather({ gw, svc, serviceCode, wardCode, loaded, layoutOf = layoutFor, log }) {
  const { service, ruleSet } = loaded ?? await load({ gw, svc, serviceCode })
  const [area] = wardCode ? await gw(svc, `/data/areas?code=eq.${enc(wardCode)}&select=name`) : []
  // Field ids only, never a value: the page compares them with the values in its own tab to say "điền sẵn" or a blank form.
  const formFields = await formFieldsOf(service, layoutOf, log)
  return { service, ruleSet, ward: area?.name, formFields }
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
    issues: issues.map((i) => ({ text: issueText(i, catalog), seen: i.seen === true })),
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

// A duplicate key comes back from the platform as a 409, which gw reports in the error detail.
const isDuplicate = (err) => /-> 409 /.test(err?.detail ?? '')

/** The values in papers only feed the checks of this call; the row keeps the warnings, which name a kind, a field and the papers. */
export async function createChecklist({ gw, svc, serviceCode, wardCode, facts, confirmed, papers = [], catalog = [], ttlDays = checklistTtlDays(), now = () => new Date(), layoutOf, log }) {
  const cleanedConfirmed = cleanConfirmed(confirmed ?? [])
  const loaded = await load({ gw, svc, serviceCode })
  const cleanedFacts = cleanFacts(facts, loaded.ruleSet)
  const gathered = await gather({ gw, svc, serviceCode, wardCode, loaded, layoutOf, log })
  const issues = mergeIssues([], sheetIssues(papers, catalog), papers.map((p) => p.docType))
  const checklist = sheetOf({ gathered, facts: cleanedFacts, confirmed: cleanedConfirmed, ticked: [], issues, catalog })
  const row = { service_code: serviceCode, ward_code: wardCode ?? null, facts: cleanedFacts, confirmed: cleanedConfirmed, ticked: [], issues }
  for (let attempt = 1; ; attempt++) {
    const code = newCode('PCB', [4, 2])
    try {
      await gw(svc, '/data/checklists', { method: 'POST', body: { code, ...row } })
      return { code, checklist, expiresAt: expiryOf({ updated_at: now() }, ttlDays) }
    } catch (err) {
      if (!isDuplicate(err) || attempt === ATTEMPTS) throw err
    }
  }
}

// The procedure was withdrawn since the sheet was saved: the sheet is gone for the citizen too.
async function loadOrNull(args) {
  try {
    return await load(args)
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) return null
    throw err
  }
}

const readRow = async ({ gw, svc, code }) => (await gw(svc, `/data/checklists?code=eq.${enc(code)}&select=${SHEET_COLUMNS}`))[0]

// Recomputed from the procedure and rules in force now, so a stored sheet never shows an out-of-date list.
export async function loadChecklist({ gw, svc, code, catalog = [], ttlDays = checklistTtlDays(), layoutOf, log }) {
  const row = await readRow({ gw, svc, code })
  if (!row) return null
  const loaded = await loadOrNull({ gw, svc, serviceCode: row.service_code })
  if (!loaded) return null
  const gathered = await gather({ gw, svc, serviceCode: row.service_code, wardCode: row.ward_code, loaded, layoutOf, log })
  const checklist = sheetOf({ gathered, facts: row.facts ?? {}, confirmed: row.confirmed ?? [], ticked: row.ticked ?? [], issues: row.issues ?? [], catalog })
  return { code, checklist, expiresAt: expiryOf(row, ttlDays) }
}

// A paper of a catalogue type is one per type (the new photo replaces the old); generic papers are one per photo, since each is its own paper.
const paperKey = (c) => (c.docType === GENERIC.code ? `${c.docType}|${c.source}` : c.docType)

/**
 * Updates a stored sheet in place, so one sheet keeps one code. What is sent merges into what is stored: answers by id,
 * confirmed papers by type, generic ones by photo (the one sent wins), ticks by key. papers (readings with values) are used in memory to work
 * out warnings and are never written. Returns null when the code does not exist.
 */
export async function updateChecklist({ gw, svc, code, wardCode, facts = {}, confirmed = [], papers = [], tick = [], untick = [], seen = false, catalog = [], ttlDays = checklistTtlDays(), now = () => new Date(), layoutOf, log }) {
  const sent = cleanConfirmed(confirmed)
  const row = await readRow({ gw, svc, code })
  if (!row) return null
  const loaded = await loadOrNull({ gw, svc, serviceCode: row.service_code })
  if (!loaded) return null
  const mergedFacts = { ...(row.facts ?? {}), ...cleanFacts(facts, loaded.ruleSet) }
  const mergedConfirmed = [...new Map([...(row.confirmed ?? []), ...sent].map((c) => [paperKey(c), c])).values()]
  // The cap holds for the stored list, not only for one request, or repeated updates would grow the row without end.
  if (mergedConfirmed.length > MAX_CONFIRMED) throw new HttpError(400, BAD_CONFIRMED)
  const ward = wardCode ?? row.ward_code
  const gathered = await gather({ gw, svc, serviceCode: row.service_code, wardCode: ward, loaded, layoutOf, log })
  const computed = mergeIssues(row.issues ?? [], sheetIssues(papers, catalog), papers.map((p) => p.docType))
  const issues = seen ? computed.map((i) => ({ ...i, seen: true })) : computed

  const keys = new Set(sheetOf({ gathered, facts: mergedFacts, confirmed: mergedConfirmed, ticked: [], issues, catalog }).items.map((i) => i.key))
  if ([...tick, ...untick].some((key) => !keys.has(key))) throw new HttpError(400, 'Giấy tờ không thuộc phiếu này')
  // A stored tick for a paper the sheet no longer has is dropped here, on the first write after it stopped belonging.
  const ticked = [...new Set([...(row.ticked ?? []), ...tick])].filter((key) => keys.has(key) && !untick.includes(key))

  const updatedAt = now()
  await gw(svc, `/data/checklists?code=eq.${enc(code)}`, { method: 'PATCH', body: { ward_code: ward ?? null, facts: mergedFacts, confirmed: mergedConfirmed, ticked, issues, updated_at: updatedAt.toISOString() } })
  const checklist = sheetOf({ gathered, facts: mergedFacts, confirmed: mergedConfirmed, ticked, issues, catalog })
  return { code, checklist, expiresAt: expiryOf({ updated_at: updatedAt }, ttlDays) }
}

export async function purgeChecklists({ gw, svc, ttlDays, now = () => new Date() }) {
  const cutoff = new Date(now().getTime() - ttlDays * DAY).toISOString()
  await gw(svc, `/data/checklists?updated_at=lt.${enc(cutoff)}`, { method: 'DELETE' })
}
