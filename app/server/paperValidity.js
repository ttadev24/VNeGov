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
import { norm } from './paperReader.js'
import { parseDate } from './paperChecks.js'
import { DOC_TYPES, GENERIC } from './paperCatalog.js'
import { todayVN } from './lawTime.js'

const EXPIRY_ID = 'expiresAt'
// A generic paper has no catalogue, so only its printed label says which line holds the day it is good until.
const EXPIRY_LABEL = /(có giá trị|giá trị sử dụng|hiệu lực) (đến|tới)|hết hạn/iu
// A card may print that it never ends (the catalogue keeps expiresAt as text for that reason): no date, and nothing to expire.
const NO_LIMIT = /không (có )?thời hạn|vô thời hạn/iu

export const VALIDITY_NOTE = 'Tôi chỉ so ngày in trên giấy với hôm nay; giấy có được chấp nhận hay không do cơ quan tiếp nhận hồ sơ quyết định.'

const typeOf = (docType) => DOC_TYPES.find((t) => t.code === docType)
const expiryDef = (docType) => typeOf(docType)?.fields.find((f) => f.id === EXPIRY_ID)
const dayOf = (iso) => iso.split('-').reverse().join('/')
const isoOf = (date) => date.split('/').reverse().join('-')

/**
 * What a paper prints about the day it is good until, against today in Vietnam (`now` is injected for tests). paper is
 * { docType, fields: [{ id, label?, value }] }. state: 'not-printed' (the type has no such line, or a generic paper shows none),
 * 'not-read' (the type has one but no value came from the photo), 'no-limit', 'unreadable' (a value that is no date), 'valid'
 * (the day itself still counts) or 'expired'. label is the printed name of the line; date and today are dd/mm/yyyy.
 */
export function expiryOf(paper, now = new Date()) {
  const generic = paper.docType === GENERIC.code
  const def = generic ? null : expiryDef(paper.docType)
  const filled = (paper.fields ?? []).filter((f) => norm(f.value ?? ''))
  const field = generic ? filled.find((f) => EXPIRY_LABEL.test(norm(f.label ?? ''))) : filled.find((f) => f.id === EXPIRY_ID)
  if (!field) return { state: def ? 'not-read' : 'not-printed', ...(def && { label: def.label }) }
  const label = generic ? norm(field.label) : def?.label ?? norm(field.label ?? '')
  if (NO_LIMIT.test(norm(field.value))) return { state: 'no-limit', label }
  const date = parseDate(field.value)
  if (!date) return { state: 'unreadable', label }
  const today = todayVN(now)
  return { state: isoOf(date) >= today ? 'valid' : 'expired', label, date, today: dayOf(today) }
}

// Only the printed date is ever repeated: any other value on the line could be a number from the paper.
function sentence(name, e) {
  if (e.state === 'valid') return `${name}: trên giấy ghi ${e.label} ${e.date}, hôm nay ${e.today} vẫn còn hạn.`
  if (e.state === 'expired') return `${name}: trên giấy ghi ${e.label} ${e.date}, đã hết hạn từ ngày đó.`
  if (e.state === 'no-limit') return `${name}: trên giấy ghi không thời hạn.`
  if (e.state === 'unreadable') return `${name}: trên giấy có dòng ${e.label} nhưng tôi chưa đọc được ngày, bạn kiểm lại ngày đó trên giấy.`
  if (e.state === 'not-read') return `${name}: tôi chưa đọc được dòng ${e.label} trên ảnh, bạn xem lại trên giấy hoặc sửa ở thẻ giấy tờ.`
  return `${name}: trên giấy không ghi thời hạn sử dụng.`
}

/** The server's answer to "is my paper still valid": one sentence per paper ({ name, docType, fields }), then VALIDITY_NOTE. */
export function validityAnswer(papers, now = new Date()) {
  return [...papers.map((p) => sentence(p.name, expiryOf(p, now))), VALIDITY_NOTE].join(' ')
}

/** Whether a paper read in this turn has its expiry printed and read, so the server can answer whether it is still valid. */
export const printsExpiry = (paper) => !['not-printed', 'not-read'].includes(expiryOf(paper).state)

/**
 * A warning for each paper whose printed expiry is before today, in the shape of fieldIssues. catalog is paperCatalog()'s; a
 * catalogue paper is named by the first form of its name, a generic one by its printed title.
 */
export function expiredIssues(readings, catalog, now = new Date()) {
  return readings.flatMap((r) => {
    const e = expiryOf(r, now)
    if (e.state !== 'expired') return []
    const type = catalog.find((t) => t.code === r.docType)
    const name = type?.generic ? norm(r.name ?? '') || type.name : (type?.name ?? r.docType).split('/')[0]
    return [{ kind: 'expired', source: r.source, docType: r.docType, fieldId: r.docType === GENERIC.code ? r.fields.find((f) => EXPIRY_LABEL.test(norm(f.label ?? '')) && norm(f.value ?? ''))?.id : EXPIRY_ID, label: e.label, text: `${name} đã hết hạn từ ${e.date}.` }]
  })
}
