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
import { ArrowClockwise, CheckCircle, Circle, CircleNotch, Minus, Sparkle, Warning, XCircle } from '@phosphor-icons/react'
import { CARDS, cardState } from '../../../lib/board.js'
import { JOB_STEPS } from '../../../lib/sketchStart.js'
import { reviewLine } from '../../../lib/wizard.js'
import { fmtDateTime } from '../../../lib/helpers.js'

const ICONS = { busy: CircleNotch, error: XCircle, review: Sparkle, warn: Warning, todo: Circle, done: CheckCircle, optional: Minus }
// The one next task of each card, by its state; a card that is done says what it holds instead.
const NEXT = {
  busy: () => 'AI đang phác phần này. Bạn vẫn mở được các phần khác.',
  error: () => 'Bấm Thử lại, hoặc mở phần này và điền tay.',
  review: (id) => ({ 'giay-to': 'Rà từng trường AI đọc được rồi áp dụng.', 'quy-tac': 'Dùng hoặc bỏ từng đề xuất của AI.', 'quy-trinh': 'Giữ, sửa hoặc bỏ từng bước AI phác.' })[id] ?? 'Rà phần AI đã điền.',
  warn: () => 'Sửa các điều máy kiểm báo, rồi trình lại.',
  todo: (id) => ({ 'thong-tin': 'Điền tên, thời hạn và lệ phí.', 'giay-to': 'Thêm giấy tờ phải nộp và các trường tờ khai.', 'quy-tac': 'Thêm quy tắc, hoặc để AI phác từ căn cứ pháp lý.', 'quy-trinh': 'Phác quy trình từ tài liệu, hoặc vẽ tay.' })[id],
}
// The line of the «Chạy thử» card: the newest finished run, whatever workflow it ran; the state tells if it is this one.
const trialLine = (trial) => (trial?.run ? `Đã chạy ${fmtDateTime(trial.run.finishedAt)} bởi ${trial.run.runBy}` : 'Chạy một bộ hồ sơ mẫu qua quy trình để xem thời gian.')
const failedJobs = (id, jobs) => Object.keys(JOB_STEPS).filter((j) => JOB_STEPS[j].includes(id) && jobs?.[j]?.status === 'error')

function nextTask(id, state, { ctx, counts }) {
  if (id === 'chay-thu') return trialLine(ctx.trial)
  if (state.tone === 'done') return reviewLine(id, { service: ctx.service, count: counts[id] })
  return NEXT[state.tone]?.(id) ?? ''
}

/**
 * The five cards of the board, one column. Each has an h3, its state (icon and words), one next task and one button: the
 * card "Thông tin" opens in place (`info` is its content), the others go to the screen of their part. A card whose sketch
 * failed also offers «Thử lại». `ctx` is what cardState reads; `jobs` those of the sketch; `counts` the rules and workflow
 * steps each part holds.
 */
export default function Board({ ctx, jobs, counts, infoOpen, onInfo, onOpen, onRetry, onMore, readOnly, busy, children }) {
  return (
    <>
      <ul className="xb-cards" aria-label="Các phần của thủ tục">
        {CARDS.map(({ id, label }) => {
          const state = cardState(id, ctx)
          const Icon = ICONS[state.tone]
          const failed = readOnly ? [] : failedJobs(id, jobs)
          const info = id === 'thong-tin'
          return (
            <li key={id} className="card xb-card" data-tone={state.tone}>
              <div className="xb-card-row">
                <div className="xb-card-body">
                  <h3 id={`xb-h-${id}`} tabIndex={-1}>{label}</h3>
                  <p className="xb-state" data-tone={state.tone}><Icon aria-hidden="true" className={state.tone === 'busy' ? 'xs-spin' : undefined} /><span>{state.text}</span></p>
                  {/* Every reason of the part follows the state line, but for the one the state line already says. */}
                  {state.lines?.slice(state.lines[0] === state.text ? 1 : 0).map((line, i) => <p key={i} className="xb-next">{line}</p>)}
                  <p className="xb-next">{nextTask(id, state, { ctx, counts })}</p>
                </div>
                <div className="xb-card-actions">
                  {failed.length > 0 && (
                    <button type="button" className="btn btn-sm" aria-label={`Thử lại: ${label}`} aria-disabled={busy ? true : undefined}
                      onClick={() => { if (!busy) failed.forEach(onRetry) }}><ArrowClockwise aria-hidden="true" />Thử lại</button>
                  )}
                  {info ? (
                    <button id="xb-open-thong-tin" type="button" className="btn btn-sm" aria-expanded={infoOpen} aria-controls="xs-panel-thong-tin" aria-label={`Sửa ${label}`} onClick={onInfo}>Sửa</button>
                  ) : (
                    <button id={`xb-open-${id}`} type="button" className="btn btn-sm" aria-label={`Mở ${label}`} onClick={() => onOpen(id)}>Mở</button>
                  )}
                </div>
              </div>
              {info && infoOpen && <section id="xs-panel-thong-tin" className="xb-info" aria-labelledby="xb-h-thong-tin">{children}</section>}
            </li>
          )
        })}
      </ul>
      {onMore && !readOnly && <p className="xb-more"><button type="button" className="btn" onClick={onMore}>Thêm tài liệu và phác tiếp</button></p>}
    </>
  )
}
