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
import { isDeepStrictEqual } from 'node:util'
import { citedOf, ENTRY_ID, itemPath, originOf, ruleOfItem, shownEntries } from './basisPath.js'
import { todayVN } from './lawTime.js'
import { precheckLines } from './precheck.js'
import { firedRules } from './rules.js'

const enc = encodeURIComponent
// What may go into a filter. None of the shapes allows a comma, a bracket or "&".
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const QUESTION_CODE = /^HD-[\w-]{1,20}$/
const SERVICE_CODE = /^[\w.-]{1,40}$/
const MAX_REPLACEMENTS = 3
// How far back the entries an entry replaced are followed to check its title.
const MAX_EARLIER = 10

const is = (shape) => (value) => typeof value === 'string' && shape.test(value)
const isUuid = is(UUID)
const isEntryId = is(ENTRY_ID)

// The rows whose column holds one of the values, which have all passed their shape, narrowed by `where`; nothing is asked
// for no value.
async function rowsOf({ gw, svc, table, column, values, where = '', select }) {
  if (!values.length) return []
  return gw(svc, `/data/${table}?${column}=in.${enc(`(${[...new Set(values)].join(',')})`)}${where}&select=${select}`)
}

// The entry number each origin leads to: that of the question it names, or of the one it was merged into (followed once).
async function entryIdsOf({ gw, svc, origins }) {
  const ids = origins.filter(isUuid)
  const codes = origins.filter(is(QUESTION_CODE))
  // A refused read quotes in its detail what it asked for, and a code or an id of a question must not reach the logs: a code
  // opens that person's question. Only the status goes on.
  const questions = (column, values) => rowsOf({ gw, svc, table: 'questions', column, values, select: 'id,code,merged_into,knowledge_id' })
    .catch((err) => { throw new Error(`question lookup by ${column} refused (${err?.status ?? 'no status'})`) })
  // An option saved before options named their question by id holds its code, which the id column would refuse.
  const [byId, byCode] = await Promise.all([questions('id', ids), questions('code', codes)])
  const asked = new Map([...byId.map((q) => [q.id, q]), ...byCode.map((q) => [q.code, q])])
  const mains = await questions('id', [...asked.values()].map((q) => q.merged_into).filter(isUuid))
  const mainOf = new Map(mains.map((q) => [q.id, q]))
  return new Map([...ids, ...codes].flatMap((from) => {
    const question = asked.get(from)
    const entryId = mainOf.get(question?.merged_into)?.knowledge_id ?? question?.knowledge_id
    return isEntryId(entryId) ? [[from, entryId]] : []
  }))
}

// The entries with these numbers and the ones that replaced them, one read for each replacement followed.
async function entriesWithReplacements({ gw, svc, ids }) {
  const rows = new Map()
  let wanted = ids
  for (let hop = 0; wanted.length && hop <= MAX_REPLACEMENTS; hop++) {
    const found = await rowsOf({ gw, svc, table: 'knowledge_items', column: 'id', values: wanted, select: 'id,title,approved_at,replaced_by' })
    for (const row of found) rows.set(row.id, row)
    wanted = found.map((row) => row.replaced_by).filter((id) => isEntryId(id) && !rows.has(id))
  }
  return rows
}

// The entry in force after at most three replacements; null for a loop, a missing row or a longer chain.
function inForce(rows, id) {
  let row = rows.get(id)
  for (let hop = 0; row?.replaced_by && hop < MAX_REPLACEMENTS; hop++) row = rows.get(row.replaced_by)
  return row && !row.replaced_by ? row : null
}

// An entry's number and those of every entry it replaced, directly or in turn; null when that line is too long to follow.
async function withEarlier({ gw, svc, id }) {
  const line = new Set([id])
  let newest = [id]
  for (let hop = 0; newest.length; hop++) {
    if (hop > MAX_EARLIER) return null
    const earlier = await rowsOf({ gw, svc, table: 'knowledge_items', column: 'replaced_by', values: newest, select: 'id' })
    newest = earlier.map((row) => row.id).filter((older) => isEntryId(older) && !line.has(older))
    for (const older of newest) line.add(older)
  }
  return [...line]
}

// Words as they are compared: letters and marks apart, so a text cut between the two is still found, and no case,
// punctuation or spacing, which an edit changes without changing what is said.
const plain = (text) => String(text ?? '').normalize('NFD').toLocaleLowerCase('vi').replace(/\p{P}/gu, ' ').replace(/\s+/g, ' ').trim()

// Whether a title says again what the person wrote in this question: its text, a case or a paper they named, whole or in
// part, or with words around it. A pre-check question is "<procedure>: <their words>" and the procedure name is public, so
// of its text only what follows the name is theirs.
function repeats(title, { question, context }) {
  const shown = plain(title)
  const text = String(question ?? '')
  const whole = plain(text)
  // Found before the punctuation goes.
  const colon = context?.precheck ? text.indexOf(': ') : -1
  const theirs = [colon < 0 ? whole : plain(text.slice(colon + 2)), ...precheckLines(context?.precheck).map(plain)].filter(Boolean)
  const says = (part) => theirs.some((words) => words.includes(part) || part.includes(words))
  if (says(shown)) return true
  if (colon < 0) return false
  const name = plain(text.slice(0, colon))
  // A title cut from the question, or one with the name in front of some of their words, runs past the name into them.
  const head = `${name} `
  const at = shown.indexOf(head)
  return (whole.includes(shown) && !name.includes(shown)) || (at >= 0 && says(shown.slice(at + head.length)))
}

/**
 * The entries as a path may show them. A draft's title starts as the question it answers and a revised entry keeps it, so a
 * title is left out when it repeats a citizen's words from any question behind the entry or one it replaced, and also when
 * that cannot be checked. Never throws.
 */
async function withShownTitles({ gw, svc, entries, log }) {
  return Promise.all(entries.map(async ({ title, ...entry }) => {
    try {
      const line = isEntryId(entry.id) ? await withEarlier({ gw, svc, id: entry.id }) : null
      if (!line) return entry
      const behind = await rowsOf({ gw, svc, table: 'questions', column: 'knowledge_id', values: line, select: 'question,context' })
      return behind.some((question) => repeats(title, question)) ? entry : { ...entry, title }
    } catch (err) {
      log?.warn({ err, entry: entry.id }, 'questions behind an entry not read; its title is left out')
      return entry
    }
  }))
}

/**
 * The approved entry in force behind each origin (an option's `from`: a question id, or a question code saved earlier), as
 * Map<from, {id, title?, approvedAt}>, the title only as withShownTitles allows. An origin of another shape is never asked
 * for, and one that leads nowhere is left out.
 */
export async function entriesOf({ gw, svc, origins = [], log }) {
  const entryIds = await entryIdsOf({ gw, svc, origins: [...new Set(origins)] })
  const rows = await entriesWithReplacements({ gw, svc, ids: [...entryIds.values()] })
  const reached = [...entryIds].flatMap(([from, id]) => {
    const row = inForce(rows, id)
    return row ? [[from, row]] : []
  })
  const entries = new Map(reached.map(([, row]) => [row.id, { id: row.id, title: row.title, approvedAt: row.approved_at }]))
  const shown = new Map((await withShownTitles({ gw, svc, entries: [...entries.values()], log })).map((entry) => [entry.id, entry]))
  return new Map(reached.map(([from, row]) => [from, shown.get(row.id)]))
}

/**
 * The entries in force that the path of an answer shows, as Map<id, {id, title?, approvedAt, citations}>, the title only as
 * withShownTitles allows. A cited entry that has been replaced is left out. Rejects when the entries cannot be read.
 */
export async function citedEntries({ gw, svc, result, log }) {
  const ids = [...citedOf(result, 'hoi-dap').keys()].filter(isEntryId)
  const rows = await rowsOf({ gw, svc, table: 'knowledge_items', column: 'id', values: ids, where: '&replaced_by=is.null', select: 'id,title,approved_at,citations' })
  const found = new Map(rows.map((row) => [row.id, { id: row.id, title: row.title, approvedAt: row.approved_at, citations: row.citations }]))
  const shown = await withShownTitles({ gw, svc, entries: shownEntries(result, found), log })
  return new Map(shown.map((entry) => [entry.id, entry]))
}

/**
 * The instant the rules being served were approved, or null. The newest version in force on the day of `now` must be those
 * very rules and name its line in the ledger: seeded rules have none, and rules approved for a later day are not in force.
 */
export async function rulesApprovedAt({ gw, svc, code, ruleSet, now = new Date() }) {
  if (!is(SERVICE_CODE)(code)) return null
  const [version] = await gw(svc, `/data/service_rule_versions?service_code=eq.${enc(code)}&effective_from=lte.${todayVN(now)}&select=body,approved_seq&order=effective_from.desc&limit=1`)
  if (!Number.isSafeInteger(version?.approved_seq) || !isDeepStrictEqual(version.body, ruleSet)) return null
  const [event] = await gw(svc, `/data/approval_events?seq=eq.${version.approved_seq}&select=at`)
  return event?.at ?? null
}

/**
 * The pre-check with `paths: [{key, steps}]`, one for each missing or ready required paper a fired rule asks for.
 * `loaded` is the { service, ruleSet } the sheet was worked out with and `now` is a Date. null stays null. Never throws:
 * when a path cannot be built the failure is logged and the pre-check goes out as it came.
 */
export async function withPaths({ gw, svc, loaded, checklist, precheck, now = new Date(), log }) {
  if (!precheck) return null
  try {
    const { service, ruleSet } = loaded
    // The answers the sheet was worked out with, an other case included.
    const facts = Object.fromEntries(precheck.questions.filter((q) => q.answer !== null).map((q) => [q.id, q.answer]))
    const fired = firedRules(ruleSet, facts)
    // Only papers on this sheet: a rule that asked for a paper says nothing of a later rule that took it off.
    const keys = [
      ...precheck.result.missing.filter((m) => m.kind === 'paper').map((m) => m.key),
      ...checklist.items.filter((i) => i.required === 'yes' && i.status === 'have').map((i) => i.key),
    ]
    const asked = keys.map((key) => ({ key, rule: ruleOfItem(fired, key) })).filter((paper) => paper.rule)
    if (!asked.length) return { ...precheck, paths: [] }
    const [knowledge, rulesAt] = await Promise.all([
      entriesOf({ gw, svc, origins: asked.map(({ rule }) => originOf(rule, facts, ruleSet)).filter(Boolean), log }),
      rulesApprovedAt({ gw, svc, code: service.identifier, ruleSet, now }),
    ])
    const paths = asked.map(({ key, rule }) => ({ key, steps: itemPath({ rule, service, ruleSet, facts, knowledge, approvals: { rulesAt }, now }) }))
    return { ...precheck, paths }
  } catch (err) {
    log?.error({ err, code: loaded?.service?.identifier }, 'basis paths not built; the pre-check goes out without them')
    return precheck
  }
}
