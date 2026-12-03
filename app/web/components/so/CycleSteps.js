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
import { Check, PencilSimpleLine, SealCheck, Tray } from '@phosphor-icons/react'

const STEPS = [
  { key: 'tiep-nhan', label: 'Tiếp nhận', Icon: Tray },
  { key: 'soan', label: 'Soạn trả lời', Icon: PencilSimpleLine },
  { key: 'duyet', label: 'Lãnh đạo duyệt', Icon: SealCheck },
]
// Where a question stands in the answer cycle: a new one is being received, the clarification stage and the draft are the
// writing, a submitted one waits for the leader.
const STEP_OF = { moi: 0, 'lam-ro': 1, 'cho-dan': 1, 'dang-soan': 1, 'cho-duyet': 2 }

/** The three steps of the answer cycle with the current one marked (DESIGN.md section 5, Drafting screen); words carry the state. */
export default function CycleSteps({ status }) {
  const current = STEP_OF[status] ?? 0
  return (
    <ol className="so-cycle" aria-label="Bước của câu hỏi">
      {STEPS.map((step, i) => {
        const state = i < current ? 'done' : i === current ? 'now' : 'next'
        const Icon = state === 'done' ? Check : step.Icon
        return (
          <li key={step.key} className="so-cycle-step" data-state={state} aria-current={state === 'now' ? 'step' : undefined}>
            <span className="so-cycle-dot" aria-hidden="true"><Icon weight={state === 'done' ? 'bold' : 'duotone'} /></span>
            <span>{step.label}{state === 'done' && <span className="visually-hidden"> (đã qua)</span>}</span>
          </li>
        )
      })}
    </ol>
  )
}
