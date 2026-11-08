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

// The text a person hears is not the text on screen: sea-g2p misreads document numbers ("04/2020/TT-BTP" becomes a date),
// leading zeros, "TP." and bare dates, and it cannot say a form code or a URL. These are rewritten here; everything else
// (money, full dates, times, UBND, CCCD, "Điều 16, khoản 1") is left to sea-g2p. design/2026-11-08-doc-to-design.md section 7.

const TYPES = { 'NĐ': 'Nghị định', TT: 'Thông tư', NQ: 'Nghị quyết', 'QĐ': 'Quyết định', VBHN: 'văn bản hợp nhất' }
const ORGS = {
  CP: 'Chính phủ', TTg: 'Thủ tướng Chính phủ', BTP: 'Bộ Tư pháp', BTC: 'Bộ Tài chính', BCA: 'Bộ Công an', BNV: 'Bộ Nội vụ',
  'HĐND': 'Hội đồng nhân dân', UBND: 'Uỷ ban nhân dân',
}
const SEE_SCREEN = '(xem trên màn hình)'
const COUNTED = 'ngày|bản|bộ|tháng|giờ|phút|người|lần|trang|tờ' // nouns a leading zero in front of them is dropped for

const orgName = (org) => ORGS[org] ?? org.replace(/^QH(\d+)$/, 'Quốc hội khoá $1')
const typeBefore = (before, type) => new RegExp(`${type}(\\s+số)?\\s*$`, 'iu').test(before)

// "Nghị định 123/2015/NĐ-CP" and friends: N/YYYY/TYPE-ORG, N/YYYY/QHn, N/TYPE-ORG (merged documents have no year).
const DOC_NUMBER = /(?<![\p{L}\p{N}/])([Vv]ăn bản\s+)?(\d{1,4})\/(?:(\d{4})\/)?(\p{Lu}[\p{L}\d]*(?:-\p{Lu}[\p{L}\d]*)*)(?![\p{L}\p{N}-])/gu

function documentNumber(match, prefix, number, year, code, offset, text) {
  const [first, ...rest] = code.split('-')
  const type = rest.length ? TYPES[first] : undefined
  const org = type ? rest.join('-') : code
  const known = /^QH\d+$/.test(org) || Object.hasOwn(ORGS, org)
  const numbered = `số ${number}${year ? ` năm ${year}` : ''}`
  if (!type && !known) return `${prefix ?? ''}${numbered} ${code}` // an unknown code is left for sea-g2p to spell
  const before = prefix ? '' : text.slice(0, offset) // what is already said in front: "Nghị định", "số"
  const head = type === TYPES.VBHN ? `${type} ` : (prefix ?? '') + (type && !typeBefore(before, type) ? `${type} ` : '')
  const said = /số\s*$/iu.test(before) ? numbered.slice(3) : numbered
  return `${head}${said} ${known ? `của ${orgName(org)}` : org}`
}

/** What to read aloud for a checked answer sentence: the text on screen with the parts sea-g2p cannot say rewritten. */
export function spokenText(text) {
  return String(text)
    .normalize('NFC')
    .replace(/\[[^\]]*\]/g, ' ') // citations such as [1], and cues such as [cười] that the model would act out
    .replace(/(?:https?:\/\/|www\.)\S*[^\s.,;:!?)]/gu, SEE_SCREEN)
    .replace(DOC_NUMBER, documentNumber)
    .replace(/(?<![\p{L}\p{N}])TP\.\s*/gu, 'Thành phố ')
    .replace(/(?<![\p{L}\p{N}])\p{Lu}{2,}(?:[/.-][\p{Lu}\d]+){2,}(?![\p{L}\p{N}])/gu, SEE_SCREEN) // form codes such as TP/HT-2020-KS.1
    .replace(/(?<![\d/.,-])(\d{1,2})\/(\d{1,2})(?![\d/.,])/g, (m, d, mo, off, all) =>
      Number(d) <= 31 && Number(mo) <= 12 ? `${/ngày\s*$/iu.test(all.slice(0, off)) ? '' : 'ngày '}${d} tháng ${mo}` : m)
    .replace(new RegExp(`(?<![\\d/.,-])0(\\d)(?![\\d/.,])(\\s+(?:${COUNTED})(?![\\p{L}]))`, 'gu'), '$1$2')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,;:?!])/g, '$1')
    .trim()
}

const MAX_SENTENCE = 256 // what one call to the speech service takes
const FIRST_SENTENCE = 80 // the first sound comes sooner when the first piece is short
const MAX_SENTENCES = 10
const COMMA = /,(?=\s)/g // a comma between numbers such as 1,5 is not a pause

// Index just after the last comma inside text[from, to), else after the last space, else `to`.
function cutBack(text, from, to) {
  const window = text.slice(from, to)
  const comma = [...window.matchAll(COMMA)].at(-1)
  if (comma) return from + comma.index + 1
  const space = window.lastIndexOf(' ')
  return space > 0 ? from + space : to
}

/**
 * Where to cut the text on screen into pieces to read: [{ start, end }] as string indexes into `text`, so that
 * text.slice(start, end) is what is being read. Sentence ends are . ? ! and line breaks; a piece over 256 characters is cut
 * at a comma; a first piece over about 80 is cut at a comma; at most 10 pieces and the tenth is cut short, never read past.
 */
export function splitSentences(text) {
  const bounds = []
  let from = 0
  for (const m of text.matchAll(/\n|[.?!]+(?=\s|$)/g)) {
    if (m[0] === '.' && /(?<![\p{L}])TP$/u.test(text.slice(0, m.index))) continue // "TP. Hồ Chí Minh" goes on
    bounds.push([from, m[0] === '\n' ? m.index : m.index + m[0].length])
    from = m.index + m[0].length
  }
  bounds.push([from, text.length])

  const out = []
  for (let [start, end] of bounds) {
    while (/\s/.test(text[start] ?? '')) start++
    while (end > start && /\s/.test(text[end - 1])) end--
    if (!/[\p{L}\p{N}]/u.test(text.slice(start, end))) continue
    if (!out.length && end - start > FIRST_SENTENCE) {
      const limit = start + FIRST_SENTENCE + 1
      const early = cutBack(text, start, limit)
      const later = text.slice(limit, end).search(COMMA) // no comma in the first 80: take the first one after
      const cut = text[early - 1] === ',' ? early : later < 0 ? end : limit + later + 1
      if (cut < end) {
        out.push({ start, end: cut })
        start = cut
        while (/\s/.test(text[start])) start++
      }
    }
    while (end - start > MAX_SENTENCE) {
      const cut = cutBack(text, start, start + MAX_SENTENCE)
      out.push({ start, end: cut })
      start = cut
      while (/\s/.test(text[start])) start++
    }
    if (end > start) out.push({ start, end })
  }
  if (out.length <= MAX_SENTENCES) return out
  const tenth = out[MAX_SENTENCES - 1]
  const last = out.at(-1)
  const end = last.end - tenth.start > MAX_SENTENCE ? cutBack(text, tenth.start, tenth.start + MAX_SENTENCE) : last.end
  return [...out.slice(0, MAX_SENTENCES - 1), { start: tenth.start, end }]
}

/** The pieces of an answer to read, each with its place in the text and the words to say: [{ start, end, spoken }]. */
export function spokenSentences(text) {
  return splitSentences(text)
    .map(({ start, end }) => ({ start, end, spoken: spokenText(text.slice(start, end)) }))
    .filter(({ spoken }) => /[\p{L}\p{N}]/u.test(spoken)) // nothing left to say once citations are gone
}

/** The same pieces with a signed token for their words instead of the words: [{ start, end, token }]. */
export function speechFor(text, signer) {
  return spokenSentences(text).map(({ start, end, spoken }) => ({ start, end, token: signer.sign(spoken) }))
}
