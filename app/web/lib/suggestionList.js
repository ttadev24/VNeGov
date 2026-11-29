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
import * as book from './formBook.js'

// formBook counts the items of kind 'field'; a paper or a step of a reading is the same card with another kind.
const asFields = (items) => items.map((i) => ({ ...i, kind: 'field' }))

export function listCells(items, decisions) {
  return items.map((i) => {
    const d = decisions[i.key]
    const edited = d?.action === 'edit'
    return {
      key: i.key, value: edited ? d.value : i.value, edited, flags: i.flags ?? [],
      mark: !d ? 'ai' : d.action === 'reject' ? null : 'kept',
    }
  })
}

export const progress = (items, decisions) => book.progress(asFields(items), decisions)
export const firstOpen = (items, decisions) => book.firstOpen(asFields(items), decisions)
export const afterDecision = (items, decisions, key) => book.afterDecision(asFields(items), decisions, key)
export const allDecided = (items, decisions) => book.allDecided(asFields(items), decisions)
export const decisionBody = book.decisionBody
