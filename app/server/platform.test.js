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
import { getFile, putFile } from './platform.js'

test('storage refuses keys with dot, empty or encoded-separator segments before any request', async () => {
  for (const key of ['x/..', './documents%2Fa.pdf', '%2E/documents%2Fa.pdf', 'x/..%2Fdocuments%2Fa.pdf', 'a//b', '', 'a/%E0']) {
    await assert.rejects(getFile(key), (e) => e.status === 404, key)
    await assert.rejects(putFile(key, Buffer.from('x'), 'text/plain'), (e) => e.status === 404, key)
  }
})
