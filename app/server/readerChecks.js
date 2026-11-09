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
import { RESERVED_PREFIX, RESERVED_STEPS, xmlChars } from './flow.js'
import { FIELD_ID, RESERVED } from './designer.js'

export const normText = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim()
export const noBars = (s) => normText(String(s ?? '').replace(/\s\|\s/g, ' '))

const words = (s) => noBars(s).toLowerCase().split(/[\s,.;:()]+/).filter(Boolean)

function wordStream(lines) {
  const H = []
  const lineOf = []
  for (const l of lines) for (const w of words(l.text)) { H.push(w); lineOf.push(l.n) }
  return { H, lineOf }
}

/**
 * Where a quote sits in the extracted lines. `rebuilt` means every word is there in order within a short window,
 * which is what an honest quote looks like after a table cell was wrapped across lines; reordered or scattered words are `missing`.
 * `rebuilt` proves little for a short quote (a few common words appear in order almost anywhere): the caller applies the minimum-length rule.
 */
export function quoteSpan(quote, lines, fromLine = 1) {
  const missing = { status: 'missing', span: null }
  const q = noBars(quote)
  const Q = words(quote)
  if (!q || !Q.length) return missing

  const rows = lines.map((l) => ({ n: l.n, text: noBars(l.text) })).filter((l) => l.text)
  const starts = []
  let doc = ''
  for (const r of rows) {
    if (doc) doc += ' '
    starts.push(doc.length)
    doc += r.text
  }
  const lineAt = (offset) => {
    let k = 0
    while (k + 1 < starts.length && starts[k + 1] <= offset) k++
    return rows[k].n
  }
  const firstRow = rows.findIndex((r) => r.n >= fromLine)
  const at = doc.indexOf(q, firstRow < 0 ? doc.length : starts[firstRow])
  const found = at >= 0 ? at : doc.indexOf(q)
  if (found >= 0) return { status: 'verbatim', span: { from: lineAt(found), to: lineAt(found + q.length - 1) } }

  const { H, lineOf } = wordStream(rows)
  const limit = Q.length * 3 + 10
  const first = Math.max(0, lineOf.findIndex((n) => n >= fromLine))
  const order = [...H.keys()]
  // The tightest match from fromLine on (then before it) is taken: an honest wrapped cell is tight, while an earlier
  // scatter of the same common words that still fits the window would put the quote in the wrong row.
  for (const part of [order.slice(first), order.slice(0, first)]) {
    let best = null
    for (const s of part) {
      if (H[s] !== Q[0]) continue
      let j = 1
      let last = s
      for (let i = s + 1; i < H.length && i - s <= limit && j < Q.length; i++) if (H[i] === Q[j]) { j++; last = i }
      if (j === Q.length && (!best || last - s < best.last - best.s)) best = { s, last }
    }
    if (best) return { status: 'rebuilt', span: { from: lineOf[best.s], to: lineOf[best.last] } }
  }
  return missing
}

const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd')

/** Unique step codes made from names: the model's own codes are never trusted. */
export function stepCodes(names) {
  const used = new Set()
  return names.map((name) => {
    let root = plain(name).toLowerCase().replace(/[^a-z0-9]+/g, '-')
    // A code starting with the process-id prefix cannot be fixed by a number suffix, so the prefix is dropped.
    while (root.replace(/^[^a-z]+/, '').startsWith(RESERVED_PREFIX)) root = root.replace(/^[^a-z]+/, '').slice(RESERVED_PREFIX.length)
    root = root.replace(/^[^a-z]+/, '').slice(0, 40).replace(/-+$/, '')
    if (!root || root === RESERVED_PREFIX.slice(0, -1)) root = 'buoc'
    const taken = (c) => used.has(c) || RESERVED_STEPS.includes(c) || c.startsWith(RESERVED_PREFIX)
    let code = root
    // The final code is tested, not the root: a suffix can build a reserved name back ('svc' + '-2').
    for (let n = 2; taken(code); n++) code = `${root.slice(0, 40 - String(n).length - 1).replace(/-+$/, '')}-${n}`
    used.add(code)
    return code
  })
}

const ID_MAX = 31
const TAIL_MAX = 12
const camel = (text, upperFirst) => plain(text).split(/[^a-zA-Z0-9]+/).filter(Boolean)
  .map((w, i) => (i === 0 && !upperFirst ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('')

/** Field ids from labels. A trailing "(…)" is the column or person, kept as the id's tail so it survives cutting. */
export function fieldIds(labels, taken = []) {
  const used = new Set([...taken, ...RESERVED])
  return labels.map((label) => {
    const m = /^(.*)\(([^()]*)\)\s*$/.exec(String(label ?? ''))
    let base = camel(m ? m[1] : label, false)
    let tail = m ? camel(m[2], true).slice(0, TAIL_MAX) : ''
    if (!base) { base = tail.replace(/^./, (c) => c.toLowerCase()); tail = '' }
    if (/^[0-9]/.test(base)) base = `truong${base[0].toUpperCase()}${base.slice(1)}`
    base = base.slice(0, ID_MAX - tail.length)
    if (base.length + tail.length < 2 || !/^[a-zA-Z]/.test(base)) { base = 'truong'; tail = '' }
    let id = base + tail
    for (let n = 2; used.has(id) || !FIELD_ID.test(id); n++) id = `${base.slice(0, ID_MAX - tail.length - String(n).length)}${tail}${n}`
    used.add(id)
    return id
  })
}

// Everything that can hide or spoof text in a BPMN attribute or on a screen: control and format characters
// (zero-width, bidi overrides, soft hyphen), lone surrogates, U+FFFE/FFFF, then whatever XML 1.0 still refuses.
const strip = (s) => xmlChars(String(s ?? '').replace(/[\p{Cc}\p{Cf}\p{Cs}\uFFFE\uFFFF]/gu, ''))

/** Text from a document goes into BPMN names: no control or invisible characters, one line, bounded. */
export function cleanText(s, max) {
  const text = normText(strip(s))
  return text.length > max ? { text: text.slice(0, max).trimEnd(), cut: true } : { text, cut: false }
}

export const hasExpression = (s) => /[$#]\{/.test(normText(strip(s)))

const NAME_MAX = 80
// The designer accepts labels and options up to 200 characters.
const LABEL_MAX = 200
const OPTION_MAX = 200
const QUOTE_MAX = 1000
// A quote of fewer words that is only found scattered in order proves nothing: a few common words ("hồ sơ", "kết quả")
// line up inside a short window almost anywhere. Below this a quote must stand in the text word for word.
const MIN_REBUILT_WORDS = 6
// A cell this short that names exactly one role is the responsibility column.
const CELL_WORDS_MAX = 8
const ROLE_NAMES = { 'mot-cua': 'Một cửa', 'cong-chuc': 'Công chức', 'lanh-dao': 'Lãnh đạo' }
const FIELD_TYPES = ['text', 'number', 'date', 'choice', 'file']

// A row starts at "Bước N" / "BN" or at a line opening with a small number; numbers run 1, 2, 3…; among several runs
// a "Bước" run of three or more wins, then the longest numbered run, the later one on a tie. A row runs to the next start,
// and the last row also stops at a footnote, total or next section.
const START_BUOC = /^(?:Bước|B)\s*(\d{1,2})(?=[\s.:|)]|$)/i
const START_NUM = /^(\d{1,2})(?:\s*[.)])?(?=\s)/
const STOP = /^(\(\*\)|\*|Ghi chú|Lưu ý|Nơi nhận|Tổng thời gian|Tổng cộng|Tổng số|[IVX]{1,4}\.\s)/i
const HEADER_WORDS = ['nội dung', 'trách nhiệm', 'thời gian', 'biểu mẫu', 'kết quả', 'bước', 'stt', 'tt', 'trình tự', 'thực hiện']
  .map((w) => new RegExp(`(^|[\\s|/])${w}($|[\\s|/])`))
const PAGE_MARK = /Trang \d+\s*\/\s*\d+|Lần ban hành/i

const isHeader = (line) => HEADER_WORDS.filter((re) => re.test(line.toLowerCase())).length >= 3

function runs(texts, re) {
  const found = []
  let cur = null
  texts.forEach((text, i) => {
    const m = re.exec(text.trim())
    if (!m) return
    const n = Number(m[1])
    if (n === 1) { cur = [{ n, i }]; found.push(cur) } else if (cur && n === cur.at(-1).n + 1) cur.push({ n, i })
  })
  return found.filter((r) => r.length >= 2)
}

/** Line ranges of the rows of a procedure table or numbered procedure list. */
export function tableRows(lines) {
  const texts = lines.map((l) => String(l.text ?? ''))
  const pick = (rs) => rs.reduce((best, r) => (!best || r.length >= best.length ? r : best), null)
  const run = pick(runs(texts, START_BUOC).filter((r) => r.length >= 3)) ?? pick(runs(texts, START_NUM))
  if (!run) return []
  return run.map(({ i }, k) => {
    const end = k + 1 < run.length ? run[k + 1].i : texts.length
    let last = i
    let skipShort = false
    for (let j = i + 1; j < end; j++) {
      const line = texts[j]
      if (k + 1 === run.length && STOP.test(line.trim())) break
      if (PAGE_MARK.test(line) || isHeader(line)) { skipShort = true; continue }
      // The wrapped second line of a repeated table header ("gian", "quả") is one or two words.
      if (skipShort && line.trim().split(/\s+/).length <= 2) continue
      skipShort = false
      last = j
    }
    return { from: lines[i].n, to: lines[last].n }
  })
}

/** The text an item is checked against: the table row holding its quote, else the quote and one more line before the next item. */
export function regionOf(span, rows, lines, nextFrom) {
  if (!span) return null
  const row = rows.find((r) => r.from <= span.from && span.from <= r.to)
  if (row) return { from: row.from, to: row.to }
  const lastLine = lines.length ? lines.at(-1).n : span.to
  return { from: span.from, to: Math.max(span.to, Math.min(span.to + 1, nextFrom - 1, lastLine)) }
}

// A PDF table gives wrapped cells interleaved line by line; joining each line's k-th cell puts the cells back together,
// so "chuyển hồ sơ cho | Một cửa | việc" does not read the next column as the object of the hand-off.
// shortcut: assumes every line of a row has its cells in the same columns, read cell positions from the PDF when a sample breaks it.
function regionText(lines, { from, to }) {
  const cols = []
  for (const l of lines) {
    if (l.n < from || l.n > to) continue
    String(l.text ?? '').split(/\s\|\s/).forEach((cell, k) => { cols[k] = cols[k] ? `${cols[k]} ${cell}` : cell })
  }
  return normText(cols.join(' | '))
}

// At most three digits and not the tail of a longer number: "Quyết định 1234 ngày …" is a citation, not a duration.
const HOURS = /(?<![\d,.])(\d{1,3}(?:[,.]\d+)?)\s*(giờ|ngày)(?:\s*(\d{1,2})\s*phút)?/giu
const VERIFY = /trường hợp (?:cần|phải) xác minh[^.]*?không quá\s+(\d+(?:[,.]\d+)?)\s*(ngày|giờ)/giu
// Looser than VERIFY on purpose: any sentence (or cell) opening with "Trường hợp … xác minh" states the verification time,
// which spec section 5 keeps out of the step, while only the strict clause becomes a branch. Anchored on the opening, so
// "… xác minh (nếu cần) trong 01 ngày" inside a step sentence still counts as the step time.
const VERIFY_SENTENCE = /(?<=^|[.|])\s*trường hợp[^.|]*?xác minh[^.|]*/giu
const toHours = (n, unit, minutes) => {
  const value = Number(n.replace(',', '.'))
  return unit.toLowerCase() === 'ngày' ? value * 7.5 : value + (minutes ? Number(minutes) / 60 : 0)
}

function verifyClauses(text) {
  return [...text.matchAll(VERIFY)].map((m) => {
    const dot = text.indexOf('.', m.index + m[0].length)
    const end = dot < 0 ? text.length : dot + 1
    return { start: m.index, end, sentence: text.slice(m.index, end), so_gio: toHours(m[1], m[2]) }
  })
}

/**
 * Every "N giờ [M phút]" / "N ngày" in the text, in hours (a working day is 7,5 hours), except in a verification sentence:
 * that time belongs to the verification branch, not to the step. Cells (" | ") end a sentence.
 */
export function hoursIn(text) {
  const t = normText(text)
  const skip = [...verifyClauses(t), ...[...t.matchAll(VERIFY_SENTENCE)].map((m) => ({ start: m.index, end: m.index + m[0].length }))]
  return [...t.matchAll(HOURS)].filter((m) => !skip.some((c) => m.index >= c.start && m.index < c.end)).map((m) => toHours(m[1], m[2], m[3]))
}

// Phrases naming whom a step submits to or hands over to, not who does it. The "trình …" phrase ends at "ký" when the cell
// goes on, because a PDF can merge the content and responsibility cells ("Trình lãnh đạo UBND phường ký Giấy Công chức Tư pháp").
// Only "đã (được) … ký" (already signed) names someone else: "được Lãnh đạo … xem xét và ký" on a row is the leader doing it.
// A hand-off ends at a comma or semicolon, so a doer named after it stays.
const NOT_DOER = [
  /trình\s+(?:[^\s|]+\s+){0,4}?(?:phó chủ tịch|chủ tịch|lãnh đạo)(?:[^|;.]*?\sk[ýí](?=[\s|;.,)]|$)|[^|;.]*)/gu,
  /(?:đã được|đã)\s+(?:phó\s+)?(?:chủ tịch|lãnh đạo)[^|;.]*?k[ýí]/gu,
  /(?:chuyển|giao)\s+(?:[^\s|,;]+\s+){0,12}?(?:cho|đến)\s[^|;.,]*/gu,
]
const ROLE_WORDS = {
  'mot-cua': /một cửa|tiếp nhận và trả kết quả|bộ phận tiếp nhận|văn thư/u,
  // "Công chức tiếp nhận hồ sơ tại Bộ phận Một cửa" and "Công chức Bộ phận Một cửa" are one-stop staff.
  'cong-chuc': /công chức(?!\s+(?:bộ phận|tiếp nhận|tại bộ phận|một cửa))|chuyên viên|tư pháp\s*[-–—]\s*hộ tịch/u,
  // shortcut: "Chủ tịch Hội đồng …" (a council chair, not the commune leader) also reads as lanh-dao, exclude it when a
  // procedure names a council.
  'lanh-dao': /chủ tịch|lãnh đạo/u,
}

/** Roles named as doers in the text. */
export function rolesIn(text) {
  let t = normText(text).toLowerCase()
  for (const re of NOT_DOER) t = t.replace(re, ' ')
  return new Set(Object.keys(ROLE_WORDS).filter((r) => ROLE_WORDS[r].test(t)))
}

// A content cell can name the doer and someone else; a short cell naming one role is the responsibility column and decides.
function doerRoles(text) {
  const all = rolesIn(text)
  if (all.size < 2) return all
  const short = text.split(/\s\|\s/).filter((c) => c.trim().split(/\s+/).length <= CELL_WORDS_MAX)
  const decided = new Set(short.flatMap((c) => [...rolesIn(c)]))
  return decided.size === 1 ? decided : all
}

const flagOf = (code, message, suggest) => (suggest === undefined ? { code, message } : { code, message, suggest })
const vn = (x) => String(Math.round(x * 100) / 100).replace('.', ',')
const validHours = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0
const textOf = (s) => (typeof s === 'string' ? cleanText(s, Infinity).text : '')

// shortcut: repeats the start-order scan of quoteSpan for an exact word run, merge the two when quoteSpan next changes.
function wordRun(Q, lines, fromLine) {
  const { H, lineOf } = wordStream(lines)
  const first = Math.max(0, lineOf.findIndex((n) => n >= fromLine))
  const order = [...H.keys()]
  for (const s of [...order.slice(first), ...order.slice(0, first)]) {
    if (Q.every((w, j) => H[s + j] === w)) return { from: lineOf[s], to: lineOf[s + Q.length - 1] }
  }
  return null
}

// A quote whose words stand together (letter case aside) is placed there before any scattered match, so a lower-case quote
// finds its own row and not an earlier scatter of the same words.
function evidence(raw, lines, fromLine) {
  const quote = cleanText(raw.replace(/\s/g, ' '), QUOTE_MAX).text
  const found = quoteSpan(quote, lines, fromLine)
  if (found.status !== 'rebuilt') return { quote, ...found }
  const Q = words(quote)
  const run = wordRun(Q, lines, fromLine)
  if (run) return { quote, status: 'rebuilt', span: run }
  if (Q.length < MIN_REBUILT_WORDS) return { quote, status: 'missing', span: null, short: true }
  return { quote, ...found }
}

function quoteFlags({ status, short }) {
  if (status !== 'missing') return []
  return [flagOf('quote-missing', short
    ? 'Đoạn trích quá ngắn và các từ không đứng liền nhau trong văn bản, nên không dùng làm bằng chứng'
    : 'Không tìm thấy đoạn trích trong văn bản')]
}

function nameFlags(texts, name, max) {
  const flags = []
  if (texts.some(hasExpression)) flags.push(flagOf('name-expression', 'Tên chứa biểu thức (dấu $ hoặc # liền trước {); hãy sửa trước khi áp dụng'))
  if (name.cut) flags.push(flagOf('name-cut', `Tên dài hơn ${max} ký tự nên đã được cắt`))
  return flags
}

function halfFlags(so_gio) {
  if (Number.isInteger(so_gio * 2)) return []
  const r = Math.round(so_gio * 2) / 2
  return [flagOf('hours-half', `Số giờ ${vn(so_gio)} không là bội của 0,5; đề xuất ${vn(r)}`, { so_gio: r })]
}

// 3,75 (half a day) must be rounded by a person, so its half-hour neighbours agree with the text as well.
const agrees = (x, h) => x === h || (!Number.isInteger(h * 2) && (x === Math.floor(h * 2) / 2 || x === Math.ceil(h * 2) / 2))

function hoursFlags(given, so_gio, text) {
  const found = text === null ? [] : hoursIn(text)
  if (!validHours(given)) {
    return [flagOf('hours-unseen', 'AI không đưa số giờ hợp lệ nên số giờ đang là 0; hãy nhập theo chữ gốc', found.length ? { so_gio: found[0] } : undefined)]
  }
  const flags = []
  if (found.length && !found.some((h) => agrees(so_gio, h))) {
    flags.push(flagOf('hours-mismatch', `Văn bản ghi ${vn(found[0])} giờ, khác ${vn(so_gio)} giờ`, { so_gio: found[0] }))
  } else if (text !== null && !found.length && so_gio > 0) {
    flags.push(flagOf('hours-unseen', `Chữ gốc của bước không ghi thời gian; hãy kiểm lại ${vn(so_gio)} giờ`))
  }
  // Agreeing with one of two times proves nothing: the model may have taken the wrong one.
  const distinct = [...new Set(found)]
  if (distinct.length > 1) {
    flags.push(flagOf('hours-ambiguous', `Văn bản ghi hai thời gian (${distinct.map((h) => `${vn(h)} giờ`).join(' và ')}); hãy chọn đúng thời gian của bước`))
  }
  return [...flags, ...halfFlags(so_gio)]
}

function roleFlags(vai, text) {
  const roles = [...doerRoles(text)]
  if (!roles.length) return [flagOf('role-unseen', `Chữ gốc của bước không nêu ai làm; hãy kiểm lại vai ${ROLE_NAMES[vai]}`)]
  if (roles.length === 1 && roles[0] === vai) return []
  const said = roles.map((r) => ROLE_NAMES[r]).join(' và ')
  return [flagOf('role-mismatch', `Vai cần xem: chữ gốc nói ${said}`, roles.length === 1 ? { vai: roles[0] } : undefined)]
}

/** A step as the model gave it, typed; null when it has no name or an unknown role. Invalid hours become 0 (checkStep flags it). */
export function normalizeStep(raw) {
  const ten = textOf(raw?.ten)
  if (!ten || !Object.hasOwn(ROLE_NAMES, raw.vai)) return null
  return { ten, vai: raw.vai, so_gio: validHours(raw.so_gio) ? raw.so_gio : 0, quote: typeof raw.quote === 'string' ? raw.quote : '' }
}

/** A form field as the model gave it, typed; null when it has no label or an unknown type. */
export function normalizeField(raw) {
  const label = textOf(raw?.label)
  if (!label || !FIELD_TYPES.includes(raw.type)) return null
  const field = { label, type: raw.type, required: raw.required === true, quote: typeof raw.quote === 'string' ? raw.quote : '' }
  if (raw.type === 'choice' && Array.isArray(raw.options)) field.options = raw.options.map(textOf).filter(Boolean)
  return field
}

/** One step checked against the text; flags and suggestions only, the values are the model's after cleaning. */
export function checkStep(raw, { lines, rows, index, fromLine, nextFrom }) {
  const step = normalizeStep(raw)
  if (!step) return null
  const name = cleanText(step.ten, NAME_MAX)
  const ev = evidence(step.quote, lines, fromLine)
  const region = regionOf(ev.span, rows, lines, nextFrom)
  const text = region && regionText(lines, region)
  const flags = [
    ...nameFlags([step.ten], name, NAME_MAX),
    ...quoteFlags(ev),
    ...hoursFlags(raw.so_gio, step.so_gio, text),
    ...(text === null ? [] : roleFlags(step.vai, text)),
  ]
  const value = { ma: stepCodes([name.text])[0], ten: name.text, vai: step.vai, so_gio: step.so_gio }
  return { key: `s${index + 1}`, kind: 'step', value, quote: ev.quote, span: ev.span, quoteStatus: ev.status, flags }
}

const goodOptions = (o) => o.length >= 2 && o.length <= 20 && new Set(o).size === o.length && o.every((x) => x.length <= OPTION_MAX)

/** One form field checked against the text. */
export function checkField(raw, { lines, index, fromLine }) {
  const field = normalizeField(raw)
  if (!field) return null
  const label = cleanText(field.label, LABEL_MAX)
  const options = field.options ?? []
  const ev = evidence(field.quote, lines, fromLine)
  const flags = [...nameFlags([field.label, ...options], label, LABEL_MAX), ...quoteFlags(ev)]
  if (field.type === 'choice' && !goodOptions(options)) {
    flags.push(flagOf('choice-options', `Trường lựa chọn cần từ 2 đến 20 phương án khác nhau, mỗi phương án tối đa ${OPTION_MAX} ký tự`))
  }
  const value = { id: fieldIds([label.text])[0], label: label.text, type: field.type, required: field.required, ...(options.length ? { options } : {}) }
  return { key: `f${index + 1}`, kind: 'field', value, quote: ev.quote, span: ev.span, quoteStatus: ev.status, flags }
}

const SIGNS = /(?<!đăng\s)(?<!\p{L})k[ýí](?!\p{L})|phê duyệt/u

function verificationBranch(lines, steps, regions) {
  const [clause] = verifyClauses(noBars(lines.map((l) => l.text).join('\n')))
  if (!clause) return null
  const { status, span } = quoteSpan(clause.sentence, lines)
  const owner = span ? regions.findIndex((r) => r && r.from <= span.from && span.from <= r.to) : -1
  return {
    key: 'b1',
    kind: 'branch',
    // The person attaches the branch to a step (spec 5.4.5); the step whose row holds the clause is only suggested, by its code.
    value: { so_gio: clause.so_gio, buoc: null, ...(owner < 0 ? {} : { suggest: { buoc: steps[owner].value.ma } }) },
    quote: clause.sentence,
    span,
    quoteStatus: status,
    flags: [...quoteFlags({ status }), ...halfFlags(clause.so_gio)],
  }
}

/**
 * Checks that need the whole list: codes and ids over all items, the signing step, and for a procedure the verification branch.
 * Returns new items; calling it again gives the same result.
 */
export function finishItems(items, lines, rows, kind) {
  const list = items.filter((it) => it && it.kind !== 'branch')
    .map((it) => ({ ...it, value: { ...it.value }, flags: it.flags.filter((f) => f.code !== 'sign-suspect' && f.code !== 'label-duplicate') }))
  if (kind !== 'flow') {
    const ids = fieldIds(list.map((it) => it.value.label))
    list.forEach((it, i) => { it.value.id = ids[i] })
    // A two-column form (bride | groom) comes back as each label twice with no side: nothing else tells the person whose it is.
    const sameLabel = (it) => normText(it.value.label).toLowerCase()
    const count = new Map()
    for (const it of list) count.set(sameLabel(it), (count.get(sameLabel(it)) ?? 0) + 1)
    for (const it of list) {
      if (count.get(sameLabel(it)) > 1) it.flags.push(flagOf('label-duplicate', 'Trường này trùng nhãn với trường khác: hãy ghi rõ của ai'))
    }
    return list
  }
  const codes = stepCodes(list.map((it) => it.value.ten))
  list.forEach((it, i) => { it.value.ma = codes[i] })
  const regions = list.map((it, i) => regionOf(it.span, rows, lines, list.slice(i + 1).find((x) => x.span)?.span.from ?? Infinity))
  const signer = list.findLastIndex((it) => it.value.vai === 'lanh-dao')
  if (signer >= 0 && regions[signer] && !SIGNS.test(regionText(lines, regions[signer]).toLowerCase())) {
    list[signer].flags.push(flagOf('sign-suspect', 'Bước ký đáng ngờ: chữ gốc không có «ký»'))
  }
  const branch = verificationBranch(lines, list, regions)
  return branch ? [...list, branch] : list
}
