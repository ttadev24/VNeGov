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

/** The newest reading of `kind` still waiting for the officer: not applied and not dropped. The list comes newest first. */
export const openReading = (rows, kind = 'form') => rows.find((r) => r.kind === kind && r.applied_at == null && r.dismissed_at == null) ?? null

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
