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
import FactsLine from '../answer/FactsLine.js'
import { formatDay, todayVN } from '../../lib/asOf.js'

const STEPS = ['Bạn gửi câu hỏi, nhận mã ngay', 'Chuyên viên Sở soạn trả lời; nếu cần, Sở hỏi lại bạn', 'Lãnh đạo Sở duyệt', 'Bạn xem trả lời bằng mã ở Theo dõi câu hỏi']

// The day a code was sent, in Việt Nam; an unreadable time gives no day.
const dayOf = (at) => (Number.isNaN(Date.parse(at)) ? '' : formatDay(todayVN(new Date(at))))

/**
 * The right column of Hỏi đáp (wide screens only): the procedure being talked about (`service` from nextStepService, null draws
 * nothing), how asking an officer goes, and the codes this device sent earlier (`earlier`, { code, at }).
 */
export default function NextStepPanel({ service, earlier }) {
  return (
    <aside className="ask-side-right" aria-label="Việc tiếp theo">
      {service && (
        <section className="ask-side-block" aria-labelledby="side-service">
          <h2 id="side-service">Thủ tục đang nói tới</h2>
          <p className="ask-side-service-name">{service.name}</p>
          <p className="ask-side-mono">{service.code}</p>
          {service.line.length > 0 && <FactsLine items={service.line} />}
          <Link className="btn" href={`/thu-tuc?ma=${encodeURIComponent(service.code)}`}>Xem thủ tục</Link>
        </section>
      )}
      <section className="ask-side-block" aria-labelledby="side-officer">
        <h2 id="side-officer">Hỏi cán bộ thì sao?</h2>
        <ol className="ask-side-steps">
          {STEPS.map((s) => <li key={s}>{s}</li>)}
        </ol>
        <p className="ask-side-note">Ảnh giấy tờ không gửi cho Sở.</p>
      </section>
      <section className="ask-side-block" aria-labelledby="side-recent">
        <h2 id="side-recent">Câu hỏi gần đây trên máy này</h2>
        {earlier.length > 0 ? (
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
        ) : (
          <p className="ask-side-empty">Chưa có. Câu hỏi bạn gửi Sở sẽ hiện ở đây.</p>
        )}
      </section>
    </aside>
  )
}
