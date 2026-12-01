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

/** An ISO day as people in Vietnam write it, dd/mm/yyyy. */
export const dmy = (day) => day.split('-').reverse().join('/')

/** The ISO day `n` days after `day`. */
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** How many days ahead the end of a law counts as near. */
export const SOON_DAYS = 120

// A law applies from its effective day itself; the day is Vietnam's, so a law due on 01/3 binds from 00:00 ICT, not 07:00.
export const todayVN = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })

// ISO dates compare as strings. A law with no date is treated as in force: only a date can postpone it.
export const inForce = (effectiveFrom, today) => !effectiveFrom || effectiveFrom <= today

// effective_to is the last day the law applies, so it still binds on that day. A row from a cache older than the column has
// no effective_to and reads as open-ended, the same as a law with no end day.
export const lawInForce = (law, today) => inForce(law.effective_from, today) && (!law.effective_to || today <= law.effective_to)

// Expired is tested first: a law whose dates contradict each other must not read as merely waiting for its day.
export const lawStatus = (law, today) => {
  if (law.effective_to && today > law.effective_to) return 'expired'
  return inForce(law.effective_from, today) ? 'ok' : 'pending'
}
