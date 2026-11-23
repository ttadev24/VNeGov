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
import { Warning } from '@phosphor-icons/react'
import { CitationWarnings } from './FormParts.js'
import { blockerStep, nothingChanged, reviewLine } from '../../../lib/wizard.js'
import { trialWarning } from '../../../lib/trialView.js'
import { fmtDateTime } from '../../../lib/helpers.js'

const WORDS = { todo: 'Chưa làm', done: 'Đã xong', warn: 'Có điều cần xem', review: 'AI đã điền, cần bạn rà' }
const CARDS = ['thong-tin', 'giay-to', 'quy-tac', 'quy-trinh', 'chay-thu']
// The line of the «Chạy thử» card: the newest finished run, whatever workflow it ran; the chip and the warning tell if it is this one.
const trialLine = (trial) => (trial?.run ? `Đã chạy ${fmtDateTime(trial.run.finishedAt)} bởi ${trial.run.runBy}` : 'Chưa chạy')

/**
 * The step "Rà và trình": one card per earlier step, the reasons that block the submit (each a link to its step), the
 * warnings that do not, and the effective day of the whole bundle. The submit itself is the action bar's primary button.
 * counts: { 'quy-tac', 'quy-trinh' } the rules and workflow steps each part holds. trial: the newest finished trial run
 * ({ run, matches }) or null.
 */
export default function StepReview({ service, labelOf, states, counts, parts, blockers, warnings, pending = 0, trial = null, onGo, effective, setEffective, readOnly }) {
  const untried = trialWarning(trial)
  return (
    <>
      <ul className="xs-cards" aria-label="Các phần của thủ tục">
        {CARDS.map((id) => (
          <li key={id} className="card">
            <div>
              <h4>{labelOf(id)} <span className="chip" data-tone={states[id] === 'done' ? 'ok' : states[id] === 'warn' ? 'warn' : 'muted'}>{WORDS[states[id]] ?? WORDS.todo}</span></h4>
              <p>{id === 'chay-thu' ? trialLine(trial) : reviewLine(id, { service, count: counts[id] })}</p>
            </div>
            <button type="button" className="btn btn-sm" aria-label={`Sửa ${labelOf(id)}`} onClick={() => onGo(id)}>Sửa</button>
          </li>
        ))}
      </ul>
      {blockers.length > 0 && (
        <div className="error" role="group" aria-labelledby="xs-blockers">
          <p id="xs-blockers"><strong>Cần sửa trước khi trình</strong></p>
          <ul>
            {blockers.map((b, i) => (
              <li key={i}><button type="button" className="btn btn-ghost" onClick={() => onGo(blockerStep(b.kind))}>{b.message}</button></li>
            ))}
          </ul>
        </div>
      )}
      {(warnings.length > 0 || nothingChanged(parts) || pending > 0 || untried) && (
        <div className="xs-warn">
          <CitationWarnings lines={warnings} />
          {untried && <p className="citation-warning"><Warning aria-hidden="true" /> {untried}</p>}
          {pending > 0 && <p className="citation-warning"><Warning aria-hidden="true" /> Còn đề xuất AI chưa xử lý ở bước Quy tắc</p>}
          {nothingChanged(parts) && <p className="citation-warning"><Warning aria-hidden="true" /> Chưa có thay đổi nào để trình.</p>}
        </div>
      )}
      {!readOnly && (
        <div className="field">
          <label htmlFor="d-effective">Ngày hiệu lực của cả gói (để trống là ngày duyệt)</label>
          <input id="d-effective" type="date" value={effective} onChange={(e) => setEffective(e.target.value)} />
        </div>
      )}
    </>
  )
}
