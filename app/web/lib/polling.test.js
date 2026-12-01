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
import { startPolling } from './polling.js'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

test('it runs at once, then again every interval, until stopped', async () => {
  let runs = 0
  const stop = startPolling(() => { runs += 1 }, 10)
  assert.equal(runs, 1, 'the first run is immediate')
  await wait(55)
  stop()
  const atStop = runs
  assert.ok(atStop >= 3, `ran ${atStop} times`)
  await wait(40)
  assert.equal(runs, atStop, 'nothing runs after stop')
})

test('with immediate: false the first run waits one interval', async () => {
  let runs = 0
  const stop = startPolling(() => { runs += 1 }, 20, { immediate: false })
  assert.equal(runs, 0)
  await wait(35)
  stop()
  assert.equal(runs, 1)
})

test('a slow run is not started again on top of itself, and a failing run does not end the polling', async () => {
  let running = 0
  let most = 0
  let runs = 0
  const stop = startPolling(async () => { running++; most = Math.max(most, running); runs++; await wait(25); running--; if (runs === 1) throw new Error('boom') }, 5)
  await wait(120)
  stop()
  assert.equal(most, 1)
  assert.ok(runs >= 2, `ran ${runs} times`)
})
