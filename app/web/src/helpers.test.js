// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fmtDate, citationHref, askHistory, mergeDraft, dateInputValue } from './helpers.js'

test('dates show as dd/mm/yyyy in the ward calendar', () => {
  assert.equal(fmtDate('2026-11-04T10:15:00.000+07:00'), '04/11/2026')
  assert.equal(fmtDate('2026-11-04T23:30:00.000Z'), '05/11/2026')
  assert.equal(fmtDate('2026-11-04'), '04/11/2026')
  assert.equal(fmtDate(null), '')
  assert.equal(fmtDate('không phải ngày'), '')
})

test('citations link to the hash route of an /id/ path only', () => {
  assert.equal(citationHref('http://localhost:8000/id/law/luat-ho-tich-2014/dieu-16'), '#/id/law/luat-ho-tich-2014/dieu-16')
  assert.equal(citationHref('https://mc.example/id/area/26740'), '#/id/area/26740')
  assert.equal(citationHref('javascript:alert(1)'), null)
  assert.equal(citationHref('https://evil.example/other'), null)
  assert.equal(citationHref(undefined), null)
})

test('history keeps the last 6 questions, cut to 500 characters, all as user turns', () => {
  const h = askHistory(Array.from({ length: 8 }, (_, i) => `${i}`.padEnd(600, 'x')))
  assert.equal(h.length, 6)
  assert.ok(h.every((t) => t.role === 'user' && t.content.length === 500))
  assert.equal(h[0].content[0], '2')
})

const fields = [
  { id: 'name', type: 'string', writable: true },
  { id: 'sex', type: 'enum', writable: true, enumValues: [{ id: 'Nam' }, { id: 'Nữ' }] },
  { id: 'born', type: 'date', writable: true },
  { id: 'age', type: 'long', writable: true },
  { id: 'proof', type: 'string', writable: true },
  { id: 'wardCode', type: 'string', writable: false },
]

test('a draft fills only what a field accepts and keeps what the citizen typed', () => {
  const draft = { name: ' An ', sex: 'Khác', born: '04/11/2026', age: 'ba', proof: 'tep.pdf', wardCode: '1', extra: 'x' }
  assert.deepEqual(mergeDraft(fields, { age: '30' }, draft, ['proof']), { age: '30', name: 'An' })
  assert.deepEqual(mergeDraft(fields, {}, { sex: 'Nữ', born: '2026-11-04', age: 7 }), { sex: 'Nữ', born: '2026-11-04', age: '7' })
  assert.deepEqual(mergeDraft(fields, { name: 'B' }, null), { name: 'B' })
})

test('date inputs get the day part of an ISO datetime', () => {
  assert.equal(dateInputValue('2026-11-04T00:00:00.000+0000'), '2026-11-04')
  assert.equal(dateInputValue('2026-11-04'), '2026-11-04')
  assert.equal(dateInputValue(undefined), undefined)
})
