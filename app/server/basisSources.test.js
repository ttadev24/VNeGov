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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { citedEntries, entriesOf, rulesApprovedAt, withPaths } from './basisSources.js'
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

function platform({ questions = [], items = [], approvals = [], versions = [], broken } = {}) {
  const calls = []
  const tables = { questions, knowledge_items: items, approval_events: approvals, service_rule_versions: versions }
  const gw = async (_svc, path) => {
    calls.push(path)
    const [route, query] = path.split('?')
    const table = route.slice('/data/'.length)
    if (table === broken || !tables[table]) throw new Error(`read refused: ${path}`)
    const filters = [...new URLSearchParams(query)].filter(([column]) => !['select', 'order', 'limit'].includes(column))
    const found = tables[table].filter((row) => filters.every(([column, filter]) => {
      if (filter.startsWith('eq.')) return String(row[column]) === filter.slice(3)
      if (filter.startsWith('lte.')) return row[column] <= filter.slice(4)
      return filter.slice('in.('.length, -1).split(',').includes(String(row[column]))
    }))
    const params = new URLSearchParams(query)
    const [by] = (params.get('order') ?? '').split('.')
    if (by) found.sort((a, b) => (a[by] < b[by] ? 1 : -1))
    return found.slice(0, Number(params.get('limit') ?? found.length))
  }
  return { gw, calls }
}
const readsOf = (calls, table) => calls.filter((path) => path.startsWith(`/data/${table}?`))
// The reads that look for an entry or a question itself, apart from those that check a title.
const lookups = (calls, table) => readsOf(calls, table).filter((path) => !/\?(knowledge_id|replaced_by)=/.test(path))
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
  assert.deepEqual(lookups(calls, 'questions').map((path) => decodeURIComponent(path).split('&')[0]).sort(), ['/data/questions?code=in.(HD-0001-AAAA)', `/data/questions?id=in.(${uuid(2)})`])
  assert.equal(lookups(calls, 'knowledge_items').length, 1)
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
    assert.equal(lookups(calls, 'knowledge_items').length, times + 1)
  }
  const long = await entriesFor({ questions, items: chain(4) }, [uuid(1)])
  assert.equal(long.found.size, 0, 'a replaced entry is never shown as the one in force')
  assert.equal(lookups(long.calls, 'knowledge_items').length, 4)
  const missing = await entriesFor({ questions, items: [entry('KT-0001', { replaced_by: 'KT-0009' })] }, [uuid(1)])
  assert.equal(missing.found.size, 0)
})

test('a replacement loop stops', async () => {
  const items = [entry('KT-0001', { replaced_by: 'KT-0002' }), entry('KT-0002', { replaced_by: 'KT-0001' })]
  const { found, calls } = await entriesFor({ questions: [question(1, { knowledge_id: 'KT-0001' })], items }, [uuid(1)])
  assert.equal(found.size, 0)
  assert.equal(lookups(calls, 'knowledge_items').length, 2)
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
  assert.equal(lookups(replaced.calls, 'knowledge_items').length, 1)
})

test('only the cited entries a path can show have their titles checked', async () => {
  const rows = [entry('KT-0004'), entry('KT-0003'), entry('KT-0002'), entry('KT-0001', { approved_at: null })]
  const calls = []
  const gw = async (_svc, path) => {
    calls.push(decodeURIComponent(path))
    return path.startsWith('/data/knowledge_items?id=') ? rows : []
  }
  const result = { citations: ['KT-0001', 'KT-0002#p1', 'KT-0002#p2', 'KT-0003', 'KT-0004', 'KT-1) or'].map((id) => ({ id: `hoi-dap:${id}` })) }
  const found = await citedEntries({ gw, svc: 't', result })
  assert.deepEqual([...found.keys()], ['KT-0002', 'KT-0003'])
  assert.equal(calls[0], '/data/knowledge_items?id=in.(KT-0001,KT-0002,KT-0003,KT-0004)&replaced_by=is.null&select=id,title,approved_at,citations')
  assert.deepEqual(calls.filter((path) => path.includes('?knowledge_id=')).map((path) => path.match(/KT-\d+/g)), [['KT-0002'], ['KT-0003']])
})

const version = (effective_from, approved_seq, body = rules) => ({ service_code: '1.004873', effective_from, approved_seq, body })
const events = [{ seq: 2, at: '2026-11-01T00:00:00Z' }, { seq: 3, at: '2026-12-08T18:00:00Z' }]
const approvedAt = async (versions, { ruleSet = rules, now = NOW, code = '1.004873' } = {}) => {
  const db = platform({ versions, approvals: events })
  return { at: await rulesApprovedAt({ gw: db.gw, svc: 't', code, ruleSet, now }), calls: db.calls }
}

test('the day the rules were approved is that of the version in force', async () => {
  // Approved already, in force later: the earlier rules are still the ones served.
  const later = [version('2026-11-01', 2), version('2026-12-20', 3, learned())]
  const { at, calls } = await approvedAt(later)
  assert.equal(at, '2026-11-01T00:00:00Z')
  assert.deepEqual(calls, [
    '/data/service_rule_versions?service_code=eq.1.004873&effective_from=lte.2026-12-09&select=body,approved_seq&order=effective_from.desc&limit=1',
    '/data/approval_events?seq=eq.2&select=at',
  ])
  assert.equal((await approvedAt([version('2026-10-01', 2), version('2026-11-01', 3)])).at, '2026-12-08T18:00:00Z', 'the newest of those in force')
  // The day is the day in Vietnam, which is already the 10th.
  assert.equal((await approvedAt([version('2026-12-10', 3)], { now: new Date('2026-12-09T17:10:00Z') })).at, '2026-12-08T18:00:00Z')
  // The same rules, whatever the order of their keys.
  const reordered = Object.fromEntries(Object.entries(rules).reverse())
  assert.equal((await approvedAt([version('2026-11-01', 2, reordered)])).at, '2026-11-01T00:00:00Z')
})

test('rules that cannot be traced to an approval have no approval day', async () => {
  for (const [why, versions] of [
    ['seeded rules', []],
    ['no line in the ledger', [version('2026-11-01', null)]],
    ['rules other than those served', [version('2026-11-01', 2, learned())]],
    ['a line the ledger does not hold', [version('2026-11-01', 9)]],
    ['only a version to come', [version('2026-12-20', 3)]],
  ]) assert.equal((await approvedAt(versions)).at, null, why)
  assert.equal((await approvedAt([version('2026-11-01', '2&x=1')])).calls.length, 1, 'only a number goes into the ledger filter')
  for (const code of ['1&x=1', '', null]) assert.deepEqual((await approvedAt([], { code })).calls, [])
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
  versions: [version('2026-12-01', 3, learned())],
  approvals: events,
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

test('seeded rules look for a version only, and a sheet where no rule asks for a paper reads nothing', async () => {
  const seeded = platform()
  const explained = await explain(seeded, await filed({ ruleSet: rules }))
  assert.deepEqual(explained.paths[0].steps.map((s) => s.kind), ['answer', 'service', 'rule', 'article'])
  assert.deepEqual(seeded.calls.map((path) => path.split('?')[0]), ['/data/service_rule_versions'])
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
  for (const broken of ['questions', 'knowledge_items', 'service_rule_versions', 'approval_events']) {
    const logged = []
    const db = platform({ questions: [question(1, { knowledge_id: 'KT-0007' })], items: [entry('KT-0007')], versions: [version('2026-12-01', 3, learned())], broken })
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

// The words of a citizen: a pre-check question is the procedure name, then the lines they wrote.
const WORDS = 'Tôi ly hôn ở Hàn Quốc năm 2019; giấy «Bản án của toà Seoul» có dùng được không?'
const asked = question(2, {
  knowledge_id: 'KT-0001',
  question: `Cấp Giấy xác nhận: ${WORDS}`,
  context: { precheck: { others: { 'tinh-trang-truoc': 'Tôi ly hôn ở Hàn Quốc năm 2019' }, papers: ['giấy «Bản án của toà Seoul» có dùng được không?'] } },
})
const GENERAL = 'Ghi chú ly hôn ở nước ngoài trước khi cấp giấy xác nhận'
const titleOf = async (title, extra = {}) => {
  const tables = { questions: [question(1, { knowledge_id: 'KT-0001' }), asked], items: [entry('KT-0001', { title })], ...extra }
  const { found, calls } = await entriesFor(tables, [uuid(1)])
  return { shown: found.get(uuid(1)), calls }
}

test('a title in another person\'s words is left out of the entry', async () => {
  for (const title of [
    asked.question,
    asked.question.slice(0, 40),
    `  ${asked.question.toUpperCase().replaceAll(' ', '  \n')}  `,
    asked.question.normalize('NFD'),
    `Hỏi: ${asked.question} (đã trả lời)`,
    'ly hôn ở hàn quốc',
    'Trường hợp: Tôi ly hôn ở Hàn Quốc năm 2019, đã trả lời',
    'Bản án của toà Seoul',
    'Về giấy «Bản án của toà Seoul» có dùng được không? Xem dưới đây',
  ]) {
    const { shown } = await titleOf(title)
    assert.deepEqual(shown, { id: 'KT-0001', approvedAt: '2026-12-09T01:00:00Z' }, title)
  }
  // A line alone is enough, without the question text around it.
  const lineOnly = question(2, { knowledge_id: 'KT-0001', question: 'x?', context: { precheck: { others: { a: 'sống ở Busan' }, papers: [] } } })
  assert.equal((await titleOf('Người sống ở Busan cần gì', { questions: [question(1, { knowledge_id: 'KT-0001' }), lineOnly] })).shown.title, undefined)
})

test('a title the department wrote itself is kept', async () => {
  const { shown, calls } = await titleOf(GENERAL)
  assert.equal(shown.title, GENERAL)
  assert.ok(calls.includes('/data/questions?knowledge_id=in.(KT-0001)&select=question,context'))
  // Empty lines and a question with no pre-check forbid nothing.
  const bare = question(2, { knowledge_id: 'KT-0001', context: { precheck: { others: { a: '  ' }, papers: [''] } } })
  assert.equal((await titleOf(GENERAL, { questions: [question(1, { knowledge_id: 'KT-0001' }), bare] })).shown.title, GENERAL)
})

test('a revised entry is checked against the questions behind the entries it replaced', async () => {
  const items = [entry('KT-0001', { title: asked.question, replaced_by: 'KT-0002' }), entry('KT-0002', { title: asked.question })]
  // Reached through the old entry, or through a question attached to the new one: the words are the same.
  for (const knowledge_id of ['KT-0001', 'KT-0002']) {
    const { found } = await entriesFor({ questions: [question(1, { knowledge_id }), asked], items }, [uuid(1)])
    assert.deepEqual(found.get(uuid(1)), { id: 'KT-0002', approvedAt: '2026-12-09T01:00:00Z' }, knowledge_id)
  }
  // A line of replacements too long to follow to its start cannot be checked.
  const long = Array.from({ length: 13 }, (_, i) => entry(`KT-00${10 + i}`, { title: GENERAL, replaced_by: i < 12 ? `KT-00${11 + i}` : null }))
  const { found } = await entriesFor({ questions: [question(1, { knowledge_id: 'KT-0022' })], items: long }, [uuid(1)])
  assert.deepEqual(Object.keys(found.get(uuid(1))), ['id', 'approvedAt'])
})

test('a title that cannot be checked is left out', async () => {
  for (const refused of ['knowledge_id=', 'replaced_by=']) {
    const db = platform({ questions: [question(1, { knowledge_id: 'KT-0001' })], items: [entry('KT-0001', { title: GENERAL })] })
    const gw = (svc, path) => (path.includes(`?${refused}`) ? Promise.reject(new Error('read refused')) : db.gw(svc, path))
    const logged = []
    const found = await entriesOf({ gw, svc: 't', origins: [uuid(1)], log: { warn: (...args) => logged.push(args) } })
    assert.deepEqual(found.get(uuid(1)), { id: 'KT-0001', approvedAt: '2026-12-09T01:00:00Z' }, refused)
    assert.equal(logged.length, 1, refused)
  }
})

test('a refused lookup by question code is logged without the codes', async () => {
  const gw = async (_svc, path) => {
    if (path.startsWith('/data/questions?code=')) throw Object.assign(new Error('refused'), { status: 502, detail: `GET ${path} -> 500` })
    return []
  }
  const sheet = await filed({ ruleSet: learned('HD-0001-AAAA') })
  const logged = []
  assert.equal(await withPaths({ gw, svc: 't', ...sheet, now: NOW, log: { error: (...args) => logged.push(args) } }), sheet.precheck)
  const [[{ err, ...fields }, message]] = logged
  assert.doesNotMatch(JSON.stringify([fields, message, { ...err, message: err.message, stack: err.stack, cause: String(err.cause) }]), /HD-/)
  assert.match(err.message, /502/)
})

test('a refused lookup by question id is logged without the ids', async () => {
  const merged = question(1, { merged_into: uuid(2) })
  // The first read, then the one for the question it was merged into.
  for (const reached of [uuid(1), uuid(2)]) {
    const gw = async (_svc, path) => {
      if (!path.startsWith('/data/questions?id=')) return []
      if (path.includes(reached)) throw Object.assign(new Error('refused'), { status: 502, detail: `GET ${path} -> 500` })
      return [merged]
    }
    const sheet = await filed()
    const logged = []
    assert.equal(await withPaths({ gw, svc: 't', ...sheet, now: NOW, log: { error: (...args) => logged.push(args) } }), sheet.precheck)
    const [[{ err, ...fields }, message]] = logged
    assert.doesNotMatch(JSON.stringify([fields, message, { ...err, message: err.message, stack: err.stack, cause: String(err.cause) }]), /[0-9a-f]{8}-[0-9a-f]{4}-/)
    assert.match(err.message, /502/)
  }
})

test('the procedure name a draft starts with is kept as a title', async () => {
  for (const title of ['Cấp Giấy xác nhận', 'CẤP  GIẤY XÁC NHẬN', 'Giấy xác nhận']) assert.equal((await titleOf(title)).shown.title, title)
})

test('a title that repeats the words after the procedure name is left out', async () => {
  // The lines the file kept are not all of them: a paper named in the question alone counts too.
  const only = question(2, { knowledge_id: 'KT-0001', question: asked.question, context: { precheck: { others: {}, papers: [] } } })
  const tables = { questions: [question(1, { knowledge_id: 'KT-0001' }), only] }
  for (const title of [
    WORDS,
    'Bản án của toà Seoul',
    'Cấp Giấy xác nhận: Tôi ly',
    'xác nhận: Tôi ly',
    'Hỏi: Cấp Giấy xác nhận: Tôi ly hôn',
    'Cấp Giấy xác nhận: Bản án của toà Seoul',
  ]) assert.equal((await titleOf(title, tables)).shown.title, undefined, title)
})

test('a typed question is compared whole, with or without a colon', async () => {
  const typed = question(2, { knowledge_id: 'KT-0001', question: 'Hỏi về hộ tịch: tôi ở xa thì nộp đâu?', context: {} })
  const tables = { questions: [question(1, { knowledge_id: 'KT-0001' }), typed] }
  assert.equal((await titleOf('Hỏi về hộ tịch', tables)).shown.title, undefined)
})

// A pre-check question of one line, and what is shown of an entry given each title.
const afterAsking = async (text, titles) => {
  const one = question(2, { knowledge_id: 'KT-0001', question: text, context: { precheck: { others: {}, papers: [] } } })
  const tables = { questions: [question(1, { knowledge_id: 'KT-0001' }), one] }
  for (const title of titles) assert.equal((await titleOf(title, tables)).shown.title, undefined, title)
}

test('a title cut from a decomposed question between a letter and its mark is left out', async () => {
  const head = 'Cấp Giấy xác nhận: '.normalize('NFD')
  const text = `${head}${'x'.repeat(199 - head.length)}${'ô ở Hàn Quốc'.normalize('NFD')}`
  assert.match(text[200], /\p{M}/u)
  await afterAsking(text, [text.slice(0, 200)])
})

test('a title that only changes the punctuation of the words is left out', async () => {
  const words = 'Tôi ly hôn ở Hàn Quốc, nay muốn cưới.'
  const edits = [words.replace(/\.$/, '?'), words.replace(',', '')]
  await afterAsking(`Cấp Giấy xác nhận: ${words}`, [...edits, ...edits.map((edit) => `Cấp Giấy xác nhận - ${edit}`)])
})
