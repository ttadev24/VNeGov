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
import { dmy, todayVN } from './lawTime.js'
import { ruleSentence } from './publicRules.js'
import { sourceIdOf } from './rag.js'
import { conditionsOf } from './rules.js'
import { speechFor } from './speech.js'

export const ENTRY_ID = /^KT-\d{4,6}$/
const SERVICE_LABEL = /^Thủ tục /
const MAX_ARTICLES = 3
const MAX_ENTRIES = 2

const touches = (key) => (op) => (op.op === 'add-doc' && op.doc.key === key) || (op.op === 'require-doc' && op.key === key)

/** The rule behind a paper among the fired ones: the last that adds or requires it, as evaluateChecklist overwrites its basis. */
export const ruleOfItem = (fired, key) => fired.findLast((r) => r.then.some(touches(key))) ?? null

// The options the citizen chose that make conditions of the rule true, in the order the rule names them.
const chosenOptions = (rule, facts, ruleSet) =>
  conditionsOf(rule.when)
    .filter((c) => c.in.includes(facts[c.fact]))
    .map((c) => ruleSet?.facts?.find((f) => f.id === c.fact)?.options.find((o) => o.value === facts[c.fact]))
    .filter(Boolean)

const learnedOption = (options) => options.find((o) => o.from)

/**
 * Where the rule's case came from: `from` of a chosen option the rule uses, or null. It names a question and is only a key
 * to look the entry up with; it never goes into a path.
 */
export const originOf = (rule, facts, ruleSet) => learnedOption(chosenOptions(rule, facts, ruleSet))?.from ?? null

// The day in Vietnam of an instant, or null when there is no readable one.
const dayOf = (at) => (at && !Number.isNaN(Date.parse(at)) ? todayVN(new Date(at)) : null)

// Every step is built from named fields only: options, entries and results also carry ids, codes and account names, so none
// of them is ever copied whole into a path.

// The approval day of an entry a path can show, one that has its number too; else null.
const shownDayOf = (entry) => {
  const day = dayOf(entry?.approvedAt)
  return day && ENTRY_ID.test(entry.id) ? day : null
}

// The link of an approved entry, or null when its number or approval day is missing. An entry may come without a title: one
// that repeats a citizen's words is taken off before it gets here.
function entryStep(entry, now) {
  const approvedOn = shownDayOf(entry)
  if (!approvedOn) return null
  return { kind: 'knowledge', id: entry.id, ...(entry.title && { title: entry.title }), approvedOn, today: approvedOn === todayVN(now) }
}

const serviceStep = (code, name) => (code && name ? { kind: 'service', code, name } : null)
const articleStep = (id, quote) => (id ? { kind: 'article', id, ...(quote && { quote }) } : null)

/**
 * Why a paper is asked for in a pre-check: the choice, the procedure, the rule that fired, its article and the approved entry
 * the choice came from, each only when proven. `rule` is the fired rule behind the paper, as ruleOfItem finds it; null
 * without one.
 * `knowledge` maps an option's `from` to {id, title?, approvedAt}; `approvals.rulesAt` is the instant the rule set was approved.
 */
export function itemPath({ rule, service, ruleSet, facts = {}, knowledge, approvals, now = new Date() }) {
  if (!rule) return null
  const chosen = chosenOptions(rule, facts, ruleSet)
  // The choice shown is the one the entry came from, so the two ends of the path speak of the same case.
  const learned = learnedOption(chosen)
  const shown = learned ?? chosen[0]
  const approvedOn = dayOf(approvals?.rulesAt)
  return [
    shown?.label ? { kind: 'answer', label: shown.label } : null,
    serviceStep(service?.identifier, service?.name),
    { kind: 'rule', text: ruleSentence(rule, service, ruleSet), ...(approvedOn && { approvedOn }) },
    articleStep(rule.basis?.article, rule.basis?.quote),
    learned ? entryStep(knowledge?.get(learned.from), now) : null,
  ].filter(Boolean)
}

// The cited sources of one kind by source id, in citation order; the parts of a long source count as the one source.
export function citedOf(result, kind) {
  const cited = new Map()
  for (const citation of result.citations ?? []) {
    if (!citation.id.startsWith(`${kind}:`)) continue
    const id = sourceIdOf(citation.id.slice(kind.length + 1))
    if (!cited.has(id)) cited.set(id, citation)
  }
  return cited
}

/** The cited entries an answer path shows: the first two, in citation order, that have a number and an approval day. */
export const shownEntries = (result, knowledge) =>
  [...citedOf(result, 'hoi-dap').keys()].map((id) => knowledge?.get(id)).filter(shownDayOf).slice(0, MAX_ENTRIES)

// An answer names its procedure only in the label of the procedure's own citation, which falls back to the code.
function citedService(result) {
  const label = citedOf(result, 'service').get(result.serviceCode)?.label ?? ''
  const name = SERVICE_LABEL.test(label) ? label.replace(SERVICE_LABEL, '') : null
  return serviceStep(result.serviceCode, name === result.serviceCode ? null : name)
}

/**
 * The basis path of an answer: its procedure, at most three cited articles (those its entries cite first) and at most two
 * cited approved entries. null for anything but an answer, with neither procedure nor entry, or with the procedure alone.
 * `knowledge` maps a KT number to {id, title?, approvedAt, citations}.
 */
export function answerPath({ result, knowledge, now = new Date() }) {
  if (result?.kind !== 'answer') return null
  const entries = shownEntries(result, knowledge)
  const service = citedService(result)
  if (!service && !entries.length) return null
  const relied = new Set(entries.flatMap((e) => (e.citations ?? []).filter((c) => c.kind === 'law').map((c) => c.id)))
  const quotes = new Map((result.blocks ?? []).find((b) => b.type === 'basis')?.items.map((i) => [i.id, i.quote]))
  const articles = [...citedOf(result, 'article')]
    .sort(([a], [b]) => relied.has(b) - relied.has(a))
    .slice(0, MAX_ARTICLES)
    .map(([id, citation]) => articleStep(id, quotes.get(citation.id)))
  const steps = [service, ...articles, ...entries.map((e) => entryStep(e, now))].filter(Boolean)
  return service && steps.length === 1 ? null : steps
}

const ended = (text) => (/[.?!]$/.test(text) ? text : `${text}.`)
const articleName = (id) => {
  const part = id.split('/')[1] ?? ''
  return part.startsWith('dieu-') ? `Điều ${part.slice(5)}` : 'Phụ lục'
}

// What is read for each kind of link; an article's excerpt stays on screen.
const SAID = {
  answer: (s) => ended(`Bạn chọn «${s.label}»`),
  service: (s) => ended(`Thủ tục ${s.name}`),
  rule: (s) => ended(`Quy tắc: ${s.approvedOn ? `${s.text.replace(/\.$/, '')}, Sở duyệt ${dmy(s.approvedOn)}` : s.text}`),
  article: (s) => ended(`Căn cứ ${articleName(s.id)}`),
  // The title loses its own end mark: the reading takes at most ten sentences, and a path has several links.
  knowledge: (s) => `${[s.id, s.title?.replace(/[.?!]+$/, '')].filter(Boolean).join(': ')}, Lãnh đạo Sở. ${s.today ? 'Sở vừa duyệt hôm nay' : `Sở duyệt ${dmy(s.approvedOn)}`}.`,
}

/** The words of a path to read aloud, in the order on screen; empty without a path. */
export const pathText = (steps) => (steps ?? []).map((s) => SAID[s.kind](s)).join(' ')

/** The signed pieces that read a path aloud; null when they cannot be made, once `onError` has taken the error. */
export function speechOfPath(steps, signer, onError) {
  try {
    return speechFor(pathText(steps), signer)
  } catch (err) {
    onError(err)
    return null
  }
}
