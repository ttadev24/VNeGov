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

import { norm } from './paperReader.js'
import { findAreas } from './areas.js'
import { FORM_PREFIX, GENERIC } from './paperCatalog.js'

const MAX_VALUE = 200
const MAX_FIELDS = 20
// The caps paperVision.js puts on a generic paper's title and labels.
const MAX_NAME = 120
const MAX_LABEL = 80
const SOURCE = /^[\w-]{1,20}$/
const FIELD_ID = /^[\w.-]{1,64}$/
const MAX_CANDIDATES = 5
const RECHECK = ' (cần kiểm lại ảnh)'

const lower = (s) => norm(s).toLowerCase()
const stripMarks = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')
const empty = (value) => value === undefined || value === null || norm(value) === ''

// Administrative papers often print a date in words after the place it was signed: "Thái Bình, ngày 20 tháng 09 năm 2019".
// "ngày" may be left out when the label already says it ("Ngày cấp: 15 tháng 06 năm 2008"). Matched on the text without
// marks, so "ngay 20 thang 9 nam 2019" counts too; the date must end the value.
const WORDS_DATE = /(?:^|[\s,])(?:ngay\s+)?(\d{1,2})\s+thang\s+(\d{1,2})\s+nam\s+(\d{4})$/

// One reading of a date for both the format check and the cross-check: 1-2 digit day and month, "/", "-" or "." between,
// or the words form above. Returns dd/mm/yyyy for a date that exists (30/02/2020 has the right shape and is still wrong),
// otherwise null.
export function parseDate(value) {
  const text = norm(value)
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text) ?? WORDS_DATE.exec(stripMarks(text.toLowerCase()))
  if (!m) return null
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(Date.UTC(y, mo - 1, d))
  const real = date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d
  return real ? `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}` : null
}

const idDigits = (value) => norm(value).replace(/\s+/g, '')

/**
 * Format and missing-field warnings for one reading, from rules the server owns. catalog is paperCatalog()'s result.
 * Issue = { kind: 'format' | 'missing', source, docType, fieldId, label, text }
 */
export function fieldIssues(reading, catalog) {
  const type = catalog.find((t) => t.code === reading.docType)
  if (!type) return []
  const labels = new Map(type.fields.map((f) => [f.id, f]))
  const issues = []
  const issue = (kind, field, text) => issues.push({ kind, source: reading.source, docType: reading.docType, fieldId: field.id, label: field.label, text })
  for (const f of reading.fields ?? []) {
    if (empty(f.value)) continue
    const def = labels.get(f.id) ?? { id: f.id, label: f.id }
    // Dates are typed in doc-types.json and in a form's x:fields; an expiry stays text, since a card may read "Không thời hạn".
    if (def.type === 'date' && !parseDate(f.value)) {
      issue('format', def, `${def.label}: "${norm(f.value)}" không phải ngày có thật theo dạng dd/mm/yyyy hay "ngày … tháng … năm …".`)
    }
    if (f.id === 'id_number' && !/^\d{12}$/.test(idDigits(f.value))) {
      issue('format', def, `${def.label}: "${norm(f.value)}" chưa đủ 12 chữ số.`)
    }
  }
  if (type.form) {
    const filled = new Set((reading.fields ?? []).filter((f) => !empty(f.value)).map((f) => f.id))
    for (const def of type.fields) {
      if (def.required && !filled.has(def.id)) issue('missing', def, `Tờ khai chưa điền ô bắt buộc "${def.label}".`)
    }
  }
  return issues
}

function distance(a, b) {
  const x = [...a]
  const y = [...b]
  let row = Array.from({ length: y.length + 1 }, (_, j) => j)
  for (let i = 1; i <= x.length; i++) {
    const next = [i]
    for (let j = 1; j <= y.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1))
    row = next
  }
  return row[y.length]
}

/** 'same' when the names match after norm and lower-casing; 'near' when only diacritics differ or at most 2 edits apart. */
export function sameHolder(a, b) {
  const [x, y] = [lower(a), lower(b)]
  if (!x || !y) return 'different'
  if (x === y) return 'same'
  return stripMarks(x) === stripMarks(y) || distance(x, y) <= 2 ? 'near' : 'different'
}

// 5/3/1985 and 05/03/1985 are one date; a value that is no date is compared as written.
const dateKey = (value) => parseDate(value) ?? lower(value)

/** How a sentence names the photo a paper came from: anh-2 is "ảnh 2". */
export const sourceLabel = (source) => String(source).replace(/^anh-/, 'ảnh ')

// On a paper of no catalogue type the holder is the field printed "Họ và tên" or "Họ tên", and the birth date "Ngày sinh".
const HOLDER_LABEL = /^họ (và )?tên$/u
const BIRTH_LABEL = /^ngày sinh$/u

// The people a paper was issued to: one on most papers, two on a marriage certificate, each spouse with their own birth date.
function holders(reading) {
  if (reading.docType === GENERIC.code) {
    const labelled = (re) => (reading.fields ?? []).find((f) => re.test(lower(f.label ?? '')) && !empty(f.value))
    const name = labelled(HOLDER_LABEL)
    return name ? [{ source: reading.source, docType: reading.docType, name, birth: labelled(BIRTH_LABEL) }] : []
  }
  const get = (id) => (reading.fields ?? []).find((f) => f.id === id && !empty(f.value))
  const births = { holderName: get('holderBirthDate'), husbandName: get('husbandBirthDate'), wifeName: get('wifeBirthDate') }
  const out = []
  for (const id of ['holderName', 'husbandName', 'wifeName']) {
    const name = get(id)
    if (name) out.push({ source: reading.source, docType: reading.docType, name, birth: births[id] })
  }
  return out
}

/**
 * Differences between papers that name the same person. Different names mean two people and raise nothing.
 * Mismatch = { fieldId: 'holderName' | 'holderBirthDate', a: { source, docType, value }, b, unchecked, text }
 */
export function crossCheck(readings) {
  const people = readings.flatMap(holders)
  const found = []
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const [p, q] = [people[i], people[j]]
      if (p.source === q.source) continue
      const same = sameHolder(p.name.value, q.name.value)
      if (same === 'different') continue
      const add = (fieldId, x, y, text) => {
        const unchecked = x.checked === false || y.checked === false
        const side = (v, who) => ({ source: who.source, docType: who.docType, value: norm(v.value) })
        found.push({ fieldId, a: side(x, p), b: side(y, q), unchecked, text: unchecked ? text + RECHECK : text })
      }
      const ref = (v, who) => `${sourceLabel(who.source)} ghi "${norm(v.value)}"`
      if (same === 'near') add('holderName', p.name, q.name, `Họ tên ghi khác nhau: ${ref(p.name, p)}, ${ref(q.name, q)}.`)
      if (p.birth && q.birth && dateKey(p.birth.value) !== dateKey(q.birth.value)) {
        add('holderBirthDate', p.birth, q.birth, `Ngày sinh ghi khác nhau: ${ref(p.birth, p)}, ${ref(q.birth, q)}.`)
      }
    }
  }
  return found
}

/** Old ward or commune names found in addresses, issuers and any value naming a Phường or Xã, with the unit that replaced them. */
export function oldPlaces(readings, index) {
  const places = new Map()
  for (const reading of readings) {
    for (const f of reading.fields ?? []) {
      if (empty(f.value)) continue
      if (!(f.id === 'address' || f.id === 'issuer' || /(phường|xã) /iu.test(f.value))) continue
      const found = findAreas(String(f.value), index)
      for (const m of found) {
        if (m.kind !== 'legacy') continue
        // Same name as a current ward and no district to tell them apart: the lookup never guesses, so neither do we.
        if (found.some((o) => o.kind === 'new' && o.area.name === m.old.name)) continue
        const old = `${m.old.name} (${m.old.district})`
        const now = m.candidates.map((c) => c.name).join(', ')
        places.set(`${old}|${now}`, { old, now })
      }
    }
  }
  return [...places.values()]
}

/** Up to 5 procedures whose required papers include a type read here, or whose form was read. services are JSON-LD objects. */
export function procedureCandidates(readings, services) {
  const types = new Set(readings.map((r) => r.docType).filter(Boolean))
  const forms = new Set([...types].filter((t) => t && t.startsWith(FORM_PREFIX)).map((t) => t.slice(FORM_PREFIX.length)))
  return services
    .map((s) => ({ s, hits: new Set([...(s.documentsRequired ?? []).map((d) => d.docType).filter((t) => types.has(t)), ...(forms.has(s.identifier) ? [FORM_PREFIX + s.identifier] : [])]).size }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, MAX_CANDIDATES)
    .map(({ s }) => ({ code: s.identifier, name: s.name }))
}

// Whitespace collapsed, so a title or label from the browser cannot pass for a line of its own in the model's user message.
export const tidy = (text) => text.replace(/\s+/g, ' ').trim()
const printed = (text, max) => typeof text === 'string' && tidy(text) !== '' && text.length <= max

/** Whether a reading sent by the browser has the shape the checks expect: bounded, with plain ids and string values. */
export function validReading(r) {
  if (!r || typeof r !== 'object' || typeof r.docType !== 'string' || typeof r.source !== 'string' || !SOURCE.test(r.source)) return false
  if (!Array.isArray(r.fields) || r.fields.length > MAX_FIELDS) return false
  // A generic paper means nothing without its title and labels, which the reader gave it.
  const generic = r.docType === GENERIC.code
  if (generic && !printed(r.name, MAX_NAME)) return false
  return r.fields.every((f) => f && typeof f.id === 'string' && FIELD_ID.test(f.id) && typeof f.value === 'string' && f.value.length <= MAX_VALUE && (f.checked === undefined || typeof f.checked === 'boolean')
    && (!generic || printed(f.label, MAX_LABEL)))
}
