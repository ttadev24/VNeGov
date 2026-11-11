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
import { callsLabel, canWrite, connectSteps, eventView, shapeAccess, shapeEvents, statusChip, validateGrantForm } from './mcpAccess.js'

const item = (over = {}) => ({ id: 'u1', username: 'mcp.a@so.vn', name: 'An', email: 'a@so.vn', unit: 'Sở Y tế', enabled: true, granted: true, calls24h: 3, lastCallAt: null, ...over })

test('the status chip tells granted, revoked and disabled accounts apart, and a disabled account wins', () => {
  assert.deepEqual(statusChip(item()), { label: 'Đang cấp', tone: 'ok' })
  assert.deepEqual(statusChip(item({ granted: false })), { label: 'Đã thu hồi', tone: 'warn' })
  assert.deepEqual(statusChip(item({ enabled: false })), { label: 'Vô hiệu', tone: 'bad' })
  assert.deepEqual(statusChip(item({ enabled: false, granted: false })), { label: 'Vô hiệu', tone: 'bad' })
})

test('calls24h reads as a count in words', () => {
  assert.equal(callsLabel(0), 'Chưa có lệnh gọi')
  assert.equal(callsLabel(1), '1 lệnh gọi')
  assert.equal(callsLabel(1234), '1.234 lệnh gọi')
  assert.equal(callsLabel(undefined), 'Chưa có lệnh gọi')
  assert.equal(callsLabel(-4), 'Chưa có lệnh gọi')
  assert.equal(callsLabel('7'), 'Chưa có lệnh gọi')
})

test('only the Sở role writes on this screen', () => {
  assert.equal(canWrite(['designer']), true)
  assert.equal(canWrite(['designer', 'designer-bo']), true)
  assert.equal(canWrite(['designer-bo']), false)
  assert.equal(canWrite(['citizen']), false)
  assert.equal(canWrite([]), false)
  assert.equal(canWrite(undefined), false)
})

test('shapeAccess keeps text as text, sorts by name and picks the action of each row', () => {
  const rows = shapeAccess([
    item({ id: 'b', name: 'Bình <b>x</b>', granted: false }),
    item({ id: 'a', name: 'An' }),
    item({ id: 'c', name: 'Cúc', enabled: false }),
  ])
  assert.deepEqual(rows.map((r) => r.id), ['a', 'b', 'c'])
  assert.equal(rows[1].name, 'Bình <b>x</b>')
  assert.deepEqual(rows.map((r) => r.action), ['revoke', 'grant', null])
  assert.equal(rows[0].calls, '3 lệnh gọi')
  assert.deepEqual(rows[0].chip, { label: 'Đang cấp', tone: 'ok' })
})

test('shapeAccess drops entries that are not accounts and survives a bad payload', () => {
  assert.deepEqual(shapeAccess(null), [])
  assert.deepEqual(shapeAccess([null, 'x', { name: 'no id' }, item()]).map((r) => r.id), ['u1'])
})

test('the connection steps give the public address, the client ID and a warning when MCP is off', () => {
  const on = connectSteps({ enabled: true, running: true, publicUrl: 'https://mcp.example.vn/mcp', clientId: 'mcp-claude' })
  assert.ok(on.some((s) => s.includes('https://mcp.example.vn/mcp')))
  assert.ok(on.some((s) => s.includes('mcp-claude')))
  assert.ok(!on.some((s) => s.startsWith('Chưa bật')))
  const off = connectSteps({ enabled: false, running: null, publicUrl: null, clientId: 'mcp-claude' })
  assert.match(off[0], /^Chưa bật MCP/)
  assert.match(off[0], /compose\.mcp\.yml.*COMPOSE_FILE/)
  assert.match(off[0], /upgrade-mcp\.sh/)
  assert.ok(!off[0].includes('MCP_ENABLED'))
  assert.ok(off.some((s) => s.includes('MCP_PUBLIC_URL')))
  assert.match(connectSteps(null)[0], /^Chưa bật MCP/)
})

test('a stopped service is called out even when MCP is enabled', () => {
  const steps = connectSteps({ enabled: true, running: false, publicUrl: 'https://x/mcp', clientId: 'mcp-claude' })
  assert.match(steps[0], /^Dịch vụ MCP đang ngừng/)
})

test('the grant form needs a name, an email and a unit, and keeps HTML as text', () => {
  const ok = validateGrantForm({ name: ' An ', email: ' A@So.vn ', unit: 'Sở Y tế' })
  assert.deepEqual(ok, { ok: true, errors: {}, value: { name: 'An', email: 'a@so.vn', unit: 'Sở Y tế' } })
  const empty = validateGrantForm({})
  assert.equal(empty.ok, false)
  assert.deepEqual(Object.keys(empty.errors), ['name', 'email', 'unit'])
  assert.equal(validateGrantForm({ name: 'An', email: 'khong-phai-email', unit: 'x' }).errors.email, 'Email không hợp lệ')
  assert.equal(validateGrantForm({ name: 'a'.repeat(81), email: 'a@b.vn', unit: 'x' }).errors.name, 'Họ tên tối đa 80 ký tự')
  assert.equal(validateGrantForm({ name: 'An', email: 'a@b.vn', unit: 'u'.repeat(81) }).errors.unit, 'Đơn vị tối đa 80 ký tự')
  assert.equal(validateGrantForm({ name: 'An', email: `${'a'.repeat(250)}@b.vn`, unit: 'x' }).errors.email, 'Email không hợp lệ')
  assert.equal(validateGrantForm({ name: 'An', email: `${'a'.repeat(91)}@b.vn`, unit: 'x' }).ok, true)
  assert.equal(validateGrantForm({ name: 'An', email: `${'a'.repeat(92)}@b.vn`, unit: 'x' }).errors.email, 'Email không hợp lệ')
  const html = validateGrantForm({ name: 'An <b>x</b>', email: 'a@b.vn', unit: 'x' })
  assert.equal(html.ok, false)
  assert.equal(html.errors.name, 'Họ tên có ký tự không hợp lệ')
  assert.equal(validateGrantForm({ name: 'An\u0007', email: 'a@b.vn', unit: 'x' }).errors.name, 'Họ tên có ký tự không hợp lệ')
  assert.equal(validateGrantForm(null).ok, false)
})

test('an event line says what happened, to whom and how it ended, without any content of the call', () => {
  assert.deepEqual(eventView({ at: '2026-11-11T01:00:00Z', kind: 'call', username: 'mcp.a@so.vn', tool: 'tim_thu_tuc', ok: true, status: 200, ms: 120, actor: null }),
    { at: '2026-11-11T01:00:00Z', what: 'Gọi công cụ tim_thu_tuc', who: 'mcp.a@so.vn', result: 'Thành công · 120 ms' })
  assert.equal(eventView({ kind: 'call', username: 'u', tool: 'hoi_tro_ly', ok: false, status: 429, ms: 3 }).result, 'Lỗi 429 · 3 ms')
  assert.deepEqual(eventView({ kind: 'revoke', username: 'u', actor: 'quantri' }), { at: null, what: 'Thu hồi quyền', who: 'u', result: 'Bởi quantri' })
  assert.equal(eventView({ kind: 'grant', username: 'u' }).what, 'Cấp lại quyền')
  assert.equal(eventView({ kind: 'create', username: 'u', actor: 'q' }).what, 'Tạo tài khoản')
  assert.equal(eventView({ kind: 'lạ', username: '<b>' }).what, 'Sự kiện khác')
  assert.equal(eventView({ kind: 'lạ', username: '<b>' }).who, '<b>')
})

test('shapeEvents keeps the newest hundred lines and drops what is not an event', () => {
  const many = Array.from({ length: 150 }, (_, i) => ({ kind: 'call', username: `u${i}`, tool: 't', ok: true, status: 200, ms: 1 }))
  assert.equal(shapeEvents(many).length, 100)
  assert.deepEqual(shapeEvents(null), [])
  assert.equal(shapeEvents([null, 3, { kind: 'grant', username: 'u' }]).length, 1)
})
