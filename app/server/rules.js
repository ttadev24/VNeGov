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
import { quoteIn } from './quoteCheck.js'

const JURISDICTION = { 'noi-cu-tru': 'phường/xã nơi cư trú của người yêu cầu', 'bat-ky': 'bất kỳ phường/xã nào, không phụ thuộc nơi cư trú' }

const known = (facts, id) => facts[id] !== undefined && facts[id] !== null

function condTruth(cond, facts) {
  if (!known(facts, cond.fact)) return null
  return cond.in.includes(facts[cond.fact])
}

/** Every condition a rule names: those of `any`, then those of `all`. */
export const conditionsOf = (when) => [...(when.any ?? []), ...(when.all ?? [])]

// Three-valued: true, false, or null when a needed fact is still unknown.
function whenTruth(when, facts) {
  const any = when.any ?? []
  const all = when.all ?? []
  const a = any.map((c) => condTruth(c, facts))
  const l = all.map((c) => condTruth(c, facts))
  let result = true
  if (any.length) result = a.includes(true) ? true : a.includes(null) ? null : false
  if (result === false || !all.length) return result
  if (l.includes(false)) return false
  return l.includes(null) || result === null ? null : true
}

function whenFacts(when) {
  return [...(when.any ?? []), ...(when.all ?? [])].map((c) => c.fact)
}

/** The rules whose condition holds for these facts, in the order of the set; one still waiting for a fact has not fired. */
export const firedRules = (ruleSet, facts = {}) => (ruleSet?.rules ?? []).filter((r) => whenTruth(r.when, facts) === true)

function conditionOf(name) {
  const tail = name.match(/,\s*((?:chỉ khi|nếu)[^]*)$/i)
  if (tail) return tail[1].trim()
  const paren = name.match(/\(([^)]*)\)\s*$/)
  return paren ? paren[1].trim() : name
}

function feeOf(offers = {}) {
  const description = offers.description ?? ''
  const exempt = description.match(/Miễn[^]*$/)
  const fee = {
    amount: offers.price ?? null,
    currency: offers.priceCurrency ?? 'VND',
    text: (exempt ? description.slice(0, exempt.index) : description).trim(),
  }
  if (exempt) fee.exemptNote = exempt[0].trim()
  return fee
}

function validityOf(service) {
  const months = service['x:certificateValidityMonths']
  return months ? `${months} tháng kể từ ngày cấp` : undefined
}

function placeOf(service, ward) {
  const base = ward ? `${service.provider} ${ward}` : (service.provider ?? '')
  const code = service['x:jurisdiction']
  if (!code) return base
  return `${base} (${JURISDICTION[code] ?? `nơi nộp chưa xác định: ${code}`})`
}

/** A documentsRequired entry that is a note to read ("x:kind": "note"), not a paper to bring. A paper without a type is still a paper. */
export const isNote = (d) => d?.['x:kind'] === 'note'

// The paper's name on a sheet row: the entry's own short name, else the name of its paper type, else the full text.
const titleOf = (d, typeNames) => d['x:shortName'] ?? typeNames.get(d.docType) ?? d.name
// A photo can be read only for a paper with a type in the catalogue; the declaration form is filled in, not photographed.
const canPhotoOf = (docType, typeNames) => typeNames.has(docType) && docType !== 'to-khai'

export function evaluateChecklist({ service, ruleSet, facts = {}, confirmed = [], ticked = [], ward, typeNames = new Map() }) {
  const docs = service.documentsRequired ?? []
  const items = docs.filter((d) => !isNote(d)).map((d) => {
    const item = { key: d.key, name: d.name, title: titleOf(d, typeNames), docType: d.docType ?? null, canPhoto: canPhotoOf(d.docType, typeNames), required: d.required ? 'yes' : 'maybe' }
    if (!d.required) item.condition = conditionOf(d.name)
    return item
  })
  const missingFacts = []
  const notes = docs.filter(isNote).map((d) => ({ text: d.name, ...(d.basis && { basis: d.basis }) }))
  const citations = [...(service.legislation ?? [])]

  for (const rule of ruleSet?.rules ?? []) {
    const truth = whenTruth(rule.when, facts)
    if (truth === null) {
      for (const id of whenFacts(rule.when)) if (!known(facts, id) && !missingFacts.includes(id)) missingFacts.push(id)
      continue
    }
    if (!truth) continue
    for (const op of rule.then) {
      if (op.op === 'add-doc') {
        const at = items.findIndex((i) => i.key === op.doc.key)
        const item = { key: op.doc.key, name: op.doc.name, title: titleOf(op.doc, typeNames), docType: op.doc.docType ?? null, canPhoto: canPhotoOf(op.doc.docType, typeNames), required: 'yes', basis: rule.basis }
        if (at >= 0) items[at] = item
        else items.push(item)
      } else if (op.op === 'require-doc') {
        const item = items.find((i) => i.key === op.key)
        if (item) {
          item.required = 'yes'
          delete item.condition
          item.basis = rule.basis
        }
      } else if (op.op === 'remove-doc') {
        const at = items.findIndex((i) => i.key === op.key)
        if (at >= 0) items.splice(at, 1)
      } else if (op.op === 'note') {
        notes.push({ text: op.text, basis: rule.basis })
      }
    }
    if (rule.basis?.article && !citations.includes(rule.basis.article)) citations.push(rule.basis.article)
  }
  // An optional paper only rules can ask for is left out once every such rule is known not to apply: the citizen who said
  // "no" is not shown it as "may be needed".
  const asking = (key) => (ruleSet?.rules ?? []).filter((r) => r.then.some((op) => (op.op === 'require-doc' && op.key === key) || (op.op === 'add-doc' && op.doc?.key === key)))
  for (let at = items.length - 1; at >= 0; at--) {
    const rules = items[at].required === 'maybe' ? asking(items[at].key) : []
    if (rules.length && rules.every((r) => whenTruth(r.when, facts) === false)) items.splice(at, 1)
  }

  for (const item of items) {
    const hit = item.docType && confirmed.find((c) => c.docType === item.docType)
    if (hit) {
      item.status = 'have'
      item.source = hit.source
    } else if (ticked.includes(item.key)) {
      item.status = 'have'
      item.source = 'tu-danh-dau'
    } else {
      item.status = item.required === 'yes' ? 'missing' : 'maybe'
    }
  }
  const required = items.filter((i) => i.required === 'yes')

  const checklist = {
    serviceCode: service.identifier,
    items,
    notes,
    missingFacts,
    fee: feeOf(service.offers),
    time: { iso: service.processingTime, text: service['x:processingTimeNote'] },
    place: placeOf(service, ward),
    citations,
    requiredDone: required.filter((i) => i.status === 'have').length,
    requiredTotal: required.length,
  }
  const validity = validityOf(service)
  if (validity) checklist.validity = validity
  return checklist
}

export function nextQuestion(ruleSet, facts = {}) {
  const used = new Set((ruleSet?.rules ?? []).flatMap((r) => whenFacts(r.when)))
  const fact = (ruleSet?.facts ?? []).find((f) => used.has(f.id) && !known(facts, f.id))
  // `from` names the question an option came from; it is for the server only, never for a public client.
  return fact ? { id: fact.id, question: fact.question, options: fact.options.map(({ from, ...option }) => option) } : null
}

export function validateRuleSet(ruleSet, { service, articles = {}, docTypes } = {}) {
  const errors = []
  const factById = new Map((ruleSet.facts ?? []).map((f) => [f.id, f]))
  const keys = new Set((service?.documentsRequired ?? []).filter((d) => !isNote(d)).map((d) => d.key))
  const catalog = docTypes ? new Set(docTypes.map((t) => t.code ?? t)) : null
  const checkDocType = (rid, code) => {
    if (code && catalog && !catalog.has(code)) errors.push(`Quy tắc ${rid}: loại giấy tờ "${code}" không có trong danh mục`)
  }

  for (const rule of ruleSet.rules ?? []) {
    const rid = rule.id
    for (const cond of [...(rule.when?.any ?? []), ...(rule.when?.all ?? [])]) {
      const fact = factById.get(cond.fact)
      if (!fact) {
        errors.push(`Quy tắc ${rid}: câu hỏi "${cond.fact}" chưa được khai báo`)
        continue
      }
      const values = new Set(fact.options.map((o) => o.value))
      for (const v of cond.in) if (!values.has(v)) errors.push(`Quy tắc ${rid}: câu hỏi "${cond.fact}" không có lựa chọn "${v}"`)
    }
    for (const op of rule.then ?? []) {
      if (op.op === 'add-doc') checkDocType(rid, op.doc.docType)
      if ((op.op === 'require-doc' || op.op === 'remove-doc') && !keys.has(op.key)) {
        errors.push(`Quy tắc ${rid}: giấy tờ "${op.key}" không có trong hồ sơ của thủ tục`)
      }
    }
    const article = articles[rule.basis?.article]
    if (!article) errors.push(`Quy tắc ${rid}: điều luật "${rule.basis?.article}" không có trong dữ liệu luật`)
    // quoteIn refuses a quote under 20 characters: a shorter one does not locate anything in the article.
    else if (!quoteIn(rule.basis.quote, article.text).ok) errors.push(`Quy tắc ${rid}: Đoạn trích không khớp nguyên văn điều luật`)
  }

  const rules = ruleSet.rules ?? []
  for (let i = 0; i < rules.length; i++) {
    for (let j = i + 1; j < rules.length; j++) {
      if (JSON.stringify(rules[i].when) !== JSON.stringify(rules[j].when)) continue
      const keysOf = (rule, op) => rule.then.filter((o) => o.op === op).map((o) => o.doc?.key ?? o.key)
      const clash = (a, b) => keysOf(a, 'add-doc').filter((k) => keysOf(b, 'remove-doc').includes(k))
      for (const k of [...clash(rules[i], rules[j]), ...clash(rules[j], rules[i])]) {
        errors.push(`Quy tắc ${rules[i].id} và ${rules[j].id}: cùng điều kiện nhưng một thêm một bỏ giấy tờ "${k}"`)
      }
    }
  }
  return errors
}
