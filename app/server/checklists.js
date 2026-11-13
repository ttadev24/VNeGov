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

const enc = encodeURIComponent
const SOURCE = /^(anh-\d{1,2}|tai-xuong)$/
const FACT_ID = /^[a-z0-9-]{1,40}$/
const MAX_CONFIRMED = 40
const ATTEMPTS = 3

// Only {docType, source} survives: a stored row must never carry a value read from a paper.
export function cleanConfirmed(confirmed) {
  if (!Array.isArray(confirmed) || confirmed.length > MAX_CONFIRMED) throw new HttpError(400, 'Danh sách giấy tờ đã có không hợp lệ')
  return confirmed.filter((c) => {
    const keys = c && typeof c === 'object' ? Object.keys(c) : []
    return keys.length === 2 && keys.includes('docType') && keys.includes('source') && typeof c.docType === 'string' && FACT_ID.test(c.docType) && typeof c.source === 'string' && SOURCE.test(c.source)
  })
}

// Answers are fixed choices (short ids or true/false), so free text cannot be stored through them.
export function cleanFacts(facts) {
  if (!facts || typeof facts !== 'object' || Array.isArray(facts) || Object.keys(facts).length > 40) throw new HttpError(400, 'Câu trả lời không hợp lệ')
  for (const [id, value] of Object.entries(facts)) {
    const ok = FACT_ID.test(id) && (typeof value === 'boolean' || (typeof value === 'string' && FACT_ID.test(value)))
    if (!ok) throw new HttpError(400, 'Câu trả lời không hợp lệ')
  }
  return facts
}

async function compute({ gw, svc, serviceCode, wardCode, facts, confirmed }) {
  const [service] = await gw(svc, `/data/services?code=eq.${enc(serviceCode)}&status=eq.xuat-ban&select=jsonld`)
  if (!service) throw new HttpError(404, 'Không tìm thấy thủ tục')
  const [rules] = await gw(svc, `/data/service_rules?service_code=eq.${enc(serviceCode)}&select=body`)
  const [area] = wardCode ? await gw(svc, `/data/areas?code=eq.${enc(wardCode)}&select=name`) : []
  return evaluateChecklist({ service: service.jsonld, ruleSet: rules?.body, facts, confirmed, ward: area?.name })
}

// A duplicate key comes back from the platform as a 409, which gw reports in the error detail.
const isDuplicate = (err) => /-> 409 /.test(err?.detail ?? '')

export async function createChecklist({ gw, svc, serviceCode, wardCode, facts, confirmed }) {
  const cleanedFacts = cleanFacts(facts)
  const cleanedConfirmed = cleanConfirmed(confirmed ?? [])
  const checklist = await compute({ gw, svc, serviceCode, wardCode, facts: cleanedFacts, confirmed: cleanedConfirmed })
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
export async function loadChecklist({ gw, svc, code }) {
  const [row] = await gw(svc, `/data/checklists?code=eq.${enc(code)}&select=service_code,ward_code,facts,confirmed`)
  if (!row) return null
  try {
    const checklist = await compute({ gw, svc, serviceCode: row.service_code, wardCode: row.ward_code, facts: row.facts, confirmed: row.confirmed })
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
