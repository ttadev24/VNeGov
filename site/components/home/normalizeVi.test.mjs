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
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeVi } from './normalizeVi.js';

test('normalizeVi turns đ into d and drops the case', () => {
  assert.equal(normalizeVi('Đức'), 'duc');
  assert.equal(normalizeVi('đường'), 'duong');
});

test('normalizeVi drops the tone marks and keeps the spaces', () => {
  assert.equal(normalizeVi('Hiệp Thành'), 'hiep thanh');
});

test('normalizeVi keeps the digits of a numbered ward', () => {
  assert.equal(normalizeVi('Phường 14'), 'phuong 14');
});
