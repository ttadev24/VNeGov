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
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { kc } from '../lib/api.js'
import { LargeTextContext } from './LargeTextContext.js'
import { LARGE_OFFERED, bigTextPath, isLarge, isLargePath, readLargeParam, setLarge, withoutLargeParam } from '../lib/largeText.js'
import { clearChat } from '../lib/intent.js'
import { restoreDay } from '../lib/viewDay.js'
import { pathGate } from '../lib/nav.js'
import { CV_ROLE, LD_ROLE } from '../lib/roles.js'
import { AUTH_WAIT_MS, shellView } from '../lib/shellView.js'
import { useSoCounts } from '../lib/useSoCounts.js'
import PublicShell from './shell/PublicShell.js'
import SoShell from './shell/SoShell.js'
import Gate from './shell/Gate.js'
import Skeleton from './ui/Skeleton.js'
import ErrorBlock from './ui/ErrorBlock.js'

const ROLE_LABEL = { 'chuyen-vien-so': 'Chuyên viên Sở', 'lanh-dao-so': 'Lãnh đạo Sở' }

// check-sso: visitors can ask questions without logging in; a session that already exists is picked up silently.
let started = null
function startAuth() {
  if (started) return started
  started = kc.init({ pkceMethod: 'S256', checkLoginIframe: false, onLoad: 'check-sso', silentCheckSsoRedirectUri: `${location.origin}/silent-check-sso.html` })
  return started
}

function logout() {
  clearChat() // the demo laptop switches users; the next one must not see this conversation
  kc.logout({ redirectUri: `${location.origin}/` })
}

/** Sign-in and the large-text mode, then the frame of the group: 'public' for the citizen portal, 'so' for the department. */
export default function Shell({ group, children }) {
  const path = usePathname()
  const router = useRouter()
  const [state, setState] = useState('starting') // the sign-in check: starting | ready | failed
  const [local, setLocal] = useState(false) // the large-text flag and the viewed day are read
  const [large, setLargeOn] = useState(false)
  const me = kc.tokenParsed
  const roles = me?.realm_access?.roles ?? []
  // The numbers on the rail items; read before the early returns below because a hook cannot come after them.
  const counts = useSoCounts({
    staff: group === 'so' && state === 'ready' && kc.authenticated && (roles.includes(CV_ROLE) || roles.includes(LD_ROLE)),
    leader: roles.includes(LD_ROLE),
  }, path)

  useEffect(() => {
    // The flag is read before the sign-in starts: Shell draws nothing until then, so the page never shows the normal layout first.
    const asked = readLargeParam(location.search)
    if (asked === null) setLargeOn(LARGE_OFFERED && isLarge())
    else {
      setLarge(asked)
      setLargeOn(LARGE_OFFERED && asked) // held in memory too: with blocked storage it lasts for this visit
      history.replaceState(history.state, '', withoutLargeParam(location.href)) // keep the state: Next.js reloads the page when it pops an entry without its own
    }
    // Before the sign-in: the pages draw only after it, and their first calls must already carry the day kept for this tab.
    restoreDay()
    setLocal(true)
    // A check that answers late still signs the person in; one that never answers stops holding the Sở pages back.
    startAuth().then(() => setState('ready'), () => setState('failed'))
    const wait = setTimeout(() => setState((now) => (now === 'starting' ? 'failed' : now)), AUTH_WAIT_MS)
    return () => clearTimeout(wait)
  }, [])

  // The portal is too dense for the large-text layout, whose home is the step-by-step Q&A (D35). The server already sends
  // /?chu-lon=… and the old /?cao-tuoi=… there; this covers the mode kept on the device and `next dev`, which has no server in front.
  useEffect(() => {
    if (group === 'public' && large && path === '/') router.replace('/hoi-dap')
  }, [group, large, path, router])

  const view = shellView({ group, local, auth: state })
  if (view === 'blank') return <div className="shell-wait" aria-busy="true" aria-label="Đang mở trang"><Skeleton lines={3} /></div>
  if (view === 'error') return <div className="shell-wait"><ErrorBlock message="Không kết nối được dịch vụ đăng nhập." kept="Thử lại sau ít phút; câu hỏi và phiếu đã lưu vẫn còn." onRetry={() => location.reload()} /></div>

  const roleLabel = roles.filter((r) => ROLE_LABEL[r]).map((r) => ROLE_LABEL[r]).join(', ') || 'chưa gán vai trò'

  if (group === 'so') {
    const gate = pathGate(path, roles, kc.authenticated)
    const account = kc.authenticated ? { name: me.name, roleLabel, onLogout: logout } : null
    return <SoShell path={path} roles={roles} counts={counts} account={account}>{gate ? <Gate gate={gate} path={path} /> : children}</SoShell>
  }

  const bigLayout = large && isLargePath(path)
  const switchTo = (on) => { setLarge(on); setLargeOn(on) }
  return (
    <PublicShell path={path} bigLayout={bigLayout}
      // Until the check answers, or when it cannot, the person is shown as signed out: "Cán bộ Sở" stays the way in.
      account={state === 'ready' && kc.authenticated ? { name: me.name, onLogout: logout } : null}
      // Chữ lớn (S4): shown on / and the citizen pages, where it applies; on / it opens Hỏi đáp (D35).
      bigText={LARGE_OFFERED && bigTextPath(path) ? { on: large, toggle: () => switchTo(!large) } : null}>
      <LargeTextContext.Provider value={bigLayout}>{children}</LargeTextContext.Provider>
    </PublicShell>
  )
}
