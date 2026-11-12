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
import Link from 'next/link'
import { DropdownMenu } from 'radix-ui'
import { CaretDown } from '@phosphor-icons/react'
import { NAV_ICONS } from './icons.js'

// The groups of nav.js laid out across the header (S3): a group with one page is a link, a larger one opens a menu.
export default function HeadNav({ groups, path }) {
  return (
    <nav className="head-nav" aria-label="Điều hướng chính">
      {groups.map((g) => {
        const here = g.items.some((i) => i.path === path)
        if (g.items.length === 1) {
          const [item] = g.items
          return <Link key={g.label} className="head-link" href={item.path} aria-current={here ? 'page' : undefined}>{g.label}</Link>
        }
        return (
          <DropdownMenu.Root key={g.label} modal={false}>
            <DropdownMenu.Trigger asChild>
              <button type="button" className="head-link" data-here={here ? '' : undefined}>{g.label}<CaretDown aria-hidden="true" /></button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className="head-menu" align="start" sideOffset={6}>
                {g.items.map((item) => {
                  const Icon = NAV_ICONS[item.icon]
                  return (
                    <DropdownMenu.Item key={item.path} asChild>
                      <Link className="head-item" href={item.path} aria-current={path === item.path ? 'page' : undefined}><Icon aria-hidden="true" />{item.label}</Link>
                    </DropdownMenu.Item>
                  )
                })}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        )
      })}
    </nav>
  )
}
