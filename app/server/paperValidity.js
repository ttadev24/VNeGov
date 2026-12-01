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
import { parseDate } from './paperChecks.js'
import { DOC_TYPES, GENERIC } from './paperCatalog.js'
import { todayVN } from './lawTime.js'
import { redact } from './redact.js'

const EXPIRY_ID = 'expiresAt'
// A generic paper has no catalogue, so only its printed label says which line holds the day it is good until.
const EXPIRY_LABEL = /hạn sử dụng|thời hạn|giá trị (sử dụng )?(đến|tới)|hiệu lực (đến|tới)|hết hạn|hết hiệu lực/iu
// A card may print that it never ends (the catalogue keeps expiresAt as text for that reason): no date, and nothing to expire.
const NO_LIMIT = /không (có )?thời hạn|vô thời hạn|lâu dài/iu
// The catalogue types that print no term and do not end. Any other type without an expiry line may still end, by a term set
// in law or counted from the day of issue: the server cannot say, so the question goes to the grounded answer.
const OPEN_ENDED = new Set(['van-bang', 'giay-khai-sinh', 'giay-chung-nhan-ket-hon', 'giay-chung-nhan-quyen-su-dung-dat'])
// A date inside a longer value ("Có giá trị đến 14/03/2030"), in words, or in ISO form.
const NUMBER_DATE = /\d{1,2}[/.-]\d{1,2}[/.-]\d{4}/u
const WORDS_DATE = /(ngày\s+)?\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4}/iu
const ISO_DATE = /(\d{4})-(\d{2})-(\d{2})/u

export const VALIDITY_NOTE = 'Tôi chỉ so ngày in trên giấy với hôm nay; giấy có được chấp nhận hay không do cơ quan tiếp nhận hồ sơ quyết định.'

const typeOf = (docType) => DOC_TYPES.find((t) => t.code === docType)
const expiryDef = (docType) => typeOf(docType)?.fields.find((f) => f.id === EXPIRY_ID)
const dayOf = (iso) => iso.split('-').reverse().join('/')
const isoOf = (date) => date.split('/').reverse().join('-')

function dateIn(value) {
  const text = norm(value)
  const iso = ISO_DATE.exec(text)
  return parseDate(text) ?? parseDate(NUMBER_DATE.exec(text)?.[0] ?? '') ?? parseDate(WORDS_DATE.exec(text)?.[0] ?? '')
    ?? (iso ? parseDate(`${iso[3]}/${iso[2]}/${iso[1]}`) : null)
}

/**
 * What a paper prints about the day it is good until, against today in Vietnam (`now` is injected for tests). paper is
 * { docType, fields: [{ id, label?, value }] }. state: 'not-printed' (a type that prints no term and does not end), 'unknown'
 * (no expiry line found on a paper that may still end), 'not-read' (the type has one but no value came from the photo),
 * 'no-limit', 'unreadable' (a value with no date in it), 'valid' (the day itself still counts) or 'expired'. label is the
 * printed name of the line; date and today are dd/mm/yyyy.
 */
export function expiryOf(paper, now = new Date()) {
  const generic = paper.docType === GENERIC.code
  const def = generic ? null : expiryDef(paper.docType)
  const filled = (paper.fields ?? []).filter((f) => norm(f.value ?? ''))
  const field = generic ? filled.find((f) => EXPIRY_LABEL.test(norm(f.label ?? ''))) : filled.find((f) => f.id === EXPIRY_ID)
  if (!field) return def ? { state: 'not-read', label: def.label } : { state: OPEN_ENDED.has(paper.docType) ? 'not-printed' : 'unknown' }
  const label = generic ? norm(field.label) : def?.label ?? norm(field.label ?? '')
  if (NO_LIMIT.test(norm(field.value))) return { state: 'no-limit', label }
  const date = dateIn(field.value)
  if (!date) return { state: 'unreadable', label }
  const today = todayVN(now)
  return { state: isoOf(date) >= today ? 'valid' : 'expired', label, date, today: dayOf(today) }
}

// Only the printed date is ever repeated: any other value on the line could be a number from the paper. A generic paper's
// title and label come from the browser, so a number in them is hidden like any text bound for a model.
function sentence(paperName, e) {
  const name = redact(paperName)
  const label = e.label && redact(e.label)
  if (e.state === 'valid') return `${name}: trên giấy ghi ${label} ${e.date}, hôm nay ${e.today} vẫn còn hạn.`
  if (e.state === 'expired') return `${name}: trên giấy ghi ${label} ${e.date}, nay đã quá ngày đó nên giấy đã hết hạn.`
  if (e.state === 'no-limit') return `${name}: trên giấy ghi không thời hạn.`
  if (e.state === 'unreadable') return `${name}: trên giấy có dòng ${label} nhưng tôi chưa đọc được ngày, bạn kiểm lại ngày đó trên giấy.`
  if (e.state === 'not-read') return `${name}: tôi chưa đọc được dòng ${label} trên ảnh, bạn xem lại trên giấy hoặc sửa ở thẻ giấy tờ.`
  return `${name}: trên giấy không ghi thời hạn sử dụng.`
}

/**
 * The server's answer to "is my paper still valid": one sentence per paper ({ name, docType, fields }) the server can speak for,
 * then VALIDITY_NOTE; null when it can speak for none, so the question takes the grounded path.
 */
export function validityAnswer(papers, now = new Date()) {
  const lines = papers.map((p) => ({ p, e: expiryOf(p, now) })).filter(({ e }) => e.state !== 'unknown').map(({ p, e }) => sentence(p.name, e))
  return lines.length ? [...lines, VALIDITY_NOTE].join(' ') : null
}

/** Whether a paper read in this turn has its expiry printed and read, so the server can answer whether it is still valid. */
export const printsExpiry = (paper) => !['not-printed', 'not-read', 'unknown'].includes(expiryOf(paper).state)

/**
 * A warning for each paper whose printed expiry is before today, in the shape of fieldIssues. catalog is paperCatalog()'s; a
 * catalogue paper is named by the first form of its name, a generic one by its printed title.
 */
export function expiredIssues(readings, catalog, now = new Date()) {
  return readings.flatMap((r) => {
    const e = expiryOf(r, now)
    if (e.state !== 'expired') return []
    const type = catalog.find((t) => t.code === r.docType)
    const name = type?.generic ? redact(norm(r.name ?? '')) || type.name : (type?.name ?? r.docType).split('/')[0]
    return [{ kind: 'expired', source: r.source, docType: r.docType, fieldId: r.docType === GENERIC.code ? r.fields.find((f) => EXPIRY_LABEL.test(norm(f.label ?? '')) && norm(f.value ?? ''))?.id : EXPIRY_ID, label: e.label, text: `${name} chỉ có giá trị đến ${e.date}, nay đã hết hạn.` }]
  })
}
