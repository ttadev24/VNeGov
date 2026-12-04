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
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Dialog, Popover } from 'radix-ui'
import { Bell, CaretRight, House, List, MagnifyingGlass, SignOut, X } from '@phosphor-icons/react'
import { visibleSoNav } from '../../lib/nav.js'
import AsOfControl from '../AsOfControl.js'
import AsOfBanner from './AsOfBanner.js'
import { NAV_ICONS } from './icons.js'
import Mark from './Mark.js'

const within = (path, href) => path === href || path.startsWith(`${href}/`)

/** Two letters for the avatar: the first and the last word of the name ("Nguyễn Văn An" is "NA"). */
export const initials = (name) => {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return '?'
  const first = words[0][0]
  const last = words.length > 1 ? words[words.length - 1][0] : ''
  return `${first}${last}`.toLocaleUpperCase('vi')
}

// The rail of DESIGN.md section 4 (the Department look): the lotus and the workspace, the pages this person may open with a count
// beside the ones that wait for them, the team's lotus art, and the way back to the citizen pages.
// In the menu sheet of a phone it also holds `account`, which the bar has no room for there.
function Rail({ path, roles, counts, account, onNavigate }) {
  return (
    <div className="so-rail-in">
      <Link className="so-brand" href="/so/hang-viec" onClick={onNavigate}>
        <Mark />
        <b>VNeGov</b>
        <span>Trợ Lý Thủ Tục Số</span>
      </Link>
      {account && <Account account={account} />}
      <p className="so-workspace">Không gian làm việc<b>Sở Tư pháp</b></p>
      <nav className="so-nav" aria-label="Khu cán bộ Sở">
        {visibleSoNav(roles).map((item) => {
          const Icon = NAV_ICONS[item.icon]
          const count = counts?.[item.href]
          return (
            <Link key={item.href} className="so-item" href={item.href} onClick={onNavigate} aria-current={within(path, item.href) ? 'page' : undefined}>
              <Icon aria-hidden="true" />{item.label}
              {count > 0 && <span className="so-count" aria-label={`${count} việc đang chờ`}>{count}</span>}
            </Link>
          )
        })}
      </nav>
      <div className="so-rail-art" aria-hidden="true" />
      <Link className="so-home" href="/" onClick={onNavigate}><House weight="fill" aria-hidden="true" />Về trang người dân</Link>
    </div>
  )
}

// Who is signed in, on the top bar: the avatar, the name and the role, and sign-out, which a shared office computer needs in view.
function Account({ account }) {
  return (
    <div className="so-account">
      <span className="so-avatar" aria-hidden="true">{initials(account.name)}</span>
      <p className="so-who"><b>{account.name}</b><small>{account.roleLabel}</small></p>
      <button type="button" className="btn btn-ghost btn-sm so-logout" aria-label={`Đăng xuất ${account.name}`} onClick={account.onLogout}>
        <SignOut aria-hidden="true" /><span>Đăng xuất</span>
      </button>
    </div>
  )
}

// The search of the top bar (the design team's mockup): from any Department page it opens Hàng việc with what was typed, which
// the list's own search then holds (Board reads ?q=).
function TopSearch() {
  const router = useRouter()
  const [text, setText] = useState('')
  const submit = (e) => {
    e.preventDefault()
    const q = text.trim()
    router.push(q ? `/so/hang-viec?q=${encodeURIComponent(q)}` : '/so/hang-viec')
  }
  return (
    <form className="so-topsearch" role="search" aria-label="Tìm trong hàng việc" onSubmit={submit}>
      <MagnifyingGlass aria-hidden="true" />
      <input type="search" aria-label="Tìm trong hàng việc theo mã hoặc nội dung" placeholder="Tìm theo mã yêu cầu, nội dung câu hỏi…" value={text} onChange={(e) => setText(e.target.value)} />
    </form>
  )
}

// What each count of the rail stands for, in the bell's words.
const WAITING = { '/so/hang-viec': 'câu đang mở trong Hàng việc', '/so/duyet': 'mục chờ Lãnh đạo duyệt' }

// The bell of the mockup holds the work waiting for this person, the counts of the rail: a dot when there is any, and a panel that
// names each count with its page. It is no feed of events, since VNeGov keeps none.
function WaitingBell({ roles, counts }) {
  const items = visibleSoNav(roles).filter((item) => counts?.[item.href] > 0 && WAITING[item.href])
  const total = items.reduce((n, item) => n + counts[item.href], 0)
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button type="button" className="icon-btn so-bell" aria-label={total ? `Việc đang chờ: ${total}` : 'Việc đang chờ: không có'}>
          <Bell aria-hidden="true" />{total > 0 && <span className="so-bell-dot" aria-hidden="true" />}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="so-bell-panel" align="end" sideOffset={8}>
          <p className="so-bell-title">Việc đang chờ bạn</p>
          {items.length === 0
            ? <p className="so-bell-none">Không có việc nào đang chờ.</p>
            : (
              <ul>
                {items.map((item) => (
                  <li key={item.href}>
                    <Popover.Close asChild>
                      <Link href={item.href}><b>{counts[item.href]}</b> {WAITING[item.href]}<CaretRight aria-hidden="true" /></Link>
                    </Popover.Close>
                  </li>
                ))}
              </ul>
            )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/**
 * The department frame: a left rail on a computer, a sheet from the left on a phone, and a top bar with the path, the viewed day
 * and the account. `roles` decides the items; `counts` maps an item's href to the number beside it; `account` is null when signed
 * out, else { name, roleLabel, onLogout }. `children` is the page or, for a person who may not open it, the gate.
 */
export default function SoShell({ path, roles, counts, account, children }) {
  const [open, setOpen] = useState(false)
  const main = useRef(null)
  // data-scrolling on <html> while the page moves, so hover effects rest until it stops (shell.css); set once, not per event.
  useEffect(() => {
    const root = document.documentElement
    let timer
    const onScroll = () => {
      if (!('scrolling' in root.dataset)) root.dataset.scrolling = ''
      clearTimeout(timer)
      timer = setTimeout(() => { delete root.dataset.scrolling }, 160)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      clearTimeout(timer)
      delete root.dataset.scrolling
    }
  }, [])
  const current = visibleSoNav(roles).find((item) => within(path, item.href))
  return (
    <div className="so-shell">
      <a className="skip-link" href="#so-main">Bỏ qua đến nội dung</a>
      <aside className="so-rail"><Rail path={path} roles={roles} counts={counts} /></aside>
      <div className="so-shell-main">
        <div className="so-bar">
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger asChild>
              <button type="button" className="icon-btn so-menu" aria-label="Mở menu"><List aria-hidden="true" /></button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="nav-sheet-overlay" />
              <Dialog.Content className="nav-sheet so-sheet" aria-describedby={undefined}>
                <Dialog.Title className="visually-hidden">Điều hướng</Dialog.Title>
                <Dialog.Close asChild>
                  <button type="button" className="icon-btn nav-sheet-close" aria-label="Đóng menu"><X aria-hidden="true" /></button>
                </Dialog.Close>
                <Rail path={path} roles={roles} counts={counts} account={account} onNavigate={() => setOpen(false)} />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <nav className="so-crumbs" aria-label="Vị trí">
            <Link className="so-crumb-home" href="/so/hang-viec"><House weight="fill" aria-hidden="true" /><span>Khu vực cán bộ</span></Link>
            {current && <><span className="so-crumb-sep" aria-hidden="true">/</span><span className="so-bar-title" aria-current="page">{current.label}</span></>}
          </nav>
          {account && <TopSearch />}
          <AsOfControl />
          {account && <WaitingBell roles={roles} counts={counts} />}
          {account && <Account account={account} />}
          <AsOfBanner focusRef={main} />
        </div>
        {/* A working area: no footer, the page ends with its work (DESIGN.md section 4, Footer). */}
        <main ref={main} id="so-main" className="so-content" tabIndex={-1}>{children}</main>
      </div>
    </div>
  )
}
