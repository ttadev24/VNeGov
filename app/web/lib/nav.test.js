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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PUBLIC_NAV, SO_NAV, TOP_NAV, isSoPath, pathGate, visibleSoNav } from './nav.js'
import { CV_ROLE, LD_ROLE } from './roles.js'

const hrefs = (items) => items.map((i) => i.href)

test('visibleSoNav hides Chờ duyệt and Truy cập AI from chuyen-vien-so', () => {
  assert.deepEqual(visibleSoNav([CV_ROLE]).map((i) => i.label), ['Hàng việc', 'Kho tri thức', 'Xưởng', 'Điều hành'])
})

test('visibleSoNav shows every item to lanh-dao-so and none to a visitor without a department role', () => {
  assert.deepEqual(hrefs(visibleSoNav([LD_ROLE])), hrefs(SO_NAV))
  assert.deepEqual(visibleSoNav(['default-roles-vnegov']), [])
  assert.deepEqual(visibleSoNav([]), [])
})

test('pathGate asks login for /so/hang-viec when signed out', () => {
  assert.deepEqual(pathGate('/so/hang-viec', [], false), { kind: 'login', who: 'Chuyên viên hoặc lãnh đạo Sở' })
})

test('pathGate rejects chuyen-vien-so on /so/duyet', () => {
  assert.deepEqual(pathGate('/so/duyet', [CV_ROLE], true), { kind: 'role', who: 'Lãnh đạo Sở' })
  assert.deepEqual(pathGate('/so/duyet', [], false), { kind: 'login', who: 'Lãnh đạo Sở' })
  assert.equal(pathGate('/so/duyet', [LD_ROLE], true), null)
})

test('the moved pages keep their URLs and their gates', () => {
  assert.deepEqual(pathGate('/thiet-ke', ['default-roles-vnegov'], true), { kind: 'role', who: 'Chuyên viên hoặc lãnh đạo Sở' })
  assert.equal(pathGate('/thiet-ke', [CV_ROLE], true), null)
  assert.deepEqual(pathGate('/truy-cap-mcp', [CV_ROLE], true), { kind: 'role', who: 'Lãnh đạo Sở' })
  assert.deepEqual(pathGate('/truy-cap-mcp', [], false), { kind: 'login', who: 'Lãnh đạo Sở' })
  assert.equal(pathGate('/truy-cap-mcp', [LD_ROLE], true), null)
})

test('a sub-page takes the gate of its section and an unlisted /so/ page needs a department role', () => {
  assert.deepEqual(pathGate('/so/duyet/abc', [CV_ROLE], true), { kind: 'role', who: 'Lãnh đạo Sở' })
  assert.equal(pathGate('/so/hang-viec/abc', [CV_ROLE], true), null)
  assert.deepEqual(pathGate('/so/chua-co', [], false), { kind: 'login', who: 'Chuyên viên hoặc lãnh đạo Sở' })
  assert.equal(pathGate('/so/chua-co', [LD_ROLE], true), null)
})

test('public pages are never gated', () => {
  for (const path of ['/', '/hoi-dap', '/thu-tuc', '/theo-doi', '/nguon', '/do-thi', '/khong-co', '/soan-thao']) {
    assert.equal(pathGate(path, [], false), null, path)
    assert.equal(isSoPath(path), false, path)
  }
})

test('the bottom bar has four entries and every nav item names a Phosphor icon', () => {
  assert.equal(PUBLIC_NAV.length, 4)
  assert.deepEqual(hrefs(PUBLIC_NAV.find((i) => i.children).children), ['/nguon', '/do-thi'])
  for (const item of [...PUBLIC_NAV, ...PUBLIC_NAV.flatMap((i) => i.children ?? []), ...SO_NAV]) assert.match(item.icon, /^[A-Z][A-Za-z]+$/, item.href)
})


test('only Theo dõi câu hỏi has a short name, for the phone bar', () => {
  assert.equal(PUBLIC_NAV.find((n) => n.href === '/theo-doi').short, 'Theo dõi')
  for (const item of PUBLIC_NAV.filter((n) => n.href !== '/theo-doi')) assert.equal('short' in item, false, item.href)
})

test('every nav item is a page of the web client', async () => {
  const { existsSync } = await import('node:fs')
  const page = (group, href) => new URL(`../app/${group}${href === '/' ? '' : href}/page.js`, import.meta.url)
  for (const { href } of [...PUBLIC_NAV, ...TOP_NAV].flatMap((i) => i.children ?? [i])) assert.ok(existsSync(page('(main)', href)), href)
  for (const { href } of SO_NAV) assert.ok(existsSync(page('(so)', href)), href)
})

test('every nav icon is in the icon map the shells draw from', async () => {
  const { NAV_ICONS } = await import('../components/shell/icons.js')
  for (const { href, icon } of [...PUBLIC_NAV, ...PUBLIC_NAV.flatMap((i) => i.children ?? []), ...SO_NAV]) assert.ok(NAV_ICONS[icon], `${href}: ${icon}`)
})

test('the top bar links the six pages of the mockup and the open data as one menu; Chữ lớn keeps the four of the bottom bar', () => {
  assert.deepEqual(TOP_NAV.map((i) => i.label), ['Trang chủ', 'Hỏi đáp', 'Thủ tục', 'Phiếu chuẩn bị', 'Theo dõi', 'Nguồn dữ liệu'])
  assert.deepEqual(hrefs(TOP_NAV.find((i) => i.children).children), ['/nguon', '/do-thi'])
  assert.deepEqual(TOP_NAV.filter((i) => i.wide).map((i) => i.href), ['/'])
  assert.deepEqual(TOP_NAV.filter((i) => !i.normal).map((i) => i.href), PUBLIC_NAV.map((i) => i.href))
})
