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
import { useRef, useState } from 'react'
import { Dialog } from 'radix-ui'
import { List, SignOut, X } from '@phosphor-icons/react'
import { visibleSoNav } from '../../lib/nav.js'
import AsOfControl from '../AsOfControl.js'
import AsOfBanner from './AsOfBanner.js'
import { NAV_ICONS } from './icons.js'
import SiteFooter from './SiteFooter.js'

const within = (path, href) => path === href || path.startsWith(`${href}/`)

// The rail of DESIGN.md section 4: the pages this person may open, a count beside the ones that wait for them, and who is signed in.
function Rail({ path, roles, counts, account, onNavigate }) {
  return (
    <div className="so-rail-in">
      <Link className="so-logo" href="/so/hang-viec" onClick={onNavigate}>VN<b>e</b>Gov <span>Sở</span></Link>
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
      {account && (
        <div className="so-user">
          <p><b>{account.name}</b><small>{account.roleLabel}</small></p>
          <button type="button" className="btn btn-ghost btn-sm" aria-label={`Đăng xuất ${account.name}`} onClick={account.onLogout}><SignOut aria-hidden="true" />Đăng xuất</button>
        </div>
      )}
    </div>
  )
}

/**
 * The department frame: a left rail on a computer, a sheet from the left on a phone. `roles` decides the items; `counts` maps an
 * item's href to the number beside it; `account` is null when signed out, else { name, roleLabel, onLogout }. `children` is the
 * page or, for a person who may not open it, the gate.
 */
export default function SoShell({ path, roles, counts, account, children }) {
  const [open, setOpen] = useState(false)
  const main = useRef(null)
  // Below 1024px the rail is a drawer, so the bar names the page the officer is on.
  const current = visibleSoNav(roles).find((item) => within(path, item.href))
  return (
    <div className="so-shell">
      <a className="skip-link" href="#so-main">Bỏ qua đến nội dung</a>
      <aside className="so-rail"><Rail path={path} roles={roles} counts={counts} account={account} /></aside>
      <div className="so-shell-main">
        <div className="so-bar">
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger asChild>
              <button type="button" className="icon-btn so-menu" aria-label="Mở menu"><List aria-hidden="true" /></button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="nav-sheet-overlay" />
              <Dialog.Content className="nav-sheet" aria-describedby={undefined}>
                <Dialog.Title className="visually-hidden">Điều hướng</Dialog.Title>
                <Dialog.Close asChild>
                  <button type="button" className="icon-btn nav-sheet-close" aria-label="Đóng menu"><X aria-hidden="true" /></button>
                </Dialog.Close>
                <Rail path={path} roles={roles} counts={counts} account={account} onNavigate={() => setOpen(false)} />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          {current && <span className="so-bar-title">{current.label}</span>}
          <AsOfControl />
          <AsOfBanner focusRef={main} />
        </div>
        <main ref={main} id="so-main" className="so-content" tabIndex={-1}>{children}</main>
        <SiteFooter />
      </div>
    </div>
  )
}
