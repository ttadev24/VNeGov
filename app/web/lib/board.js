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
export const CARDS = [
  { id: 'thong-tin', label: 'Thông tin' },
  { id: 'to-khai', label: 'Tờ khai' },
  { id: 'giay-to', label: 'Giấy tờ' },
  { id: 'quy-tac', label: 'Quy tắc' },
  { id: 'quy-trinh', label: 'Quy trình' },
  { id: 'chay-thu', label: 'Chạy thử' },
]

export const PART_SCREENS = ['to-khai', 'giay-to', 'quy-tac', 'quy-trinh', 'chay-thu']
// The five cards as a screen of their own, where the chat takes the whole width.
export const BOARD_SCREEN = 'bang-ra'

const blank = (v) => v == null || v === ''
const empty = (v) => !Array.isArray(v) || v.length === 0

// A state keeps every line the server gave its part, so no card drops one.
const withLines = (state, mine) => (mine.length > 0 ? { ...state, lines: mine.map((b) => b.message) } : state)
const review = (text, mine) => withLines({ tone: 'review', text }, mine)
// The server names the part of each line and flags `pending` what the AI left open; a part with only those is to review.
const warning = (mine) => {
  const first = mine.find((b) => !b.pending)
  return first ? withLines({ tone: 'warn', text: first.message }, mine) : null
}

// Each rule returns the first state that holds for its card. `mine` are the blockers of that part.
const RULES = {
  'thong-tin': ({ service }, mine) => {
    const warn = warning(mine)
    if (warn) return warn
    if (blank(service?.name) || blank(service?.processingTime) || blank(service?.offers?.price)) {
      return { tone: 'todo', text: 'Thiếu tên, thời hạn hoặc lệ phí' }
    }
    return { tone: 'done', text: 'Đã rà' }
  },
  'to-khai': ({ service, reading }, mine) => {
    const warn = warning(mine)
    if (warn) return warn
    if (reading === 'form' || mine.length > 0) return review('AI đã điền, cần rà', mine)
    if (empty(service?.['x:fields'])) return { tone: 'todo', text: 'Thiếu trường tờ khai' }
    return { tone: 'done', text: 'Đã rà' }
  },
  'giay-to': ({ service }, mine) => {
    const warn = warning(mine)
    if (warn) return warn
    if (mine.length > 0) return review('Cần rà', mine)
    if (empty(service?.documentsRequired)) return { tone: 'todo', text: 'Thiếu giấy tờ' }
    return { tone: 'done', text: 'Đã rà' }
  },
  'quy-tac': ({ rules }, mine) => {
    const warn = warning(mine)
    if (warn) return warn
    const pending = Math.max(rules?.pending ?? 0, mine.length)
    if (pending > 0) return review(`Còn ${pending} đề xuất cần rà`, mine)
    if (!rules?.has) return { tone: 'todo', text: 'Chưa có quy tắc' }
    return { tone: 'done', text: `${rules.count} quy tắc, đã rà` }
  },
  'quy-trinh': ({ workflow }, mine) => {
    const warn = warning(mine)
    if (warn) return warn
    if ((workflow?.review ?? 0) > 0) return review(`Còn ${workflow.review} bước cần rà`, mine)
    if (mine.length > 0) return review(mine[0].message, mine)
    if (!workflow?.has) return { tone: 'todo', text: 'Chưa có quy trình' }
    return { tone: 'done', text: `${workflow.count} bước, đã rà` }
  },
  'chay-thu': ({ trial }) => (trial?.matches ? { tone: 'done', text: 'Đã chạy thử khớp' } : { tone: 'optional', text: 'Không bắt buộc, chưa chạy' }),
}

export function cardState(id, ctx) {
  const mine = (ctx.blockers ?? []).filter((b) => b.part === id)
  if (ctx.busy?.has(id)) return withLines({ tone: 'busy', text: 'Đang phác…' }, mine)
  if (ctx.failed?.has(id)) return withLines({ tone: 'error', text: 'Trợ lý chưa làm xong phần này' }, mine)
  return RULES[id](ctx, mine)
}

// Work left is what the officer must still settle: each reason the server gives, and each part whose AI output is not yet
// reviewed and that no pending reason already names. A part that only lacks something ("Chưa có quy tắc") is optional: the
// server takes the procedure without it. The reasons come first, those of no part ahead of the rest; a part left to review
// is marked `review`, since the head lists those apart from the reasons.
export function todoItems(ctx) {
  const blockers = ctx.blockers ?? []
  const lines = blockers.map((b) => ({ part: b.part ?? null, text: b.message }))
  const reviews = CARDS.filter(({ id }) => !blockers.some((b) => b.part === id && b.pending)).flatMap(({ id, label }) => {
    const state = cardState(id, ctx)
    return state.tone === 'review' ? [{ part: id, text: `${label}: ${state.text}`, review: true }] : []
  })
  return [...lines.filter((l) => l.part === null), ...lines.filter((l) => l.part !== null), ...reviews]
}

export const todoCount = (ctx) => todoItems(ctx).length

/** A procedure with nothing in it yet: no name, no paper, no rule, no workflow. A part that has not reported holds none. */
export const emptyProcedure = ({ service, rules, workflow }) =>
  blank(service?.name) && !service?.documentsRequired?.some((d) => d?.name) && !rules?.has && !workflow?.has

const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

export function matchesQuery(row, query) {
  const q = fold(query).trim()
  if (!q) return true
  const name = (row.draft ?? row.jsonld)?.name ?? row.name
  return fold(row.code).includes(q) || fold(name).includes(q)
}

/**
 * The next task of a card whose part the assistant failed at, for the reader: `officer` (a Chuyên viên, not the Lãnh đạo),
 * `mine` (the run on show is theirs) and `status`, the state of that run. Only the officer of an ended run has «Thử lại».
 */
export function failedNext({ officer, mine, status }) {
  if (!officer) return 'Trợ lý chưa làm xong phần này. Chuyên viên Sở làm lại hoặc điền tay.'
  if (mine && ['xong', 'loi'].includes(status)) return 'Bấm «Thử lại» trên thẻ của việc đó trong khung trợ lý, hoặc mở phần này và điền tay.'
  if (mine && ['chay', 'cho'].includes(status)) return 'Khi lượt chạy xong, bấm «Thử lại» trên thẻ của việc đó trong khung trợ lý, hoặc mở phần này và điền tay.'
  return 'Mở phần này và điền tay, hoặc bắt đầu lượt mới trong khung trợ lý.'
}

export const LIST_STATES = { nhap: 'Bản nháp', 'cho-duyet': 'Chờ duyệt', 'tra-ve': 'Trả về', 'xuat-ban': 'Đang dùng' }

export const filterRows = (rows, { query, state }) => rows.filter((r) => (state === 'all' || r.state === state) && matchesQuery(r, query))

export function screenFromUrl(search) {
  const p = new URLSearchParams(search)
  const part = p.get('phan')
  return {
    code: p.get('ma'),
    part: part && (PART_SCREENS.includes(part) || part === BOARD_SCREEN) ? part : null,
    sample: p.get('mau') === '1',
  }
}

export function urlFor({ code, part }) {
  const p = new URLSearchParams()
  if (code) p.set('ma', code)
  if (part) p.set('phan', part)
  return `?${p}`
}
