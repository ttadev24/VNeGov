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
import { canStart, jobLines, jobParts, jobTodo, sketchArticles } from './sketchStart.js'

test('sketchArticles keeps articles in force, in the legislation order, at most three', () => {
  const c = [{ id: 'a', status: 'ok' }, { id: 'b', status: 'pending' }, { id: 'c', status: 'ok' }, { id: 'd', status: 'missing' }, { id: 'e', status: 'ok' }, { id: 'f', status: 'ok' }, { id: 'g', status: 'replaced' }, { id: 'h', status: 'expired' }]
  assert.deepEqual(sketchArticles(c, ['f', 'a', 'b', 'c', 'd', 'e', 'g', 'h']), ['f', 'a', 'c'])
  assert.deepEqual(sketchArticles(c, ['a'], 3), ['a'])
  assert.deepEqual(sketchArticles(c, ['x'], 3), []) // a citation the draft dropped is not used
})
test('jobLines lists the four jobs in order and treats a missing one as idle', () => {
  assert.deepEqual(jobLines({ 'quy-tac': { status: 'error', text: 'Hệ thống đang bận' } }).map((l) => [l.id, l.status]),
    [['thong-tin', 'idle'], ['to-khai', 'idle'], ['quy-trinh', 'idle'], ['quy-tac', 'error']])
})
test('canStart refuses a job that is running or waiting', () => {
  assert.equal(canStart({ 'to-khai': { status: 'busy' } }, 'to-khai'), false)
  assert.equal(canStart({ 'thong-tin': { status: 'wait' } }, 'thong-tin'), false)
  assert.equal(canStart({ 'to-khai': { status: 'error' } }, 'to-khai'), true)
})

test('the info job also takes the papers part, the form job takes it too', () => {
  assert.deepEqual(jobParts({ 'thong-tin': { status: 'busy' } }, 'busy', 'wait'), new Set(['thong-tin', 'giay-to']))
  assert.deepEqual(jobParts({ 'to-khai': { status: 'wait' } }, 'busy', 'wait'), new Set(['giay-to']))
})

test('only jobs in an asked status give their parts', () => {
  const jobs = { 'quy-trinh': { status: 'error' }, 'quy-tac': { status: 'done' } }
  assert.deepEqual(jobParts(jobs, 'error'), new Set(['quy-trinh']))
  assert.deepEqual(jobParts(jobs, 'busy', 'wait'), new Set())
})

test('a part a job works on or failed on is one line of work left, in the card order', () => {
  const jobs = { 'quy-trinh': { status: 'error' }, 'thong-tin': { status: 'busy' }, 'to-khai': { status: 'error' }, 'quy-tac': { status: 'done' } }
  const ctx = { busy: jobParts(jobs, 'busy', 'wait'), failed: jobParts(jobs, 'error') }
  assert.deepEqual(jobTodo(ctx), [
    { part: 'thong-tin', text: 'Thông tin: Đang phác…' },
    { part: 'giay-to', text: 'Giấy tờ và tờ khai: Đang phác…' },
    { part: 'quy-trinh', text: 'Quy trình: Trợ lý chưa làm xong phần này' },
  ])
})

test('no job running or failed leaves no work', () => {
  assert.deepEqual(jobTodo({ busy: new Set(), failed: new Set() }), [])
})
