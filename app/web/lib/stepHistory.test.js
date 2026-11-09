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
import { bindStepHistory } from './stepHistory.js'

// A window with just a history to record and a place to hold the popstate listener.
function fakeWindow() {
  const listeners = new Set()
  const log = []
  return {
    log,
    history: { pushState: (state) => log.push(['push', state]), back: () => log.push(['back']) },
    addEventListener: (type, fn) => { if (type === 'popstate') listeners.add(fn) },
    removeEventListener: (type, fn) => { if (type === 'popstate') listeners.delete(fn) },
    pop: () => [...listeners].forEach((fn) => fn({})),
    count: () => listeners.size,
  }
}

test('push adds one history entry; back asks the browser to go back', () => {
  const win = fakeWindow()
  const h = bindStepHistory(win, () => {})
  h.push()
  h.back()
  assert.deepEqual(win.log, [['push', { vnegovStep: true }], ['back']])
})

test('each popstate steps back once, however many entries were pushed', () => {
  const win = fakeWindow()
  let steps = 0
  const h = bindStepHistory(win, () => { steps += 1 })
  h.push()
  h.push()
  win.pop()
  win.pop()
  assert.equal(steps, 2)
})

test('after unbind a popstate does nothing and no listener is left', () => {
  const win = fakeWindow()
  let steps = 0
  const h = bindStepHistory(win, () => { steps += 1 })
  h.unbind()
  win.pop()
  assert.equal(steps, 0)
  assert.equal(win.count(), 0)
})

test('the on-screen back button goes through history, so the browser and the screen agree on one path', () => {
  const win = fakeWindow()
  let steps = 0
  const h = bindStepHistory(win, () => { steps += 1 })
  h.push()
  h.back() // the button: only asks the browser
  assert.equal(steps, 0, 'the step changes when the browser answers with popstate, not before')
  win.pop()
  assert.equal(steps, 1)
})
