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
// The four columns of the department queue. "Làm rõ" holds the clarification stage: the questions the citizen has answered
// (lam-ro) first, those waiting for the citizen (cho-dan) after.
export const LANES = [
  { key: 'moi', title: 'Mới', statuses: ['moi'], empty: 'Chưa có câu hỏi mới.' },
  { key: 'lam-ro', title: 'Làm rõ', statuses: ['lam-ro', 'cho-dan'], empty: 'Không có câu nào đang làm rõ.' },
  { key: 'soan', title: 'Đang soạn', statuses: ['dang-soan'], empty: 'Không có câu nào đang soạn.' },
  { key: 'duyet', title: 'Chờ duyệt', statuses: ['cho-duyet'], empty: 'Không có câu nào chờ duyệt.' },
]

// Within a lane the rows follow the order of its statuses; the sort is stable, so each status keeps the order it came in.
export const lanesOf = (rows) => LANES.map((lane) => ({
  ...lane,
  rows: rows.filter((r) => lane.statuses.includes(r.status)).sort((a, b) => lane.statuses.indexOf(a.status) - lane.statuses.indexOf(b.status)),
}))

/** Where a question of the clarification stage stands, as its chip reads; '' for any other question. */
export function rowNote(row) {
  if (row.status === 'cho-dan') return 'Chờ người dân trả lời'
  if (row.waitExpired) return 'Hết hạn chờ'
  if (row.status === 'lam-ro' && row.citizenWrote) return 'Người dân đã trả lời'
  return ''
}

/** A citizen's note on a question nobody waits on (DESIGN.md section 5, Queue table); the clarification stage has rowNote. */
export const wroteNote = (row) => (row.citizenWrote && (row.status === 'moi' || row.status === 'dang-soan') ? 'Người dân vừa viết' : '')

export const SOURCE_LABEL = { 'tro-ly': 'Trợ lý thiếu căn cứ', 'nguoi-dan': 'Người dân hỏi', 'tien-kiem': 'Từ tiền kiểm' }

const REASON_CODE = { 'no-basis': 'Trợ lý chưa có căn cứ để trả lời' }
/** Why the assistant handed a question up, in words: a known code is named, an unknown bare code is left out (DESIGN.md section 6). */
export const reasonText = (reason) => {
  if (typeof reason !== 'string' || !reason.trim()) return ''
  return REASON_CODE[reason] ?? (/^[a-z0-9-]+$/.test(reason) ? '' : reason)
}

const HOUR = 3600 * 1000
/** How long a question has waited since it came, for the queue card: hours on the first day, then days. */
export const waitLabel = (createdAt, now) => {
  const waited = now.getTime() - new Date(createdAt).getTime()
  if (!createdAt || Number.isNaN(waited)) return ''
  if (waited < HOUR) return 'Chờ dưới 1 giờ'
  if (waited < 24 * HOUR) return `Chờ ${Math.floor(waited / HOUR)} giờ`
  return `Chờ ${Math.floor(waited / (24 * HOUR))} ngày`
}

/** Whether the search words of "Hàng việc" are found in a question or its tracking code; no words match every question. */
export const matchesQuery = (row, query) => !query || `${row.question} ${row.code}`.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi'))

/** A time as a number; one that is missing or unreadable is never reached (new Date(null) would read as 1970). */
export const timeOf = (iso) => {
  const t = iso ? new Date(iso).getTime() : NaN
  return Number.isNaN(t) ? Infinity : t
}
/**
 * The order of the queue table: the earliest deadline first, so the most overdue leads. A question waiting for the citizen has no
 * clock and goes last; a question without a deadline goes after those with one. Equal deadlines keep the oldest question first.
 */
export const byDue = (rows) => [...rows].sort((a, b) =>
  (a.status === 'cho-dan') - (b.status === 'cho-dan') || timeOf(a.dueAt) - timeOf(b.dueAt) || timeOf(a.createdAt) - timeOf(b.createdAt))

// The statuses the API accepts in ?status=, with the name of the lane they belong to.
export const STATUS_FILTER = { moi: 'Mới', 'lam-ro': 'Làm rõ', 'dang-soan': 'Đang soạn', 'cho-dan': 'Chờ người dân trả lời', 'cho-duyet': 'Chờ duyệt' }

const VIEW_KEY = 'vnegov.queueView'
export const VIEWS = ['ban', 'bang', 'cot'] // the desk, the table, the lanes of cards
// The design team's Hàng việc is the list, so a new browser opens on it (DESIGN.md section 5, Queue table).
const DEFAULT_VIEW = 'bang'
/** How "Hàng việc" is shown, remembered in this browser only; the table until the officer picks another view (or when storage is blocked). */
export function queueView(storage = globalThis.localStorage) {
  try {
    const saved = storage?.getItem(VIEW_KEY)
    return VIEWS.includes(saved) ? saved : DEFAULT_VIEW
  } catch {
    return DEFAULT_VIEW
  }
}

export function saveQueueView(view, storage = globalThis.localStorage) {
  try {
    storage?.setItem(VIEW_KEY, view)
  } catch { /* the choice lasts until the page closes */ }
}
