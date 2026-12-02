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
import { adoptOptions, linkedIds, recheckChecklists } from './recheck.js'
import { nextQuestion } from './rules.js'
import { DOC_TYPES, FORM_CODES, paperCatalog } from './paperCatalog.js'

const read = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'))
const jsonld = read('services/1.004873.jsonld')
const catalog = paperCatalog(DOC_TYPES, [jsonld], FORM_CODES)
const NOW = new Date('2026-11-27T05:00:00Z')
const DAY = 86_400_000
const QID = '3f2c1b8e-0000-4000-8000-000000000001'
const MERGED_QID = '3f2c1b8e-0000-4000-8000-000000000002'
const FACT = 'tinh-trang-truoc'
const CASE = 'Chúng tôi hoà giải tại toà'

// The shipped rules plus an option an answer added (from: the question's row id) and the rule that option brings.
const withOption = (from = QID) => {
  const rules = structuredClone(read('rules/1.004873.json'))
  rules.facts[0].options.push({ value: 'hoa-giai', label: 'Hoà giải tại toà', from })
  rules.rules.push({ id: 'hoa-giai', when: { any: [{ fact: FACT, in: ['hoa-giai'] }] }, then: [{ op: 'add-doc', doc: { key: 'bien-ban-hoa-giai', name: 'Biên bản hoà giải', docType: null, required: true } }], basis: { article: 'nd-123-2015/dieu-22', quote: 'x' } })
  return rules
}

const file = (over = {}) => ({
  code: 'PCB-AAAA-BB', service_code: '1.004873', ward_code: null, facts: {}, confirmed: [], ticked: [], issues: [], form: {}, others: { [FACT]: CASE }, unknown_papers: [],
  outcome: 'chua-du-can-cu', question_code: 'HD-0001', notify_email: 'dan@example.org', updated_at: new Date(NOW - 2 * DAY).toISOString(), created_at: new Date(NOW - 3 * DAY).toISOString(), ...over,
})

function fakeGw({ rules = withOption(), files = [file()], questions = [{ id: QID, code: 'HD-0001', merged_into: null }], failPatch = [] } = {}) {
  const db = { files, patches: [], calls: [], busy: new Set() }
  const gw = async (_svc, path, { method = 'GET', body } = {}) => {
    db.calls.push({ method, path, body })
    const [route, query = ''] = path.split('?')
    const q = new URLSearchParams(query)
    if (route === '/data/services') return [{ jsonld }]
    if (route === '/data/service_rules') return [{ body: rules }]
    if (route === '/data/areas') return [{ name: 'Phường Test' }]
    if (route === '/data/questions') {
      const code = q.get('code')?.replace('eq.', '')
      const id = q.get('id')?.replace('eq.', '')
      const into = q.get('merged_into')?.replace('eq.', '')
      const entry = q.get('knowledge_id')?.replace('eq.', '')
      if (entry) return questions.filter((x) => x.knowledge_id === entry)
      return questions.filter((x) => (code ? x.code === code : id ? x.id === id : x.merged_into === into))
    }
    if (route === '/data/checklists' && method === 'PATCH') {
      const code = q.get('code').replace('eq.', '')
      if (failPatch.includes(code)) throw new Error('down')
      const file = db.files.find((f) => f.code === code)
      if (db.busy?.has(code)) return []
      const wants = { updated_at: q.get('updated_at'), outcome: q.get('outcome') }
      db.patches.push({ code, body, url: path })
      if (wants.updated_at !== `eq.${file.updated_at}` || wants.outcome !== `eq.${file.outcome}`) return []
      Object.assign(file, body)
      return [structuredClone(file)]
    }
    if (route === '/data/checklists') {
      const cutoff = q.get('updated_at').replace('gte.', '')
      const codes = q.get('question_code')?.replace(/^in\.\(|\)$/g, '').split(',')
      return structuredClone(db.files).filter((f) => f.service_code === q.get('service_code').replace('eq.', '') && f.outcome === q.get('outcome').replace('eq.', '') && (f.updated_at ?? f.created_at) >= cutoff && (!codes || codes.includes(f.question_code)))
    }
    throw new Error(`unexpected ${method} ${path}`)
  }
  return { gw, db }
}
const mailerOf = () => {
  const sent = []
  return { sent, send: async (m) => { sent.push(m) } }
}
const budgetOf = () => ({ taken: [], released: [], take(c) { this.taken.push(c); return true }, release(c) { this.released.push(c) } })
const run = (gw, extra = {}) => recheckChecklists({ gw, svc: 't', serviceCode: '1.004873', catalog, now: () => NOW, ttlDays: 30, mailer: mailerOf(), budget: budgetOf(), env: { PUBLIC_URL: 'https://vnegov.test' }, ...extra })

test('an option made from the file\'s own question replaces its other case', () => {
  const got = adoptOptions({ facts: { 'cap-lai': 'khong' }, others: { [FACT]: CASE } }, withOption(), [QID])
  assert.deepEqual(got, { facts: { 'cap-lai': 'khong', [FACT]: 'hoa-giai' }, others: {} })
})

test('an option from another question leaves the file alone', () => {
  const got = adoptOptions({ facts: {}, others: { [FACT]: CASE } }, withOption(MERGED_QID), [QID])
  assert.deepEqual(got, { facts: {}, others: { [FACT]: CASE } })
})

test('linkedIds gives the ids and codes of the question and of the one it was merged into', async () => {
  const { gw } = fakeGw({ questions: [{ id: QID, code: 'HD-0001', merged_into: MERGED_QID }, { id: MERGED_QID, code: 'HD-0002', merged_into: null }] })
  assert.deepEqual(await linkedIds({ gw, svc: 't', code: 'HD-0001' }), [QID, MERGED_QID, 'HD-0001', 'HD-0002'])
  assert.deepEqual(await linkedIds({ gw, svc: 't', code: 'HD-0002' }), [MERGED_QID, 'HD-0002'])
  assert.deepEqual(await linkedIds({ gw, svc: 't', code: 'HD-9999' }), [])
})

test('a file goes from "Chưa đủ căn cứ" to "Còn thiếu" once the rule set has the new option', async () => {
  const { gw, db } = fakeGw()
  const mailer = mailerOf()
  const done = await run(gw, { mailer })
  assert.deepEqual(done, { checked: 1, changed: 1, mailed: 1 })
  const { body } = db.patches[0]
  assert.equal(body.outcome, 'thieu')
  assert.equal(body.facts[FACT], 'hoa-giai')
  assert.deepEqual(body.others, {})
  assert.equal(body.rechecked_at, NOW.toISOString())
  assert.equal(Object.hasOwn(body, 'updated_at'), false, 'a re-check does not extend the life of the file')
  assert.equal(mailer.sent.length, 1)
  assert.equal(mailer.sent[0].to, 'dan@example.org')
  assert.match(mailer.sent[0].subject, /PCB-AAAA-BB/)
  assert.match(mailer.sent[0].subject, /Còn thiếu/)
  assert.match(mailer.sent[0].text, /https:\/\/vnegov\.test\/phieu\?ma=PCB-AAAA-BB/)
  assert.doesNotMatch(mailer.sent[0].text, /được duyệt/)
})

test('an option stored with the question code before the fix is still adopted', async () => {
  const { gw, db } = fakeGw({ rules: withOption('HD-0001') })
  assert.equal((await run(gw)).changed, 1)
  assert.equal(db.patches[0].body.outcome, 'thieu')
  assert.equal(db.patches[0].body.facts[FACT], 'hoa-giai')

  // Also when the answered question is the one the file's question was merged into.
  const questions = [{ id: MERGED_QID, code: 'HD-0002', merged_into: null }, { id: QID, code: 'HD-0001', merged_into: MERGED_QID }]
  const merged = fakeGw({ rules: withOption('HD-0002'), questions })
  assert.equal((await run(merged.gw, { questionCode: 'HD-0002' })).changed, 1)
  assert.equal(merged.db.patches[0].body.outcome, 'thieu')
})

test('a second run sends no second mail', async () => {
  const { gw } = fakeGw()
  const mailer = mailerOf()
  await run(gw, { mailer })
  assert.deepEqual(await run(gw, { mailer }), { checked: 0, changed: 0, mailed: 0 })
  assert.equal(mailer.sent.length, 1)
})

test('an outcome that did not change is recorded and sends nothing', async () => {
  const { gw, db } = fakeGw({ rules: withOption(MERGED_QID) })
  const mailer = mailerOf()
  const done = await run(gw, { mailer })
  assert.deepEqual(done, { checked: 1, changed: 0, mailed: 0 })
  assert.equal(db.patches[0].body.outcome, 'chua-du-can-cu')
  assert.deepEqual(db.patches[0].body.others, { [FACT]: CASE })
  assert.equal(mailer.sent.length, 0)
})

test('a file linked to a question merged into the answered one is adopted too', async () => {
  const questions = [{ id: MERGED_QID, code: 'HD-0002', merged_into: null }, { id: QID, code: 'HD-0001', merged_into: MERGED_QID }]
  // The answer was written on HD-0002, so the option names its id; the file is linked to HD-0001, merged into it.
  const { gw, db } = fakeGw({ rules: withOption(MERGED_QID), questions })
  const done = await run(gw, { questionCode: 'HD-0002' })
  assert.equal(done.changed, 1)
  assert.equal(db.patches[0].body.outcome, 'thieu')
})

// HD-0001 is the question the entry KT-0042 came from; HD-0002 asked the same and was handed the entry.
const ORIGIN = { id: QID, code: 'HD-0001', merged_into: null, knowledge_id: 'KT-0042' }
const attached = (entry = 'KT-0042') => ({ id: MERGED_QID, code: 'HD-0002', merged_into: null, knowledge_id: entry })

test('linkedIds adds the ids and codes of the questions answered by the same entry', async () => {
  const third = '3f2c1b8e-0000-4000-8000-000000000003'
  const questions = [ORIGIN, attached(), { id: third, code: 'HD-0003', merged_into: null, knowledge_id: 'KT-0043' }]
  const { gw } = fakeGw({ questions })
  assert.deepEqual(await linkedIds({ gw, svc: 't', code: 'HD-0002' }), [MERGED_QID, QID, 'HD-0002', 'HD-0001'])
  assert.deepEqual(await linkedIds({ gw, svc: 't', code: 'HD-0003' }), [third, 'HD-0003'])
})

test('a file of a question attached to the same entry takes the new option', async () => {
  const { gw, db } = fakeGw({ questions: [ORIGIN, attached()], files: [file({ question_code: 'HD-0002' })] })
  assert.equal((await run(gw, { questionCode: 'HD-0002' })).changed, 1)
  assert.equal(db.patches[0].body.outcome, 'thieu')
  assert.equal(db.patches[0].body.facts[FACT], 'hoa-giai')

  // An option saved under the code of the question the entry came from is adopted too.
  const legacy = fakeGw({ rules: withOption('HD-0001'), questions: [ORIGIN, attached()], files: [file({ question_code: 'HD-0002' })] })
  assert.equal((await run(legacy.gw)).changed, 1)
  assert.equal(legacy.db.patches[0].body.outcome, 'thieu')
})

test('a file whose question has another entry is left alone', async () => {
  const { gw, db } = fakeGw({ questions: [ORIGIN, attached('KT-0043')], files: [file({ question_code: 'HD-0002' })] })
  assert.equal((await run(gw)).changed, 0)
  assert.equal(db.patches[0].body.outcome, 'chua-du-can-cu')
  assert.deepEqual(db.patches[0].body.others, { [FACT]: CASE })
})

// HD-0003 was merged into HD-0002 before HD-0002 was handed the entry, so it holds no entry of its own.
const mergedIntoAttached = (entry) => ({ id: '3f2c1b8e-0000-4000-8000-000000000003', code: 'HD-0003', merged_into: MERGED_QID, ...(entry ? { knowledge_id: entry } : {}) })

test('a file of a question merged into one attached to the entry takes the new option', async () => {
  const { gw, db } = fakeGw({ questions: [ORIGIN, attached(), mergedIntoAttached()], files: [file({ question_code: 'HD-0003' })] })
  assert.equal((await run(gw, { questionCode: 'HD-0002' })).changed, 1)
  assert.equal(db.patches[0].body.outcome, 'thieu')
  assert.equal(db.patches[0].body.facts[FACT], 'hoa-giai')
})

test('the entry of a file\'s own question comes before that of the question it was merged into', async () => {
  const { gw, db } = fakeGw({ questions: [ORIGIN, attached(), mergedIntoAttached('KT-0043')], files: [file({ question_code: 'HD-0003' })] })
  assert.equal((await run(gw)).changed, 0)
  assert.deepEqual(db.patches[0].body.others, { [FACT]: CASE })
})

test('a re-check for one answer leaves the files of other questions alone', async () => {
  const { gw, db } = fakeGw({ files: [file({ question_code: 'HD-0007' })] })
  assert.deepEqual(await run(gw, { questionCode: 'HD-0001' }), { checked: 0, changed: 0, mailed: 0 })
  assert.deepEqual(db.patches, [])
})

test('no address, no mail; a mail that fails or a spent budget still records the outcome', async () => {
  const noAddress = fakeGw({ files: [file({ notify_email: null })] })
  const mailer = mailerOf()
  assert.deepEqual(await run(noAddress.gw, { mailer }), { checked: 1, changed: 1, mailed: 0 })
  assert.equal(noAddress.db.patches[0].body.outcome, 'thieu')
  assert.equal(mailer.sent.length, 0)

  const failing = fakeGw()
  const budget = budgetOf()
  const bad = { send: async () => { throw new Error('smtp down') } }
  assert.deepEqual(await run(failing.gw, { mailer: bad, budget }), { checked: 1, changed: 1, mailed: 0 })
  assert.equal(failing.db.patches[0].body.outcome, 'thieu')
  assert.deepEqual(budget.released, ['PCB-AAAA-BB'])

  const spent = fakeGw()
  const none = { take: () => false, release() {} }
  assert.deepEqual(await run(spent.gw, { budget: none }), { checked: 1, changed: 1, mailed: 0 })
  assert.equal(spent.db.patches[0].body.outcome, 'thieu')
})

test('a file past its days is not touched', async () => {
  const { gw, db } = fakeGw({ files: [file({ updated_at: new Date(NOW - 31 * DAY).toISOString() })] })
  assert.deepEqual(await run(gw), { checked: 0, changed: 0, mailed: 0 })
  assert.deepEqual(db.patches, [])
})

test('one broken row does not stop the others', async () => {
  const { gw, db } = fakeGw({ files: [file({ code: 'PCB-BAD1-AA' }), file({ code: 'PCB-GOOD-AA' })], failPatch: ['PCB-BAD1-AA'] })
  const errors = []
  const done = await run(gw, { log: { error: (o) => errors.push(o.code), warn() {} } })
  assert.deepEqual(done, { checked: 1, changed: 1, mailed: 1 })
  assert.deepEqual(errors, ['PCB-BAD1-AA'])
  assert.equal(db.patches[0].code, 'PCB-GOOD-AA')
})

const linkReads = (db) => db.calls.filter((c) => c.path.startsWith('/data/questions?code=eq.HD-0001&select=id,code,merged_into')).length
const twoFiles = () => [file({ code: 'PCB-ONE1-AA' }), file({ code: 'PCB-TWO2-AA' })]

test('files waiting for one question read its links once in a run', async () => {
  const { gw, db } = fakeGw({ files: twoFiles() })
  assert.equal((await run(gw)).changed, 2)
  assert.equal(linkReads(db), 1)
})

test('a failed read of the links is tried again for the next file of the question', async () => {
  const fake = fakeGw({ files: twoFiles() })
  let failed = false
  const gw = async (svc, path, options) => {
    if (!failed && path.startsWith('/data/questions?code=eq.')) {
      failed = true
      throw new Error('down')
    }
    return fake.gw(svc, path, options)
  }
  assert.deepEqual(await run(gw, { log: { error() {}, warn() {} } }), { checked: 1, changed: 1, mailed: 1 })
})

test('a procedure that cannot be read gives an empty result, never an error', async () => {
  const gw = async () => { throw new Error('down') }
  assert.deepEqual(await run(gw), { checked: 0, changed: 0, mailed: 0 })
})

test('no public question carries the question an option came from', () => {
  const next = nextQuestion(withOption(), {})
  assert.ok(next.options.length > 0)
  assert.equal(JSON.stringify(next).includes(QID), false)
  assert.equal(next.options.some((o) => Object.hasOwn(o, 'from')), false)
})

test('the write is conditional on the file read, so two overlapping runs mail once', async () => {
  const { gw, db } = fakeGw()
  const mailer = mailerOf()
  const [first, second] = await Promise.all([run(gw, { mailer }), run(gw, { mailer })])
  assert.equal(mailer.sent.length, 1)
  assert.equal(first.mailed + second.mailed, 1)
  assert.equal(first.changed + second.changed, 1)
  const { url } = db.patches[0]
  assert.match(url, /updated_at=eq\.2026-11-25T05%3A00%3A00\.000Z/)
  assert.match(url, /outcome=eq\.chua-du-can-cu/)
})

test('a write that matches no row (the citizen edited meanwhile) mails nothing and counts nothing', async () => {
  const { gw, db } = fakeGw()
  db.busy.add('PCB-AAAA-BB')
  const mailer = mailerOf()
  assert.deepEqual(await run(gw, { mailer }), { checked: 0, changed: 0, mailed: 0 })
  assert.equal(mailer.sent.length, 0)
  assert.equal(db.files[0].outcome, 'chua-du-can-cu')
})

test('a re-check does not read paths', async () => {
  const { gw, db } = fakeGw()
  assert.equal((await run(gw)).checked, 1)
  assert.deepEqual(db.calls.filter((c) => /^\/data\/(knowledge_items|approval_events|service_rule_versions)/.test(c.path)), [])
})
