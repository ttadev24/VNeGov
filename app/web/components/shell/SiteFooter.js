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
import { ArrowUpRight, BookOpenText, GithubLogo } from '@phosphor-icons/react'
import { FOOTER_COLUMNS, PROJECT_CARDS, PROJECT_LINKS, shownUrl } from '../../lib/footer.js'
import Mark from './Mark.js'

const CARD_ICONS = { BookOpenText, GithubLogo }

/** The footer of the citizen pages (DESIGN.md section 4): the brand, the page links, and where the project lives on the web. */
export default function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="site-foot-in">
        <div className="site-foot-top">
          <div className="site-foot-brand">
            <Link className="site-foot-home" href="/" aria-label="VNeGov, trang chủ"><Mark /><span><b>VNeGov</b><small>Trợ lý thủ tục số</small></span></Link>
            <p>Trợ lý nguồn mở giúp người dân chuẩn bị hồ sơ một cửa, mỗi câu trả lời kèm căn cứ pháp lý.</p>
          </div>
          {FOOTER_COLUMNS.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <h2>{column.title}</h2>
              {column.links.map((link) => <Link key={link.href} href={link.href}>{link.label}</Link>)}
            </nav>
          ))}
          <div className="site-foot-project">
            <h2>Dự án nguồn mở</h2>
            {PROJECT_CARDS.map(({ href, title, icon }) => {
              const Icon = CARD_ICONS[icon]
              return (
                <a key={href} className="site-foot-card" href={href}>
                  <span className="site-foot-icon"><Icon aria-hidden="true" /></span>
                  <span><b>{title}</b><code>{shownUrl(href)}</code></span>
                  <ArrowUpRight aria-hidden="true" />
                </a>
              )
            })}
          </div>
        </div>
        <div className="site-foot-bottom">
          <p>© 2026 HUTECH-FOSS 2026. Phần mềm nguồn mở theo giấy phép Apache-2.0.</p>
          <nav aria-label="Liên kết dự án">
            {PROJECT_LINKS.map((link) => <a key={link.href} href={link.href}>{link.label}</a>)}
          </nav>
        </div>
      </div>
    </footer>
  )
}
