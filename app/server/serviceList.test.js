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
import { listState, withStates } from './serviceList.js'

test('a returned part outranks the version in use', () => {
  assert.equal(listState({ code: 'a', status: 'xuat-ban', draft: null }, [{ ref: 'a', status: 'cho-duyet' }, { ref: 'a', status: 'tra-ve' }]), 'tra-ve')
})
test('waiting outranks a draft', () => {
  assert.equal(listState({ code: 'a', status: 'xuat-ban', draft: {} }, [{ ref: 'a', status: 'cho-duyet' }]), 'cho-duyet')
})
test('a draft of a procedure in use reads as a draft', () => {
  assert.equal(listState({ code: 'a', status: 'xuat-ban', draft: {} }, []), 'nhap')
  assert.equal(listState({ code: 'a', status: 'nhap', draft: null }, []), 'nhap')
  assert.equal(listState({ code: 'a', status: 'xuat-ban', draft: null }, [{ ref: 'b', status: 'tra-ve' }]), 'xuat-ban')
})
test('withStates keeps every field of a row and adds its state', () => {
  const rows = [{ code: 'a', name: 'A', status: 'xuat-ban', draft: null }, { code: 'b', name: 'B', status: 'nhap', draft: null }]
  assert.deepEqual(withStates(rows, [{ ref: 'b', status: 'cho-duyet' }]), [{ ...rows[0], state: 'xuat-ban' }, { ...rows[1], state: 'cho-duyet' }])
})
