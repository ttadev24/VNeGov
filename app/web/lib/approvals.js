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
// What the approval box holds: answers to citizens (and revisions of a knowledge item, which are answers too), rule sets and procedures.
export const GROUPS = [
  { key: 'answer', label: 'Câu trả lời' },
  { key: 'rule', label: 'Quy tắc' },
  { key: 'procedure', label: 'Thủ tục' },
]
export const KIND_LABEL = { answer: 'Câu trả lời', revision: 'Bản sửa tri thức', rule: 'Quy tắc', procedure: 'Thủ tục' }

const DRAFT_KIND = { 'quy-tac': 'rule', 'thu-tuc': 'procedure', 'tri-thuc': 'revision' }

function draftTitle(d) {
  if (d.kind === 'quy-tac') return `Bộ quy tắc của thủ tục ${d.ref}`
  if (d.kind === 'thu-tuc') return d.body?.name ? `${d.body.name} (${d.ref})` : `Thủ tục ${d.ref}`
  return d.body?.title ?? `Bản sửa của ${d.ref}`
}

/**
 * GET /api/approvals -> one list for the box. `path` is where approve and return are posted, so the page never branches on the kind
 * to build a URL; `group` is the filter chip the item sits under.
 */
export function approvalItems({ answers = [], drafts = [] }) {
  return [
    ...answers.map((a) => ({
      key: `q:${a.id}`, kind: 'answer', group: 'answer', id: a.id, path: `/questions/${a.id}`, code: a.code, question: a.question,
      title: a.draft?.title ?? a.question, draft: a.draft, checks: a.checks, draftedBy: a.draftedBy, dueAt: a.dueAt, overdue: a.overdue,
      aiDraft: a.aiDraft ?? null,
    })),
    ...drafts.map((d) => {
      const kind = DRAFT_KIND[d.kind] ?? 'revision'
      return {
        key: `d:${d.id}`, kind, group: kind === 'revision' ? 'answer' : kind, id: d.id, path: `/drafts/${d.id}`, ref: d.ref, title: draftTitle(d),
        body: d.body, effectiveFrom: d.effectiveFrom, draftedBy: d.draftedBy, updatedAt: d.updatedAt,
      }
    }),
  ]
}

/** The person who drafted may not approve (four eyes): the page hides the button, the server and the database still refuse it. */
export const canApprove = (item, username) => !item.draftedBy || item.draftedBy !== username

const LEDGER = { icon: 'LinkSimple', title: 'Ghi sổ duyệt chỉ thêm', note: 'Không sửa được về sau' }

/** The three things that happen when the leader presses Duyệt, as { icon, title, note } (icon is an export of @phosphor-icons/react). */
export function effectsFor(item, today) {
  if (item.kind === 'answer') {
    return [
      { icon: 'Graph', title: 'Thành mục tri thức', note: 'Có địa chỉ cố định; trợ lý dùng từ lần hỏi sau' },
      { icon: 'UserSound', title: 'Người hỏi nhận ngay', note: `Qua mã theo dõi ${item.code}` },
      LEDGER,
    ]
  }
  if (item.kind === 'revision') {
    return [
      { icon: 'Graph', title: `Thay mục ${item.ref}`, note: 'Mục cũ chuyển sang "Đã thay", mục mới có mã tri thức mới' },
      { icon: 'UserSound', title: 'Trợ lý dùng bản mới', note: 'Từ lần hỏi sau, sau khi kho tìm kiếm cập nhật' },
      LEDGER,
    ]
  }
  if (item.kind === 'rule') {
    return [
      { icon: 'ListChecks', title: `Bộ quy tắc của thủ tục ${item.ref} có hiệu lực`, note: 'Thay bộ quy tắc đang dùng' },
      { icon: 'UserSound', title: 'Câu trả lời và phiếu dùng quy tắc mới', note: 'Từ lần hỏi sau' },
      LEDGER,
    ]
  }
  const day = item.effectiveFrom ?? today
  return [
    { icon: 'CalendarCheck', title: `Thành một bản của thủ tục ${item.ref}`, note: day ? `Hiệu lực từ ${day}` : 'Hiệu lực từ ngày duyệt' },
    { icon: 'UserSound', title: 'Xuất bản khi đến ngày hiệu lực', note: 'Đã đến ngày thì xuất bản ngay; chưa đến thì máy tự xuất bản đúng ngày' },
    LEDGER,
  ]
}

export const REASON_MIN = 5
export const REASON_MAX = 500

/** Why a return reason cannot be sent yet, or '' when it can: the same bounds as the server (5 to 500 characters once trimmed). */
export function reasonProblem(text) {
  const length = String(text ?? '').trim().length
  if (length < REASON_MIN) return `Lý do cần ít nhất ${REASON_MIN} ký tự`
  if (length > REASON_MAX) return `Lý do dài nhất ${REASON_MAX} ký tự`
  return ''
}

const OP_TEXT = {
  'add-doc': (o) => `Thêm giấy tờ: ${o.doc?.name ?? o.doc?.key ?? ''}`,
  'require-doc': (o) => `Bắt buộc giấy tờ: ${o.key ?? ''}`,
  'remove-doc': (o) => `Bỏ giấy tờ: ${o.key ?? ''}`,
  note: (o) => `Ghi chú: ${o.text ?? ''}`,
}

/** A rule set draft, read-only: each rule as { id, results, article, quote }. Editing is the Xưởng's job; the leader only reads. */
export const ruleRows = (body) => (Array.isArray(body?.rules) ? body.rules : []).map((r) => ({
  id: String(r?.id ?? ''),
  results: (Array.isArray(r?.then) ? r.then : []).map((o) => (OP_TEXT[o?.op] ? OP_TEXT[o.op](o) : String(o?.op ?? ''))),
  article: r?.basis?.article ?? null,
  quote: r?.basis?.quote ?? '',
}))
