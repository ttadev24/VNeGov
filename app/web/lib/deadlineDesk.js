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
import { todayVN } from './asOf.js'
import { matchesQuery, timeOf } from './queue.js'

const DAY_MS = 24 * 3600 * 1000
const WIDE_FROM_PEOPLE = 4
// The most questions POST /questions/attach takes in one request.
const ATTACH_BATCH = 20
const OUTCOME_UNKNOWN = 'Chưa rõ câu này đã được gắn hay chưa vì không nhận được kết quả từ máy chủ.'
const UNKNOWN_CASE = 'Chưa rõ hoàn cảnh'
// The server turns a request down with a 4xx before it attaches anything; 408 is a timeout, which says nothing of the kind.
const isRefusal = ({ status }) => status >= 400 && status < 500 && status !== 408

// The groups of the due strip, in the order it shows them.
const GROUPS = [
  { key: 'qua-han', label: 'Quá hạn' },
  { key: 'hom-nay', label: 'Hôm nay' },
  { key: 'mai', label: 'Mai' },
  { key: 'sau', label: 'Sau' },
  { key: 'cho-dan', label: 'Chờ dân' },
]

// Late is counted by the instant, as the clock chip (due.js) and the server count it; only a deadline still ahead is read as a day.
function groupKey(row, now) {
  if (row.status === 'cho-dan') return 'cho-dan'
  const due = timeOf(row.dueAt)
  if (due === Infinity) return 'sau'
  if (due < now.getTime()) return 'qua-han'
  const day = todayVN(new Date(due))
  if (day === todayVN(now)) return 'hom-nay'
  // Vietnam keeps one offset all year, so 24 hours from now is the next calendar day there.
  return day === todayVN(new Date(now.getTime() + DAY_MS)) ? 'mai' : 'sau'
}

/** The open questions by answer deadline, in days of Vietnam: always the five groups, each as { key, label, rows }. */
export function dueGroups(rows, now) {
  const keyed = rows.map((row) => [groupKey(row, now), row])
  return GROUPS.map((group) => ({ ...group, rows: keyed.filter(([key]) => key === group.key).map(([, row]) => row) }))
}

/**
 * The cards of the desk: each cluster with `wide` set for a crowded one, the nearest deadline first, those without one last.
 * `group` is the picked one of dueGroups (or null) and `query` the search words. A card stays, whole, when one of its questions
 * is in that group and matches those words; with neither filter every cluster is a card.
 */
export function deskCards(clusters, rows, { group = null, query = '' } = {}) {
  const byId = new Map(rows.map((row) => [row.id, row]))
  const inGroup = group && new Set(group.rows.map((row) => row.id))
  const filtered = Boolean(inGroup) || Boolean(query.trim())
  const shows = (id) => byId.has(id) && (!inGroup || inGroup.has(id)) && matchesQuery(byId.get(id), query)
  return clusters
    .filter((cluster) => !filtered || cluster.rows.some(shows))
    .map((cluster) => ({ ...cluster, wide: cluster.people >= WIDE_FROM_PEOPLE }))
    .sort((a, b) => timeOf(a.dueAt) - timeOf(b.dueAt) || 0)
}

/**
 * A card of one open question, for the pane when the clusters cannot be read and the table opens a row: the question alone,
 * one person, no knowledge entry.
 */
export const rowCard = (row) => ({
  id: row.id, representative: { id: row.id, code: row.code, question: row.question }, serviceCode: null, people: 1,
  dueAt: row.status === 'cho-dan' ? null : row.dueAt ?? null, rows: [row.id], knowledge: null,
})

/** The ticks a new attach sheet opens with: only the rows of the same case that can be attached. */
export const startTicks = (rows) => new Set(rows.filter((row) => row.same && row.attachable).map((row) => row.id))

/** The ticks after the rows are read again: those set before whose row can still be attached; none is added. */
export const keepTicks = (ticks, rows) => new Set(rows.filter((row) => row.attachable && ticks.has(row.id)).map((row) => row.id))

/** The rows after a send: an attached one leaves, and one that no further send can attach (`final`) is locked. */
export function rowsAfterAttach(rows, results) {
  const byId = new Map(results.map((result) => [result.id, result]))
  return rows.filter((row) => !byId.get(row.id)?.ok).map((row) => (byId.get(row.id)?.final ? { ...row, attachable: false, final: true } : row))
}

/**
 * The lines under a question of the attach sheet: why it cannot be attached, or how its case compares with the approved one. A row
 * a send locked has none: the reason of its failure says why.
 */
export function sheetWords({ attachable, reason, same, differs, unknown, final }) {
  if (final) return []
  if (!attachable) return [reason ? `${reason}, không gắn được` : 'Không gắn được']
  if (same) return ['Cùng thủ tục, cùng hoàn cảnh']
  const lines = differs.map((d) => `Khác: ${d.question} ${d.a} / ${d.b}`)
  return !lines.length || unknown.length ? [...lines, UNKNOWN_CASE] : lines
}

/**
 * Attaches the questions of one confirmation: each id once, in batches the server takes, one after the other. `post(batch)`
 * resolves to the server's results. Returns one result for each question: the server's { id, ok, error?, final? };
 * { id, ok: false, error } with the server's reason when it refused the whole batch, which attached nothing; or
 * { id, ok: false, unknown: true } when no result came for it (a lost connection, a timeout, a server error, an answer that left
 * it out), since it may have been attached. A batch that fails stops no later batch.
 */
export async function attachInBatches(ids, post) {
  const once = [...new Set(ids)]
  const results = []
  for (let at = 0; at < once.length; at += ATTACH_BATCH) {
    const batch = once.slice(at, at + ATTACH_BATCH)
    const answered = await post(batch)
      .then((list) => new Map(list.map((result) => [result.id, result])))
      .catch((e) => new Map(isRefusal(e) ? batch.map((id) => [id, { id, ok: false, error: e.message }]) : []))
    results.push(...batch.map((id) => answered.get(id) ?? { id, ok: false, unknown: true }))
  }
  return results
}

/**
 * What the attach sheet says when its list can never be read, so "Thử lại" could not succeed: why, and what to do. null when the
 * read can be tried again. A 404 is a cluster that went with its oldest question; a 400 is an entry that can no longer be used.
 */
export function deadRead({ status, message }) {
  if (status === 404) return ['Cụm câu hỏi này đã đổi, nên phiếu không đọc được nữa.', 'Chưa câu nào được gắn. Hãy bấm Thôi, rồi mở lại «Phân phát» từ thẻ vừa cập nhật.']
  if (status === 400) return [`${message}.`, 'Chưa câu nào được gắn. Hãy bấm Thôi để về hàng việc.']
  return null
}

/**
 * The line for a sheet that lists fewer questions than its card held at the click, or null: the server groups the open questions
 * again when it reads the list, so one may have been answered, or left the cluster, since the desk was read.
 */
export const fewerRowsLine = (listed, onCard) => (listed < onCard
  ? `Phiếu có ${listed} câu, ít hơn ${onCard} câu trên thẻ vừa bấm, vì cụm đã đổi từ lần đọc trước. Câu không có trong phiếu thì lần này không được gắn.`
  : null)

/** What the row of a question that was not reported attached says. Only a reason the server gave has words for the officer. */
export const failureLine = ({ unknown, error }) => (unknown ? OUTCOME_UNKNOWN : `Chưa gắn được: ${error}`)

/**
 * The card the focus goes back to after the attach sheet: the shown card holding one of `members`, the questions the sheet was
 * opened for, or null when none is shown. `done` are the attached ids; undefined while a cluster of the last read still holds
 * one, so the card is chosen from the desk that stays.
 */
export function cardAfterAttach(clusters, cards, members, done) {
  if (clusters.some((c) => c.rows.some((id) => done.has(id)))) return undefined
  return cards.find((c) => c.rows.some((id) => members.includes(id))) ?? null
}
