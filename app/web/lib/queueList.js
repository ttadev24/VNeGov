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
import { dueGroups } from './deadlineDesk.js'
import { dueLabel } from './due.js'
import { byDue, timeOf } from './queue.js'

/** How many rows one page of the list holds (DESIGN.md section 5, Queue table). */
export const PER_PAGE = 10

/** The orders of the list, the deadline first: it is the order the work is due in. */
export const SORTS = [
  { key: 'han', label: 'Hạn gần nhất' },
  { key: 'moi-nhat', label: 'Mới nhất' },
  { key: 'cho-lau', label: 'Chờ lâu nhất' },
]

/** The list rows in the order picked; an unknown order is the deadline's. The rows given are left as they are. */
export function sortRows(rows, key) {
  // A question with no readable arrival time goes last in both orders; Infinity minus Infinity would not compare.
  const came = (row) => timeOf(row.createdAt)
  const unknownLast = (a, b) => (came(a) === Infinity) - (came(b) === Infinity)
  const both = (a, b) => came(a) !== Infinity && came(b) !== Infinity
  if (key === 'moi-nhat') return [...rows].sort((a, b) => unknownLast(a, b) || (both(a, b) ? came(b) - came(a) : 0))
  if (key === 'cho-lau') return [...rows].sort((a, b) => unknownLast(a, b) || (both(a, b) ? came(a) - came(b) : 0))
  return byDue(rows)
}

/** The deadline filter of the list: the groups of the due strip, the same words. */
export const DUE_FILTERS = [{ key: 'all', label: 'Tất cả' }, ...dueGroups([], new Date()).map(({ key, label }) => ({ key, label }))]

/** The rows of one deadline group, or every row for 'all'. */
export const byDueGroup = (rows, key, now) => (key === 'all' ? rows : dueGroups(rows, now).find((g) => g.key === key)?.rows ?? rows)

/** One page of the rows: the page is kept within the pages there are; from and to count from 1, both 0 with no row. */
export function pageOf(rows, page, per = PER_PAGE) {
  const pages = Math.max(1, Math.ceil(rows.length / per))
  const current = Math.min(Math.max(1, Math.trunc(page) || 1), pages)
  const start = (current - 1) * per
  const shown = rows.slice(start, start + per)
  return { rows: shown, page: current, pages, total: rows.length, from: shown.length ? start + 1 : 0, to: start + shown.length }
}

/** The page the list keeps after a refresh: the same, or the last one left. */
export const keepPage = (page, rows, per = PER_PAGE) => pageOf(rows, page, per).page

/** The page buttons: the first, the last and the current one with its neighbours; '…' stands for the pages left out. */
export function pageList(page, pages) {
  if (pages <= 5) return Array.from({ length: pages }, (_, i) => i + 1)
  const near = page <= 3 ? [2, 3, 4] : page >= pages - 2 ? [pages - 3, pages - 2, pages - 1] : [page - 1, page, page + 1]
  // "…" stands for two pages or more; a single page left out is shown instead.
  const before = near[0] === 3 ? [2] : near[0] > 3 ? ['…'] : []
  const after = near[2] === pages - 2 ? [pages - 1] : near[2] < pages - 2 ? ['…'] : []
  return [1, ...before, ...near, ...after, pages]
}

/**
 * What opening a row does, as its action reads: a specialist receives a new question, carries on with their own draft and reads
 * a citizen's reply; any other row opens for reading. The server still decides what each person may do.
 */
export function rowAction(row, me) {
  if (row.status === 'moi') return me?.isCv ? 'Tiếp nhận' : 'Xem'
  if (row.status === 'dang-soan' && me?.username && row.draftedBy === me.username) return 'Soạn tiếp'
  if (row.status === 'lam-ro' && row.citizenWrote && me?.isCv) return 'Đọc trả lời'
  return 'Chi tiết'
}

const RECEIVED = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric', hourCycle: 'h23' })
/** When a question came, as "08:42 03/12/2026" in Vietnam; '' when it is missing or unreadable. */
export function receivedAt(iso) {
  const time = timeOf(iso)
  if (time === Infinity) return ''
  const parts = Object.fromEntries(RECEIVED.formatToParts(new Date(time)).map((p) => [p.type, p.value]))
  return `${parts.hour}:${parts.minute} ${parts.day}/${parts.month}/${parts.year}`
}

const late = (row, now) => row.status !== 'cho-dan' && timeOf(row.dueAt) < now.getTime()

/** The line under a lane's count: how many are late, else how near the next deadline is. */
export function laneNote(rows, now) {
  if (!rows.length) return { text: 'Không có câu nào', tone: 'muted' }
  const overdue = rows.filter((r) => late(r, now)).length
  if (overdue) return { text: `${overdue} câu quá hạn`, tone: 'late' }
  const running = rows.filter((r) => r.status !== 'cho-dan' && timeOf(r.dueAt) !== Infinity)
  if (!running.length) return rows.every((r) => r.status === 'cho-dan') ? { text: 'Đang chờ người dân', tone: 'muted' } : { text: 'Chưa có hạn', tone: 'muted' }
  const next = running.reduce((a, b) => (timeOf(a.dueAt) <= timeOf(b.dueAt) ? a : b))
  const { text, tone } = dueLabel(next.dueAt, now)
  return { text: `Gần nhất ${text.charAt(0).toLowerCase()}${text.slice(1)}`, tone }
}

/** The questions of a line of "Cần chú ý" that no lane or deadline filter names on its own, by the line's key. */
export const NOTES = {
  'da-tra-loi': { label: 'Người dân đã trả lời', keep: (r) => r.status === 'lam-ro' && Boolean(r.citizenWrote) },
  'het-han-cho': { label: 'Hết hạn chờ', keep: (r) => Boolean(r.waitExpired) },
}
/** The rows a note keeps; no note, or an unknown one, keeps them all. */
export const byNote = (rows, key) => (NOTES[key] ? rows.filter(NOTES[key].keep) : rows)

/**
 * "Cần chú ý": what the open questions ask of the officer now, each with how many and the filter of the list that shows exactly
 * those questions (`show`: a lane, a deadline group, a note, the officer's own). Only what is there is named; `me` is the signed-in
 * username, whose drafts are counted when it is known.
 */
/** The filter of the list each line of "Cần chú ý" opens, by its key; a link may name one as ?xem=<key> (Bảng điều hành does). */
export const ATTENTION_SHOW = {
  'qua-han': { due: 'qua-han' },
  'hom-nay': { due: 'hom-nay' },
  'da-tra-loi': { note: 'da-tra-loi' },
  'het-han-cho': { note: 'het-han-cho' },
  'cua-ban': { status: 'soan', mine: true },
}

export function attention(rows, now, me) {
  const groups = Object.fromEntries(dueGroups(rows, now).map((g) => [g.key, g.rows.length]))
  const items = [
    { key: 'qua-han', count: groups['qua-han'], text: 'câu đã quá hạn trả lời' },
    { key: 'hom-nay', count: groups['hom-nay'], text: 'câu đến hạn trong hôm nay' },
    { key: 'da-tra-loi', count: byNote(rows, 'da-tra-loi').length, text: 'người dân đã trả lời, chờ soạn tiếp' },
    { key: 'het-han-cho', count: byNote(rows, 'het-han-cho').length, text: 'câu hết hạn chờ người dân' },
    { key: 'cua-ban', count: me ? rows.filter((r) => r.status === 'dang-soan' && r.draftedBy === me).length : 0, text: 'câu bạn đang soạn' },
  ]
  return items.filter((i) => i.count > 0).map((i) => ({ ...i, show: ATTENTION_SHOW[i.key] }))
}

/** How many rows a page of the list may hold; the officer picks one, ten by default. */
export const PAGE_SIZES = [10, 25, 50]

/** The list's own state: the lane tab, the deadline group, only the officer's drafts, a note of "Cần chú ý", the order, the search, the page. */
export const DEFAULT_LIST = { filter: 'all', due: 'all', mine: false, note: null, sort: SORTS[0].key, query: '', page: 1, per: PAGE_SIZES[0] }

const LIST_KEY = 'vnegov.queueList'
const ORDER_KEY = 'vnegov.queueOrder'
const LANE_KEYS = ['all', 'moi', 'lam-ro', 'soan', 'duyet']
const session = () => {
  try {
    return globalThis.sessionStorage ?? null
  } catch {
    return null
  }
}

/**
 * The list as the officer left it in this tab, so opening a question and coming back keeps the place (DESIGN.md section 5, Queue
 * list). Each value is kept only when it is one the list knows; anything else, a broken entry or blocked storage gives the default.
 */
export function readListState(storage = session()) {
  let saved
  try {
    saved = JSON.parse(storage?.getItem(LIST_KEY) ?? 'null')
  } catch {
    return DEFAULT_LIST
  }
  if (!saved || typeof saved !== 'object') return DEFAULT_LIST
  const pick = (key, ok) => (ok(saved[key]) ? saved[key] : DEFAULT_LIST[key])
  return {
    filter: pick('filter', (v) => LANE_KEYS.includes(v)),
    due: pick('due', (v) => DUE_FILTERS.some((f) => f.key === v)),
    mine: pick('mine', (v) => typeof v === 'boolean'),
    note: pick('note', (v) => v === null || Boolean(NOTES[v])),
    sort: pick('sort', (v) => SORTS.some((o) => o.key === v)),
    query: pick('query', (v) => typeof v === 'string'),
    page: pick('page', (v) => Number.isInteger(v) && v >= 1),
    per: pick('per', (v) => PAGE_SIZES.includes(v)),
  }
}

export function saveListState(state, storage = session()) {
  try {
    storage?.setItem(LIST_KEY, JSON.stringify(state))
  } catch { /* the place lasts while the page is open */ }
}

/** The ids of the list in the order it shows them, every page, for the drafting screen's "Câu trước" and "Câu sau". */
export function saveOrder(ids, storage = session()) {
  try {
    storage?.setItem(ORDER_KEY, JSON.stringify(ids.map(String)))
  } catch { /* no neighbours this time */ }
}

/** Where a question stands in the list last shown: { prev, next, index, total } with index from 1, or null when it is not there. */
export function neighbours(id, storage = session()) {
  let ids
  try {
    ids = JSON.parse(storage?.getItem(ORDER_KEY) ?? 'null')
  } catch {
    return null
  }
  if (!Array.isArray(ids)) return null
  const at = ids.indexOf(String(id))
  if (at < 0) return null
  return { prev: ids[at - 1] ?? null, next: ids[at + 1] ?? null, index: at + 1, total: ids.length }
}
