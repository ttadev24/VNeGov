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
const fields = (items) => items.filter((i) => i.kind === 'field')
const open = (items, decisions) => fields(items).filter((i) => !decisions[i.key])

export function bookCells(items, decisions) {
  const original = fields(items).map((i) => {
    const d = decisions[i.key]
    const v = d?.action === 'edit' ? d.value : i.value
    return { id: i.key, label: v.label, type: v.type, required: v.required, quote: i.quote, edited: d?.action === 'edit',
      mark: !d ? 'ai' : d.action === 'reject' ? null : 'kept' }
  })
  return { original, citizen: original.filter((c) => decisions[c.id]?.action !== 'reject') }
}

export function progress(items, decisions) {
  const total = fields(items).length
  const left = open(items, decisions).length
  return { left, total, text: `Còn ${left}/${total}` }
}

export const firstOpen = (items, decisions) => open(items, decisions)[0]?.key ?? null

export function afterDecision(items, decisions, key) {
  const all = fields(items).map((i) => i.key)
  const at = all.indexOf(key)
  const order = [...all.slice(at + 1), ...all.slice(0, Math.max(at, 0))]
  return order.find((k) => !decisions[k]) ?? null
}

export const allDecided = (items, decisions) => open(items, decisions).length === 0

export function decisionBody(decision) {
  if (!decision) return { action: null }
  return decision.action === 'edit' ? { action: 'edit', value: decision.value } : { action: decision.action }
}

export function linkPath(a, b, box) {
  const x1 = a.left + a.width - box.left
  const y1 = a.top + a.height / 2 - box.top
  const x2 = b.left - box.left
  const y2 = b.top + b.height / 2 - box.top
  const cx = (x1 + x2) / 2
  return `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`
}

export const bookMode = ({ narrow, bigText }) => (narrow || bigText ? 'one' : 'two')

// The index to choose once the cell at `i` is removed from a list of `count`: the one that took its place, else the last.
export const afterRemove = (count, i) => (count <= 1 ? null : Math.min(i, count - 2))
