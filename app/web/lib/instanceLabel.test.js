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
import { instanceLabel } from './instanceLabel.js'

const hcm = { id: 'hcm', code: 'HCM', place: 'TP. Hồ Chí Minh' }

test('no instance answer means no tag', () => {
  assert.equal(instanceLabel(null, 168), null)
})

test('the tag carries code, place and the ward count when known', () => {
  assert.deepEqual(instanceLabel(hcm, 168), { code: 'HCM', name: 'TP. Hồ Chí Minh', wards: '168 xã, phường' })
  assert.equal(instanceLabel(hcm, null).wards, null)
  assert.equal(instanceLabel(hcm, 0).wards, null)
})
