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
import { BAR_START, BAR_STOP, startsRoute, trickle } from './routeBar.js'

const here = 'https://vnegov.test/theo-doi?ma=HD-1#tien-do'
const click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false }
const link = (href, extra = {}) => ({ href, target: '', download: false, ...extra })

test('a plain click on a link to another page of the site starts the bar', () => {
  assert.equal(startsRoute(click, link('https://vnegov.test/hoi-dap'), here), true)
})

test('a link that only changes the query starts the bar', () => {
  assert.equal(startsRoute(click, link('https://vnegov.test/theo-doi?ma=HD-2'), here), true)
})

test('a link to the same page or only to an anchor on it does not start the bar', () => {
  assert.equal(startsRoute(click, link('https://vnegov.test/theo-doi?ma=HD-1'), here), false)
  assert.equal(startsRoute(click, link('https://vnegov.test/theo-doi?ma=HD-1#hoi-dap'), here), false)
})

test('a click that opens a new tab, a download or another site does not start the bar', () => {
  for (const key of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey']) {
    assert.equal(startsRoute({ ...click, [key]: true }, link('https://vnegov.test/hoi-dap'), here), false, key)
  }
  assert.equal(startsRoute({ ...click, button: 1 }, link('https://vnegov.test/hoi-dap'), here), false)
  assert.equal(startsRoute(click, link('https://vnegov.test/hoi-dap', { target: '_blank' }), here), false)
  assert.equal(startsRoute(click, link('https://vnegov.test/tep/to-khai.docx', { download: true }), here), false)
  assert.equal(startsRoute(click, link('https://github.com/ttadev24/VNeGov'), here), false)
  assert.equal(startsRoute(click, link('mailto:so@vnegov.test'), here), false)
})

test('a link with target _self still starts the bar', () => {
  assert.equal(startsRoute(click, link('https://vnegov.test/hoi-dap', { target: '_self' }), here), true)
})

test('an href that is not a URL does not start the bar', () => {
  assert.equal(startsRoute(click, link('http://['), here), false)
})

test('trickle moves the bar forward by less each time and never reaches the end', () => {
  let p = BAR_START
  let step = Infinity
  for (let i = 0; i < 200; i++) {
    const next = trickle(p)
    assert.ok(next > p || next === BAR_STOP)
    assert.ok(next - p <= step)
    step = next - p
    p = next
  }
  assert.ok(p <= BAR_STOP && p > 0.85)
})
