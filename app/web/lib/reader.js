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
export const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const PDF = 'application/pdf'
const MAX_STEPS = 12
const MIN_STEPS = 3

export const QUOTE = {
  verbatim: { tone: 'ok', label: 'Khớp nguyên văn', icon: '✓' },
  rebuilt: { tone: 'warn', label: 'Ghép từ nhiều dòng', icon: '≈' },
  missing: { tone: 'bad', label: 'Không thấy trong văn bản', icon: '✕' },
}

export function docType(file) {
  const name = String(file?.name ?? '').toLowerCase()
  if (name.endsWith('.pdf') || file?.type === PDF) return PDF
  if (name.endsWith('.docx') || file?.type === DOCX) return DOCX
  return null
}

export function guessKind(fileName) {
  const plain = String(fileName ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase()
  return /to[\s_-]?khai|^tk\d|bieu[\s_-]?mau/.test(plain) ? 'form' : 'flow'
}

export const READER_IDLE = { id: null, name: '', pages: 0, lines: [], items: [], status: 'idle', error: null, done: null }

export function readerReducer(state, event) {
  switch (event?.t) {
    // Clears the previous reading at once, so a failure before any text never shows the old file.
    case 'start':
      return { ...READER_IDLE, name: event.name, status: 'reading' }
    case 'text':
      return { ...READER_IDLE, id: event.id, name: event.name, pages: event.pages, lines: event.lines, status: 'reading' }
    case 'item': {
      const { t, ...item } = event
      const at = state.items.findIndex((i) => i.key === item.key)
      const items = at < 0 ? [...state.items, item] : state.items.map((i, k) => (k === at ? item : i))
      return { ...state, items }
    }
    case 'reset':
      return { ...state, items: [] }
    case 'done': {
      const { t, ...summary } = event
      return { ...state, status: 'done', done: summary }
    }
    case 'error':
      return { ...state, status: 'error', items: [], error: { code: event.code, message: event.message } }
    default:
      return state
  }
}

const same = (a, b) => {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  const ka = Object.keys(a)
  return ka.length === Object.keys(b).length && ka.every((k) => same(a[k], b[k]))
}

export function confirm(item, decisions, value = item.value) {
  return { ...decisions, [item.key]: { action: same(value, item.value) ? 'accept' : 'edit', value } }
}

// The decision before the drop rides along, so "Hoàn tác" gives back a correction instead of the AI value.
export const reject = (key, decisions) => ({ ...decisions, [key]: { action: 'reject', ...(decisions[key] ? { was: decisions[key] } : {}) } })

export function undo(key, decisions) {
  const { [key]: current, ...rest } = decisions
  return current?.was ? { ...rest, [key]: current.was } : rest
}

export const suggestedValue = (item, flag) => ({ ...item.value, ...flag.suggest })

export const bulkConfirmable = (item, decision) =>
  !decision && item.flags.length === 0 && item.quoteStatus !== 'missing'

/**
 * "Xác nhận các mục khớp và không có cờ": what one Xác nhận per card would do, never on a card the person holds (being
 * edited, or with an unsaved draft) nor on hours /apply refuses. The branch is left out: the step it hangs off is the
 * AI's guess, which no excerpt proves, and the spec leaves that choice to the person.
 */
export function confirmClean(items, decisions, held = new Set()) {
  let next = decisions
  for (const item of items) {
    if (item.kind === 'branch' || held.has(item.key) || !bulkConfirmable(item, decisions[item.key]) || confirmBlock(item)) continue
    next = confirm(item, next)
  }
  return next
}

const keptSteps = (items, decisions) => items.filter((i) => i.kind === 'step' && decisions[i.key]?.action !== 'reject')

export const overLimit = (items, decisions) => new Set(keptSteps(items, decisions).slice(MAX_STEPS).map((i) => i.key))

export const keptFlow = (items, decisions) => keptSteps(items, decisions).map((i) => {
  const { ten, vai, so_gio } = decisions[i.key]?.value ?? i.value
  return { ma: i.key, ten, vai, so_gio }
})

export const keptFields = (items, decisions) => items.filter((i) => i.kind === 'field' && decisions[i.key]?.action !== 'reject')

export const totalHours = (flow) => flow.reduce((sum, s) => sum + (Number.isFinite(s.so_gio) ? s.so_gio : 0), 0)

/**
 * rules is null until flow-check has answered for the flow as it stands now; errors are that answer's sentences. holder
 * is the slots a form would send, since a slot changes what /apply checks in its field. held counts the cards being
 * edited or holding an unsaved draft: /apply would get their saved value, and the correction would be lost unseen.
 */
export function canApply({ state, decisions, rules, errors = [], kind, holder = {}, held = 0 }) {
  const fail = (reason) => ({ ok: false, reason })
  if (state.status !== 'done') return fail('Chưa đọc xong tài liệu')
  if (!state.items.length) return fail('Chưa có mục nào để áp dụng')
  const open = state.items.filter((i) => !decisions[i.key]).length
  if (open) return fail(`Còn ${open} mục chưa xác nhận`)
  if (held) return fail(`Còn ${held} thẻ đang sửa hoặc có thay đổi chưa lưu`)
  // A form has no rules of its own to wait for, but a field confirmed while it held a slot can lose it afterwards.
  if (kind === 'form') {
    if (!state.items.some((i) => decisions[i.key].action !== 'reject')) return fail('Cần giữ ít nhất 1 trường')
    const slotOf = new Map(Object.entries(holder).map(([id, key]) => [key, id]))
    const fields = state.items.filter((i) => i.kind === 'field')
    for (const [at, item] of fields.entries()) {
      const d = decisions[item.key]
      const problem = d.action === 'reject' ? null : fieldProblem(asHolder(d.value ?? item.value, slotOf.get(item.key)))
      if (problem) return fail(`Trường ${at + 1}: ${problem.message}`)
    }
    return { ok: true, reason: null }
  }
  const over = overLimit(state.items, decisions).size
  if (over) return fail(`Còn ${over} bước vượt quá ${MAX_STEPS}`)
  if (kind === 'flow' && keptSteps(state.items, decisions).length < MIN_STEPS) return fail(`Cần ít nhất ${MIN_STEPS} bước`)
  if (!rules) return fail('Đang kiểm luật…')
  if (rules.some((r) => !r.ok)) return fail('Luật chưa đạt')
  if (errors.length) return fail(`Còn ${errors.length} lỗi trong luồng, xem danh sách trên`)
  return { ok: true, reason: null }
}

/**
 * What flow-check is asked about: the kept steps named by item key, and the branch as /apply would build it. A branch
 * left as it was is checked without its step: that code belongs to the old flow, which /apply rebuilds, keeping the
 * step only if a rebuilt step has the same code (then /apply checks it) and otherwise moving it with a note.
 */
export function flowCheckBody({ items, decisions, processingTime, xacMinh, verificationTime }) {
  const body = { flow: keptFlow(items, decisions), processingTime }
  if (verificationTime !== undefined) body.verificationTime = verificationTime
  const branch = items.find((i) => i.kind === 'branch')
  const d = branch && decisions[branch.key]
  if (d && d.action !== 'reject') body.xacMinh = { vai: 'cong-chuc', so_gio: d.value.so_gio, buoc: d.value.buoc }
  else if (xacMinh) {
    const { buoc: _, ...rest } = xacMinh
    body.xacMinh = rest
  }
  return body
}

/**
 * The server counts kept steps ("Bước 3" is the third step not dropped), and names items by key ("Mục s3", a kept
 * branch's step as `bước "s2"`), while the cards are numbered over every step read. All three become what the cards
 * show; any other sentence is left as is.
 */
export function renumberErrors(errors, items, decisions) {
  const steps = items.filter((i) => i.kind === 'step')
  const card = new Map(steps.map((i, at) => [i.key, at + 1]))
  const fieldCard = new Map(items.filter((i) => i.kind === 'field').map((i, at) => [i.key, at + 1]))
  const branches = new Set(items.filter((i) => i.kind === 'branch').map((i) => i.key))
  const kept = keptSteps(items, decisions)
  const itemName = (whole, key) => {
    if (card.has(key)) return `Bước ${card.get(key)}`
    if (fieldCard.has(key)) return `Trường ${fieldCard.get(key)}`
    return branches.has(key) ? 'Nhánh xác minh' : whole
  }
  return errors.map((e) => String(e)
    .replace(/^Bước (\d+)(?=[ :])/, (whole, n) => (kept[n - 1] ? `Bước ${card.get(kept[n - 1].key)}` : whole))
    .replace(/^Mục ([^\s:]+)(?=[ :])/, itemName)
    .replace(/bước "([^"]+)"/g, (whole, key) => (card.has(key) ? `bước ${card.get(key)}` : whole))
    .replace(/(\d)\.(\d)/g, '$1,$2'))
}

/** Numbers as the reader shows them: Vietnamese decimals with a comma ("7,5 giờ"), at most two places. */
export const vnNumber = (n) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 })

// The server's total-hours and step-count sentences say what the hours bar and the step-count row already say.
const RESTATED = [/^Tổng số giờ của luồng /, /^Luồng xử lý cần từ \d+ đến \d+ bước$/]
export const restatedErrors = (errors) => errors.filter((e) => !RESTATED.some((r) => r.test(e)))

// With no signing step the server passes these two, since there is no order to break; a ✓ would then claim too much.
const NEEDS_SIGN = new Set(['clerk-before-sign', 'after-sign-mot-cua'])

/** The rule rows worth showing: a passing order rule is left out while the signing step itself is missing. */
export function shownRules(rules) {
  const unsigned = rules.some((r) => r.id === 'sign-lanh-dao' && !r.ok)
  return rules.filter((r) => !(unsigned && r.ok && NEEDS_SIGN.has(r.id)))
}

const RULES = {
  'first-mot-cua': () => ['Bước đầu là Một cửa', 'Bước đầu chưa phải Một cửa'],
  'clerk-before-sign': () => ['Có Công chức trước bước ký', 'Thiếu bước Công chức trước bước ký'],
  'sign-lanh-dao': () => ['Bước ký là Lãnh đạo', 'Thiếu bước ký của Lãnh đạo'],
  'after-sign-mot-cua': () => ['Sau bước ký chỉ có Một cửa', 'Sau bước ký còn bước không phải Một cửa'],
  'step-count': (n) => [`Có ${n} bước, trong khoảng ${MIN_STEPS} đến ${MAX_STEPS}`, `Có ${n} bước, cần từ ${MIN_STEPS} đến ${MAX_STEPS}`],
  hours: () => ['Tổng giờ trong thời hạn', 'Tổng giờ vượt thời hạn'],
  'branch-hours': () => ['Khi xác minh vẫn trong thời hạn luật', 'Khi xác minh vượt thời hạn luật'],
}

/** The sentence for one flow-check rule; the server names rules by id only, so a rule added there shows its id. */
export const ruleText = (rule, steps = 0) => RULES[rule.id]?.(steps)[rule.ok ? 0 : 1] ?? rule.id

/**
 * The draft after /apply, every other key as the person left it. A form takes the fields /apply built as they are (the
 * server put holder fields in place and appended the others); a flow replaces its flow and branch, a null branch removed.
 */
export function mergeApplied(service, result) {
  if (result.kind === 'form') return { ...service, 'x:fields': result.fields }
  const { 'x:xacMinh': _, ...rest } = service
  const next = { ...rest, 'x:flow': result.flow }
  return result.xacMinh ? { ...next, 'x:xacMinh': result.xacMinh } : next
}

/** The reading of this kind applied last; the list comes newest read first, which is not always the one applied last. */
export const provenanceOf = (readings, kind = 'flow') => readings
  .filter((r) => r.kind === kind && r.applied_at)
  .reduce((best, r) => (!best || r.applied_at > best.applied_at ? r : best), null)

export function applyBody({ items, decisions, holder, context }) {
  const body = {
    items: items.map((i) => {
      const d = decisions[i.key]
      if (!d) throw new Error(`Item ${i.key} has no decision`)
      return d.action === 'edit' ? { key: i.key, action: 'edit', value: d.value } : { key: i.key, action: d.action }
    }),
    context: {
      processingTime: context.processingTime,
      xacMinh: context.xacMinh,
      fields: context.fields,
      issuesCertificate: context.issuesCertificate,
      stepCodes: context.stepCodes,
    },
  }
  if (context.verificationTime !== undefined) body.context.verificationTime = context.verificationTime
  const picked = Object.fromEntries(Object.entries(holder ?? {}).filter(([, key]) => key))
  if (Object.keys(picked).length) body.holder = picked
  return body
}

export function litLines(item) {
  const lit = new Set()
  if (item.span) for (let n = item.span.from; n <= item.span.to; n++) lit.add(n)
  return lit
}

export const itemAtLine = (items, n) => items.find((i) => i.span && n >= i.span.from && n <= i.span.to)?.key ?? null

const range = (a, b) => (a === b ? `${a}` : `${a}–${b}`)

export function excerptRef(span, lines) {
  if (!span) return null
  const pageOf = (n) => lines.find((l) => l.n === n)?.p
  return `Dòng ${range(span.from, span.to)}, trang ${range(pageOf(span.from), pageOf(span.to))}`
}

export const isHalfHours = (n) => Number.isFinite(n) && n >= 0 && Number.isInteger(n * 2)

/**
 * Text as /apply keeps it: the server's cleanText (app/server/readerChecks.js) drops control, format and lone surrogate
 * characters and what XML 1.0 refuses, then normalises to NFC, collapses whitespace and trims. Mirrored here because web
 * code may not import the server; both test files hold the same table of cases (CLEAN_CASES), so a change there must be
 * made here too.
 */
export const cleaned = (s) => String(s ?? '')
  .replace(/[\p{Cc}\p{Cf}\p{Cs}\uFFFE\uFFFF]/gu, '')
  .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
  .normalize('NFC').replace(/\s+/g, ' ').trim()
// Same test as the server's hasExpression: invisible characters between "$" and "{" do not hide it.
const hasExpression = (text) => /[$#]\{/.test(cleaned(text))
const OPTION_MAX = 200

/** What /apply would refuse in a form field, and which input it is about; null when it would take it. */
export function fieldProblem(value) {
  if (!cleaned(value.label)) return { on: 'label', message: 'Nhập nhãn trường' }
  if (hasExpression(value.label)) return { on: 'label', message: 'Nhãn không được chứa "${" hoặc "#{"' }
  // The server looks for expressions in the options of any type, but builds options only for a choice.
  const options = Array.isArray(value.options) ? value.options : []
  if (options.some(hasExpression)) return { on: 'options', message: 'Lựa chọn không được chứa "${" hoặc "#{"' }
  // Judged as /apply stores them, so two options that differ only by spacing or invisible characters are one.
  const kept = options.map(cleaned)
  if (value.type === 'choice' && (kept.length < 2 || kept.length > 20 || new Set(kept).size !== kept.length
    || kept.some((o) => !o || o.length > OPTION_MAX))) {
    return { on: 'options', message: `Cần từ 2 đến 20 lựa chọn khác nhau, mỗi lựa chọn tối đa ${OPTION_MAX} ký tự` }
  }
  return null
}

/**
 * Why a value may not be confirmed as it stands, or null: /apply refuses hours that are not a multiple of 0.5, and a
 * field with an empty label, an expression or a choice without 2 to 20 distinct options.
 */
export function confirmBlock(item, value = item.value) {
  if (item.kind === 'field') {
    const problem = fieldProblem(value)
    return problem ? `${problem.message}; bấm Sửa` : null
  }
  if ('so_gio' in value && !isHalfHours(value.so_gio)) return 'Số giờ phải là bội của 0,5; bấm Dùng giá trị đề xuất hoặc Sửa'
  return 'ten' in value && hasExpression(value.ten) ? 'Tên bước không được chứa "${" hoặc "#{"; bấm Sửa' : null
}

// What each blocking flag points at, judged on the card's value as it is now.
const BLOCKS = {
  'hours-half': (item, v) => !isHalfHours(v.so_gio),
  'choice-options': (item, v) => fieldProblem(v)?.on === 'options',
  'name-expression': (item, v) => (item.kind === 'field' ? Boolean(fieldProblem(v)) : hasExpression(v.ten)),
}
/** A flag is blocking (✕) while what it points at stops Xác nhận; every other flag is a warning (!). */
export const flagBlocks = (flag, item, value) => Boolean(BLOCKS[flag.code]?.(item, value))

const DUPLICATE = 'label-duplicate'
const DUPLICATE_SAYS = 'Trường này trùng nhãn với trường khác: hãy ghi rõ của ai'
/**
 * The server flags fields whose labels are the same, as read; the person may rename one, or drop it. So the flag is
 * worked out again from the kept fields as they are now, compared as the server compares (case and spacing aside).
 * Items stay the same objects when nothing changes.
 */
export function liveFlags(items, decisions) {
  const fields = items.filter((i) => i.kind === 'field')
  if (!fields.length) return items
  const labelOf = (i) => cleaned((decisions[i.key]?.value ?? i.value).label).toLowerCase()
  const kept = fields.filter((i) => decisions[i.key]?.action !== 'reject')
  const count = new Map()
  for (const i of kept) count.set(labelOf(i), (count.get(labelOf(i)) ?? 0) + 1)
  const next = items.map((i) => {
    if (i.kind !== 'field') return i
    const dup = decisions[i.key]?.action !== 'reject' && count.get(labelOf(i)) > 1
    const had = i.flags.some((f) => f.code === DUPLICATE)
    if (dup === had) return i
    const flags = i.flags.filter((f) => f.code !== DUPLICATE)
    return { ...i, flags: dup ? [...flags, { code: DUPLICATE, message: DUPLICATE_SAYS }] : flags }
  })
  return next.every((i, at) => i === items[at]) ? items : next
}

// The first bytes /readings checks for each type (app/server/routes/readings.js MAGIC); mirrored, since web may not import it.
const MAGIC = { 'application/pdf': [0x25, 0x50, 0x44, 0x46, 0x2d], [DOCX]: [0x50, 0x4b, 0x03, 0x04] }
/** Whether a file's first bytes match the type its name claims, so a renamed file is caught before it is sent. */
export const fileLooksLike = (bytes, type) => Boolean(MAGIC[type]) && MAGIC[type].every((b, i) => bytes[i] === b)

/**
 * Where a block of lit rows should move by (positive: down the text) so its middle sits in the middle of the visible band
 * lo..hi; a block taller than the band shows its top instead.
 */
export const centreShift = ({ top, bottom, lo, hi }) => (bottom - top > hi - lo ? top - lo : (top + bottom) / 2 - (lo + hi) / 2)

export function nameProblem(name) {
  // Judged as /apply stores it, so a name of invisible characters only is empty.
  if (!cleaned(name)) return 'Nhập tên bước'
  return hasExpression(name) ? 'Tên bước không được chứa "${" hoặc "#{"' : null
}

/**
 * A form field as Lưu saves it. A field that is no longer a choice saves empty options: /apply merges an edit into the
 * stored value, so leaving the key out would keep options the person can no longer see, and /apply would refuse them.
 */
export const toSave = (value) => (value.type === 'choice' ? value : { ...value, options: [] })

/** The holder slots /apply fills in place, with the type it gives each, whatever the field was read as. */
export const HOLDER_TYPES = { holderName: 'text', holderBirthDate: 'date' }
/** A field as /apply builds it when it fills a holder slot: text or date and required, whatever it was read as. */
export const asHolder = (value, slot) => (slot ? { ...value, type: HOLDER_TYPES[slot], required: true } : value)
export const HOLDER_NAMES = { holderName: 'Họ tên người được cấp giấy', holderBirthDate: 'Ngày sinh người được cấp giấy' }

/** Gives a field a holder slot (or none, with null): a field holds at most one slot, and a slot held elsewhere is not taken. */
export function setHolder(holder, key, choice) {
  if (choice && holder[choice] && holder[choice] !== key) return holder
  const rest = Object.fromEntries(Object.entries(holder).filter(([, k]) => k !== key))
  return choice ? { ...rest, [choice]: key } : rest
}

/** The holder slots /apply may get: only for a certificate, and only on fields still kept, as /apply refuses any other. */
export function holderBody({ items, decisions, holder, issuesCertificate }) {
  if (!issuesCertificate) return {}
  const kept = new Set(keptFields(items, decisions).map((i) => i.key))
  return Object.fromEntries(Object.entries(holder).filter(([id, key]) => Object.hasOwn(HOLDER_TYPES, id) && kept.has(key)))
}

const plainWords = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase()
const PERSON = /^(.*)\(([^()]*)\)\s*$/
// Trailing notes on how to fill a field, never a person.
const NOT_PEOPLE = /^(neu co|ghi bang chu)$/
const personOf = (label) => PERSON.exec(String(label ?? ''))?.[2].trim() || null
const baseOf = (label) => plainWords(PERSON.exec(String(label ?? ''))?.[1]).replace(/[^a-z0-9]+/g, ' ').trim()

/**
 * The two people of a form read in two columns, from the trailing "(…)" of its labels ("Họ tên (Bên nữ)"), the same
 * tail the server keeps in field ids. Two groups of at least two labels count when they ask for some of the same
 * things (the same label before the "(…)"), so a form's notes such as "(nếu có)" are not taken for people.
 * shortcut: a form that names people without parentheses ("tên mẹ", "tên cha"), or has a third such group, asks
 * nothing; read the columns from the document's table if real forms need it.
 */
export function peopleOf(items) {
  const groups = new Map()
  for (const item of items) {
    const person = item.kind === 'field' ? personOf(item.value.label) : null
    if (!person || NOT_PEOPLE.test(plainWords(person).replace(/\s+/g, ' '))) continue
    groups.set(person, [...(groups.get(person) ?? []), baseOf(item.value.label)])
  }
  const repeated = [...groups].filter(([, bases]) => bases.length >= 2)
  const people = repeated.filter(([person, bases]) => repeated.some(([other, theirs]) => other !== person && bases.some((b) => theirs.includes(b))))
  return people.length === 2 ? people.map(([person]) => person) : []
}

/**
 * Once the person says who gets the certificate, that person's name and birth date fields are proposed for the free
 * slots. Each proposal shows on its card, where it can be changed; a slot already given, or a field already holding
 * one, is left as it is.
 */
export function proposeHolder(items, decisions, holder, person) {
  const mine = keptFields(items, decisions).filter((i) => personOf(i.value.label) === person)
  const valueOf = (i) => decisions[i.key]?.value ?? i.value
  const pick = (test) => mine.find((i) => test(valueOf(i), plainWords(valueOf(i).label)))?.key
  let next = holder
  // "Họ, chữ đệm, tên" before any other name ("Tên gọi khác").
  const name = pick((v, words) => v.type === 'text' && /\bho\b/.test(words) && /\bten\b/.test(words))
    ?? pick((v, words) => v.type === 'text' && /\bten\b/.test(words))
  const born = pick((v, words) => v.type === 'date' && /\bsinh\b/.test(words))
  if (name && !next.holderName && !Object.values(next).includes(name)) next = setHolder(next, name, 'holderName')
  if (born && !next.holderBirthDate && !Object.values(next).includes(born)) next = setHolder(next, born, 'holderBirthDate')
  return next
}

// The branch hangs off a Công chức step before the sign step (the last Lãnh đạo kept), as flowErrors requires; the role
// that counts is the one the person left, not the one the AI read.
export function branchSteps(items, decisions) {
  const kept = items
    .filter((i) => i.kind === 'step')
    .map((i, at) => ({ item: i, number: at + 1, value: decisions[i.key]?.value ?? i.value }))
    .filter(({ item }) => decisions[item.key]?.action !== 'reject')
  const sign = kept.findLastIndex(({ value }) => value.vai === 'lanh-dao')
  return kept
    .filter(({ value }, at) => value.vai === 'cong-chuc' && (sign < 0 || at < sign))
    .map(({ item, number, value }) => ({ key: item.key, number, ten: value.ten }))
}

// The server suggests the step by its code, but /apply names the step by its item key.
export function branchDefault(branch, items, decisions) {
  const code = branch.value.suggest?.buoc
  const step = items.find((i) => i.kind === 'step' && i.value.ma === code)
  return step && branchSteps(items, decisions).some((s) => s.key === step.key) ? step.key : null
}

/** A kept branch whose step was dropped, moved off Công chức or left after the sign step would only fail at /apply, so it goes back to undecided. */
export function dropStaleBranch(items, decisions) {
  const branch = items.find((i) => i.kind === 'branch')
  const d = branch && decisions[branch.key]
  if (!d || d.action === 'reject' || branchSteps(items, decisions).some((s) => s.key === d.value.buoc)) return decisions
  const { [branch.key]: _, ...rest } = decisions
  return rest
}

export function nextKey(keys, current, direction) {
  if (!keys.length) return null
  const at = keys.indexOf(current)
  if (at < 0) return keys[0]
  return keys[Math.min(keys.length - 1, Math.max(0, at + (direction === 'down' ? 1 : -1)))]
}

const EDIT_KEYS = new Set(['e', 'E', 'F2'])

/**
 * What a key does on a card (DESIGN 6, Keyboard). Arrows, Enter, E, F2 and Delete act only when the card itself has
 * focus, so a field inside keeps its own keys; Esc leaves an edit from anywhere in the card. Enter does what the card's
 * Xác nhận does, except on a flagged card, which only its own button confirms: there it says the first flag.
 */
export function cardKey({ key, onCard, modified, composing, ready, state, pending, blocked, flagged }) {
  if (modified || composing) return null
  if (key === 'Escape') return state === 'editing' ? 'cancel' : null
  if (!onCard) return null
  if (key === 'ArrowDown') return 'down'
  if (key === 'ArrowUp') return 'up'
  if (!ready || state === 'editing' || state === 'dropped') return null
  if (EDIT_KEYS.has(key)) return 'edit'
  if (key === 'Delete') return 'drop'
  if (key !== 'Enter' || state !== 'rest') return null
  // Xác nhận reopens a kept draft before anything else: reopening is not confirming, and the draft may lift the block.
  if (pending) return 'resume'
  if (flagged) return 'say-flag'
  return blocked ? 'say-block' : 'confirm'
}

// The card list is one Tab stop: the card focused last, or the first one.
export const tabStop = (keys, last) => (keys.includes(last) ? last : keys[0] ?? null)

/**
 * Below 1024px only one pane shows. "Kết quả" opens by itself once, for the first card or an empty result, and on every
 * error, which would otherwise stay in a hidden pane, neither seen nor heard.
 */
export const showResultNow = ({ status, items, shown }) => status === 'error' || (!shown && (items > 0 || status === 'done'))

// The verification branch is not counted as a step, so a reading of only that branch is not "nothing found".
export const emptySentence = ({ unit, branch }) =>
  (branch ? `AI chỉ tìm thấy nhánh xác minh, không tìm thấy ${unit} nào trong tài liệu này` : `AI không tìm thấy ${unit} nào trong tài liệu này`)

export const doneSentence = ({ count, unit, over, branch = false }) => {
  if (!count) return emptySentence({ unit, branch })
  const said = `Đã đọc xong ${count} ${unit}`
  return over ? `${said}. Còn ${over} bước vượt quá 12; hãy bỏ bớt trước khi áp dụng` : said
}

// A live region speaks only when its text changes, so the same sentence said twice gets a trailing no-break space.
export const sayAgain = (prev, text) => (prev === text ? `${text} ` : text)

const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i
const GENERIC = 'Không thực hiện được yêu cầu này. Thử lại, hoặc chọn tệp khác.'

// An English or bare "Lỗi 400" message is a framework default, not something a designer can act on.
const serverSentence = (message) => {
  const text = String(message ?? '').trim()
  return text && !/^Lỗi \d+$/.test(text) && VIETNAMESE.test(text) ? text : GENERIC
}

export function readerHttpMessage(error) {
  const { status } = error
  if (!status) return 'Không kết nối được máy chủ.'
  if (status === 401) return 'Phiên đăng nhập đã hết, hãy đăng nhập lại.'
  if (status === 413) return 'Tệp lớn hơn 10 MB. Hãy nén hoặc tách tài liệu.'
  if (status === 429) return 'Bạn thao tác hơi nhanh, đợi một phút rồi thử lại.'
  if (status >= 500) return 'Máy chủ đang bận hoặc tạm dừng, thử lại sau ít phút.'
  return serverSentence(error.message)
}

/**
 * A new answer to "Ai nhận giấy chứng nhận?": the slots the last answer proposed and the person left as they were are
 * freed, then the new person's fields are proposed. Returns the slots, what this answer proposed, and what it freed.
 */
export function answerHolder(items, decisions, holder, proposed, person) {
  const freed = Object.fromEntries(Object.entries(proposed).filter(([id, key]) => holder[id] === key))
  const released = Object.fromEntries(Object.entries(holder).filter(([id]) => !(id in freed)))
  const next = proposeHolder(items, decisions, released, person)
  const added = Object.fromEntries(Object.entries(next).filter(([id, key]) => released[id] !== key))
  return { holder: next, proposed: added, freed: Object.fromEntries(Object.entries(freed).filter(([id, key]) => next[id] !== key)) }
}

/** Hoàn tác of a dropped field gives back the slot it held, unless another field has taken it since (heldBy). */
export function restoreHolder(holder, key, slot) {
  if (holder[slot] && holder[slot] !== key) return { holder, heldBy: holder[slot] }
  return { holder: setHolder(holder, key, slot), heldBy: null }
}
