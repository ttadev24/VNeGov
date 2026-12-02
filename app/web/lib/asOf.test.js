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
import { FIRST_DAY, LAST_DAY, STORAGE_KEY, dateRequest, formatDay, isValidDay, readStored, todayVN, viewDay, withAsOf, withoutAsOf, writeStored } from './asOf.js'

// The same values as server/asOf.test.js: the control must accept exactly the days parseAsOf accepts, so a day the control
// shows is never refused by the server and a day the server refuses is never sent. Change one table, change the other.
const GOOD = ['2027-03-01', '2020-01-01', '2040-12-31', '2028-02-29']
const BAD = ['2027-02-30', '2027-02-29', '2019-12-31', '2041-01-01', '2027-3-1', 20270301, ['2027-03-01'], '2027-03-01T00:00', ' 2027-03-01', '2027-03-01\n', 'abc', {}, true, 0, '', null, undefined]

test('isValidDay accepts the same days as the server parseAsOf', () => {
  for (const day of GOOD) assert.equal(isValidDay(day), true, day)
})

test('isValidDay refuses everything the server refuses, and a missing value', () => {
  for (const value of BAD) assert.equal(isValidDay(value), false, JSON.stringify(value))
})

test('the range is the server range', () => {
  assert.equal(FIRST_DAY, '2020-01-01')
  assert.equal(LAST_DAY, '2040-12-31')
})

test('todayVN is the Vietnam day of the clock it is given', () => {
  assert.equal(todayVN(new Date('2026-11-10T20:00:00Z')), '2026-11-11')
  assert.equal(todayVN(new Date('2026-11-10T16:59:59Z')), '2026-11-10')
})

test('viewDay is null for an empty, invalid or today value, and the day otherwise', () => {
  assert.equal(viewDay('2027-03-01', '2026-11-10'), '2027-03-01')
  assert.equal(viewDay('2020-01-01', '2026-11-10'), '2020-01-01')
  for (const stored of [null, undefined, '', 'abc', '2027-02-30', '2041-01-01', 20270301]) assert.equal(viewDay(stored, '2026-11-10'), null, String(stored))
  assert.equal(viewDay('2026-11-10', '2026-11-10'), null)
})

test('formatDay writes dd/mm/yyyy', () => {
  assert.equal(formatDay('2027-03-01'), '01/03/2027')
  assert.equal(formatDay('2040-12-31'), '31/12/2040')
})

test('withAsOf adds asOf once, to a path with or without a query', () => {
  assert.equal(withAsOf('/designer/articles', '2027-03-01'), '/designer/articles?asOf=2027-03-01')
  assert.equal(withAsOf('/designer/articles?q=chung%20thuc', '2027-03-01'), '/designer/articles?q=chung%20thuc&asOf=2027-03-01')
})

test('withAsOf replaces an asOf the path already has, wherever it is, and keeps the other parameters as they were', () => {
  assert.equal(withAsOf('/p?asOf=2026-01-01', '2027-03-01'), '/p?asOf=2027-03-01')
  assert.equal(withAsOf('/p?asOf=2026-01-01&q=a%20b', '2027-03-01'), '/p?q=a%20b&asOf=2027-03-01')
  assert.equal(withAsOf('/p?a=1&asOf=2026-01-01&asOf=2026-02-02&b=2', '2027-03-01'), '/p?a=1&b=2&asOf=2027-03-01')
  assert.equal(withAsOf('/p?asOf', '2027-03-01'), '/p?asOf=2027-03-01')
})

test('withAsOf leaves the path alone when there is no day', () => {
  for (const day of [null, undefined, '']) assert.equal(withAsOf('/designer/articles?q=a', day), '/designer/articles?q=a')
})

test('readStored gives the stored text, null when empty, and null when the storage throws or is missing', () => {
  assert.equal(readStored({ getItem: (k) => (k === STORAGE_KEY ? '2027-03-01' : null) }), '2027-03-01')
  assert.equal(readStored({ getItem: () => null }), null)
  assert.equal(readStored({ getItem: () => { throw new DOMException('blocked', 'SecurityError') } }), null)
  assert.equal(readStored(null), null)
  assert.equal(readStored(undefined), null)
})

test('writeStored stores a day, removes the key for none, and reports false instead of throwing when blocked', () => {
  const kept = new Map()
  const storage = { setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }
  assert.equal(writeStored(storage, '2027-03-01'), true)
  assert.equal(kept.get('vnegov.asOf'), '2027-03-01')
  assert.equal(writeStored(storage, null), true)
  assert.equal(kept.has('vnegov.asOf'), false)
  const blocked = { setItem: () => { throw new DOMException('full', 'QuotaExceededError') }, removeItem: () => { throw new DOMException('blocked', 'SecurityError') } }
  assert.equal(writeStored(blocked, '2027-03-01'), false)
  assert.equal(writeStored(blocked, null), false)
  assert.equal(writeStored(null, '2027-03-01'), false)
})

test('dateRequest puts the day on the calls whose answer depends on it, and on no other', () => {
  const day = '2027-03-01'
  assert.deepEqual(dateRequest('/designer/articles', {}, day), { path: '/designer/articles?asOf=2027-03-01', options: {}, dated: true })
  assert.equal(dateRequest('/designer/articles?q=x', { method: 'GET' }, day).path, '/designer/articles?q=x&asOf=2027-03-01')
  assert.equal(dateRequest('/designer/lookup/1.000894', {}, day).path, '/designer/lookup/1.000894?asOf=2027-03-01')
  for (const path of ['/designer/articles-x', '/designer/services', '/areas', '/voice', '/services']) {
    assert.deepEqual(dateRequest(path, {}, day), { path, options: {}, dated: false }, path)
  }
})

test('dateRequest sends nothing when there is no day, but still marks the call as depending on it', () => {
  assert.deepEqual(dateRequest('/designer/articles', {}, null), { path: '/designer/articles', options: {}, dated: true })
  assert.deepEqual(dateRequest('/ask', { method: 'POST', body: { question: 'q' } }, null), { path: '/ask', options: { method: 'POST', body: { question: 'q' } }, dated: true })
  assert.deepEqual(dateRequest('/areas', {}, null), { path: '/areas', options: {}, dated: false })
})

test('dateRequest puts the day in the body of a question, replacing any asOf in it, and does not touch a GET to the same path', () => {
  const sent = dateRequest('/ask', { method: 'POST', body: { question: 'q', asOf: '1999-01-01' } }, '2027-03-01')
  assert.deepEqual(sent, { path: '/ask', options: { method: 'POST', body: { question: 'q', asOf: '2027-03-01' } }, dated: true })
  assert.equal(dateRequest('/ask', { method: 'GET' }, '2027-03-01').dated, false)
})

test('dateRequest dates the basis map, and not the list or one entry of the knowledge store', () => {
  assert.deepEqual(dateRequest('/knowledge/graph', {}, '2027-03-01'), { path: '/knowledge/graph?asOf=2027-03-01', options: {}, dated: true })
  assert.deepEqual(dateRequest('/knowledge/graph', {}, null), { path: '/knowledge/graph', options: {}, dated: true })
  for (const path of ['/knowledge', '/knowledge/KT-0001']) assert.equal(dateRequest(path, {}, '2027-03-01').dated, false, path)
})

test('dateRequest leaves a call that asks to be undated alone, and does not pass the flag on to fetch', () => {
  assert.deepEqual(dateRequest('/designer/articles', { undated: true, headers: { A: '1' } }, '2027-03-01'), { path: '/designer/articles', options: { headers: { A: '1' } }, dated: false })
})

test('withoutAsOf drops every asOf from the address and keeps the rest', () => {
  assert.equal(withoutAsOf('/id/law/a/dieu-5?asOf=2027-03-01'), '/id/law/a/dieu-5')
  assert.equal(withoutAsOf('/id/law/a/dieu-5?x=1&asOf=2027-03-01&asOf&y=2'), '/id/law/a/dieu-5?x=1&y=2')
  assert.equal(withoutAsOf('/id/law/a/dieu-5'), '/id/law/a/dieu-5')
  assert.equal(withoutAsOf('/id/law/a/dieu-5?asOfX=1'), '/id/law/a/dieu-5?asOfX=1')
})
