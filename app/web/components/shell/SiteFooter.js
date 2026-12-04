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
import { Info } from '@phosphor-icons/react'
import { PROJECT_LINKS } from '../../lib/footer.js'
import Mark from './Mark.js'

/** The footer of the citizen pages (DESIGN.md section 4): the premium cream band with its lotus artwork and red-gold wave, the brand, what VNeGov is not, and where the project lives. */
export default function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="site-foot-in">
        <div className="site-foot-top">
          <Link className="site-foot-home" href="/" aria-label="VNeGov, trang chủ"><Mark /><b>VNeGov</b><span>· Trợ lý thủ tục số</span></Link>
          <span className="site-foot-tag">Dự án nguồn mở hỗ trợ chuyển đổi số thủ tục hành chính.</span>
          <p className="site-foot-note"><Info aria-hidden="true" />VNeGov không phải là Cổng Dịch vụ công trực tuyến và không thực hiện việc nộp hồ sơ.</p>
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
