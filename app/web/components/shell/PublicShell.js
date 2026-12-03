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
import { DropdownMenu } from 'radix-ui'
import { useRef } from 'react'
import { CaretDown, MagnifyingGlass, SignOut, TextAa, UserCircle } from '@phosphor-icons/react'
import { PUBLIC_NAV, TOP_NAV } from '../../lib/nav.js'
import { login } from '../../lib/api.js'
import AsOfBanner from './AsOfBanner.js'
import { NAV_ICONS } from './icons.js'
import Mark from './Mark.js'
import SiteFooter from './SiteFooter.js'

const here = (item, path) => path === item.href || item.children?.some((c) => c.href === path)

function NavIcon({ name }) {
  const Icon = NAV_ICONS[name]
  return Icon ? <Icon className="head-link-icon" aria-hidden="true" /> : null
}

function DataMenu({ item, path }) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button type="button" className="head-link" data-here={here(item, path) ? '' : undefined}><NavIcon name={item.topIcon} />{item.label}<CaretDown aria-hidden="true" /></button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="head-menu" align="start" sideOffset={6}>
          {item.children.map((child) => {
            const Icon = NAV_ICONS[child.icon]
            return (
              <DropdownMenu.Item key={child.href} asChild>
                <Link className="head-item" href={child.href} aria-current={path === child.href ? 'page' : undefined}><Icon aria-hidden="true" />{child.label}</Link>
              </DropdownMenu.Item>
            )
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

/**
 * The citizen portal frame (DESIGN.md section 4): a top bar of one 64px row at every width, with a bottom bar of four on a phone,
 * the strip that names the viewed day under the top bar, and the footer under the page where it has room (lib/footer.js).
 * `account` is null when signed out, else { name, onLogout }. `bigText` is { on, toggle } where the older-user mode applies.
 * `bigLayout` is the large-text mode: the same bars, with 64px controls (DESIGN.md section 7).
 */
export default function PublicShell({ path, account, bigText, bigLayout, children }) {
  const main = useRef(null)
  return (
    <div className={bigLayout ? 'shell large-text' : 'shell'}>
      <div className="shell-main">
        <header className="top-bar">
          <Link className="head-brand" href="/" aria-label="VNeGov, trang chủ"><Mark /><span><b>VNeGov</b><small>Trợ lý thủ tục số</small></span></Link>
          <nav className="head-nav" aria-label="Điều hướng chính">
            {TOP_NAV.map((item) => (item.children
              ? <DataMenu key={item.label} item={item} path={path} />
              : <Link key={item.href} className="head-link" data-wide={item.wide ? '' : undefined} data-normal={item.normal ? '' : undefined} href={item.href} aria-current={path === item.href ? 'page' : undefined}><NavIcon name={item.topIcon} />{item.label}</Link>))}
          </nav>
          <div className="top-tools">
            <Link className="head-find" href="/thu-tuc" aria-label="Tìm thủ tục" title="Tìm thủ tục"><MagnifyingGlass aria-hidden="true" /></Link>
            {bigText && (
              <button type="button" className="btn btn-ghost head-big" aria-label="Chữ lớn" aria-pressed={bigText.on} onClick={bigText.toggle}>
                <TextAa aria-hidden="true" /><span>Chữ lớn</span>
              </button>
            )}
            {account ? (
              <>
                <Link className="btn btn-sm btn-line head-staff" href="/so/hang-viec"><UserCircle aria-hidden="true" />Vào khu Sở</Link>
                <button type="button" className="btn btn-ghost btn-sm head-logout" aria-label={`Đăng xuất ${account.name}`} onClick={account.onLogout}><SignOut aria-hidden="true" />Đăng xuất</button>
              </>
            ) : (
              <button type="button" className="btn btn-sm btn-line head-staff" onClick={() => login('/so/hang-viec')}><UserCircle aria-hidden="true" />Cán bộ Sở</button>
            )}
          </div>
        </header>
        <AsOfBanner focusRef={main} />

        <main ref={main} className="shell-content" tabIndex={-1}>{children}</main>
        <SiteFooter />

        <nav className="bottom-bar" aria-label="Điều hướng nhanh">
          {PUBLIC_NAV.map((item) => {
            const Icon = NAV_ICONS[item.icon]
            return <Link key={item.href} href={item.href} aria-label={item.label} aria-current={here(item, path) ? 'page' : undefined}><Icon aria-hidden="true" />{item.short ?? item.label}</Link>
          })}
        </nav>
      </div>
    </div>
  )
}
