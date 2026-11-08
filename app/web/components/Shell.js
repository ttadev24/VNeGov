// ============================================================================
// VNeGov — Chính Quyền Số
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
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { kc, login } from '../lib/api.js'
import { clearChat } from '../lib/intent.js'

const ROLE_LABEL = { citizen: 'Người dân', 'mot-cua': 'Một cửa', 'cong-chuc': 'Công chức', 'lanh-dao': 'Lãnh đạo', designer: 'Quản trị quy trình' }
const ROUTES = [
  { path: '/', label: 'Hỏi đáp' },
  { path: '/thu-tuc', label: 'Thủ tục' },
  { path: '/ho-so', label: 'Hồ sơ của tôi' },
  { path: '/can-bo', label: 'Cán bộ', role: ['mot-cua', 'cong-chuc', 'lanh-dao'] },
  { path: '/thiet-ke', label: 'Thiết kế thủ tục', role: 'designer' },
  { path: '/kho', label: 'Kho thủ tục', role: 'designer' },
  { path: '/do-thi', label: 'Đồ thị' },
]

// check-sso: visitors can ask questions without logging in; a session that already exists is picked up silently.
let started = null
const startAuth = () => (started ??= kc.init({ onLoad: 'check-sso', silentCheckSsoRedirectUri: `${location.origin}/silent-check-sso.html`, pkceMethod: 'S256', checkLoginIframe: false }))

function logout() {
  clearChat() // the demo laptop switches users; the next one must not see this conversation
  kc.logout({ redirectUri: `${location.origin}/` })
}

export default function Shell({ children }) {
  const path = usePathname()
  const [state, setState] = useState('starting')

  useEffect(() => {
    startAuth().then(() => setState('ready'), () => setState('failed'))
  }, [])

  if (state === 'starting') return null
  if (state === 'failed') return <p className="error" role="alert">Không kết nối được dịch vụ đăng nhập. Hãy tải lại trang sau ít phút.</p>

  const me = kc.tokenParsed
  const roles = me?.realm_access?.roles ?? []
  const allowed = (r) => !r.role || [r.role].flat().some((x) => roles.includes(x))
  // A role-gated view does not exist for anyone else: the page says "not found" rather than showing that it exists.
  const hidden = ROUTES.some((r) => r.path === path && !allowed(r))

  return (
    <>
      <header className="masthead">
        <div className="brand">
          <span className="mark" aria-hidden="true"></span>
          <div>
            <p className="kicker">VNeGov · Chính Quyền Số · Một cửa phường/xã</p>
            <h1>Trợ lý thủ tục</h1>
          </div>
        </div>
        <div className="who">
          {kc.authenticated ? (
            <>
              <span>{me.name} <small>({roles.filter((r) => ROLE_LABEL[r]).map((r) => ROLE_LABEL[r]).join(', ') || 'chưa gán vai trò'})</small></span>
              <button className="link" onClick={logout}>Đăng xuất</button>
            </>
          ) : (
            <button className="link" onClick={() => login()}>Đăng nhập</button>
          )}
        </div>
      </header>

      <nav className="tabs" aria-label="Chức năng">
        {ROUTES.filter(allowed).map((r) => (
          <Link key={r.path} href={r.path} aria-current={path === r.path ? 'page' : undefined}>{r.label}</Link>
        ))}
      </nav>

      <main>
        {hidden ? (
          <section aria-labelledby="h-missing">
            <h2 id="h-missing">Không tìm thấy trang</h2>
            <p><Link href="/">Về trang hỏi đáp</Link></p>
          </section>
        ) : children}
      </main>
    </>
  )
}
