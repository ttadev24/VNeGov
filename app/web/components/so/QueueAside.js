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
import { Alarm, CaretRight, ChatCircleDots, CheckCircle, FlowArrow, HourglassMedium, PencilSimpleLine, SealCheck, Tray, WarningCircle, BellRinging } from '@phosphor-icons/react'

// The answer cycle of the Sở, as journey 3 of DESIGN.md walks it; each step counts the open questions standing at it now.
const STEPS = [
  { key: 'moi', Icon: Tray, title: 'Tiếp nhận', text: 'Chuyên viên phân loại câu trợ lý chưa có căn cứ: gắn câu đã duyệt, làm rõ với người dân hoặc soạn mới.' },
  { key: 'soan', Icon: PencilSimpleLine, title: 'Soạn trả lời', text: 'Soạn từ nháp AI có nguồn; máy kiểm trích dẫn, con số và hiệu lực trước khi trình.' },
  { key: 'duyet', Icon: SealCheck, title: 'Lãnh đạo duyệt', text: 'Người duyệt khác người soạn; câu đã duyệt vào kho tri thức và đến người dân.' },
]

const ATTENTION_ICON = { 'qua-han': WarningCircle, 'hom-nay': Alarm, 'da-tra-loi': ChatCircleDots, 'het-han-cho': HourglassMedium, 'cua-ban': PencilSimpleLine }

/** "Quy trình xử lý": the three steps of the cycle with how many questions stand at each; `counts` maps a step key to a number. */
export function QueueFlow({ counts }) {
  return (
    <section className="so-side so-panel" aria-labelledby="h-flow">
      <h2 id="h-flow" className="so-side-head"><FlowArrow aria-hidden="true" />Quy trình xử lý</h2>
      <ol className="so-flow">
        {STEPS.map((step, i) => (
          <li key={step.key} className="so-flow-step">
            <span className="so-flow-icon" aria-hidden="true"><step.Icon weight="duotone" /></span>
            <span className="so-flow-text">
              <b><span className="so-flow-n">{i + 1}.</span> {step.title}<span className="so-flow-count">{counts[step.key]} câu</span></b>
              <span>{step.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** "Cần chú ý": each item of attention() as a button that shows its questions in the list; none says the queue is calm. */
export function QueueAttention({ items, onShow }) {
  return (
    <section className="so-side so-panel" aria-labelledby="h-attention">
      <h2 id="h-attention" className="so-side-head"><BellRinging aria-hidden="true" />Cần chú ý</h2>
      {items.length === 0
        ? <p className="so-calm"><CheckCircle weight="fill" aria-hidden="true" />Không có việc nào cần chú ý lúc này.</p>
        : (
          <ul className="so-alerts">
            {items.map((item) => {
              const Icon = ATTENTION_ICON[item.key]
              return (
                <li key={item.key}>
                  <button type="button" className="so-alert" data-key={item.key} onClick={() => onShow(item.show)}>
                    <Icon aria-hidden="true" />
                    <span><b>{item.count}</b> {item.text}</span>
                    <CaretRight className="so-alert-go" aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
    </section>
  )
}
