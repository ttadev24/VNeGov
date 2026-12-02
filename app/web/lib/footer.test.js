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
import { DOCS_URL, FOOTER_COLUMNS, PROJECT_CARDS, PROJECT_LINKS, REPO_URL, shownUrl, showsFooter } from './footer.js'

test('the footer columns list the pages of the top bar, then the open-data pages', () => {
  assert.deepEqual(FOOTER_COLUMNS.map((c) => c.title), ['Người dân', 'Dữ liệu mở'])
  assert.deepEqual(FOOTER_COLUMNS[0].links.map((l) => l.href), ['/hoi-dap', '/thu-tuc', '/theo-doi'])
  assert.deepEqual(FOOTER_COLUMNS[1].links.map((l) => l.href), ['/nguon', '/do-thi'])
  assert.equal(FOOTER_COLUMNS[0].links.find((l) => l.href === '/theo-doi').label, 'Theo dõi câu hỏi')
})

test('the project cards and links point at the repository and the docs site', () => {
  assert.deepEqual(PROJECT_CARDS.map((c) => c.href), [REPO_URL, DOCS_URL])
  for (const { href } of [...PROJECT_CARDS, ...PROJECT_LINKS]) assert.match(href, /^https:\/\//, href)
  for (const { href } of PROJECT_LINKS) assert.ok(href.startsWith(`${REPO_URL}/`), href)
  for (const { icon } of PROJECT_CARDS) assert.match(icon, /^[A-Z][A-Za-z]+$/)
})

test('a card prints the address without its scheme or trailing slash', () => {
  assert.equal(shownUrl(REPO_URL), 'github.com/ttadev24/VNeGov')
  assert.equal(shownUrl(DOCS_URL), 'ttadev24.github.io/VNeGov')
})

test('every citizen page has the footer but Hỏi đáp and the Chữ lớn mode', () => {
  for (const path of ['/', '/thu-tuc', '/theo-doi', '/nguon', '/do-thi', '/phieu', '/hoi-dap-cu']) assert.equal(showsFooter(path, false), true, path)
  assert.equal(showsFooter('/hoi-dap', false), false)
  assert.equal(showsFooter('/hoi-dap/phien', false), false)
  for (const path of ['/', '/thu-tuc']) assert.equal(showsFooter(path, true), false, path)
})
