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
import { supportLimits, newTrackCode, TRACK_CODE, cleanPhone, cleanConversation, publicStatus, sweepSupport, SUPPORT_PHONE_MS, SUPPORT_KEEP_MS } from './support.js'

test('supportLimits takes a positive integer from the environment, else 60', () => {
  assert.deepEqual(supportLimits({}), { perIpHour: 60 })
  assert.deepEqual(supportLimits({ SUPPORT_PER_IP_HOUR: '5' }), { perIpHour: 5 })
  for (const bad of ['x', '-1', '0', '']) assert.deepEqual(supportLimits({ SUPPORT_PER_IP_HOUR: bad }), { perIpHour: 60 })
})

test('a track code is 16 lower-case letters or digits and never repeats', () => {
  const seen = new Set()
  for (let i = 0; i < 50; i++) {
    const code = newTrackCode()
    assert.match(code, TRACK_CODE)
    seen.add(code)
  }
  assert.equal(seen.size, 50)
})

test('cleanPhone turns the usual ways of writing a number into 0 and nine digits', () => {
  for (const ok of ['+84 912.345.678', '0912 345 678', '84912345678', '0912-345-678']) assert.equal(cleanPhone(ok), '0912345678', ok)
  for (const none of ['', '   ', undefined, null]) assert.equal(cleanPhone(none), null, String(none))
})

test('cleanPhone answers undefined for what is not a phone number', () => {
  for (const bad of ['912345678', 'abc', '09123', '0912345678901', 42, '0912345678x']) assert.equal(cleanPhone(bad), undefined, String(bad))
})

test('cleanConversation keeps the last 2000 characters and never splits an emoji', () => {
  assert.equal(cleanConversation('a'.repeat(2500)).length, 2000)
  assert.equal(cleanConversation('xin chào'), 'xin chào')
  for (const bad of [undefined, null, 42, {}]) assert.equal(cleanConversation(bad), '')
  const cut = cleanConversation('😀'.repeat(2500) + 'b')
  assert.equal(Array.from(cut).length, 2000)
  assert.ok(cut.isWellFormed() && cut.endsWith('😀b'))
  const edge = cleanConversation('a' + '😀'.repeat(2000))
  assert.equal(Array.from(edge).length, 2000)
  assert.ok(edge.isWellFormed())
})

test('publicStatus names the status and the three times, and nothing else', () => {
  const row = { id: 7, track_code: 'aaaaaaaaaaaaaaaa', owner: 'dan.an', ward_code: '26740', conversation: 'riêng tư', phone: '0912345678', request_id: 3, status: 'da-nhan', created_at: '2026-11-09T10:00:00Z', accepted_at: '2026-11-09T10:05:00Z', accepted_by: 'motcua.saigon', done_at: null }
  assert.deepEqual(publicStatus(row), { status: 'da-nhan', wardName: null, createdAt: '2026-11-09T10:00:00Z', acceptedAt: '2026-11-09T10:05:00Z', doneAt: null })
})

test('a phone number lives a day and a finished row a month', () => {
  assert.equal(SUPPORT_PHONE_MS, 24 * 3600e3)
  assert.equal(SUPPORT_KEEP_MS, 30 * 24 * 3600e3)
})

const NOW = new Date('2026-11-10T12:00:00.000Z')
function sweepGateway({ fail = {} } = {}) {
  const calls = []
  const gw = async (token, path, { method = 'GET', body, prefer } = {}) => {
    calls.push({ token, method, path, body, prefer })
    if (fail[method]) throw fail[method]
    return method === 'PATCH' ? [{ id: 1 }, { id: 2 }] : [{ id: 3 }]
  }
  return { calls, gw }
}

test('the sweep clears numbers of finished or day-old requests and deletes rows finished a month ago', async () => {
  const g = sweepGateway()
  assert.deepEqual(await sweepSupport({ gw: g.gw, bffToken: async () => 'svc', now: NOW }), { phonesCleared: 2, rowsDeleted: 1 })
  assert.deepEqual(g.calls.map((c) => [c.token, c.method, c.path, c.body]), [
    ['svc', 'PATCH', '/data/support_requests?phone=not.is.null&or=(status.eq.xong,created_at.lt.2026-11-09T12:00:00.000Z)', { phone: null }],
    ['svc', 'DELETE', '/data/support_requests?done_at=lt.2026-10-11T12:00:00.000Z', undefined],
  ])
  assert.ok(g.calls.every((c) => c.prefer === 'return=representation'), 'the answer carries the rows, so they can be counted')
})

test('a failing step does not stop the other, and the failure is raised at the end', async () => {
  const boom = new Error('down')
  const g = sweepGateway({ fail: { PATCH: boom } })
  await assert.rejects(sweepSupport({ gw: g.gw, bffToken: async () => 'svc', now: NOW }), boom)
  assert.deepEqual(g.calls.map((c) => c.method), ['PATCH', 'DELETE'])
})
