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

const nameKey = (p) => String(p?.name ?? '').normalize('NFC').toLocaleLowerCase('vi')

/**
 * What the list is after the server applied a reading to the list the officer sent (`sent`, with `documentsRequired` or `steps`).
 * If `current` is what was sent, the server's list is right. If the officer edited meanwhile, the papers added are put on
 * `current` (once each, by name) and the steps keep `current`; `changed` says so.
 */
export function appliedList({ kind, current, sent, result }) {
  const field = kind === 'papers' ? 'documentsRequired' : 'steps'
  const same = JSON.stringify(current) === JSON.stringify(sent[field])
  if (kind === 'steps') return same ? { list: result.steps, count: result.steps.length, changed: false } : { list: current, count: 0, changed: true }
  // The apply route only appends, so the papers after sent's length are the new ones.
  const count = result.documentsRequired.length - sent.documentsRequired.length
  if (same) return { list: result.documentsRequired, count, changed: false }
  const seen = new Set(current.map(nameKey))
  const added = result.documentsRequired.slice(sent.documentsRequired.length).filter((p) => !seen.has(nameKey(p)) && seen.add(nameKey(p)))
  return { list: [...current, ...added], count: added.length, changed: true }
}

/** The body of /apply: one entry per item (each must be decided) and the part of the draft the kind merges into. */
export function listApplyBody({ items, decisions, context }) {
  return {
    items: items.map((i) => {
      const d = decisions[i.key]
      if (!d) throw new Error(`Item ${i.key} has no decision`)
      return d.action === 'edit' ? { key: i.key, action: 'edit', value: d.value } : { key: i.key, action: d.action }
    }),
    context,
  }
}

/**
 * The value of an edited item: each text field trimmed. The server merges only the keys an edit holds, so a field the
 * person emptied is sent as '' (never left out), or the AI's text would survive; a field that was never there stays out.
 */
export function editedValue(value, fields, draft) {
  const next = { ...value }
  for (const f of fields) {
    const text = String(draft[f.key] ?? '').trim()
    if (text) next[f.key] = text
    else if (value[f.key] !== undefined) next[f.key] = ''
    else delete next[f.key]
  }
  return next
}
