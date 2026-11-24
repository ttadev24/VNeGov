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
import { JOB_STEPS } from './sketchStart.js'

export const CARDS = [
  { id: 'thong-tin', label: 'Thông tin' },
  { id: 'giay-to', label: 'Giấy tờ và tờ khai' },
  { id: 'quy-tac', label: 'Quy tắc' },
  { id: 'quy-trinh', label: 'Quy trình' },
  { id: 'chay-thu', label: 'Chạy thử' },
]

export const PART_SCREENS = ['giay-to', 'quy-tac', 'quy-trinh', 'chay-thu']

const jobsOf = (id) => Object.keys(JOB_STEPS).filter((j) => JOB_STEPS[j].includes(id))
const blank = (v) => v == null || v === ''
const empty = (v) => !Array.isArray(v) || v.length === 0

// Each rule returns a state or null; the first state a card yields wins.
const RULES = {
  'thong-tin': ({ service, blockers }) => {
    const warn = blockers.find((b) => b.kind === 'thu-tuc' && !b.pending)
    if (warn) return { tone: 'warn', text: warn.message }
    if (blank(service?.name) || blank(service?.processingTime) || blank(service?.offers?.price)) {
      return { tone: 'todo', text: 'Thiếu tên, thời hạn hoặc lệ phí' }
    }
    return { tone: 'done', text: 'Đã rà' }
  },
  'giay-to': ({ service, blockers, reading }) => {
    if (reading === 'form' || blockers.some((b) => b.kind === 'thu-tuc' && b.pending)) return { tone: 'review', text: 'AI đã điền, cần rà' }
    if (empty(service?.documentsRequired) || empty(service?.['x:fields'])) return { tone: 'todo', text: 'Thiếu giấy tờ hoặc trường tờ khai' }
    return { tone: 'done', text: 'Đã rà' }
  },
  'quy-tac': ({ blockers, rules }) => {
    const warn = blockers.find((b) => b.kind === 'quy-tac' && !b.pending)
    if (warn) return { tone: 'warn', text: warn.message }
    const pending = Math.max(rules?.pending ?? 0, blockers.filter((b) => b.kind === 'quy-tac' && b.pending).length)
    if (pending > 0) return { tone: 'review', text: `Còn ${pending} đề xuất cần rà` }
    if (!rules?.has) return { tone: 'todo', text: 'Chưa có quy tắc' }
    return { tone: 'done', text: `${rules.count} quy tắc, đã rà` }
  },
  'quy-trinh': ({ blockers, workflow }) => {
    const warn = blockers.find((b) => b.kind === 'quy-trinh')
    if (warn) return { tone: 'warn', text: warn.message }
    if ((workflow?.review ?? 0) > 0) return { tone: 'review', text: `Còn ${workflow.review} bước cần rà` }
    if (!workflow?.has) return { tone: 'todo', text: 'Chưa có quy trình' }
    return { tone: 'done', text: `${workflow.count} bước, đã rà` }
  },
  'chay-thu': ({ trial }) => (trial?.matches ? { tone: 'done', text: 'Đã chạy thử khớp' } : { tone: 'optional', text: 'Không bắt buộc, chưa chạy' }),
}

export function cardState(id, ctx) {
  const jobs = jobsOf(id).map((j) => ctx.jobs?.[j]).filter(Boolean)
  if (jobs.some((j) => j.status === 'busy' || j.status === 'wait')) return { tone: 'busy', text: 'Đang phác…' }
  const failed = jobs.find((j) => j.status === 'error')
  if (failed) return { tone: 'error', text: failed.text ?? 'Phác không thành' }
  return RULES[id]({ ...ctx, blockers: ctx.blockers ?? [] })
}

// Work left is what the officer must still settle: a sketch running or failed, a reason the server gives, AI output not yet
// reviewed. A part that only lacks something ("Chưa có quy tắc") is optional: the server takes the procedure without it.
const WORK = ['busy', 'error', 'warn', 'review']
const todoCards = (ctx) =>
  CARDS.filter((c) => c.id !== 'chay-thu')
    .map((c) => ({ ...c, state: cardState(c.id, ctx) }))
    .filter((c) => WORK.includes(c.state.tone))

export const todoCount = (ctx) => todoCards(ctx).length

export const todoLines = (ctx) => todoCards(ctx).map((c) => ({ id: c.id, text: `${c.label}: ${c.state.text}` }))

const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

export function matchesQuery(row, query) {
  const q = fold(query).trim()
  if (!q) return true
  const name = (row.draft ?? row.jsonld)?.name ?? row.name
  return fold(row.code).includes(q) || fold(name).includes(q)
}

export const LIST_STATES = { nhap: 'Bản nháp', 'cho-duyet': 'Chờ duyệt', 'tra-ve': 'Trả về', 'xuat-ban': 'Đang dùng' }

export const filterRows = (rows, { query, state }) => rows.filter((r) => (state === 'all' || r.state === state) && matchesQuery(r, query))

export function screenFromUrl(search) {
  const p = new URLSearchParams(search)
  const part = p.get('phan')
  return {
    code: p.get('ma'),
    part: part && (PART_SCREENS.includes(part) || part === 'bat-dau') ? part : null,
    sample: p.get('mau') === '1',
  }
}

export function urlFor({ code, part }) {
  const p = new URLSearchParams()
  if (code) p.set('ma', code)
  if (part) p.set('phan', part)
  return `?${p}`
}
