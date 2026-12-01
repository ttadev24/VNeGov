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
const HOUR = 3_600_000
const HOURS_PER_DAY = 24

const span = (hours) => (hours < HOURS_PER_DAY ? `${hours} giờ` : `${Math.floor(hours / HOURS_PER_DAY)} ngày`)

/**
 * The clock on a queue card: how long until dueAt, or how long past it, as { text, tone }. Under a day it counts hours and warns;
 * from a day up it counts days. A late question is tone 'late'.
 */
export function dueLabel(dueAt, now = new Date()) {
  const due = new Date(dueAt).getTime()
  const at = new Date(now).getTime()
  if (Number.isNaN(due) || Number.isNaN(at)) return { text: 'Chưa có hạn', tone: 'ok' }
  if (due < at) return { text: `Quá hạn ${span(Math.max(1, Math.floor((at - due) / HOUR)))}`, tone: 'late' }
  const hours = Math.max(1, Math.ceil((due - at) / HOUR))
  return { text: `Còn ${span(hours)}`, tone: hours < HOURS_PER_DAY ? 'warn' : 'ok' }
}
