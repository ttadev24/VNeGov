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
import { layoutPx, layoutRect, pageZoom } from './zoom.js'

test('the page zoom is read from the root, 1 when there is none', () => {
  assert.equal(pageZoom({ currentCSSZoom: 0.85 }), 0.85)
  assert.equal(pageZoom({}), 1)
  assert.equal(pageZoom(null), 1)
  assert.equal(pageZoom({ currentCSSZoom: 0 }), 1, 'a zoom of 0 is no zoom')
})

test('a length measured on screen becomes the length to write in a style under the zoom', () => {
  assert.equal(layoutPx(85, 0.85), 100)
  assert.equal(layoutPx(85, 1), 85)
  assert.deepEqual(layoutRect({ left: 17, top: 34, width: 85, height: 170, right: 102, bottom: 204 }, 0.85), { left: 20, top: 40, width: 100, height: 200, right: 120, bottom: 240 })
})
