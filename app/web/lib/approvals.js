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
import { serviceFacts } from './blocks.js'
import { fmtDate } from './helpers.js'
import { ruleOrigin } from './ruleEdit.js'

// What the approval box holds: answers to citizens (and revisions of a knowledge item, which are answers too), rule sets and procedures.
export const GROUPS = [
  { key: 'answer', label: 'Câu trả lời' },
  { key: 'rule', label: 'Quy tắc' },
  { key: 'procedure', label: 'Thủ tục' },
  { key: 'workflow', label: 'Quy trình' },
]
export const KIND_LABEL = { answer: 'Câu trả lời', revision: 'Bản sửa tri thức', rule: 'Quy tắc', procedure: 'Thủ tục', workflow: 'Quy trình', bundle: 'Gói thủ tục' }

const DRAFT_KIND = { 'quy-tac': 'rule', 'thu-tuc': 'procedure', 'tri-thuc': 'revision', 'quy-trinh': 'workflow' }
// The parts of a bundle in the order the leader reads them (the same as KIND_ORDER on the server, which the web may not import).
const PART_ORDER = ['thu-tuc', 'quy-tac', 'quy-trinh']
// The tabs a leader can send a bundle back to (the same as RETURN_PARTS of server/drafts.js, without the whole bundle, which is null here).
export const RETURN_PARTS = [{ id: null, label: 'Cả gói' }, { id: 'to-khai', label: 'Tờ khai' }, { id: 'giay-to', label: 'Giấy tờ' }, { id: 'quy-trinh', label: 'Quy trình' }, { id: 'quy-tac', label: 'Quy tắc' }]

/** What the read-only cover shows: the parts the item holds, the rest from what is in use (`current`), and which tabs the item changes. */
export function coverOf(item, current = {}) {
  const part = (kind) => (item.kind === 'bundle' ? item.parts?.find((p) => p.kind === kind) : undefined)
  const service = item.kind === 'bundle' ? part('thu-tuc')?.body : item.body
  const ruleSet = part('quy-tac')?.body
  const workflow = part('quy-trinh')?.body
  return {
    service: service ?? current.service,
    ruleSet: ruleSet ?? current.ruleSet,
    workflow: workflow ?? current.workflow,
    changed: { 'to-khai': !!service, 'giay-to': !!service, 'quy-trinh': !!workflow, 'quy-tac': !!ruleSet },
  }
}

/** The ring of each tab of the read-only cover: all of it seen (1 of 1), in words whether this item changes the tab. */
export const coverRings = (changed) => Object.fromEntries(Object.entries(changed).map(([id, on]) => [id, { done: 1, total: 1, tone: 'done', text: on ? 'Có thay đổi' : 'Không đổi', dot: false }]))

export const partKind = (draftKind) => DRAFT_KIND[draftKind]

function draftTitle(d) {
  if (d.kind === 'quy-tac') return `Bộ quy tắc của thủ tục ${d.ref}`
  if (d.kind === 'quy-trinh') return `Quy trình của thủ tục ${d.ref}`
  if (d.kind === 'thu-tuc') return d.body?.name ? `${d.body.name} (${d.ref})` : `Thủ tục ${d.ref}`
  return d.body?.title ?? `Bản sửa của ${d.ref}`
}

const time = (iso) => {
  const t = Date.parse(iso ?? '')
  return Number.isNaN(t) ? Infinity : t
}
const later = (x, y) => (x === y ? 0 : x - y)

// An answer has a deadline the citizen waits on, so answers go first by it (the most overdue first); a draft has none and
// follows, the one waiting longest first.
const byUrgency = (a, b) => {
  const da = time(a.dueAt)
  const db = time(b.dueAt)
  return da !== db ? later(da, db) : later(time(a.updatedAt), time(b.updatedAt))
}

// The drafts of one bundle as a single item: the parts in reading order, the day and drafter of the first part that has one.
function bundleItem(id, rows) {
  const ordered = PART_ORDER.flatMap((k) => rows.filter((d) => d.kind === k))
  const parts = ordered.map((d) => ({ kind: d.kind, title: draftTitle(d), body: d.body }))
  const ref = rows[0].ref
  const procedure = ordered.find((d) => d.kind === 'thu-tuc')
  const drafters = [...new Set(ordered.map((d) => d.draftedBy).filter(Boolean))]
  return {
    key: `b:${id}`, kind: 'bundle', group: 'procedure', id, path: `/bundles/${id}`, ref,
    title: procedure ? draftTitle(procedure) : `Gói thủ tục ${ref}`, parts,
    effectiveFrom: ordered.find((d) => d.effectiveFrom)?.effectiveFrom ?? null, drafters, draftedBy: drafters.join(', '),
    updatedAt: rows.map((d) => d.updatedAt).filter(Boolean).sort().at(-1),
  }
}

/**
 * GET /api/approvals -> one list for the box, the most urgent first. `path` is where approve and return are posted, so the page never branches on the kind
 * to build a URL; `group` is the filter chip the item sits under.
 */
export function approvalItems({ answers = [], drafts = [] }) {
  const bundles = Map.groupBy(drafts.filter((d) => d.bundle), (d) => d.bundle)
  return [
    ...[...bundles].map(([id, rows]) => bundleItem(id, rows)),
    ...answers.map((a) => ({
      key: `q:${a.id}`, kind: 'answer', group: 'answer', id: a.id, path: `/questions/${a.id}`, code: a.code, question: a.question,
      title: a.draft?.title ?? a.question, draft: a.draft, checks: a.checks, draftedBy: a.draftedBy, dueAt: a.dueAt, overdue: a.overdue,
      aiDraft: a.aiDraft ?? null, messages: a.messages ?? [], facts: a.facts ?? [],
    })),
    ...drafts.filter((d) => !d.bundle).map((d) => {
      const kind = DRAFT_KIND[d.kind] ?? 'revision'
      return {
        key: `d:${d.id}`, kind, group: kind === 'revision' ? 'answer' : kind, id: d.id, path: `/drafts/${d.id}`, ref: d.ref, title: draftTitle(d),
        body: d.body, effectiveFrom: d.effectiveFrom, draftedBy: d.draftedBy, updatedAt: d.updatedAt,
      }
    }),
  ].sort(byUrgency)
}

/** The person who drafted may not approve (four eyes): the page hides the button, the server and the database still refuse it. */
export const canApprove = (item, username) => item.drafters ? !item.drafters.includes(username) : !item.draftedBy || item.draftedBy !== username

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
  if (item.kind === 'workflow') {
    return [
      { icon: 'TreeStructure', title: `Thành quy trình của thủ tục ${item.ref}`, note: 'Thay bản quy trình đã duyệt trước, nếu có' },
      { icon: 'EyeSlash', title: 'Chỉ lưu kèm thủ tục', note: 'Không đổi các bước của thủ tục và không hiện cho người dân' },
      LEDGER,
    ]
  }
  const day = item.effectiveFrom ?? today
  if (item.kind === 'bundle') {
    return [
      { icon: 'CalendarCheck', title: 'Cả gói có hiệu lực cùng ngày', note: day ? `Hiệu lực từ ${day}` : 'Hiệu lực từ ngày duyệt' },
      { icon: 'UserSound', title: 'Người dân gặp thủ tục, quy tắc và quy trình mới cùng lúc', note: 'Xuất bản khi đến ngày hiệu lực' },
      LEDGER,
    ]
  }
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

const list = (value) => (Array.isArray(value) ? value : [])

// One condition as the citizen meets it: the question of the fact and the answers that make the rule apply.
function conditionText(cond, facts) {
  const fact = facts.find((f) => f?.id === cond?.fact)
  const values = list(cond?.in).map((v) => list(fact?.options).find((o) => o?.value === v)?.label ?? String(v))
  const question = fact?.question ?? String(cond?.fact ?? '')
  return `${question}${/[?:]$/.test(question) ? '' : ':'} ${values.join(' hoặc ')}`
}

const whenText = (when, facts) => [
  list(when?.any).map((c) => conditionText(c, facts)).join('; hoặc '),
  list(when?.all).map((c) => conditionText(c, facts)).join('; và '),
].filter(Boolean).join('; và ')

/**
 * A rule set draft, read-only: each rule as { id, when, results, article, quote, from }, `when` in the words of the questions the
 * citizen answers, `from` the question code of the answer an option of the rule came from (named by `origins`, see ruleOrigin),
 * or null. Editing is the Xưởng's job; the leader only reads.
 */
export const ruleRows = (body, origins = {}) => list(body?.rules).map((r) => ({
  id: String(r?.id ?? ''),
  when: whenText(r?.when, list(body?.facts)),
  results: list(r?.then).map((o) => (OP_TEXT[o?.op] ? OP_TEXT[o.op](o) : String(o?.op ?? ''))),
  article: r?.basis?.article ?? null,
  quote: r?.basis?.quote ?? '',
  from: ruleOrigin({ when: { any: list(r?.when?.any), all: list(r?.when?.all) } }, list(body?.facts), origins),
}))

const NONE = 'Chưa ghi'

/** A procedure draft as the leader reads it: [{ label, value }] for name, code, fee, deadline and the day it takes effect. */
export function procedureRows(body, effectiveFrom) {
  const facts = serviceFacts(body)
  const fact = (key) => facts.find((f) => f.key === key)?.value || NONE
  return [
    { label: 'Tên thủ tục', value: body?.name || NONE },
    { label: 'Mã thủ tục', value: body?.identifier || NONE },
    { label: 'Lệ phí', value: fact('fee') },
    { label: 'Thời hạn giải quyết', value: fact('time') },
    { label: 'Hiệu lực từ', value: fmtDate(effectiveFrom) || 'Ngày duyệt' },
  ]
}
