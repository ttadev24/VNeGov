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
import { HttpError, isCalendarDate } from './forms.js'
import { todayVN } from './lawTime.js'

const FIRST_DAY = '2020-01-01'
const LAST_DAY = '2040-12-31'

// Only a missing value means "today": a malformed day must not quietly answer for another day, as that would show a wrong law.
export function parseAsOf(value, now = new Date()) {
  if (value === undefined || value === null || value === '') return todayVN(now)
  if (typeof value !== 'string' || !isCalendarDate(value) || value < FIRST_DAY || value > LAST_DAY) {
    throw new HttpError(400, 'Ngày xem không hợp lệ: cần dạng năm-tháng-ngày từ 2020 đến 2040')
  }
  return value
}
