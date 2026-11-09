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
'use client'
import { ROLES } from '../../../lib/helpers.js'
import { numberOf } from './FormParts.js'

// The deadline in hours comes from the server for the saved version, so an unsaved change of deadline is compared after saving.
export function FlowList({ flow, deadlineHours, deadlineChanged, setHours, reader, applied, source }) {
  if (!flow) return (
    <fieldset>
      <legend>Luồng xử lý</legend>
      {reader}
      {applied}
      <p className="comment">Lưu nháp để có các bước xử lý chia theo thời hạn giải quyết.</p>
      {source}
    </fieldset>
  )
  const total = flow.reduce((sum, step) => sum + (Number.isFinite(step.so_gio) ? step.so_gio : 0), 0)
  const over = deadlineHours != null && total > deadlineHours
  return (
    <fieldset>
      <legend>Luồng xử lý</legend>
      {reader}
      {applied}
      <div className="grid">
        {flow.map((step, i) => (
          <div key={i} className="field">
            <label htmlFor={`flow-${i}`}>Bước {i + 1}: {step.ten} <small>({ROLES[step.vai] ?? step.vai})</small>, số giờ</label>
            <input id={`flow-${i}`} value={step.so_gio ?? ''} type="number" min="0" step="0.5" inputMode="decimal" required
              onChange={(e) => setHours(i, numberOf(e.target.value))} />
          </div>
        ))}
      </div>
      <p className={over ? 'comment warn' : 'comment'} role="status">
        {over ? 'Vượt thời hạn: ' : ''}Tổng {total} giờ{deadlineHours != null ? ` trên thời hạn ${deadlineHours} giờ` : ', thời hạn chưa quy ra giờ được'}.
      </p>
      {deadlineChanged && <p className="comment">Thời hạn vừa đổi: lưu nháp để so lại tổng số giờ với thời hạn mới.</p>}
      {source}
    </fieldset>
  )
}
