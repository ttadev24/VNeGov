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
import { DOCS_URL, PROJECT_LINKS, REPO_URL } from './footer.js'

test('the footer links the source, the docs site, the issues and the licence', () => {
  assert.deepEqual(PROJECT_LINKS.map((l) => l.label), ['Mã nguồn', 'Tài liệu', 'Báo lỗi', 'Giấy phép'])
  assert.deepEqual(PROJECT_LINKS.slice(0, 2).map((l) => l.href), [REPO_URL, DOCS_URL])
  for (const { href } of PROJECT_LINKS.slice(2)) assert.ok(href.startsWith(`${REPO_URL}/`), href)
})