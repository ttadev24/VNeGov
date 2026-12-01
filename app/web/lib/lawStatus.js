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
import { formatDay, isValidDay, todayVN } from './asOf.js'
import { crosswalkRows } from './evidence.js'
import { dayAfter } from './workshop.js'

// Copied from app/server/crosswalk.js and the status words of app/server/ld.js: web/ may not import server/.
const CROSSWALK = { from: 'luat-ho-tich-2014', to: 'luat-ho-tich-2026', toName: 'Luật Hộ tịch 2026' }
const SERVER_STATUS = { 'con-hieu-luc': 'ok', 'chua-hieu-luc': 'pending', 'het-hieu-luc': 'expired' }
const SHOWN = {
  ok: { tone: 'ok', mark: '✓' },
  pending: { tone: 'warn', mark: '!' },
  expired: { tone: 'bad', mark: '✕' },
  unknown: { tone: 'warn', mark: '!' },
}

const isArticle = (node) => node !== null && typeof node === 'object' && [node['@type']].flat().includes('Legislation') && Boolean(node.isPartOf)
const given = (value) => value !== undefined && value !== null

// A law's own days may precede 2020, so this is a calendar check without the range of the "Xem như ngày" control.
function calendarDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null
}

// The words of each state; the ended one names the day after validThrough, because validThrough is the last day still in force.
function words(status, from, through) {
  if (status === 'ok') return 'Còn hiệu lực'
  if (status === 'unknown') return 'Chưa rõ hiệu lực'
  if (status === 'pending') return from ? `Chưa có hiệu lực, từ ${formatDay(from)}` : 'Chưa có hiệu lực'
  const next = through ? dayAfter(through) : ''
  return next ? `Hết hiệu lực từ ${next}` : 'Hết hiệu lực'
}

/**
 * The chip of a law article for the day viewed: { label, tone, mark, status }, or null when the node is not an article or states
 * no validity at all. The status word the server computed for that day (`x:status`) is used when present; otherwise it is worked
 * out from validFrom and validThrough the way server/lawTime.js lawStatus does. A date the page cannot read gives an unknown
 * chip (warning tone), never an in-force one. `day` is only used to derive; a value that is not a valid day means today.
 * @param {object|null} node @param {string|null} [day] @param {Date} [now]
 */
export function legalChip(node, day, now = new Date()) {
  if (!isArticle(node)) return null
  const fromGiven = given(node.validFrom)
  const throughGiven = given(node.validThrough)
  const server = SERVER_STATUS[node['x:status']]
  if (!server && !fromGiven && !throughGiven) return null
  const from = calendarDay(node.validFrom)
  const through = calendarDay(node.validThrough)
  let status = server
  if (!status) {
    const asOf = isValidDay(day) ? day : todayVN(now)
    if ((fromGiven && !from) || (throughGiven && !through)) status = 'unknown'
    else if (through && asOf > through) status = 'expired'
    else if (from && from > asOf) status = 'pending'
    else status = 'ok'
  }
  return { label: words(status, from, through), ...SHOWN[status], status }
}

/**
 * The words that lead the link to the matching article of the new law, or null when the article has no readable last day
 * (validThrough), so the page neither fetches the crosswalk nor draws a line. An article of a law that has not ended yet must not
 * read as already replaced, so it says from which day (the last day + 1) the new law takes over.
 * @param {object|null} node @param {{ status: string }|null} chip what legalChip said for the same node and day
 */
export function replacementLead(node, chip) {
  if (!chip || !isArticle(node) || !calendarDay(node.validThrough)) return null
  if (chip.status === 'expired') return `Điều tương ứng trong ${CROSSWALK.toName}:`
  return `Từ ${dayAfter(node.validThrough)} được thay bằng ${CROSSWALK.toName}:`
}

/** The day the chip speaks for, as dd/mm/yyyy: the day viewed when it is a valid day, else today. */
export const statusDay = (day, now = new Date()) => formatDay(isValidDay(day) ? day : todayVN(now))

/**
 * D15: the day a law page states its status for. A valid `?asOf=` in its address wins over the day viewed (`viewing`, from
 * «Xem như ngày»), so a link to a day shows that day; it is not stored. Today in the address is today (null). An invalid
 * value is ignored.
 */
export function pageDay(search, viewing, now = new Date()) {
  const asked = new URLSearchParams(typeof search === 'string' ? search : '').get('asOf')
  if (!isValidDay(asked)) return viewing
  return asked === todayVN(now) ? null : asked
}

/**
 * The day the as-of banner names on `pathname`: on a law page the day it is stated for (pageDay), with `fromLink` when
 * that day comes from the address rather than the stored day; elsewhere the stored day. `day` null: no banner.
 */
export function bannerDay(pathname, search, stored, now = new Date()) {
  if (typeof pathname !== 'string' || !pathname.startsWith('/id/law/')) return { day: stored, fromLink: false }
  const day = pageDay(search, stored, now)
  return { day, fromLink: day !== stored }
}

/**
 * The articles of the new law that the crosswalk matches to a 2014 article: [{ text, href }], each once, in article order.
 * `rows` are the rows crosswalkRows made; `articleId` is the part of the path after /id/law/ ('luat-ho-tich-2014/dieu-5').
 * Empty for any other law, an annex, or an article with no row that has a new side.
 */
export function crosswalkLinks(rows, articleId) {
  const match = new RegExp(`^${CROSSWALK.from}/dieu-(\\d+)$`).exec(articleId ?? '')
  if (!match || !Array.isArray(rows)) return []
  const number = Number(match[1])
  const targets = rows.filter((r) => r.from?.article === number).flatMap((r) => r.to ?? []).map((t) => t.article)
  return [...new Set(targets)].sort((a, b) => a - b).map((n) => ({ text: `Điều ${n}`, href: `/id/law/${CROSSWALK.to}/dieu-${n}` }))
}

/**
 * The crosswalk of the GET /public/evidence answer, for a page that needs only this part: { status: 'ready', rows } or
 * { status: 'error', reason } when the answer lacks it or it has a shape the page cannot show. Never 'ready' for a broken answer.
 * @param {unknown} payload
 */
export function crosswalkView(payload) {
  try {
    return { status: 'ready', rows: crosswalkRows(payload?.crosswalk) }
  } catch (e) {
    return { status: 'error', reason: e.message }
  }
}
