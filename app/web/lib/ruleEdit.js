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
export const OPS = {
  'add-doc': 'Thêm giấy tờ',
  'require-doc': 'Đổi thành bắt buộc',
  'remove-doc': 'Bỏ giấy tờ',
  note: 'Thêm ghi chú',
}

export const emptyRule = (id) => ({ id, when: { any: [] }, then: [], basis: { article: '', quote: '' } })

/** An id not used by the other rules: "quy-tac-1", "quy-tac-2", ... */
export function nextRuleId(rules) {
  const used = new Set(rules.map((r) => r.id))
  let n = rules.length + 1
  while (used.has(`quy-tac-${n}`)) n++
  return `quy-tac-${n}`
}

/** 'all' (VÀ) when the conditions are in `all`, else 'any' (HOẶC). A rule has no conditions at all when both are empty: it always applies. */
export const whenMode = (rule) => (rule.when.all?.length && !rule.when.any?.length ? 'all' : 'any')

export const conditionsOf = (rule) => rule.when[whenMode(rule)] ?? []

// The group being edited is replaced; the other one (a rule from a data file may hold both) is kept as it is.
// The other group stays only while it holds conditions, so an emptied group does not linger beside the one being edited.
function withConditions(rule, mode, list) {
  const when = {}
  for (const group of ['any', 'all']) {
    if (group === mode) when[group] = list
    else if (rule.when[group]?.length) when[group] = rule.when[group]
  }
  return { ...rule, when }
}

/** The group the editor does not touch when a rule holds both: { mode, list }, or null. */
export function otherGroup(rule) {
  const other = whenMode(rule) === 'any' ? 'all' : 'any'
  return rule.when[other]?.length ? { mode: other, list: rule.when[other] } : null
}

/** The rule's conditions joined by the other word: HOẶC becomes VÀ and back. Refused (rule unchanged) while the other group holds conditions. */
export function setMode(rule, mode) {
  if (otherGroup(rule) || mode === whenMode(rule)) return rule
  return { ...rule, when: { [mode]: conditionsOf(rule) } }
}

/** Adds a condition on `fact` ({ id, options }) that holds for its first option; the officer then picks the values. */
export function addCondition(rule, fact) {
  const first = fact.options[0]?.value
  return withConditions(rule, whenMode(rule), [...conditionsOf(rule), { fact: fact.id, in: first === undefined ? [] : [first] }])
}

/** Without its last condition a rule keeps `when` as an empty list, which the checker reads as "always applies". */
export function removeCondition(rule, index) {
  const list = conditionsOf(rule)
  if (index < 0 || index >= list.length) return rule
  return withConditions(rule, whenMode(rule), list.filter((_, i) => i !== index))
}

export function setCondition(rule, index, change) {
  return withConditions(rule, whenMode(rule), conditionsOf(rule).map((c, i) => (i === index ? { ...c, ...change } : c)))
}

/** Another question for the condition: its values start again from the new question's first option. */
export const setConditionFact = (rule, index, fact) => setCondition(rule, index, { fact: fact.id, in: fact.options[0] ? [fact.options[0].value] : [] })

/** Turns `value` on or off in a condition; the last value cannot be turned off, since a condition with no value never holds. */
export function toggleConditionValue(rule, index, value) {
  const current = conditionsOf(rule)[index]?.in ?? []
  if (!current.includes(value)) return setCondition(rule, index, { in: [...current, value] })
  return current.length > 1 ? setCondition(rule, index, { in: current.filter((v) => v !== value) }) : rule
}

/** A blank action of the given kind; `docs` is the procedure's document list, whose first entry the key actions start on. */
export function newOp(kind, docs = []) {
  if (kind === 'add-doc') return { op: 'add-doc', doc: { key: '', name: '', docType: null, required: true } }
  if (kind === 'note') return { op: 'note', text: '' }
  return { op: kind, key: docs[0]?.key ?? '' }
}

export const addThen = (rule, op) => ({ ...rule, then: [...rule.then, op] })
export const removeThen = (rule, index) => ({ ...rule, then: rule.then.filter((_, i) => i !== index) })
export const setThen = (rule, index, op) => ({ ...rule, then: rule.then.map((o, i) => (i === index ? op : o)) })

export const setBasis = (rule, change) => ({ ...rule, basis: { ...rule.basis, ...change } })

/** A key for a new document from its name: lower case, no accents, dashes between words. */
export function keyFromName(name, taken = []) {
  const base = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'giay-to'
  let key = base
  for (let n = 2; taken.includes(key); n++) key = `${base}-${n}`
  return key
}

/** A new question for the citizens: a name, the sentence they read and its answers. The id is fixed once made, since rules refer to it. */
export function addFact(ruleSet) {
  const id = keyFromName('cau hoi', ruleSet.facts.map((f) => f.id))
  return { ...ruleSet, facts: [...ruleSet.facts, { id, question: '', options: [] }] }
}

export const setFact = (ruleSet, index, change) => ({ ...ruleSet, facts: ruleSet.facts.map((f, i) => (i === index ? { ...f, ...change } : f)) })

/** True when a rule's condition asks this question: it then cannot be removed. */
export const factInUse = (ruleSet, id) => ruleSet.rules.some((r) => [...(r.when.any ?? []), ...(r.when.all ?? [])].some((c) => c.fact === id))

export const removeFact = (ruleSet, index) => (factInUse(ruleSet, ruleSet.facts[index]?.id) ? ruleSet : { ...ruleSet, facts: ruleSet.facts.filter((_, i) => i !== index) })

/** Options from a box of one answer per line. An answer whose label was there before keeps its value, so rules that name it still hold. */
export function optionsFromLines(text, before = []) {
  const labels = [...new Set(text.split('\n').map((l) => l.trim()).filter(Boolean))]
  const taken = []
  return labels.map((label) => {
    const kept = before.find((o) => o.label === label && !taken.includes(o.value))
    const value = kept ? kept.value : keyFromName(label, [...taken, ...before.map((o) => o.value)])
    taken.push(value)
    return kept ? { ...kept, value, label } : { value, label }
  })
}

/** The text of a box of one answer per line. */
export const linesOf = (options) => options.map((o) => o.label).join('\n')

/**
 * The options a question has once its box is left. `shown` is the list whose labels filled the box, `current` the list the
 * question holds now, which may have gained an option meanwhile. An untouched box returns `current` itself; an edited one is
 * read as typed, and an option the box never showed stays.
 */
export function optionsFromBox(text, shown, current) {
  if (text === linesOf(shown)) return current
  const typed = optionsFromLines(text, current)
  const known = new Set([...shown, ...typed].map((o) => o.value))
  return [...typed, ...current.filter((o) => !known.has(o.value))]
}

/** A new option on a question, from an answer. Nothing changes when the option or the question is not there to add to. */
export function addOption(ruleSet, { fact, value, label, from }) {
  const f = ruleSet.facts.find((x) => x.id === fact)
  if (!f || f.options.some((o) => o.value === value)) return ruleSet
  const option = from ? { value, label, from } : { value, label }
  return { ...ruleSet, facts: ruleSet.facts.map((x) => (x === f ? { ...x, options: [...x.options, option] } : x)) }
}

/**
 * A proposed option kept from a group ({ source: question code, option }): the set with the option on its question, as the
 * server gave it, since the re-check of saved files reads its `from` (a question id); and `origin`, the code that names
 * that id until the server does, empty when the option names no question.
 */
export function withKeptOption(ruleSet, { source, option }) {
  return { ruleSet: addOption(ruleSet, option), origin: option.from ? { [option.from]: source } : {} }
}

/** True when a condition of the rule, in `any` or in `all`, takes this option. */
export const usesOption = (rule, { fact, value }) => [...(rule.when.any ?? []), ...(rule.when.all ?? [])].some((c) => c.fact === fact && c.in?.includes(value))

/**
 * The question code of the answer behind the first option the rule uses that came from one, or null. An option's `from` is
 * a question id, which no screen shows: `origins` ({ [from]: code }, from GET /api/rules/:code) names it.
 */
export function ruleOrigin(rule, facts, origins = {}) {
  for (const c of [...(rule.when.any ?? []), ...(rule.when.all ?? [])]) {
    const fact = facts.find((f) => f?.id === c?.fact)
    for (const v of c?.in ?? []) {
      const from = fact?.options?.find((o) => o.value === v)?.from
      if (from && Object.hasOwn(origins, from)) return origins[from]
    }
  }
  return null
}

/** What a rule is missing before the server is asked: one sentence per gap, naming the rule by its position. */
export function localProblems(ruleSet) {
  const problems = []
  ruleSet.rules.forEach((rule, i) => {
    const at = `Quy tắc ${i + 1}`
    if (rule.then.length === 0) problems.push(`${at}: chưa có việc nào ở phần THÌ`)
    for (const op of rule.then) {
      if (op.op === 'add-doc' && !op.doc.name.trim()) problems.push(`${at}: giấy tờ thêm vào chưa có tên`)
      if ((op.op === 'require-doc' || op.op === 'remove-doc') && !op.key) problems.push(`${at}: chưa chọn giấy tờ`)
      if (op.op === 'note' && !op.text.trim()) problems.push(`${at}: ghi chú còn trống`)
    }
    if (!rule.basis.article) problems.push(`${at}: chưa chọn điều luật làm căn cứ`)
    if (!rule.basis.quote.trim()) problems.push(`${at}: chưa có đoạn trích`)
  })
  ruleSet.facts.forEach((fact, i) => {
    if (!fact.question.trim()) problems.push(`Sự kiện ${i + 1}: chưa có câu hỏi`)
    if (fact.options.length < 2) problems.push(`Sự kiện ${i + 1}: cần ít nhất hai lựa chọn`)
  })
  return [...new Set(problems)]
}
