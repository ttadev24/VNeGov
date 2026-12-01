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
export const VIEW_KEY = 'vnegov.knowledgeView'
const VIEWS = ['map', 'list']

/** localStorage, or null where touching it throws (private window, site data off). */
export function deviceStorage() {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** The view to open: a link that names a status opens the list; else the remembered one; else the list in a narrow window. */
export function startView({ status, stored, narrow }) {
  if (status) return 'list'
  if (VIEWS.includes(stored)) return stored
  return narrow ? 'list' : 'map'
}

/** The remembered view, or null when there is none or the storage is missing or blocked. */
export function readView(storage) {
  try {
    const stored = storage?.getItem(VIEW_KEY)
    return VIEWS.includes(stored) ? stored : null
  } catch {
    return null
  }
}

/** Remembers the view. False when the storage is missing or blocked: the choice then lasts for this visit only. */
export function writeView(storage, view) {
  try {
    if (!storage) return false
    storage.setItem(VIEW_KEY, view)
    return true
  } catch {
    return false
  }
}
