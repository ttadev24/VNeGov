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
import { SUPPORT_KEY, loadTrackCode, saveTrackCode, clearTrackCode, setSupportContext, getSupportContext, resetSupportContext, supportBody, SUPPORT_STEPS } from './support.js'

const storage = (init = {}) => {
  const data = { ...init }
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = String(v) }, removeItem: (k) => { delete data[k] }, data }
}
const broken = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') }, removeItem() { throw new Error('blocked') } }
const CODE = 'abcdefgh12345678'

test('a track code is saved, read back and cleared', () => {
  const s = storage()
  saveTrackCode(CODE, s)
  assert.equal(s.data[SUPPORT_KEY], CODE)
  assert.equal(loadTrackCode(s), CODE)
  clearTrackCode(s)
  assert.equal(loadTrackCode(s), null)
})

test('storage that is blocked or holds something else gives no code and never throws', () => {
  assert.equal(loadTrackCode(broken), null)
  saveTrackCode(CODE, broken)
  clearTrackCode(broken)
  assert.equal(loadTrackCode(storage({ [SUPPORT_KEY]: 'not a code' })), null)
  assert.equal(loadTrackCode(undefined), null)
})

test('the support context starts empty and takes parts, each page adding what it knows', () => {
  resetSupportContext()
  assert.deepEqual(getSupportContext(), { conversation: '', wardCode: null, requestId: null })
  setSupportContext({ conversation: 'khai sinh cho con' })
  setSupportContext({ wardCode: '26740' })
  assert.deepEqual(getSupportContext(), { conversation: 'khai sinh cho con', wardCode: '26740', requestId: null })
  getSupportContext().conversation = 'changed outside'
  assert.equal(getSupportContext().conversation, 'khai sinh cho con', 'a copy is returned')
  resetSupportContext()
})

test('the request body leaves out what is empty and prefers the ward chosen in the dialog', () => {
  const ctx = { conversation: 'cần giúp', wardCode: '26740', requestId: null }
  assert.deepEqual(supportBody(ctx, { phone: '', wardCode: '' }), { conversation: 'cần giúp', wardCode: '26740' })
  assert.deepEqual(supportBody(ctx, { phone: ' 0912 345 678 ', wardCode: '25747' }), { conversation: 'cần giúp', phone: '0912 345 678', wardCode: '25747' })
  assert.deepEqual(supportBody({ conversation: '', wardCode: null, requestId: 5 }, { phone: '', wardCode: '' }), { requestId: 5 })
})

test('the three steps are named in the order the person sees them', () => {
  assert.deepEqual(SUPPORT_STEPS, [{ status: 'moi', label: 'Đã gửi' }, { status: 'da-nhan', label: 'Cán bộ đã nhận' }, { status: 'xong', label: 'Đã xong' }])
})

test('a long chat is cut to the last 2000 characters before it is sent, so the call never outgrows the server\'s body limit', () => {
  const body = supportBody({ conversation: 'đ'.repeat(3000) + '😀'.repeat(10), wardCode: null, requestId: null }, { phone: '', wardCode: '' })
  assert.equal(Array.from(body.conversation).length, 2000)
  assert.ok(body.conversation.isWellFormed() && body.conversation.endsWith('😀'))
  assert.ok(new TextEncoder().encode(JSON.stringify(body)).length < 16384)
})
