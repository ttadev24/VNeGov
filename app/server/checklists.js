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
import { portalHref } from './blocks.js'
import { formFieldIds, layoutFor } from './toKhai.js'
import { DOC_TYPES, GENERIC } from './paperCatalog.js'

const enc = encodeURIComponent
// A generic paper's printed title stays in the citizen's tab: the sheet stores and names only its type.
const DOC_TYPE_NAMES = new Map([...DOC_TYPES, GENERIC].map((t) => [t.code, t.name]))
const SOURCE = /^(anh-\d{1,2}|tai-xuong)$/
const DOC_TYPE = /^[a-z0-9-]{1,40}$/
const MAX_CONFIRMED = 40
const ATTEMPTS = 3

// Only {docType, source} survives: a stored row must never carry a value read from a paper.
export function cleanConfirmed(confirmed) {
  if (!Array.isArray(confirmed) || confirmed.length > MAX_CONFIRMED) throw new HttpError(400, 'Danh sách giấy tờ đã có không hợp lệ')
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

async function compute({ gw, svc, serviceCode, wardCode, facts, confirmed, loaded, layoutOf = layoutFor, log }) {
  const { service, ruleSet } = loaded ?? await load({ gw, svc, serviceCode })
  const [area] = wardCode ? await gw(svc, `/data/areas?code=eq.${enc(wardCode)}&select=name`) : []
  // The link comes from the procedure's own record and is checked as a https dichvucong.gov.vn address; null when it has none.
  const checklist = evaluateChecklist({ service, ruleSet, facts, confirmed, ward: area?.name })
  // Field ids only, never a value: the page compares them with the values in its own tab to say "điền sẵn" or a blank form.
  const formFields = await formFieldsOf(service, layoutOf, log)
  // A paper the citizen confirmed but no row takes (no rule asked for it yet) stays visible instead of vanishing from the sheet.
  const extraPapers = (confirmed ?? []).filter((c) => !checklist.items.some((i) => i.docType === c.docType))
    .map((c) => ({ docType: c.docType, name: DOC_TYPE_NAMES.get(c.docType) ?? c.docType, source: c.source }))
  return { ...checklist, summary: checklistSummary(checklist), portalUrl: portalHref(service), formFields, extraPapers }
}

/** Two plain sentences for reading the sheet aloud: papers ready and missing (named), and where to file. Only the computed checklist feeds it. */
export function checklistSummary({ items, requiredDone, requiredTotal, place }) {
  const missing = items.filter((i) => i.required === 'yes' && i.status !== 'have').map((i) => i.name)
  const head = requiredTotal === 0 ? 'Thủ tục này không có giấy bắt buộc.'
    : missing.length === 0 ? `Đã đủ ${requiredTotal} giấy bắt buộc.`
    : `Đã có ${requiredDone} trên ${requiredTotal} giấy bắt buộc. Còn thiếu: ${missing.join(', ')}.`
  return place ? `${head} Nộp tại ${place}.` : head
}

// A duplicate key comes back from the platform as a 409, which gw reports in the error detail.
const isDuplicate = (err) => /-> 409 /.test(err?.detail ?? '')

export async function createChecklist({ gw, svc, serviceCode, wardCode, facts, confirmed, layoutOf, log }) {
  const cleanedConfirmed = cleanConfirmed(confirmed ?? [])
  const loaded = await load({ gw, svc, serviceCode })
  const cleanedFacts = cleanFacts(facts, loaded.ruleSet)
  const checklist = await compute({ gw, svc, serviceCode, wardCode, facts: cleanedFacts, confirmed: cleanedConfirmed, loaded, layoutOf, log })
  const row = { service_code: serviceCode, ward_code: wardCode ?? null, facts: cleanedFacts, confirmed: cleanedConfirmed }
  for (let attempt = 1; ; attempt++) {
    const code = newCode('PCB', [4, 2])
    try {
      await gw(svc, '/data/checklists', { method: 'POST', body: { code, ...row } })
      return { code, checklist }
    } catch (err) {
      if (!isDuplicate(err) || attempt === ATTEMPTS) throw err
    }
  }
}

// Recomputed from the procedure and rules in force now, so a stored sheet never shows an out-of-date list.
export async function loadChecklist({ gw, svc, code, layoutOf, log }) {
  const [row] = await gw(svc, `/data/checklists?code=eq.${enc(code)}&select=service_code,ward_code,facts,confirmed`)
  if (!row) return null
  try {
    const checklist = await compute({ gw, svc, serviceCode: row.service_code, wardCode: row.ward_code, facts: row.facts, confirmed: row.confirmed, layoutOf, log })
    return { code, checklist }
  } catch (err) {
    // The procedure was withdrawn since the sheet was saved: the sheet is gone for the citizen too.
    if (err instanceof HttpError && err.status === 404) return null
    throw err
  }
}

export async function purgeChecklists({ gw, svc, ttlDays, now = () => new Date() }) {
  const cutoff = new Date(now().getTime() - ttlDays * 86_400_000).toISOString()
  await gw(svc, `/data/checklists?created_at=lt.${enc(cutoff)}`, { method: 'DELETE' })
}
