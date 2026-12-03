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
import { ArrowClockwise, ArrowRight, BookOpen, ClipboardText, FilePlus, Headset, Info, PencilSimple } from '@phosphor-icons/react'
import { DOCS_URL } from '../../lib/footer.js'

const NEXT = [
  { Icon: FilePlus, tone: 'pink', title: 'Đặt câu hỏi mới', text: 'Hỏi trợ lý; câu chưa đủ căn cứ được chuyển cho cán bộ Sở.', href: '/hoi-dap' },
  { Icon: BookOpen, tone: 'blue', title: 'Xem hướng dẫn', text: 'Cách gửi câu hỏi cho Sở và theo dõi bằng mã.', href: `${DOCS_URL}docs/nguoi-dan/hoi-can-bo/` },
  { Icon: ClipboardText, tone: 'green', title: 'Mở phiếu chuẩn bị', text: 'Mã PCB mở lại phiếu giấy tờ bạn đã lưu.', href: '/phieu' },
]

/**
 * /theo-doi before a question opens, after the design team's `vnegov-theo-doi-v2` mockup: one card that says what to type (or,
 * when the server answered 404, that the code was not found, as an alert), the recent codes of this device, "Bạn có thể" and the
 * note on the two code forms. onFocusCode puts the focus in the code box of the hero; onRetry looks the same code up again.
 */
export default function TrackStart({ missing, onFocusCode, onRetry, recent }) {
  return (
    <div className="track-start-v2">
      <section className="track-start-card" role={missing ? 'alert' : undefined} aria-labelledby="h-track-start">
        <img className="track-start-art" src="/giao-dien/tra-cuu.webp" alt="" width="650" height="488" />
        <div className="track-start-copy">
          <h2 id="h-track-start">
            <span className="tile" data-tone={missing ? 'pink' : 'blue'} aria-hidden="true"><Info /></span>
            {missing ? 'Không tìm thấy thông tin' : 'Tra cứu câu hỏi của bạn'}
          </h2>
          {missing ? (
            <>
              <p>Không có kết quả phù hợp với mã: <b className="mono track-start-code">{missing}</b></p>
              <p>Hãy kiểm tra lại mã trong thư hoặc phiếu bạn đã nhận rồi tra cứu lại; sai một ký tự là không mở được.</p>
            </>
          ) : (
            <>
              <p>Nhập mã bạn nhận khi gửi câu hỏi cho Sở hoặc khi lưu phiếu chuẩn bị.</p>
              <p>Không cần tài khoản. Hãy giữ lại mã để tra cứu sau.</p>
            </>
          )}
          <div className="track-start-actions">
            {missing && <button type="button" className="btn btn-primary" onClick={onRetry}><ArrowClockwise aria-hidden="true" />Tra cứu lại</button>}
            <button type="button" className="btn btn-line" onClick={onFocusCode}><PencilSimple aria-hidden="true" />{missing ? 'Kiểm tra mã câu hỏi' : 'Nhập mã tra cứu'}</button>
            <Link className="btn btn-line" href="/hoi-dap"><Headset aria-hidden="true" />Liên hệ hỗ trợ</Link>
          </div>
        </div>
      </section>

      {recent}

      <section className="track-next" aria-labelledby="h-track-next">
        <h2 id="h-track-next" className="sec-title">Bạn có thể</h2>
        <ul>
          {NEXT.map(({ Icon, tone, title, text, href }) => {
            const Go = href.startsWith('/') ? Link : 'a' // a page of the app moves without reloading; the docs site is elsewhere
            return (
            <li key={title}>
              <Go className="track-next-card" data-tone={tone} href={href}>
                <span className="tile" data-tone={tone} aria-hidden="true"><Icon /></span>
                <span><b>{title}</b><small>{text}</small></span>
                <ArrowRight aria-hidden="true" />
              </Go>
            </li>
            )
          })}
        </ul>
      </section>

      <p className="track-codes-note"><Info aria-hidden="true" /><span><b>Lưu ý:</b> mã câu hỏi có dạng <b className="mono">HD-XXXX-XXXX</b>, mã phiếu chuẩn bị có dạng <b className="mono">PCB-XXXX-XX</b>. Mã có trong thư hoặc trên phiếu sau khi bạn gửi câu hỏi hay lưu phiếu.</span></p>
    </div>
  )
}
