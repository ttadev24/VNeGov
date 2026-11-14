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
// The three columns of the department queue. A question waiting for the citizen's reply stays in "Đang soạn": it is still the officer's.
export const LANES = [
  { key: 'moi', title: 'Mới', statuses: ['moi'], empty: 'Chưa có câu hỏi mới.' },
  { key: 'soan', title: 'Đang soạn', statuses: ['dang-soan', 'cho-dan'], empty: 'Không có câu nào đang soạn.' },
  { key: 'duyet', title: 'Chờ duyệt', statuses: ['cho-duyet'], empty: 'Không có câu nào chờ duyệt.' },
]

export const lanesOf = (rows) => LANES.map((lane) => ({ ...lane, rows: rows.filter((r) => lane.statuses.includes(r.status)) }))

export const SOURCE_LABEL = { 'tro-ly': 'Trợ lý thiếu căn cứ', 'nguoi-dan': 'Người dân hỏi' }

const REASON_CODE = { 'no-basis': 'Trợ lý chưa có căn cứ để trả lời' }
/** Why the assistant handed a question up, in words: a known code is named, an unknown bare code is left out (DESIGN.md section 6). */
export const reasonText = (reason) => {
  if (typeof reason !== 'string' || !reason.trim()) return ''
  return REASON_CODE[reason] ?? (/^[a-z0-9-]+$/.test(reason) ? '' : reason)
}

const HOUR = 3600 * 1000
/** How long a question has waited since it came, for the queue card: hours on the first day, then days. */
export const waitLabel = (createdAt, now) => {
  const waited = now.getTime() - new Date(createdAt).getTime()
  if (!createdAt || Number.isNaN(waited)) return ''
  if (waited < HOUR) return 'Chờ dưới 1 giờ'
  if (waited < 24 * HOUR) return `Chờ ${Math.floor(waited / HOUR)} giờ`
  return `Chờ ${Math.floor(waited / (24 * HOUR))} ngày`
}

// The statuses the API accepts in ?status=, with the name of the lane they belong to.
export const STATUS_FILTER = { moi: 'Mới', 'dang-soan': 'Đang soạn', 'cho-dan': 'Chờ người dân trả lời', 'cho-duyet': 'Chờ duyệt' }
