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
import Link from 'next/link'
import { DropdownMenu } from 'radix-ui'
import { CaretDown, SignOut, TextAa } from '@phosphor-icons/react'
import { PUBLIC_NAV } from '../../lib/nav.js'
import { login } from '../../lib/api.js'
import AsOfControl from '../AsOfControl.js'
import { NAV_ICONS } from './icons.js'

// The VNeGov mark: a seal ring with a check, the same sign as a valid signature, never an agency's seal.
const Mark = () => (
  <svg className="head-mark" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
    <circle cx="20" cy="20" r="19" />
    <circle cx="20" cy="20" r="14.5" />
    <path d="m13.5 20.5 4.5 4.5 8.5-9.5" />
  </svg>
)

const here = (item, path) => path === item.href || item.children?.some((c) => c.href === path)

function DataMenu({ item, path }) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button type="button" className="head-link" data-here={here(item, path) ? '' : undefined}>{item.label}<CaretDown aria-hidden="true" /></button>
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
 * The citizen portal frame (DESIGN.md section 4): top bar on a computer, a bottom bar of four on a phone.
 * `account` is null when signed out, else { name, onLogout }. `bigText` is { on, toggle } where the older-user mode applies.
 * `bigLayout` hides the bottom bar and draws the two large buttons instead.
 */
export default function PublicShell({ path, account, bigText, bigLayout, children }) {
  return (
    <div className={bigLayout ? 'shell elderly' : 'shell'}>
      <div className="shell-main">
        <header className="top-bar">
          <Link className="head-brand" href="/" aria-label="VNeGov, trang chủ"><Mark /><span><b>VNeGov</b><small>Chính quyền số</small></span></Link>
          {!bigLayout && (
            <nav className="head-nav" aria-label="Điều hướng chính">
              {PUBLIC_NAV.map((item) => (item.children
                ? <DataMenu key={item.label} item={item} path={path} />
                : <Link key={item.href} className="head-link" href={item.href} aria-current={path === item.href ? 'page' : undefined}>{item.label}</Link>))}
            </nav>
          )}
          <div className="top-tools">
            <AsOfControl />
            {bigText && (
              <button type="button" className="btn btn-ghost head-big" aria-label="Chữ lớn" aria-pressed={bigText.on} onClick={bigText.toggle}>
                <TextAa aria-hidden="true" /><span>Chữ lớn</span>
              </button>
            )}
            {account ? (
              <>
                <Link className="btn btn-sm" href="/so/hang-viec">Vào khu Sở</Link>
                <button type="button" className="btn btn-ghost btn-sm" aria-label={`Đăng xuất ${account.name}`} onClick={account.onLogout}><SignOut aria-hidden="true" />Đăng xuất</button>
              </>
            ) : (
              <button type="button" className="btn btn-sm" onClick={() => login('/so/hang-viec')}>Cán bộ Sở</button>
            )}
          </div>
        </header>

        {bigLayout && (
          <nav className="big-nav" aria-label="Chức năng">
            {PUBLIC_NAV.slice(0, 2).map((item) => <Link key={item.href} href={item.href} aria-current={path === item.href ? 'page' : undefined}>{item.label}</Link>)}
          </nav>
        )}

        <main className="shell-content">{children}</main>

        {!bigLayout && (
          <nav className="bottom-bar" aria-label="Điều hướng nhanh">
            {PUBLIC_NAV.map((item) => {
              const Icon = NAV_ICONS[item.icon]
              return <Link key={item.href} href={item.href} aria-current={here(item, path) ? 'page' : undefined}><Icon aria-hidden="true" />{item.label}</Link>
            })}
          </nav>
        )}
      </div>
    </div>
  )
}
