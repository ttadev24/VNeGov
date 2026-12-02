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
const OP_TEXT = {
  'add-doc': (op) => `Thêm giấy tờ: ${op.doc.name}`,
  'require-doc': (op, names) => `Giấy tờ bắt buộc: ${names.get(op.key) ?? op.key}`,
  'remove-doc': (op, names) => `Bỏ giấy tờ: ${names.get(op.key) ?? op.key}`,
  note: (op) => `Lưu ý: ${op.text}`,
}

function conditionText(cond, facts) {
  const fact = facts.get(cond.fact)
  const labels = cond.in.map((v) => fact?.options.find((o) => o.value === v)?.label ?? v)
  return fact?.question ? `${labels.join(' hoặc ')} (${fact.question})` : labels.join(' hoặc ')
}

const factsOf = (ruleSet) => new Map((ruleSet?.facts ?? []).map((f) => [f.id, f]))
const namesOf = (service) => new Map((service?.documentsRequired ?? []).map((d) => [d.key, d.name]))

function whenText(rule, facts) {
  const any = (rule.when.any ?? []).map((c) => conditionText(c, facts))
  const all = (rule.when.all ?? []).map((c) => conditionText(c, facts))
  return [any.length ? any.join(' hoặc ') : null, ...all].filter(Boolean).join(' và ') || 'mọi trường hợp'
}

const thenTexts = (rule, names) => rule.then.map((op) => OP_TEXT[op.op]?.(op, names)).filter(Boolean)

const lowerFirst = (text) => text.charAt(0).toLocaleLowerCase('vi') + text.slice(1)

// A name or a note ends with its own mark, which would break up a sentence that goes on after it.
const unended = (text) => text.replace(/[\s.;?!]+$/, '')

/** One rule as the sentence «Khi … thì …», in the words publicRules uses. */
export function ruleSentence(rule, service, ruleSet) {
  const then = thenTexts(rule, namesOf(service)).map((text) => lowerFirst(unended(text))).join('; ')
  return `Khi ${whenText(rule, factsOf(ruleSet))} thì ${then}`
}

/**
 * What a citizen may read of an approved rule set: the facts that rules ask about, and each rule as plain words with its
 * legal basis. Rule ids and the structure of conditions stay on the server. The page sends answers back by fact id and
 * value, so those two are the only identifiers a fact keeps.
 */
export function publicRules(service, ruleSet) {
  const facts = factsOf(ruleSet)
  const names = namesOf(service)
  const rules = (ruleSet?.rules ?? []).map((rule) => ({
    when: `Khi: ${whenText(rule, facts)}`,
    then: thenTexts(rule, names),
    basis: { article: rule.basis.article, quote: rule.basis.quote },
  }))
  const asked = new Set((ruleSet?.rules ?? []).flatMap((r) => [...(r.when.any ?? []), ...(r.when.all ?? [])].map((c) => c.fact)))
  return {
    facts: [...facts.values()].filter((f) => asked.has(f.id)).map((f) => ({ id: f.id, question: f.question, options: f.options.map((o) => ({ value: o.value, label: o.label })) })),
    rules,
  }
}
