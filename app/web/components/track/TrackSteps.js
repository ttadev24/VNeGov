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
import { ChatCircleDots, Check, PencilSimple, Prohibit, SealCheck } from '@phosphor-icons/react'
import { STEP_LABEL, stepNote } from '../../lib/trackView.js'

const STEP_ICON = { 'da-gui': Check, 'lam-ro': ChatCircleDots, soan: PencilSimple, duyet: SealCheck, 'da-tra-loi': Check, 'da-dong': Prohibit }
// The mark is a filled or an empty circle; the state is also said in words.
const STATE_WORD = { done: 'đã xong', now: 'bước hiện tại', todo: 'chưa tới' }

/** The progress of a question (DESIGN.md section 5, Progress): the steps the server returns, each with its time once passed. */
export default function TrackSteps({ view }) {
  return (
    <section className="track-progress" aria-labelledby="h-progress">
      <h2 id="h-progress">Tiến độ</h2>
      <ol className="step-path">
        {view.steps.map((s) => {
          const Icon = STEP_ICON[s.key] ?? Check
          return (
            <li key={s.key} className="step-path__item" data-state={s.state} aria-current={s.state === 'now' ? 'step' : undefined}>
              <span className="step-path__seal" aria-hidden="true">{s.state !== 'todo' && <Icon weight="bold" />}</span>
              <span className="step-path__name">{STEP_LABEL[s.key] ?? s.key}<span className="visually-hidden">, {STATE_WORD[s.state]}</span></span>
              <span className="step-path__state">{stepNote(s, view)}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
