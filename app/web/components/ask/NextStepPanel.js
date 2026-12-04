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
import Link from 'next/link'
import { Flag, FolderOpen, Headset, Info, UsersThree } from '@phosphor-icons/react'
import FactsLine from '../answer/FactsLine.js'
import { formatDay, todayVN } from '../../lib/asOf.js'

// The way from a question to a file, after the design team's mockup; `stage` marks how far the session has come.
const NEXT = [
  { title: 'Hỏi thủ tục', text: 'Trao đổi để hiểu đúng nhu cầu, được hướng dẫn phù hợp.' },
  { title: 'Kiểm tra giấy tờ', text: 'Xác định các giấy tờ cần chuẩn bị theo trường hợp của bạn.' },
  { title: 'Chuẩn bị hồ sơ', text: 'Hoàn thiện hồ sơ theo hướng dẫn và nộp theo quy định.' },
]

// The day a code was sent, in Việt Nam; an unreadable time gives no day.
const dayOf = (at) => (Number.isNaN(Date.parse(at)) ? '' : formatDay(todayVN(new Date(at))))

const stateOf = (i, stage) => (i + 1 < stage ? 'done' : i + 1 === stage ? 'now' : 'todo')

/**
 * The right column of Hỏi đáp (wide screens only): "Các bước thực hiện" (the three steps, `stage` 1 to 3, and "Chuẩn bị hồ sơ ngay"), the
 * procedure being talked about (`service` from nextStepService, null draws nothing), "Cần hỗ trợ thêm?" (how asking an officer
 * goes; `onWriteOfficer` puts the focus in the question box, where "Hỏi cán bộ" is), the codes this device sent earlier
 * (`earlier`, { code, at }) and what VNeGov is not.
 */
export default function NextStepPanel({ service, earlier, stage = 1, onWriteOfficer }) {
  const sheetHref = service ? `/phieu?thu-tuc=${encodeURIComponent(service.code)}` : '/thu-tuc'
  return (
    <aside className="ask-side-right" aria-label="Việc tiếp theo">
      <section className="ask-side-block" aria-labelledby="side-next">
        <h2 id="side-next"><Flag aria-hidden="true" />Các bước thực hiện</h2>
        <ol className="ask-next-steps">
          {NEXT.map((s, i) => (
            <li key={s.title} data-state={stateOf(i, stage)} aria-current={stateOf(i, stage) === 'now' ? 'step' : undefined}>
              <span className="ask-next-n" aria-hidden="true">{i + 1}</span>
              <span className="ask-next-text"><b>{s.title}</b><span>{s.text}</span></span>
            </li>
          ))}
        </ol>
        <Link className="btn btn-line ask-next-go" href={sheetHref}><FolderOpen aria-hidden="true" />Chuẩn bị hồ sơ ngay</Link>
      </section>
      {service && (
        <section className="ask-side-block" aria-labelledby="side-service">
          <h2 id="side-service">Thủ tục đang nói tới</h2>
          <p className="ask-side-service-name">{service.name}</p>
          <p className="ask-side-mono">{service.code}</p>
          {service.line.length > 0 && <FactsLine items={service.line} />}
          <Link className="btn" href={`/thu-tuc?ma=${encodeURIComponent(service.code)}`}>Xem thủ tục</Link>
        </section>
      )}
      <section className="ask-side-block ask-side-help" aria-labelledby="side-officer">
        <h2 id="side-officer"><Headset aria-hidden="true" />Cần hỗ trợ thêm?</h2>
        <p>Bạn có thể gửi câu hỏi cho cán bộ để được hướng dẫn chi tiết hơn.</p>
        <button type="button" className="btn btn-primary" onClick={onWriteOfficer}><UsersThree aria-hidden="true" />Viết câu hỏi cho cán bộ</button>
      </section>
      {earlier.length > 0 && (
        <section className="ask-side-block" aria-labelledby="side-recent">
          <h2 id="side-recent">Câu hỏi gần đây trên máy này</h2>
          <ul className="ask-side-list">
            {earlier.map((c) => (
              <li key={c.code}>
                <Link className="ask-side-code" href={`/theo-doi?ma=${encodeURIComponent(c.code)}`}>
                  <span className="ask-side-mono">{c.code}</span>
                  {dayOf(c.at) && <span className="ask-side-note">{dayOf(c.at)}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="ask-side-disclaimer"><Info aria-hidden="true" />VNeGov hỗ trợ chuẩn bị hồ sơ, không thay thế Cổng Dịch vụ công.</p>
    </aside>
  )
}
