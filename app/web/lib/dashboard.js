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

const ONE = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })
// The minus sign, not a hyphen, so a fall reads as a number.
const signed = (n) => (n > 0 ? `+${ONE.format(n)}` : n < 0 ? `−${ONE.format(-n)}` : '0')
const dirOf = (n) => (n > 0 ? 'up' : n < 0 ? 'down' : 'flat')
const known = (n) => typeof n === 'number' && Number.isFinite(n)

/**
 * How a count moved against the window before, as "+12,8%": null when either count is missing (a server without 'previous') or
 * there was nothing before, since a percent of nothing says nothing.
 */
export function change(current, before) {
  if (!known(current) || !known(before) || before === 0) return null
  const p = Math.round(((current - before) / before) * 1000) / 10
  return { text: `${signed(p)}%`, dir: dirOf(p) }
}

/** How a rate (0 to 1) moved, in percentage points: "+2,1 điểm %"; null when either rate is missing. */
export function pointChange(rate, before) {
  if (!known(rate) || !known(before)) return null
  const p = Math.round((rate - before) * 1000) / 10
  return { text: `${signed(p)} điểm %`, dir: dirOf(p) }
}

/** Today and yesterday of one count of the daily figures (the last two days of the window), and how today moved. */
export function lastTwoDays(byDay, key) {
  const today = byDay.at(-1)?.[key] ?? 0
  const yesterday = byDay.length > 1 ? byDay.at(-2)[key] : null
  return { today, yesterday, change: change(today, yesterday ?? undefined) }
}
