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
import { bindStepHistory } from './stepHistory.js'

// A window with just a history to record and a place to hold the popstate listener.
function fakeWindow() {
  const listeners = new Set()
  const log = []
  return {
    log,
    history: { pushState: (state) => log.push(['push', state]), back: () => log.push(['back']), go: (n) => log.push(['go', n]) },
    addEventListener: (type, fn) => { if (type === 'popstate') listeners.add(fn) },
    removeEventListener: (type, fn) => { if (type === 'popstate') listeners.delete(fn) },
    pop: () => [...listeners].forEach((fn) => fn({})),
    count: () => listeners.size,
  }
}
const calls = (win, kind) => win.log.filter(([k]) => k === kind)

test('sync adds one history entry for every level of depth the flow has gone down', () => {
  const win = fakeWindow()
  const h = bindStepHistory(win, () => {})
  h.sync(3)
  assert.equal(calls(win, 'push').length, 3)
  assert.deepEqual(calls(win, 'push')[0], ['push', { vnegovStep: true }])
  h.sync(3)
  assert.equal(calls(win, 'push').length, 3, 'the same depth adds nothing')
})

test('when the flow jumps back by itself, sync takes the extra entries away in one go and that pop is not a step back', () => {
  const win = fakeWindow()
  let steps = 0
  const h = bindStepHistory(win, () => { steps += 1 })
  h.sync(5)
  h.sync(2)
  assert.deepEqual(calls(win, 'go'), [['go', -3]])
  win.pop() // the browser reports the jump
  assert.equal(steps, 0, 'a jump the flow made is not the person pressing Back')
  h.sync(2)
  assert.equal(calls(win, 'go').length, 1, 'the count is already right')
})

test('a popstate is one step back, and the flow sees depth fall by one without another sync doing anything', () => {
  const win = fakeWindow()
  let steps = 0
  const h = bindStepHistory(win, () => { steps += 1 })
  h.sync(2)
  win.pop()
  assert.equal(steps, 1)
  h.sync(1)
  assert.equal(calls(win, 'go').length, 0)
  assert.equal(calls(win, 'push').length, 2)
})

test('a popstate when this flow has no entries is not its business', () => {
  const win = fakeWindow()
  let steps = 0
  const h = bindStepHistory(win, () => { steps += 1 })
  win.pop()
  h.sync(0)
  assert.equal(steps, 0)
})

test('the on-screen back goes through history when there is an entry, and steps back directly when there is none', () => {
  const win = fakeWindow()
  let steps = 0
  const h = bindStepHistory(win, () => { steps += 1 })
  h.back()
  assert.equal(steps, 1, 'nothing was pushed: the step changes at once')
  assert.equal(calls(win, 'back').length, 0)
  h.sync(1)
  h.back()
  assert.equal(calls(win, 'back').length, 1)
  assert.equal(steps, 1, 'the step changes when the browser answers with popstate')
  win.pop()
  assert.equal(steps, 2)
})

test('after unbind a popstate does nothing and no listener is left', () => {
  const win = fakeWindow()
  let steps = 0
  const h = bindStepHistory(win, () => { steps += 1 })
  h.sync(1)
  h.unbind()
  win.pop()
  assert.equal(steps, 0)
  assert.equal(win.count(), 0)
})
