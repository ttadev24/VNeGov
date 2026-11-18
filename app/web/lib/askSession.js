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
import { MARKER, dots } from './blocks.js'
import { deadlineText } from './checklistView.js'

export const SESSION_START_KEY = 'vnegov.phien'
export const NEW_CONVERSATION_KEYS = ['chat', 'officer-marks']
export const END_SESSION_KEYS = [...NEW_CONVERSATION_KEYS, 'vnegov.giay', 'vnegov.phieu', 'vnegov.hoi', SESSION_START_KEY]

/** Removes each key on its own, so one that cannot be removed (blocked storage) does not stop the others. */
export function clearKeys(keys, storage = globalThis.sessionStorage) {
  for (const key of keys) {
    try {
      storage?.removeItem(key)
    } catch { /* the page shows what is left on the next load */ }
  }
}

/** When this tab's session started: the mark saved by the first call, so the codes sent since can be told from earlier ones. Broken storage gives the time of the call. */
export function sessionStart(storage = globalThis.sessionStorage, now = () => new Date().toISOString()) {
  try {
    const saved = storage?.getItem(SESSION_START_KEY)
    if (saved) return saved
    const mark = now()
    storage?.setItem(SESSION_START_KEY, mark)
    return mark
  } catch {
    return now()
  }
}

/** The questions the person asked, numbered for the "Đã hỏi" list: typed text and photos, never a tapped choice. */
export const askedTurns = (messages) => messages
  .filter((m) => m.role === 'user' && !m.choice)
  .map((m, i) => ({ id: m.id, n: i + 1, label: m.files?.length ? `Ảnh: ${m.text || m.files[0].name}` : m.text }))

/** How many different papers were read in this session: those in the chat plus those the tab still keeps. */
export function paperCount(messages, kept) {
  const sources = new Set(kept.map((p) => p.source))
  for (const m of messages) {
    if (m.kind !== 'papers') continue
    for (const item of m.items ?? []) if (item.state === 'paper') sources.add(item.source)
  }
  return sources.size
}

/** "2 câu hỏi, 1 giấy tờ đã đọc"; a part that is zero is left out, and the whole is empty when both are. */
export const sessionCountText = (questions, papers) => [questions ? `${questions} câu hỏi` : '', papers ? `${papers} giấy tờ đã đọc` : ''].filter(Boolean).join(', ')

/** Splits the codes this device remembers into those sent since the session started and the earlier ones, keeping their order. */
export function splitCodes(codes, since) {
  const start = Date.parse(since)
  const session = []
  const earlier = []
  for (const c of codes) (Date.parse(c.at) >= start ? session : earlier).push(c)
  return { session, earlier }
}

/** An answer as plain text for the clipboard: the [n] markers are dropped, and the basis lines follow so the sources are not lost. */
export function copyText({ text, blocks }) {
  const body = String(text ?? '').replace(new RegExp(`[ \\t]*${MARKER.source}`, 'g'), '').trim()
  const basis = blocks?.find((b) => b.type === 'basis')?.items ?? []
  return basis.length ? `${body}\n\n${basis.map(({ n, label }) => `Căn cứ ${n}: ${label}`).join('\n')}` : body
}

const RECEIPT_TIME = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric', hourCycle: 'h23' })

/** "13:05, 17/11/2026": the time and day in Việt Nam, as the receipt shows and the receipt file writes them. */
export function receiptWhen(at) {
  const p = Object.fromEntries(RECEIPT_TIME.formatToParts(at).map(({ type, value }) => [type, value]))
  return `${p.hour}:${p.minute}, ${p.day}/${p.month}/${p.year}`
}

/** The text of the receipt file: the end time and the codes only, never a question, a photo or a value read from a paper. */
export function receiptText({ at, sheets, sent }) {
  return [
    'Biên nhận phiên hỏi VNeGov',
    `Kết thúc lúc ${receiptWhen(at)}`,
    ...sheets.map(({ code }) => `Phiếu chuẩn bị: ${code}`),
    ...sent.map(({ code }) => `Câu hỏi gửi Sở: ${code}`),
  ].join('\n')
}

/** The procedure the newest answer or paper reply is about, with its fee, deadline and required papers from the procedure list; null when none is found. */
export function nextStepService(messages, services) {
  const code = messages.findLast((m) => m.role === 'bot' && (m.result?.serviceCode || m.reply?.serviceCode))
  const serviceCode = code?.result?.serviceCode || code?.reply?.serviceCode
  const service = services.find((s) => s.code === serviceCode)
  if (!service) return null
  const line = []
  if (service.price === 0) line.push({ key: 'fee', label: 'Lệ phí', value: 'Miễn phí' })
  else if (typeof service.price === 'number') line.push({ key: 'fee', label: 'Lệ phí', value: `${dots(service.price)} đồng` })
  if (service.processingTime) line.push({ key: 'time', label: 'Thời hạn', value: deadlineText({ iso: service.processingTime }).figure })
  const required = (service.documentsRequired ?? []).filter((d) => d.required).length
  if (required) line.push({ key: 'papers', label: 'Hồ sơ', value: `${required} giấy bắt buộc` })
  return { code: service.code, name: service.name, line: line.filter((l) => l.value) }
}

/** A question can be edited only when the person typed it: not a tapped choice or suggestion, not a photo. */
export const canEdit = (m) => m.role === 'user' && Boolean(m.text) && !m.files?.length && !m.choice && !m.suggested

const RETRY_FIELDS = ['question', 'history', 'wardCode', 'serviceCode', 'prevServiceCode', 'facts', 'clarifyRounds', 'replyTo', 'wardReply', 'withPhotos']

/** What /public/ask took for the bot turn `m`, to send again: only the fields of the request, those the turn has. */
export const requestOf = (m) => Object.fromEntries(RETRY_FIELDS.filter((k) => m[k] !== undefined).map((k) => [k, m[k]]))

/** The chat without the turn `id` and every turn after it (ids only grow). */
export const dropFrom = (messages, id) => messages.filter((m) => m.id < id)

/** The question being edited after the box holds `text`: emptying the box drops the edit, so words typed afterwards are a new question and delete nothing. */
export const stillEditing = (editingId, text) => (text.trim() === '' ? null : editingId)

/** What sending `text` does to the chat: while a question is being edited, the old pair goes only when the new words are not empty. */
export function editSend(messages, editingId, text) {
  const ask = text.trim() !== ''
  return { messages: ask && editingId !== null ? dropFrom(messages, editingId) : messages, ask }
}

/**
 * How far down the page scrolls so a new turn shows in the band between the session bar and the ask box (`band`, window
 * coordinates): its end just above the box, or its top just under the bar when it is taller than the band. It only goes down, and
 * not at all once the turn's top has passed the band's top, so a person reading inside a turn is never moved.
 */
export function revealDelta(turn, band) {
  if (turn.bottom <= band.bottom) return 0
  return Math.max(0, Math.min(turn.bottom - band.bottom, turn.top - band.top))
}
