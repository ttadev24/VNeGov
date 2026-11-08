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
const TONE = { ok: 'ok', 'sap-het': 'warn', 'qua-han': 'danger' }

/** The words and tone of a step's deadline clock; the tone follows the server's state, so the two never disagree. */
export function clockLabel({ remainingHours, clock }) {
  if (!TONE[clock] || typeof remainingHours !== 'number') return null
  const overdue = clock === 'qua-han'
  // Whole hours round down, so the clock never promises more time than is left; an overdue task is late by at least a minute.
  const minutes = Math.max(overdue ? 1 : 0, Math.round(Math.abs(remainingHours) * 60))
  const amount = minutes < 60 ? `${minutes} phút` : `${Math.floor(minutes / 60)} giờ`
  return { text: `${overdue ? 'Quá hạn' : 'Còn'} ${amount}`, tone: TONE[clock] }
}
