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
import { appFigures, heroWardLine, heroProcedures, statusView } from './portal.js'

test('the hero names the number of wards it read, and every ward when it read none', () => {
  assert.equal(heroWardLine(Array(168).fill({})), '168 xã, phường')
  assert.equal(heroWardLine(null), 'Mọi xã, phường')
  assert.equal(heroWardLine([]), 'Mọi xã, phường')
  // The same count as the map: entries that are not wards are not counted.
  assert.equal(heroWardLine([{}, null, 'x']), '1 xã, phường')
})

test('the hero lists only the names of the first procedures, each asking what it needs, and says when it read none', () => {
  const s = (name) => ({ code: name, name, price: 0, processingTime: 'P1D', documentsRequired: [{ name: 'x' }] })
  const { rows, total } = heroProcedures([s('A'), s('B'), s('C'), s('D'), s('E'), s('F')])
  assert.equal(total, 6)
  assert.equal(rows.length, 5)
  assert.deepEqual(rows[0], { code: 'A', name: 'A', question: 'A cần những giấy tờ gì?' })
  assert.deepEqual(heroProcedures([{ name: '' }, null, s('H')]).rows.map((r) => r.name), ['H'])
  assert.equal(heroProcedures(null), null)
  assert.deepEqual(heroProcedures([]), { rows: [], total: 0 })
})

test('a figure that cannot be read is absent, a real zero stays', () => {
  assert.deepEqual(appFigures({ services: null, evidence: null }), {})
  assert.deepEqual(appFigures({ services: [], evidence: { evidence: { documents: [{}, {}] } } }), { procedures: 0, sources: 2 })
  assert.deepEqual(appFigures({ services: [{}], evidence: { evidence: {} } }), { procedures: 1 })
})

test('the status view keeps the services and is null when they cannot be read', () => {
  assert.equal(statusView(null), null)
  assert.equal(statusView({ services: 'x' }), null)
  const services = [{ id: 'database', name: 'Cơ sở dữ liệu', state: 'up' }]
  assert.deepEqual(statusView({ services }), { services })
})
