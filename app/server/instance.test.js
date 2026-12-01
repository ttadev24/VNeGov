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
import { instance } from './instance.js'

test('instance defaults to TP.HCM and follows env', (t) => {
  assert.deepEqual(instance(), { id: 'hcm', shortCode: 'HCM', name: 'TP.HCM', publisherName: 'Sở TP.HCM', provinceCode: '79', provinceName: 'Thành phố Hồ Chí Minh', place: 'TP. Hồ Chí Minh' })
  process.env.INSTANCE_ID = 'dong-nai'
  process.env.INSTANCE_NAME = 'Đồng Nai'
  t.after(() => { delete process.env.INSTANCE_ID; delete process.env.INSTANCE_NAME })
  assert.equal(instance().publisherName, 'Sở Đồng Nai')
})
