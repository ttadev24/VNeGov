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
import { BookOpen, FileText, HandWaving, Headset, Lightning, Stack } from '@phosphor-icons/react'
import ProcedureIcon from '../ui/ProcedureIcon.js'
import { askAbout, shortName } from '../../lib/procedureLook.js'

/**
 * The empty chat of Hỏi đáp (DESIGN.md section 5, "Hỏi đáp in the design team's look"): the mascot's greeting, four ways in
 * (two pages, `onExplain` to start a question about a rule, `onOfficer` to reach "Hỏi cán bộ" at the box) and the procedures
 * of the public list (`services`, [{ code, name }]) as quick questions through `onAsk`.
 */
export default function AskWelcome({ services, onAsk, onExplain, onOfficer }) {
  return (
    <div className="ask-welcome">
      <section className="ask-hello" aria-labelledby="ask-hello-h">
        <img src="/giao-dien/tro-ly.webp" alt="" width="161" height="129" />
        <div className="ask-hello-bubble">
          <h2 id="ask-hello-h">Xin chào! Tôi là <em>Trợ lý VNeGov</em> <HandWaving aria-hidden="true" weight="fill" /></h2>
          <p>Tôi có thể giải đáp thủ tục hành chính, hướng dẫn chuẩn bị hồ sơ, tra cứu quy định và chuyển câu chưa có căn cứ cho cán bộ Sở.</p>
        </div>
      </section>
      <ul className="ask-features" aria-label="Trợ lý giúp gì">
        <li>
          <Link className="ask-feature" data-tone="pink" href="/thu-tuc">
            <span className="ask-feature-icon" aria-hidden="true"><FileText /></span><b>Tra cứu thủ tục</b><span>Tìm hiểu quy trình, thành phần hồ sơ</span>
          </Link>
        </li>
        <li>
          <Link className="ask-feature" data-tone="purple" href="/phieu">
            <span className="ask-feature-icon" aria-hidden="true"><Stack /></span><b>Chuẩn bị hồ sơ</b><span>Hướng dẫn, kiểm tra giấy tờ cần thiết</span>
          </Link>
        </li>
        <li>
          <button type="button" className="ask-feature" data-tone="blue" onClick={onExplain}>
            <span className="ask-feature-icon" aria-hidden="true"><BookOpen /></span><b>Giải thích quy định</b><span>Hiểu rõ quy định, điều kiện, trường hợp</span>
          </button>
        </li>
        <li>
          <button type="button" className="ask-feature" data-tone="green" onClick={onOfficer}>
            <span className="ask-feature-icon" aria-hidden="true"><Headset /></span><b>Hỗ trợ trực tuyến</b><span>Gửi câu hỏi để cán bộ hướng dẫn chi tiết</span>
          </button>
        </li>
      </ul>
      {services.length > 0 && (
        <section className="ask-quick" aria-labelledby="ask-quick-h">
          <h2 id="ask-quick-h"><Lightning aria-hidden="true" weight="fill" />Gợi ý nhanh cho bạn</h2>
          <ul>
            {services.map((s) => (
              <li key={s.code}>
                <button type="button" className="ask-quick-chip" title={s.name} onClick={() => onAsk(askAbout(s.name))}>
                  <ProcedureIcon name={s.name} className="ask-quick-icon" /><span>{shortName(s.name)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
