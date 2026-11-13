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
import { CV_ROLE, LD_ROLE } from './roles.js'

test('a visitor without a department role sees the citizen and transparency groups', () => {
  assert.deepEqual(visibleGroups([]).map((g) => g.label), ['Người dân', 'Minh bạch'])
})

test('a chuyên viên also sees Sở', () => {
  assert.deepEqual(visibleGroups([CV_ROLE]).map((g) => g.label), ['Người dân', 'Sở', 'Minh bạch'])
})

test('a role-gated page asks a signed-out person to sign in and tells a signed-in one which role it needs', () => {
  assert.deepEqual(pathGate('/thiet-ke', [], false), { kind: 'login', who: 'Chuyên viên hoặc lãnh đạo Sở' })
  assert.deepEqual(pathGate('/thiet-ke', ['default-roles-vnegov'], true), { kind: 'role', who: 'Chuyên viên hoặc lãnh đạo Sở' })
  assert.equal(pathGate('/thiet-ke', [LD_ROLE], true), null)
  assert.equal(pathGate('/thiet-ke', [CV_ROLE], true), null)
  assert.equal(pathGate('/', [], false), null)
  assert.equal(pathGate('/khong-co', [], false), null)
})

test('the bottom bar holds the citizen pages and every item names a Phosphor icon', () => {
  assert.deepEqual(CITIZEN_TABS.map((t) => t.path), ['/', '/hoi-dap', '/thu-tuc'])
  for (const item of NAV_GROUPS.flatMap((g) => g.items)) assert.match(item.icon, /^[A-Z][A-Za-z]+$/, item.path)
})

test('the MCP access page is listed for lãnh đạo Sở only', () => {
  const item = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.path === '/truy-cap-mcp')
  assert.equal(item.label, 'Truy cập AI')
  assert.equal(NAV_GROUPS.find((g) => g.items.includes(item)).label, 'Sở')
  const sees = (roles) => visibleGroups(roles).flatMap((g) => g.items).some((i) => i.path === '/truy-cap-mcp')
  assert.equal(sees([LD_ROLE]), true)
  assert.equal(sees([CV_ROLE]), false)
  assert.equal(sees([]), false)
  assert.deepEqual(pathGate('/truy-cap-mcp', [CV_ROLE], true), { kind: 'role', who: 'Lãnh đạo Sở' })
  assert.deepEqual(pathGate('/truy-cap-mcp', [], false), { kind: 'login', who: 'Lãnh đạo Sở' })
  assert.equal(pathGate('/truy-cap-mcp', [LD_ROLE], true), null)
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
