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
import { HttpError, isRecord } from './forms.js'
import { parseDate } from './paperChecks.js'

export const OTHER = 'khac'
export const OUTCOMES = ['du', 'thieu', 'chua-du-can-cu']

const FIELD_TYPES = ['text', 'date', 'choice']
const SOURCE = /^anh-\d{1,2}$/
const MAX_TEXT = 200
const MAX_UNKNOWN_PAPERS = 5
const MAX_PAPER_NAME = 80
const BAD_OTHERS = 'Mô tả trường hợp khác không hợp lệ'
const BAD_FORM = 'Tờ khai không hợp lệ'
const BAD_UNKNOWN_PAPERS = 'Giấy chưa biết loại không hợp lệ'

// A field or question id may be a name every object already has ("constructor"), so only own keys count.
const own = (record, key) => (record && Object.hasOwn(record, key) ? record[key] : undefined)

export function precheckFields(service) {
  return (service?.['x:fields'] ?? []).map((f) => {
    const type = FIELD_TYPES.includes(f.type) ? f.type : 'text'
    const field = { id: f.id, label: f.label, type, required: f.required === true }
    if (type === 'choice') field.options = f.options ?? []
    return field
  })
}

/** A procedure can be pre-checked when it has both a declaration to fill and approved rules to check it by. */
export function precheckReady(service, ruleSet) {
  return Boolean(service?.['x:fields']?.length && ruleSet?.rules?.length)
}

export function cleanOthers(others, ruleSet) {
  if (!isRecord(others)) throw new HttpError(400, BAD_OTHERS)
  const kept = {}
  for (const { id } of ruleSet?.facts ?? []) {
    const raw = own(others, id)
    if (raw === undefined) continue
    if (typeof raw !== 'string') throw new HttpError(400, BAD_OTHERS)
    const text = raw.trim()
    if (text.length > MAX_TEXT) throw new HttpError(400, BAD_OTHERS)
    if (text) kept[id] = text
  }
  return kept
}

function fieldValue(raw, field) {
  if (typeof raw !== 'string') return null
  const text = raw.trim()
  if (text.length > MAX_TEXT) return null
  if (!text) return ''
  if (field.type === 'date') return parseDate(text)
  if (field.type === 'choice') return field.options.includes(text) ? text : null
  return text
}

export function cleanForm(form, fields) {
  if (!isRecord(form)) throw new HttpError(400, BAD_FORM)
  const kept = {}
  for (const field of fields) {
    const raw = own(form, field.id)
    if (raw === undefined) continue
    const value = fieldValue(raw, field)
    if (value === null) throw new HttpError(400, `Ô «${field.label}» không hợp lệ`)
    if (value) kept[field.id] = value
  }
  return kept
}

// Entries are rebuilt from the two known keys, so nothing else read from a paper can reach a stored row.
export function cleanUnknownPapers(list) {
  if (!Array.isArray(list) || list.length > MAX_UNKNOWN_PAPERS) throw new HttpError(400, BAD_UNKNOWN_PAPERS)
  return list.map((entry) => {
    const source = entry?.source
    const name = typeof entry?.name === 'string' ? entry.name.trim() : ''
    if (typeof source !== 'string' || !SOURCE.test(source) || !name || name.length > MAX_PAPER_NAME) throw new HttpError(400, BAD_UNKNOWN_PAPERS)
    return { source, name }
  })
}

/** The answers the rules see: a question answered with another case holds a value no rule names, so it is not asked again. */
export function ruleFacts(facts = {}, others = {}) {
  return { ...facts, ...Object.fromEntries(Object.keys(others).map((id) => [id, OTHER])) }
}

/** The lines the citizen wrote on a pre-check question: one for each other case, then each paper the machine did not know. */
export const precheckLines = (precheck) => [...Object.values(precheck?.others ?? {}), ...(precheck?.papers ?? [])]

export function resultText({ outcome, missing }) {
  if (outcome === 'du') return 'Đủ điều kiện theo căn cứ hiện có'
  if (outcome === 'thieu') return `Còn thiếu ${missing.length} việc`
  return 'Chưa đủ căn cứ'
}

export function questionsOf(ruleSet, facts = {}, others = {}) {
  const used = new Set((ruleSet?.rules ?? []).flatMap((r) => [...(r.when.any ?? []), ...(r.when.all ?? [])].map((c) => c.fact)))
  return (ruleSet?.facts ?? []).filter((f) => used.has(f.id)).map((f) => {
    const other = own(others, f.id) ?? null
    return {
      id: f.id,
      question: f.question,
      options: f.options.map(({ value, label }) => ({ value, label })),
      answer: other === null ? own(facts, f.id) ?? null : OTHER,
      other,
    }
  })
}

/** The only source of a pre-check outcome: the checklist the approved rules give, the confirmed form and what no rule covers. */
export function precheckResult({ checklist, fields, form = {}, others = {}, unknownPapers = [], ruleSet }) {
  const questionOf = (id) => ruleSet?.facts?.find((f) => f.id === id)?.question ?? id
  const missing = [
    ...checklist.missingFacts.map((id) => ({ kind: 'fact', step: 1, key: id, text: `Chưa trả lời: ${questionOf(id)}` })),
    ...checklist.items
      .filter((i) => i.required === 'yes' && i.status !== 'have' && i.docType !== 'to-khai')
      .map((i) => ({ kind: 'paper', step: 2, key: i.key, text: `Chưa có: ${i.title}`, ...(i.basis?.article && { basis: i.basis.article }) })),
    ...(checklist.issues ?? []).filter((i) => !i.seen).map((i) => ({ kind: 'issue', step: 2, key: i.text, text: i.text })),
    ...fields.filter((f) => f.required && !own(form, f.id)).map((f) => ({ kind: 'field', step: 3, key: f.id, text: `Tờ khai còn trống ô: ${f.label}` })),
  ]
  // An other case stays unknown even if its question has since left the rule set: nothing has ruled on it.
  const unknown = [
    ...Object.entries(others).map(([fact, text]) => ({ kind: 'other', fact, question: questionOf(fact), text })),
    ...unknownPapers.map(({ source, name }) => ({ kind: 'paper', source, name })),
  ]
  const outcome = unknown.length ? 'chua-du-can-cu' : missing.length ? 'thieu' : 'du'
  return { outcome, missing, unknown }
}

/**
 * The four marks of a file sent to the department. `question` is the public view of the linked question: the track stops at
 * "soan" while it is open, and "da-duyet" carries the approval time once it is answered. "kiem-lai" waits for the machine's re-check.
 */
export function precheckTrack({ question, recheckedAt }) {
  const answered = question.status === 'da-tra-loi'
  return [
    { key: 'da-gui', state: 'done' },
    { key: 'soan', state: answered ? 'done' : 'now' },
    answered ? { key: 'da-duyet', state: 'done', at: question.answer?.approvedAt } : { key: 'da-duyet', state: 'todo' },
    recheckedAt ? { key: 'kiem-lai', state: 'done', at: recheckedAt } : { key: 'kiem-lai', state: 'todo' },
  ]
}
