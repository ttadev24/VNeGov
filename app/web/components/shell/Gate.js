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
import { BookBookmark, SealCheck, ShieldCheck, SignIn, Tray } from '@phosphor-icons/react'
import { login } from '../../lib/api.js'

// What the Department area holds, as the sign-in page of the design team shows it (DESIGN.md section 5, Department gate).
const PARTS = [
  { Icon: Tray, title: 'Hàng việc', text: 'Tiếp nhận, soạn trả lời' },
  { Icon: SealCheck, title: 'Duyệt', text: 'Lãnh đạo duyệt, công bố' },
  { Icon: BookBookmark, title: 'Tri thức', text: 'Câu trả lời có căn cứ' },
]

// Every page of the department says who it is for instead of hiding (D36). The sentence of the second case is checked by
// e2e/mcp.spec.mjs word for word.
export default function Gate({ gate, path }) {
  return (
    <section className="gate" aria-labelledby="h-gate">
      <div className="gate-copy">
        <p className="so-place"><ShieldCheck weight="fill" aria-hidden="true" />Hệ thống nội bộ dành cho cán bộ Sở</p>
        <h1 id="h-gate">{gate.kind === 'login' ? 'Cần đăng nhập' : 'Chưa có quyền mở trang này'}</h1>
        {gate.kind === 'login' ? (
          <>
            <p className="gate-lede">Trang này dành cho {gate.who}. Đăng nhập để mở.</p>
            <p className="gate-act"><button type="button" className="btn btn-primary" onClick={() => login(path)}><SignIn aria-hidden="true" />Đăng nhập</button></p>
          </>
        ) : (
          <>
            <p className="gate-lede">Tài khoản của bạn không có vai {gate.who} nên không mở được trang này.</p>
            <p className="gate-act"><Link className="btn" href="/">Về trang chủ</Link></p>
          </>
        )}
        <ul className="gate-parts" aria-label="Khu cán bộ Sở có">
          {PARTS.map(({ Icon, title, text }) => (
            <li key={title}><span className="gate-part-icon" aria-hidden="true"><Icon weight="duotone" /></span><span><b>{title}</b>{text}</span></li>
          ))}
        </ul>
      </div>
    </section>
  )
}
