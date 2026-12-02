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
'use client'
import { Check } from '@phosphor-icons/react'

export const STEPS = ['Hoàn cảnh', 'Giấy tờ', 'Tờ khai', 'Kết quả']

/** The four steps of the pre-check (DESIGN.md section 5, Pre-check): the current one is `aria-current="step"`, a finished one has a tick and the word "đã qua". */
export default function StepBar({ step, onGo }) {
  return (
    <nav aria-label="Các bước chuẩn bị hồ sơ">
      <ol className="precheck-steps">
        {STEPS.map((title, i) => {
          const n = i + 1
          return (
            <li key={title} aria-current={n === step ? 'step' : undefined} data-state={n < step ? 'done' : n === step ? 'now' : 'todo'}>
              <button type="button" onClick={() => onGo(n)}>
                <span className="precheck-step-no" aria-hidden="true">{n < step ? <Check size={16} weight="bold" /> : n}</span>
                <span>{title}</span>
                {n < step && <span className="sr-only">, đã qua</span>}
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
