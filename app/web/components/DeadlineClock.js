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
import { clockLabel } from '../lib/clock.js'
import { fmtDate } from '../lib/helpers.js'

const STATUS = { ok: 'Đúng hạn', warn: 'Sắp hết hạn', danger: 'Quá hạn' }
const TIME = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })

// Spans only: the clock sits inside the queue row's button.
export default function DeadlineClock({ due, remainingHours, clock }) {
  const label = clockLabel({ remainingHours, clock })
  if (!label) return null
  return (
    <span className="deadline" data-tone={label.tone}>
      <span className="deadline-figure">{label.text}</span>
      <span className="stamp" data-status={STATUS[label.tone]}>{STATUS[label.tone]}</span>
      <small>Hạn {TIME.format(new Date(due))} ngày {fmtDate(due)}</small>
    </span>
  )
}
