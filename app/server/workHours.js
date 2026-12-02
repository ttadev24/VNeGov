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
