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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CITIZEN_TABS, NAV_GROUPS, pathGate, visibleGroups } from './nav.js'
import { SO_ROLE } from './roles.js'

test('a citizen without staff roles sees the citizen and transparency groups', () => {
  assert.deepEqual(visibleGroups([]).map((g) => g.label), ['Người dân', 'Minh bạch'])
})

test('a Sở designer also sees Sở và Bộ, and a ward officer sees Xã, phường', () => {
  assert.deepEqual(visibleGroups([SO_ROLE]).map((g) => g.label), ['Người dân', 'Sở và Bộ', 'Minh bạch'])
  assert.deepEqual(visibleGroups(['cong-chuc']).map((g) => g.label), ['Người dân', 'Xã, phường', 'Minh bạch'])
})

test('a role-gated page asks a signed-out person to sign in and tells a signed-in one which role it needs', () => {
  assert.deepEqual(pathGate('/thiet-ke', [], false), { kind: 'login', who: 'Sở hoặc Bộ' })
  assert.deepEqual(pathGate('/can-bo', ['citizen'], true), { kind: 'role', who: 'cán bộ xã, phường' })
  assert.equal(pathGate('/thiet-ke', ['designer-bo'], true), null)
  assert.equal(pathGate('/', [], false), null)
  assert.equal(pathGate('/khong-co', [], false), null)
})

test('the bottom bar holds the citizen pages and every item names a Phosphor icon', () => {
  assert.deepEqual(CITIZEN_TABS.map((t) => t.path), ['/', '/hoi-dap', '/thu-tuc', '/ho-so'])
  for (const item of NAV_GROUPS.flatMap((g) => g.items)) assert.match(item.icon, /^[A-Z][A-Za-z]+$/, item.path)
})

test('the MCP access page is listed for Sở and Bộ only', () => {
  const item = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.path === '/truy-cap-mcp')
  assert.equal(item.label, 'Truy cập AI')
  assert.equal(NAV_GROUPS.find((g) => g.items.includes(item)).label, 'Sở và Bộ')
  const sees = (roles) => visibleGroups(roles).flatMap((g) => g.items).some((i) => i.path === '/truy-cap-mcp')
  assert.equal(sees([SO_ROLE]), true)
  assert.equal(sees(['designer-bo']), true)
  assert.equal(sees(['citizen']), false)
  assert.equal(sees([]), false)
  assert.deepEqual(pathGate('/truy-cap-mcp', ['citizen'], true), { kind: 'role', who: 'Sở hoặc Bộ' })
  assert.deepEqual(pathGate('/truy-cap-mcp', [], false), { kind: 'login', who: 'Sở hoặc Bộ' })
  assert.equal(pathGate('/truy-cap-mcp', ['designer-bo'], true), null)
})

test('every nav item is a page of the web client', async () => {
  const { existsSync } = await import('node:fs')
  for (const { path } of NAV_GROUPS.flatMap((g) => g.items)) {
    assert.ok(existsSync(new URL(`../app/(main)${path === '/' ? '' : path}/page.js`, import.meta.url)), path)
  }
})

test('every nav icon is in the icon map the shell draws from', async () => {
  const { NAV_ICONS } = await import('../components/shell/icons.js')
  for (const { path, icon } of NAV_GROUPS.flatMap((g) => g.items)) assert.ok(NAV_ICONS[icon], `${path}: ${icon}`)
})
