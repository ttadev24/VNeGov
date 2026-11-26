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

export const READER_IDLE = { id: null, name: '', pages: 0, lines: [], items: [], status: 'idle', error: null, done: null }

export function readerReducer(state, event) {
  switch (event?.t) {
    // Clears the previous reading at once, so a failure before any text never shows the old file.
    case 'start':
      return { ...READER_IDLE, name: event.name, status: 'reading' }
    case 'restore': {
      const { t, ...stored } = event
      return { ...READER_IDLE, ...stored, status: 'done', done: { count: stored.items.length } }
    }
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
 * edited, or with an unsaved draft) nor on a value /apply refuses.
 */
export function confirmClean(items, decisions, held = new Set()) {
  let next = decisions
  for (const item of items) {
    if (held.has(item.key) || !bulkConfirmable(item, decisions[item.key]) || confirmBlock(item)) continue
    next = confirm(item, next)
  }
  return next
}

export const keptFields = (items, decisions) => items.filter((i) => i.kind === 'field' && decisions[i.key]?.action !== 'reject')

/**
 * Whether the reading can be applied now, and if not why. held counts the cards being edited or holding an unsaved
 * draft: /apply would get their saved value, and the correction would be lost unseen.
 */
export function canApply({ state, decisions, held = 0 }) {
  const fail = (reason) => ({ ok: false, reason })
  if (state.status !== 'done') return fail('Chưa đọc xong tài liệu')
  if (!state.items.length) return fail('Chưa có mục nào để áp dụng')
  const open = state.items.filter((i) => !decisions[i.key]).length
  if (open) return fail(`Còn ${open} mục chưa xác nhận`)
  if (held) return fail(`Còn ${held} thẻ đang sửa hoặc có thay đổi chưa lưu`)
  if (!state.items.some((i) => decisions[i.key].action !== 'reject')) return fail('Cần giữ ít nhất 1 trường')
  for (const [at, item] of state.items.entries()) {
    const d = decisions[item.key]
    const problem = d.action === 'reject' ? null : fieldProblem(d.value ?? item.value)
    if (problem) return fail(`Trường ${at + 1}: ${problem.message}`)
  }
  return { ok: true, reason: null }
}

/**
 * The server names items by key ("Mục f2"), while the cards are numbered over every field read. The key becomes what
 * the card shows; any other sentence is left as is, with decimals written with a comma.
 */
export function renumberErrors(errors, items) {
  const card = new Map(items.map((i, at) => [i.key, at + 1]))
  return errors.map((e) => String(e)
    .replace(/^Mục ([^\s:]+)(?=[ :])/, (whole, key) => (card.has(key) ? `Trường ${card.get(key)}` : whole))
    .replace(/(\d)\.(\d)/g, '$1,$2'))
}

/**
 * The draft after /apply: the fields /apply built, as they are (the server put the new ones at the end), every other
 * key as the person left it.
 */
export const mergeApplied = (service, result) => ({ ...service, 'x:fields': result.fields })

/** The newest form reading still waiting for the officer: not applied and not dropped. The list comes newest first. */
export const openReading = (rows) => rows.find((r) => r.kind === 'form' && r.applied_at == null && r.dismissed_at == null) ?? null

/** The reading of this kind applied last; the list comes newest read first, which is not always the one applied last. */
export const provenanceOf = (readings, kind = 'form') => readings
  .filter((r) => r.kind === kind && r.applied_at)
  .reduce((best, r) => (!best || r.applied_at > best.applied_at ? r : best), null)

export function applyBody({ items, decisions, context }) {
  const body = {
    items: items.map((i) => {
      const d = decisions[i.key]
      if (!d) throw new Error(`Item ${i.key} has no decision`)
      return d.action === 'edit' ? { key: i.key, action: 'edit', value: d.value } : { key: i.key, action: d.action }
    }),
    context: { fields: context.fields },
  }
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
 * Why a value may not be confirmed as it stands, or null: /apply refuses a field with an empty label, an expression or
 * a choice without 2 to 20 distinct options.
 */
export function confirmBlock(item, value = item.value) {
  const problem = fieldProblem(value)
  return problem ? `${problem.message}; bấm Sửa` : null
}

// What each blocking flag points at, judged on the card's value as it is now.
const BLOCKS = {
  'choice-options': (item, v) => fieldProblem(v)?.on === 'options',
  'name-expression': (item, v) => hasExpression(v.label) || (Array.isArray(v.options) && v.options.some(hasExpression)),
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

// The first bytes the server checks for each type (app/server/routes/readings.js MAGIC); mirrored, since web may not import it.
const MAGIC = { 'application/pdf': [0x25, 0x50, 0x44, 0x46, 0x2d], [DOCX]: [0x50, 0x4b, 0x03, 0x04] }
/** Whether a file's first bytes match the type its name claims, so a renamed file is caught before it is sent. */
export const fileLooksLike = (bytes, type) => Boolean(MAGIC[type]) && MAGIC[type].every((b, i) => bytes[i] === b)

/**
 * Where a block of lit rows should move by (positive: down the text) so its middle sits in the middle of the visible band
 * lo..hi; a block taller than the band shows its top instead.
 */
export const centreShift = ({ top, bottom, lo, hi }) => (bottom - top > hi - lo ? top - lo : (top + bottom) / 2 - (lo + hi) / 2)

/**
 * A form field as Lưu saves it. A field that is no longer a choice saves empty options: /apply merges an edit into the
 * stored value, so leaving the key out would keep options the person can no longer see, and /apply would refuse them.
 */
export const toSave = (value) => (value.type === 'choice' ? value : { ...value, options: [] })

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

export const emptySentence = ({ unit }) => `AI không tìm thấy ${unit} nào trong tài liệu này`

export const doneSentence = ({ count, unit }) => (count ? `Đã đọc xong ${count} ${unit}` : emptySentence({ unit }))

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
