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
import { Check, Sparkle, Warning } from '@phosphor-icons/react'
import { useWide } from '../../../lib/useWide.js'

const WORDS = { todo: 'chưa làm', review: 'AI đã điền, cần bạn rà', done: 'đã xong', warn: 'có điều cần xem' }

function Mark({ state, n }) {
  return (
    <span className="n" data-state={state} aria-hidden="true">
      {state === 'done' ? <Check weight="bold" /> : state === 'warn' ? <Warning weight="bold" /> : state === 'review' ? <Sparkle weight="bold" /> : n}
    </span>
  )
}

/**
 * The steps of a procedure, every one reachable at any time. From 1024px a row of buttons; below it one line and a select,
 * so the row never scrolls the page. `states` maps a step id to todo | review | done | warn.
 */
export default function StepBar({ steps, current, states, onPick }) {
  const wide = useWide()
  const at = steps.findIndex((s) => s.id === current)
  return (
    <nav className="xs-steps" aria-label="Các bước của thủ tục">
      {wide ? (
        <ol>
          {steps.map((step, i) => {
            const state = states[step.id] ?? 'todo'
            return (
              <li key={step.id}>
                <button type="button" id={`xs-step-${step.id}`} data-state={state} aria-current={step.id === current ? 'step' : undefined} onClick={() => onPick(step.id)}>
                  <Mark state={state} n={i + 1} />
                  <span className="xs-name">{step.label}</span>
                  <span className="sr-only">, bước {i + 1} trên {steps.length}, {WORDS[state]}</span>
                </button>
              </li>
            )
          })}
        </ol>
      ) : (
        <>
          <p className="xs-line">Bước {at + 1}/{steps.length} · {steps[at]?.label}</p>
          <label className="sr-only" htmlFor="xs-pick">Chọn bước</label>
          <select id="xs-pick" value={current} onChange={(e) => onPick(e.target.value)}>
            {steps.map((step) => <option key={step.id} value={step.id}>{step.label}, {WORDS[states[step.id] ?? 'todo']}</option>)}
          </select>
        </>
      )}
    </nav>
  )
}
