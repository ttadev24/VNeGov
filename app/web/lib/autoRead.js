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
const KEY = 'vnegov.readMode'
const MODES = ['voice', 'always', 'off'] // when the question was asked by voice, always, never

/** How answers are read on their own. Remembered in this browser only; until the person chooses (or when storage is blocked) it is `fallback`. */
export function readMode(fallback = 'voice') {
  try {
    const saved = globalThis.localStorage?.getItem(KEY)
    return MODES.includes(saved) ? saved : fallback
  } catch {
    return fallback
  }
}

export function saveReadMode(mode) {
  try {
    globalThis.localStorage?.setItem(KEY, mode)
  } catch { /* the choice lasts until the page closes */ }
}

export const shouldAutoRead = (mode, askedByVoice) => mode === 'always' || (mode === 'voice' && askedByVoice)
