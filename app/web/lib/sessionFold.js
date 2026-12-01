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
const KEY = 'vnegov.cotPhien'
const FOLDED = 'gon'

/** Whether the person folded the session column of Hỏi đáp. Remembered in this browser only; open until they choose or when storage is blocked. */
export function readFolded() {
  try {
    return globalThis.localStorage?.getItem(KEY) === FOLDED
  } catch {
    return false
  }
}

export function saveFolded(folded) {
  try {
    if (folded) globalThis.localStorage?.setItem(KEY, FOLDED)
    else globalThis.localStorage?.removeItem(KEY)
  } catch { /* the choice lasts until the page closes */ }
}
