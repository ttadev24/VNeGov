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
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const minutes = (h, m) => Number(h) * 60 + Number(m)

function parseSpans(text) {
  const spans = text.split(',').map((part) => {
    const m = /^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/.exec(part.trim())
    if (!m || Number(m[1]) > 23 || Number(m[3]) > 23 || Number(m[2]) > 59 || Number(m[4]) > 59) {
      throw new Error(`WORK_HOURS không hợp lệ: "${part.trim()}" (dạng đúng: 07:30-11:30,13:30-17:00)`)
    }
    return { from: minutes(m[1], m[2]), to: minutes(m[3], m[4]) }
  }).sort((a, b) => a.from - b.from)
  spans.forEach((s, i) => {
    if (s.from >= s.to) throw new Error('WORK_HOURS không hợp lệ: giờ bắt đầu phải trước giờ kết thúc')
    if (i > 0 && spans[i - 1].to > s.from) throw new Error('WORK_HOURS không hợp lệ: các khoảng giờ chồng nhau')
  })
  return spans
}

function parseDays(text) {
  const days = new Set()
  for (const part of text.split(',')) {
    const m = /^([1-7])(?:-([1-7]))?$/.exec(part.trim())
    if (!m || (m[2] && Number(m[2]) < Number(m[1]))) {
      throw new Error(`WORK_DAYS không hợp lệ: "${part.trim()}" (1 = thứ Hai ... 7 = Chủ nhật, ví dụ 1-5)`)
    }
    for (let d = Number(m[1]); d <= Number(m[2] ?? m[1]); d++) days.add(d)
  }
  return days
}

/** The working calendar from WORK_HOURS, WORK_DAYS and WORK_TZ; throws a Vietnamese Error on bad settings. */
export function loadWorkCalendar(env = process.env) {
  const spans = parseSpans(env.WORK_HOURS || '07:30-11:30,13:30-17:00')
  const days = parseDays(env.WORK_DAYS || '1-5')
  const tz = env.WORK_TZ || 'Asia/Ho_Chi_Minh'
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
  } catch {
    throw new Error(`WORK_TZ không hợp lệ: "${tz}" (ví dụ Asia/Ho_Chi_Minh)`)
  }
  return { days, spans, tz, dayHours: spans.reduce((sum, s) => sum + (s.to - s.from), 0) / 60 }
}

// shortcut: dùng độ lệch múi giờ tại thời điểm bắt đầu cho cả phép tính (múi giờ không có DST như Asia/Ho_Chi_Minh), nâng cấp khi cần múi có DST
function offsetMs(date, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(date).map((x) => [x.type, Number(x.value)]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(date.getTime() / 1000) * 1000
}

/** Working spans from the local day of `localMs` onwards, as { start, end } in local-clock milliseconds. */
function* workSpans(localMs, cal) {
  for (let day = Math.floor(localMs / DAY) * DAY; ; day += DAY) {
    if (!cal.days.has((new Date(day).getUTCDay() + 6) % 7 + 1)) continue
    for (const s of cal.spans) yield { start: day + s.from * MINUTE, end: day + s.to * MINUTE }
  }
}

/** The instant `hours` working hours after `start` (0 returns `start` unchanged). */
export function addWorkingHours(start, hours, cal) {
  if (!Number.isFinite(hours) || hours < 0) throw new Error(`Số giờ làm việc không hợp lệ: ${hours}`)
  if (hours === 0) return start
  const off = offsetMs(start, cal.tz)
  let left = hours * HOUR
  for (const span of workSpans(start.getTime() + off, cal)) {
    const from = Math.max(span.start, start.getTime() + off)
    if (from >= span.end) continue
    if (span.end - from >= left) return new Date(from + left - off)
    left -= span.end - from
  }
}

/** Working hours from `from` to `to`; 0 when `to` is not after `from`. */
export function workingHoursBetween(from, to, cal) {
  if (to <= from) return 0
  const off = offsetMs(from, cal.tz)
  const a = from.getTime() + off
  const b = to.getTime() + off
  let total = 0
  for (const span of workSpans(a, cal)) {
    if (span.start >= b) break
    total += Math.max(0, Math.min(span.end, b) - Math.max(span.start, a))
  }
  return total / HOUR
}

/** Working hours left until `due`: positive before it, negative once overdue. */
export function remainingWorkingHours(now, due, cal) {
  return due > now ? workingHoursBetween(now, due, cal) : 0 - workingHoursBetween(due, now, cal) // 0 - x avoids -0
}
