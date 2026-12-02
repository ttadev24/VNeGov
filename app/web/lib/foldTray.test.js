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
import { foldFrames, trayMove } from './foldTray.js'

const HEAD = { left: 300, top: 120, width: 800, height: 200 }
const VIEW = { width: 1600, height: 900 }
const tray = (over = {}) => ({ left: 16, top: 200, width: 200, height: 44, ...over })

test('a tray out of the window gives no move', () => {
  const out = [undefined, null, tray({ width: 0, height: 0 }), tray({ top: -200 }), tray({ top: 1000 }), tray({ left: -300 }), tray({ left: 1700 })]
  for (const to of out) assert.equal(trayMove(HEAD, to, VIEW), null, JSON.stringify(to))
  // A head with no size has nothing to fly.
  assert.equal(trayMove({ ...HEAD, width: 0 }, tray(), VIEW), null)
  // Without a window given, a tray above or left of it is still out.
  assert.equal(trayMove(HEAD, tray({ top: -200 })), null)
})

test('the move lands the centre of the cover on the tray', () => {
  const move = trayMove(HEAD, tray(), VIEW)
  // Centres: the head at (700, 220), the tray at (116, 222).
  assert.deepEqual(move, { x: -584, y: 2, scale: 0.22 })
  assert.deepEqual(trayMove(HEAD, tray()), move)
  // A tray larger than the head never makes it grow.
  assert.equal(trayMove({ left: 0, top: 0, width: 10, height: 10 }, tray(), VIEW).scale, 1)
})

test('only transform and opacity change, and with no tray the copy fades in place', () => {
  assert.deepEqual(foldFrames({ x: -584, y: 2, scale: 0.22 }), [
    { transform: 'none', opacity: 1 },
    { transform: 'translate(-584px, 2px) scale(0.22)', opacity: 0 },
  ])
  assert.deepEqual(foldFrames(null), [{ transform: 'none', opacity: 1 }, { transform: 'none', opacity: 0 }])
})
