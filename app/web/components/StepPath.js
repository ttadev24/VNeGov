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
import { STATE_LABEL, STATE_ICON, noteText } from '../lib/stepPath.js'

/** The path of a case: its deadline in words, then every step with a number, a name, an icon and the state in words. */
export default function StepPath({ progress }) {
  if (!progress) return null
  const note = noteText(progress.note)
  return (
    <div className="step-path-wrap">
      {note && <p className="step-path-note">{note}</p>}
      {progress.text && <p className="deadline-line" data-state={progress.clock?.state ?? 'cho'}>{progress.text}</p>}
      <ol className="step-path">
        {progress.steps.map((step, i) => (
          <li key={step.ma} className="step-path__item" data-state={step.state} aria-current={step.state === 'now' ? 'step' : undefined}>
            <span className="step-path__seal" aria-hidden="true">{i + 1}</span>
            <span className="step-path__name">{step.ten}</span>
            <span className="step-path__state"><span aria-hidden="true">{STATE_ICON[step.state]}</span> {STATE_LABEL[step.state]}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
