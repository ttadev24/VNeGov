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
import Link from 'next/link'
import {
  ArrowRight, BellRinging, BookOpen, CheckCircle, FileText, House, Lightning, ListChecks, MagnifyingGlass, NotePencil, PlusCircle, QrCode,
  Scales,
} from '@phosphor-icons/react'
import { DOCS_URL } from '../../lib/footer.js'

const AIMS = [
  { tone: 'pink', text: 'Đúng và đủ giấy tờ' },
  { tone: 'blue', text: 'Tiết kiệm thời gian' },
  { tone: 'green', text: 'Hạn chế bổ sung' },
]
const STEPS = [
  { Icon: MagnifyingGlass, tone: 'pink', title: 'Tra cứu hoặc tạo mới', text: 'Nhập mã phiếu đã có hoặc lập phiếu cho một thủ tục.' },
  { Icon: ListChecks, tone: 'blue', title: 'Chuẩn bị giấy tờ', text: 'Đánh dấu giấy đã có, chụp giấy để máy đọc giúp.' },
  { Icon: NotePencil, tone: 'purple', title: 'Hoàn thiện hồ sơ', text: 'Tải tờ khai điền sẵn và kiểm lại thông tin.' },
  { Icon: CheckCircle, tone: 'green', title: 'Sẵn sàng nộp hồ sơ', text: 'Đối chiếu yêu cầu trước khi nộp trên Cổng Dịch vụ công.' },
]
const GAINS = [
  { Icon: Lightning, tone: 'pink', title: 'Nhanh chóng', text: 'Lập phiếu chỉ trong vài bước' },
  { Icon: Scales, tone: 'blue', title: 'Có căn cứ', text: 'Giấy tờ theo thủ tục đã công bố' },
  { Icon: QrCode, tone: 'purple', title: 'Mở lại dễ dàng', text: 'Bằng mã hoặc mã QR trên máy khác' },
  { Icon: BellRinging, tone: 'amber', title: 'Dễ kiểm tra', text: 'Thấy ngay giấy nào còn thiếu' },
]

/**
 * /phieu with no sheet open, after the design team's `vnegov-phieu-landing` mockup (DESIGN.md section 5, Checklist frame): the shared
 * hero, the box that opens a sheet by its code (a plain GET to /phieu?ma=, which the page then reads), the red
 * card that starts a new sheet from a procedure, the four steps and what the sheet is good for. `note` is the closing band.
 */
export default function SheetStart({ note }) {
  return (
    <div className="check-page check-landing wide-page">
      <section className="hero-band check-landing-hero" aria-labelledby="h-sheet-start">
        <div className="page-in hero-in">
          <div className="hero-copy">
            <ol className="crumbs" aria-label="Vị trí"><li><Link href="/"><House aria-hidden="true" weight="fill" />Trang chủ</Link></li><li><span aria-current="page">Phiếu chuẩn bị</span></li></ol>
            <h1 id="h-sheet-start">Phiếu chuẩn bị <em>hồ sơ</em></h1>
            <p className="hero-lede">Kiểm tra giấy tờ và sẵn sàng trước khi nộp hồ sơ.</p>
            <ul className="check-aims" aria-label="Phiếu giúp bạn">
              {AIMS.map((a) => <li key={a.text} data-tone={a.tone}><CheckCircle aria-hidden="true" />{a.text}</li>)}
            </ul>
          </div>
        </div>
      </section>

      <div className="page-in page-body check-landing-body">
        <div className="check-landing-cards">
          <section className="check-find" aria-labelledby="h-open">
            <span className="tile" data-tone="pink" aria-hidden="true"><MagnifyingGlass /></span>
            <div>
              <h2 id="h-open">Mã phiếu đã có</h2>
              <p>Nhập mã phiếu in trên giấy hoặc trong thư để tiếp tục chuẩn bị hồ sơ.</p>
            </div>
            <form className="check-find-form" action="/phieu" method="get">
              <label htmlFor="ma" className="visually-hidden">Mã phiếu</label>
              <div className="find-bar">
                <FileText aria-hidden="true" />
                <input id="ma" name="ma" className="mono" placeholder="Ví dụ: PCB-7K2Q-9M" autoComplete="off" autoCapitalize="characters" maxLength={20} required />
                <button type="submit" className="btn btn-primary"><MagnifyingGlass aria-hidden="true" />Tra cứu</button>
              </div>
            </form>
          </section>

          <section className="check-new" aria-labelledby="h-new">
            <img src="/giao-dien/phieu-moi.svg" alt="" width="180" height="150" />
            <div>
              <h2 id="h-new">Lập phiếu mới</h2>
              <p>Bắt đầu chuẩn bị hồ sơ cho một thủ tục hành chính. Chọn thủ tục, phiếu liệt kê giấy cần mang, lệ phí và thời hạn.</p>
              <Link className="btn check-new-go" href="/thu-tuc"><PlusCircle aria-hidden="true" />Tạo phiếu chuẩn bị mới<ArrowRight aria-hidden="true" /></Link>
            </div>
          </section>
        </div>

        <section className="check-flow" aria-labelledby="h-flow">
          <div className="sec-head">
            <h2 id="h-flow" className="sec-title">Quy trình thực hiện</h2>
            <a className="btn btn-line" href={`${DOCS_URL}docs/nguoi-dan/tien-kiem/`}><BookOpen aria-hidden="true" />Xem hướng dẫn chi tiết</a>
          </div>
          <ol className="check-steps">
            {STEPS.map(({ Icon, tone, title, text }, i) => (
              <li key={title} data-tone={tone}>
                <span className="check-step-n" aria-hidden="true">{i + 1}</span>
                <span className="tile" data-tone={tone} aria-hidden="true"><Icon /></span>
                <span><b>{title}</b><small>{text}</small></span>
              </li>
            ))}
          </ol>
        </section>

        <ul className="check-gains" aria-label="Phiếu chuẩn bị giúp gì">
          {GAINS.map(({ Icon, tone, title, text }) => (
            <li key={title}><span className="tile" data-tone={tone} aria-hidden="true"><Icon /></span><span><b>{title}</b><small>{text}</small></span></li>
          ))}
        </ul>
        {note}
      </div>
    </div>
  )
}
