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
import { usePathname, useRouter } from 'next/navigation'
import { kc, login } from '../lib/api.js'
import SupportBar from './SupportBar.js'
import AsOfControl from './AsOfControl.js'
import { ElderlyContext } from './ElderlyContext.js'
import { ELDERLY_PATHS, isElderly, isElderlyPath, readElderlyParam, setElderly, withoutElderlyParam } from '../lib/elderly.js'
import { clearChat } from '../lib/intent.js'
import { restoreDay } from '../lib/viewDay.js'
import { pathGate, visibleGroups } from '../lib/nav.js'
import { SignOut } from '@phosphor-icons/react'
import Sidebar from './shell/Sidebar.js'
import TopBar from './shell/TopBar.js'
import BottomBar from './shell/BottomBar.js'
import { isGuest, loadGuest, saveGuest, clearGuest, hoursLeft, initOptions, onRefreshError, takeEndedNotice } from '../lib/guest.js'

const ROLE_LABEL = { citizen: 'Người dân', 'mot-cua': 'Một cửa', 'cong-chuc': 'Công chức', 'lanh-dao': 'Lãnh đạo', designer: 'Quản trị quy trình – Sở', 'designer-bo': 'Quản trị quy trình – Bộ' }
// The older-user layout offers the three citizen tasks as large buttons.
const BIG_NAV = [{ path: '/hoi-dap', label: 'Hỏi đáp' }, { path: '/thu-tuc', label: 'Tạo hồ sơ' }, { path: '/ho-so', label: 'Hồ sơ của tôi' }]

// check-sso: visitors can ask questions without logging in; a session that already exists is picked up silently.
// A guest starts from the tokens kept on this device; a guest the server has swept is forgotten and the page reloads signed out.
let started = null
function startAuth() {
  if (started) return started
  const guest = loadGuest()
  kc.onAuthRefreshSuccess = () => { if (loadGuest()) saveGuest({ ...loadGuest(), token: kc.token, refreshToken: kc.refreshToken, idToken: kc.idToken }) }
  // keycloak-js clears the refresh token only when Keycloak refuses it (HTTP 400): that, not a network error, means the guest is gone.
  const refused = () => !kc.refreshToken
  kc.onAuthRefreshError = () => onRefreshError({ refused: refused() })
  started = kc.init(initOptions(guest)).catch((e) => {
    if (!guest || !refused()) throw e // signed-out page with "Không kết nối được dịch vụ đăng nhập"; the session stays for a reload
    onRefreshError({ refused: true })
    return new Promise(() => {}) // the page is reloading
  })
  return started
}

function endGuest() {
  clearGuest()
  clearChat()
  location.assign('/')
}

function logout() {
  clearChat() // the demo laptop switches users; the next one must not see this conversation
  kc.logout({ redirectUri: `${location.origin}/` })
}

export default function Shell({ children }) {
  const path = usePathname()
  const router = useRouter()
  const [state, setState] = useState('starting')
  const [ended, setEnded] = useState(false)
  const [elderly, setElderlyOn] = useState(false)

  useEffect(() => {
    // The flag is read before the sign-in starts: Shell draws nothing until then, so the page never shows the normal layout first.
    const asked = readElderlyParam(location.search)
    if (asked === null) setElderlyOn(isElderly())
    else {
      setElderly(asked)
      setElderlyOn(asked) // held in memory too: with blocked storage it lasts for this visit
      history.replaceState(history.state, '', withoutElderlyParam(location.href)) // keep the state: Next.js reloads the page when it pops an entry without its own
    }
    setEnded(takeEndedNotice())
    // Before the sign-in: the pages draw only after it, and their first calls must already carry the day kept for this tab.
    restoreDay()
    startAuth().then(() => setState('ready'), () => setState('failed'))
  }, [])

  // The portal is too dense for the older-user layout, whose home is the step-by-step Q&A (D35). The server already sends
  // /?cao-tuoi=… there; this covers the mode kept on the device and `next dev`, which has no server in front.
  useEffect(() => {
    if (elderly && path === '/') router.replace('/hoi-dap')
  }, [elderly, path, router])

  if (state === 'starting') return null
  if (state === 'failed') return <p className="error" role="alert">Không kết nối được dịch vụ đăng nhập. Hãy tải lại trang sau ít phút.</p>

  const me = kc.tokenParsed
  const roles = me?.realm_access?.roles ?? []
  const groups = visibleGroups(roles)
  const gate = pathGate(path, roles, kc.authenticated)
  const citizenPage = isElderlyPath(path)
  const bigLayout = elderly && citizenPage
  const switchTo = (on) => { setElderly(on); setElderlyOn(on) }

  const account = kc.authenticated && isGuest(me.preferred_username) ? (
    <>
      <span className="top-who">Khách, còn {hoursLeft(loadGuest()?.expiresAt ?? new Date().toISOString())} giờ</span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={endGuest}>Kết thúc phiên khách</button>
    </>
  ) : kc.authenticated ? (
    <>
      <span className="top-who">{me.name} <small>{roles.filter((r) => ROLE_LABEL[r]).map((r) => ROLE_LABEL[r]).join(', ') || 'chưa gán vai trò'}</small></span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={logout}><SignOut aria-hidden="true" />Đăng xuất</button>
    </>
  ) : (
    <button type="button" className="btn btn-sm" onClick={() => login()}>Đăng nhập</button>
  )

  return (
    <div className={bigLayout ? 'shell elderly' : 'shell'}>
      {!bigLayout && <aside className="shell-side" aria-label="Điều hướng chính"><Sidebar groups={groups} path={path} /></aside>}
      <div className="shell-main">
      <AsOfControl />
      <TopBar groups={groups} path={path} account={account} menu={!bigLayout} />

      {citizenPage && (
        <div className="elderly-switch">
          {bigLayout
            ? <button type="button" className="secondary" onClick={() => switchTo(false)}>Về giao diện thường</button>
            : <button type="button" className="secondary" onClick={() => switchTo(true)}>Chữ lớn, dễ dùng</button>}
        </div>
      )}

      {bigLayout && (
        <nav className="big-nav" aria-label="Chức năng">
          {BIG_NAV.map((r) => <Link key={r.path} href={r.path} aria-current={path === r.path ? 'page' : undefined}>{r.label}</Link>)}
        </nav>
      )}

      <main className="shell-content">
        {ended && <p className="status" role="status">Phiên khách đã hết</p>}
        {gate ? (
          <section className="gate" aria-labelledby="h-gate">
            <h2 id="h-gate">{gate.kind === 'login' ? 'Cần đăng nhập' : 'Chưa có quyền mở trang này'}</h2>
            {gate.kind === 'login' ? (
              <>
                <p>Trang này dành cho {gate.who}. Đăng nhập để mở.</p>
                <button type="button" className="btn btn-primary" onClick={() => login(path)}>Đăng nhập</button>
              </>
            ) : (
              <>
                <p>Tài khoản của bạn không có vai {gate.who} nên không mở được trang này.</p>
                <p><Link href="/">Về trang chủ</Link></p>
              </>
            )}
          </section>
        ) : <ElderlyContext.Provider value={bigLayout}>{children}</ElderlyContext.Provider>}
      </main>
      {!gate && citizenPage && <SupportBar />}
      {!bigLayout && citizenPage && <BottomBar path={path} />}
      </div>
    </div>
  )
}
