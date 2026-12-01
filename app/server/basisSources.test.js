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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { entriesOf, rulesApprovedAt, withPaths } from './basisSources.js'
import { evaluateRow } from './checklists.js'

const read = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'))
const jsonld = read('services/1.004873.jsonld')
const rules = read('rules/1.004873.json')
const uuid = (n) => `3f2c1b8e-0000-4000-8000-00000000000${n}`
const NOW = new Date('2026-12-09T05:00:00Z')
const divorced = { 'tinh-trang-truoc': 'ly-hon', 'cap-lai': 'khong', 'uy-quyen': 'tu-nop' }
const PAPER = 'thong-tin-ly-hon'

// The shipped rules with the divorce option learned from the answer to a question.
const learned = (from = uuid(1)) => {
  const set = structuredClone(rules)
  set.facts[0].options.find((o) => o.value === 'ly-hon').from = from
  return set
}
// Rows hold more than the reads ask for, so a test can see that nothing else is copied.
const question = (n, over = {}) => ({ id: uuid(n), code: `HD-000${n}-AAAA`, merged_into: null, knowledge_id: null, question: 'LOI NGUOI KHAC', drafted_by: 'chuyen.vien', ...over })
const entry = (id, over = {}) => ({ id, title: `Mục ${id}`, approved_at: '2026-12-09T01:00:00Z', replaced_by: null, approved_by: 'lanh.dao', answer: 'LOI NGUOI KHAC', ...over })

function platform({ questions = [], items = [], approvals = [], broken } = {}) {
  const calls = []
  const tables = { questions, knowledge_items: items, approval_events: approvals }
  const gw = async (_svc, path) => {
    calls.push(path)
    const [route, query] = path.split('?')
    const table = route.slice('/data/'.length)
    if (table === broken || !tables[table]) throw new Error(`read refused: ${path}`)
    const filters = [...new URLSearchParams(query)].filter(([column]) => !['select', 'order', 'limit'].includes(column))
    return tables[table].filter((row) => filters.every(([column, filter]) => {
      if (filter.startsWith('eq.')) return String(row[column]) === filter.slice(3)
      return filter.slice('in.('.length, -1).split(',').includes(String(row[column]))
    }))
  }
  return { gw, calls }
}
const readsOf = (calls, table) => calls.filter((path) => path.startsWith(`/data/${table}?`))
const entriesFor = async (tables, origins) => {
  const db = platform(tables)
  return { found: await entriesOf({ gw: db.gw, svc: 't', origins }), calls: db.calls }
}

test('a merged question gives the entry of the one it joined', async () => {
  const tables = { questions: [question(1, { merged_into: uuid(2) }), question(2, { knowledge_id: 'KT-0002' })], items: [entry('KT-0002')] }
  const { found } = await entriesFor(tables, [uuid(1)])
  assert.deepEqual([...found], [[uuid(1), { id: 'KT-0002', title: 'Mục KT-0002', approvedAt: '2026-12-09T01:00:00Z' }]])
  // Followed once: a question that joined one which itself joined another proves nothing.
  const twice = { questions: [question(1, { merged_into: uuid(2) }), question(2, { merged_into: uuid(3) }), question(3, { knowledge_id: 'KT-0002' })], items: [entry('KT-0002')] }
  assert.equal((await entriesFor(twice, [uuid(1)])).found.size, 0)
})

test('an option stored with the question code still finds its entry', async () => {
  const tables = { questions: [question(1, { knowledge_id: 'KT-0001' }), question(2, { knowledge_id: 'KT-0002' })], items: [entry('KT-0001'), entry('KT-0002')] }
  const { found, calls } = await entriesFor(tables, ['HD-0001-AAAA', uuid(2), uuid(2)])
  assert.deepEqual(Object.fromEntries([...found].map(([from, e]) => [from, e.id])), { 'HD-0001-AAAA': 'KT-0001', [uuid(2)]: 'KT-0002' })
  // A code never goes into the id column, which would refuse the whole read.
  assert.deepEqual(readsOf(calls, 'questions').map((path) => decodeURIComponent(path).split('&')[0]).sort(), ['/data/questions?code=in.(HD-0001-AAAA)', `/data/questions?id=in.(${uuid(2)})`])
  assert.equal(readsOf(calls, 'knowledge_items').length, 1)
})

test('a question with no entry, or no question at all, gives nothing', async () => {
  const { found, calls } = await entriesFor({ questions: [question(1)] }, [uuid(1), uuid(2)])
  assert.equal(found.size, 0)
  assert.equal(readsOf(calls, 'knowledge_items').length, 0)
})

// KT-0001 replaced by KT-0002, and so on, `times` times.
const chain = (times) => Array.from({ length: times + 1 }, (_, i) => entry(`KT-000${i + 1}`, { replaced_by: i < times ? `KT-000${i + 2}` : null }))

test('a replaced entry gives the entry in force', async () => {
  const questions = [question(1, { knowledge_id: 'KT-0001' })]
  for (const times of [1, 3]) {
    const { found, calls } = await entriesFor({ questions, items: chain(times) }, [uuid(1)])
    assert.equal(found.get(uuid(1)).id, `KT-000${times + 1}`, `${times} replacements`)
    assert.equal(readsOf(calls, 'knowledge_items').length, times + 1)
  }
  const long = await entriesFor({ questions, items: chain(4) }, [uuid(1)])
  assert.equal(long.found.size, 0, 'a replaced entry is never shown as the one in force')
  assert.equal(readsOf(long.calls, 'knowledge_items').length, 4)
  const missing = await entriesFor({ questions, items: [entry('KT-0001', { replaced_by: 'KT-0009' })] }, [uuid(1)])
  assert.equal(missing.found.size, 0)
})

test('a replacement loop stops', async () => {
  const items = [entry('KT-0001', { replaced_by: 'KT-0002' }), entry('KT-0002', { replaced_by: 'KT-0001' })]
  const { found, calls } = await entriesFor({ questions: [question(1, { knowledge_id: 'KT-0001' })], items }, [uuid(1)])
  assert.equal(found.size, 0)
  assert.equal(readsOf(calls, 'knowledge_items').length, 2)
})

test('no origin asks the platform nothing', async () => {
  for (const origins of [[], undefined]) {
    const { found, calls } = await entriesFor({}, origins)
    assert.equal(found.size, 0)
    assert.deepEqual(calls, [])
  }
})

test('a malformed origin is never put in a path', async () => {
  const bad = ['x),id=not.is.null', 'HD-1&select=*', 'HD-1,HD-2', 'KT-0001', `${uuid(1)} `, `${uuid(1)})`, '', 42, null, { toString: () => uuid(1) }]
  const none = await entriesFor({}, bad)
  assert.equal(none.found.size, 0)
  assert.deepEqual(none.calls, [])
  const mixed = await entriesFor({ questions: [question(1)] }, [...bad, uuid(1)])
  assert.deepEqual(mixed.calls.map((path) => decodeURIComponent(path)), [`/data/questions?id=in.(${uuid(1)})&select=id,code,merged_into,knowledge_id`])
  // What the platform holds is checked the same way before it is asked for in turn.
  const stored = await entriesFor({ questions: [question(1, { merged_into: 'x)&or=(', knowledge_id: 'KT-1) or' })], items: [] }, [uuid(1)])
  assert.equal(stored.calls.length, 1)
  const replaced = await entriesFor({ questions: [question(1, { knowledge_id: 'KT-0001' })], items: [entry('KT-0001', { replaced_by: 'KT-0002)&x=(' })] }, [uuid(1)])
  assert.equal(replaced.found.size, 0)
  assert.equal(readsOf(replaced.calls, 'knowledge_items').length, 1)
})

test('the day the rules were approved is the latest approval of the procedure in the ledger', async () => {
  const approvals = [{ kind: 'quy-tac', ref: '1.004873', at: '2026-12-08T18:00:00Z' }, { kind: 'quy-tac', ref: '1.004873', at: '2026-12-01T00:00:00Z' }]
  const db = platform({ approvals })
  assert.equal(await rulesApprovedAt({ gw: db.gw, svc: 't', code: '1.004873' }), '2026-12-08T18:00:00Z')
  assert.deepEqual(db.calls, ['/data/approval_events?kind=eq.quy-tac&ref=eq.1.004873&select=at&order=seq.desc&limit=1'])
  assert.equal(await rulesApprovedAt({ gw: db.gw, svc: 't', code: '1.001193' }), null)
  const quiet = platform()
  for (const code of ['1&x=1', '', undefined]) assert.equal(await rulesApprovedAt({ gw: quiet.gw, svc: 't', code }), null)
  assert.deepEqual(quiet.calls, [])
})

// The sheet and pre-check of a file, as the routes work them out.
async function filed({ ruleSet = learned(), facts = divorced, ticked = [], others = {} } = {}) {
  const loaded = { service: jsonld, ruleSet }
  const row = { service_code: '1.004873', facts, ticked, others }
  return { loaded, ...(await evaluateRow({ row, loaded })) }
}
const taught = () => platform({
  questions: [question(1, { knowledge_id: 'KT-0007' })],
  items: [entry('KT-0007')],
  approvals: [{ kind: 'quy-tac', ref: '1.004873', at: '2026-12-08T18:00:00Z' }],
})
const explain = (db, sheet, extra = {}) => withPaths({ gw: db.gw, svc: 't', ...sheet, now: NOW, ...extra })

test('a paper a rule asks for carries its path, missing or already there', async () => {
  for (const ticked of [[], [PAPER]]) {
    const sheet = await filed({ ticked })
    const explained = await explain(taught(), sheet)
    assert.deepEqual(explained.paths.map((p) => p.key), [PAPER])
    const { steps } = explained.paths[0]
    assert.deepEqual(steps.map((s) => s.kind), ['answer', 'service', 'rule', 'article', 'knowledge'])
    assert.equal(steps[2].approvedOn, '2026-12-09')
    assert.deepEqual(steps[4], { kind: 'knowledge', id: 'KT-0007', title: 'Mục KT-0007', approvedOn: '2026-12-09', today: true })
    const { paths, ...rest } = explained
    assert.deepEqual(rest, sheet.precheck, 'nothing else of the pre-check changes')
  }
})

test('seeded rules read the ledger only, and a sheet where no rule asks for a paper reads nothing', async () => {
  const seeded = taught()
  const explained = await explain(seeded, await filed({ ruleSet: rules }))
  assert.deepEqual(explained.paths[0].steps.map((s) => s.kind), ['answer', 'service', 'rule', 'article'])
  assert.deepEqual(seeded.calls.map((path) => path.split('?')[0]), ['/data/approval_events'])
  const quiet = taught()
  for (const sheet of [await filed({ facts: {} }), await filed({ facts: {}, others: { 'tinh-trang-truoc': 'Ly hôn ở nơi khác' } })]) {
    assert.deepEqual((await explain(quiet, sheet)).paths, [])
  }
  assert.deepEqual(quiet.calls, [])
})

test('a paper a later rule takes off the list has no path', async () => {
  const ruleSet = learned()
  ruleSet.rules.push({ id: 'bo', when: { any: [{ fact: 'cap-lai', in: ['khong'] }] }, then: [{ op: 'remove-doc', key: PAPER }], basis: ruleSet.rules[0].basis })
  const sheet = await filed({ ruleSet })
  assert.ok(!sheet.checklist.items.some((i) => i.key === PAPER))
  const db = taught()
  assert.deepEqual((await explain(db, sheet)).paths, [])
  assert.deepEqual(db.calls, [])
})

test('a read that fails is logged and gives the pre-check back as it was', async () => {
  const sheet = await filed()
  for (const broken of ['questions', 'knowledge_items', 'approval_events']) {
    const logged = []
    const db = platform({ questions: [question(1, { knowledge_id: 'KT-0007' })], items: [entry('KT-0007')], broken })
    assert.equal(await explain(db, sheet, { log: { error: (...args) => logged.push(args) } }), sheet.precheck, broken)
    assert.equal(logged.length, 1, broken)
    assert.equal(await explain(db, sheet), sheet.precheck, 'with no log the check still goes out')
  }
})

test('no pre-check, no paths', async () => {
  const db = taught()
  assert.equal(await withPaths({ gw: db.gw, svc: 't', loaded: { service: jsonld }, checklist: { items: [] }, precheck: null, now: NOW }), null)
  assert.deepEqual(db.calls, [])
})
