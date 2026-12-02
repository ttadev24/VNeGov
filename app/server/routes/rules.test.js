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
import { buildApp } from '../index.js'
import { HttpError } from '../forms.js'
import { isFact } from './rules.js'

const CODE = '1.004873'
const ARTICLE = {
  id: 'nd-123-2015/dieu-22',
  text: 'Điều 22. Người yêu cầu đã có vợ hoặc chồng nhưng đã ly hôn hoặc người kia đã chết thì phải xuất trình giấy tờ chứng minh việc ly hôn hoặc việc chết. Cơ quan đăng ký hộ tịch kiểm tra trước khi cấp.',
}
const QUOTE = 'đã ly hôn hoặc người kia đã chết thì phải xuất trình giấy tờ chứng minh'
const SERVICE = {
  identifier: CODE, name: 'Cấp Giấy xác nhận tình trạng hôn nhân', legislation: [ARTICLE.id],
  documentsRequired: [{ key: 'to-khai', name: 'Tờ khai', docType: 'to-khai', required: true }, { key: 'cu-tru', name: 'Giấy tờ cư trú', required: false }],
}
const FACTS = [{ id: 'tinh-trang', question: 'Trước đây bạn đã kết hôn chưa?', options: [{ value: 'chua', label: 'Chưa từng' }, { value: 'ly-hon', label: 'Đã ly hôn' }] }]
const RULE = {
  id: 'ly-hon', when: { any: [{ fact: 'tinh-trang', in: ['ly-hon'] }] },
  then: [{ op: 'add-doc', doc: { key: 'chung-minh-ly-hon', name: 'Giấy chứng minh ly hôn', docType: 'quyet-dinh-ly-hon', required: true } }],
  basis: { article: ARTICLE.id, quote: QUOTE },
}
const STORED = { service: CODE, facts: FACTS, rules: [RULE] }

const staff = (role) => ({ username: 'chuyenvien.an', name: 'An', roles: [role], token: 'user' })

async function start(t, { user = staff('chuyen-vien-so'), chat, published = true, rules = STORED, drafts = [], suggestions = [], questions = [], questionsDown = false } = {}) {
  const calls = []
  const writes = []
  const app = await buildApp({
    logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return user },
    bffToken: async () => 's',
    // Rule suggestions use the local model; the assistant's chat fails the test if it is reached.
    chat: async () => { throw new Error('the assistant chat was used') },
    localChat: chat,
    gw: async (_token, path, opts = {}) => {
      calls.push(path)
      if (path.startsWith('/data/services?code=eq.')) {
        const found = decodeURIComponent(path.split('code=eq.')[1].split('&')[0]) === CODE
        if (path.includes('status=eq.xuat-ban') && !published) return []
        return found ? [{ jsonld: structuredClone(SERVICE), draft: null }] : []
      }
      if (path.startsWith('/data/service_rules')) return rules ? [{ body: structuredClone(rules) }] : []
      if (path.startsWith('/data/law_articles?id=in.')) return path.includes(encodeURIComponent(ARTICLE.id)) ? [structuredClone(ARTICLE)] : []
      if (path.startsWith('/data/law_articles?id=eq.')) return decodeURIComponent(path.split('id=eq.')[1].split('&')[0]) === ARTICLE.id ? [structuredClone(ARTICLE)] : []
      if (path.startsWith('/data/drafts')) return structuredClone(drafts)
      if (path.startsWith('/data/questions?id=in.')) {
        if (questionsDown) throw new Error('questions down')
        const ids = decodeURIComponent(path.split('id=in.')[1].split('&')[0]).slice(1, -1).split(',')
        return questions.filter((q) => ids.includes(q.id))
      }
      if (path.startsWith('/data/rule_suggestions')) {
        if (opts.method) { writes.push({ path, method: opts.method, prefer: opts.prefer, body: opts.body }); return [] }
        const source = /[?&]source=eq\.([^&]*)/.exec(path)?.[1]
        return structuredClone(source === undefined ? suggestions : suggestions.filter((s) => (s.source ?? '') === decodeURIComponent(source)))
      }
      throw new Error(`unexpected ${path}`)
    },
  })
  t.after(() => app.close())
  const call = (method, url, payload) => app.inject({ method, url, headers: { authorization: 'Bearer x' }, ...(payload === undefined ? {} : { payload }) })
  return { call, calls, writes }
}

const tool = (rules) => ({ tool_calls: [{ function: { name: 'de_xuat_quy_tac', arguments: { rules } } }] })

test('GET rules answers the approved rule set and the open draft of the procedure', async (t) => {
  const draft = { id: '11111111-1111-4111-8111-111111111111', kind: 'quy-tac', ref: CODE, body: STORED, effective_from: null, status: 'nhap', drafted_by: 'an', created_at: 'x', updated_at: 'y' }
  const { call } = await start(t, { drafts: [draft] })
  const res = await call('GET', `/api/rules/${CODE}`)
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json().ruleSet, STORED)
  assert.deepEqual([res.json().draft.id, res.json().draft.status], [draft.id, 'nhap'])
  assert.equal((await call('GET', '/api/rules/9.999999')).statusCode, 404)
  assert.equal((await call('GET', '/api/rules/khong-hop-le')).statusCode, 404)
})

test('rule routes are for the department roles only', async (t) => {
  const { call } = await start(t, { user: { username: 'dan', roles: [], token: 'u' } })
  assert.equal((await call('GET', `/api/rules/${CODE}`)).statusCode, 403)
  assert.equal((await call('POST', `/api/rules/${CODE}/try`, { facts: {} })).statusCode, 403)
  assert.equal((await call('GET', '/api/doc-types')).statusCode, 403)
})

test('suggest is for chuyên viên, not for lãnh đạo', async (t) => {
  const { call } = await start(t, { user: staff('lanh-dao-so'), chat: async () => tool([]) })
  assert.equal((await call('POST', `/api/rules/${CODE}/suggest`, { article: ARTICLE.id })).statusCode, 403)
  assert.equal((await call('POST', `/api/rules/${CODE}/try`, { facts: {} })).statusCode, 200)
})

test('try uses the draft rule set when given', async (t) => {
  const { call } = await start(t)
  const answered = { facts: { 'tinh-trang': 'ly-hon' } }
  const approved = (await call('POST', `/api/rules/${CODE}/try`, answered)).json()
  assert.ok(approved.checklist.items.some((i) => i.key === 'chung-minh-ly-hon'))

  const draft = { facts: FACTS, rules: [{ ...RULE, then: [{ op: 'note', text: 'Nộp bản sao có chứng thực' }] }] }
  const tried = (await call('POST', `/api/rules/${CODE}/try`, { ...answered, ruleSet: draft })).json()
  assert.ok(!tried.checklist.items.some((i) => i.key === 'chung-minh-ly-hon'))
  assert.deepEqual(tried.checklist.notes.map((n) => n.text), ['Nộp bản sao có chứng thực'])
})

test('try asks the next question while a fact is unknown, and drops an answer that is not an option', async (t) => {
  const { call } = await start(t)
  const res = (await call('POST', `/api/rules/${CODE}/try`, { facts: { 'tinh-trang': 'khong-co' } })).json()
  assert.equal(res.next.id, 'tinh-trang')
  assert.deepEqual(res.checklist.missingFacts, ['tinh-trang'])
})

test('try with a malformed draft rule set is a 400, not a crash', async (t) => {
  const { call } = await start(t)
  const res = await call('POST', `/api/rules/${CODE}/try`, { facts: {}, ruleSet: { facts: FACTS, rules: [{ id: 'x' }] } })
  assert.equal(res.statusCode, 400)
  assert.equal((await call('POST', `/api/rules/${CODE}/try`, { facts: {}, ruleSet: 'x' })).statusCode, 400)
})

test('check reports what submit would say and which quotes match word for word', async (t) => {
  const { call } = await start(t)
  const bad = { ...RULE, id: 'sai', basis: { article: ARTICLE.id, quote: 'một đoạn không có trong điều luật này đâu' } }
  const res = (await call('POST', `/api/rules/${CODE}/check`, { ruleSet: { facts: FACTS, rules: [RULE, bad] } })).json()
  assert.deepEqual(res.quotes, { 'ly-hon': true, sai: false })
  assert.deepEqual(res.errors, ['Quy tắc sai: Đoạn trích không khớp nguyên văn điều luật'])
})

test('check marks a rule whose article is not in the law data', async (t) => {
  const { call } = await start(t)
  const orphan = { ...RULE, basis: { article: 'khong-co/dieu-1', quote: QUOTE } }
  const res = (await call('POST', `/api/rules/${CODE}/check`, { ruleSet: { facts: FACTS, rules: [orphan] } })).json()
  assert.deepEqual(res.quotes, { 'ly-hon': false })
  assert.match(res.errors[0], /không có trong dữ liệu luật/)
})

test('suggest drops proposals that fail the quote check', async (t) => {
  const good = { when: { any: [{ fact: 'tinh-trang', in: ['ly-hon'] }] }, then: [{ op: 'require-doc', key: 'cu-tru' }], quote: QUOTE }
  const forged = { ...good, quote: 'Luật quy định rằng mọi người đều phải nộp thêm giấy tờ' }
  const unknownFact = { ...good, when: { any: [{ fact: 'khong-co', in: ['x'] }] } }
  const unknownDoc = { ...good, then: [{ op: 'remove-doc', key: 'khong-co' }] }
  const shapeless = { when: 'x', then: [], quote: QUOTE }
  const { call } = await start(t, { chat: async () => tool([good, forged, unknownFact, unknownDoc, shapeless]) })
  const res = await call('POST', `/api/rules/${CODE}/suggest`, { article: ARTICLE.id })
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json().rules, [{ when: good.when, then: good.then, basis: { article: ARTICLE.id, quote: QUOTE } }])
})

test('suggest fails closed: a model that cannot be reached is a 502, a missing article a 404', async (t) => {
  const down = await start(t, { chat: async () => { throw new Error('LLM HTTP 500') } })
  assert.equal((await down.call('POST', `/api/rules/${CODE}/suggest`, { article: ARTICLE.id })).statusCode, 502)
  const garbled = await start(t, { chat: async () => ({ content: 'xin chào' }) })
  assert.equal((await garbled.call('POST', `/api/rules/${CODE}/suggest`, { article: ARTICLE.id })).statusCode, 502)
  const ok = await start(t, { chat: async () => tool([]) })
  assert.equal((await ok.call('POST', `/api/rules/${CODE}/suggest`, { article: 'nd-1/dieu-9' })).statusCode, 404)
  assert.equal((await ok.call('POST', `/api/rules/${CODE}/suggest`, {})).statusCode, 400)
})

test('suggest caps the answer of the model, and an answer with no tool call is a 502 that says it could not be read', async (t) => {
  const asked = []
  // What Ollama gives when the model runs on inside the tool call until the cap: no tool call, finish_reason "length".
  const { call } = await start(t, { chat: async (messages, offered, options) => { asked.push(options); return { content: '' } } })
  const res = await call('POST', `/api/rules/${CODE}/suggest`, { article: ARTICLE.id })
  assert.equal(res.statusCode, 502)
  assert.match(res.json().error ?? res.json().message, /không đọc được/)
  assert.equal(asked[0]?.maxTokens, 1024)
  // A call cut at the cap in the middle of its arguments reads the same.
  const cut = await start(t, { chat: async () => ({ tool_calls: [{ function: { name: 'de_xuat_quy_tac', arguments: '{"rules":[{"quote":"Ủy ban nhân dân cấp xã' } }] }) })
  const res2 = await cut.call('POST', `/api/rules/${CODE}/suggest`, { article: ARTICLE.id })
  assert.equal(res2.statusCode, 502)
  assert.match(res2.json().error ?? res2.json().message, /không đọc được/)
})

const OTHER = { ...RULE, id: 'khac', then: [{ op: 'note', text: 'Nộp bản sao có chứng thực' }] }
const THIRD = { ...RULE, id: 'thu-ba', then: [{ op: 'note', text: 'Mang theo bản chính' }] }
const savedRules = (...rules) => [{ article: ARTICLE.id, rules }]

test('suggest stores the answer per officer and article', async (t) => {
  const good = { when: RULE.when, then: [{ op: 'require-doc', key: 'cu-tru' }], quote: QUOTE }
  const { call, writes } = await start(t, { chat: async () => tool([good]) })
  const res = await call('POST', `/api/rules/${CODE}/suggest`, { article: ARTICLE.id })
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(writes.length, 1)
  assert.equal(writes[0].method, 'POST')
  assert.equal(writes[0].path, '/data/rule_suggestions?on_conflict=service_code,created_by,article,source')
  assert.equal(writes[0].prefer, 'resolution=merge-duplicates,return=minimal')
  assert.deepEqual(writes[0].body, { service_code: CODE, created_by: 'chuyenvien.an', article: ARTICLE.id, rules: res.json().rules, source: '', option: null })
})

test('a suggestion with no rule clears the stored one', async (t) => {
  const { call, writes } = await start(t, { chat: async () => tool([]) })
  const res = await call('POST', `/api/rules/${CODE}/suggest`, { article: ARTICLE.id })
  assert.deepEqual(res.json(), { rules: [] })
  assert.equal(writes.length, 1)
  assert.equal(writes[0].method, 'DELETE')
  assert.equal(writes[0].path, `/data/rule_suggestions?service_code=eq.${CODE}&created_by=eq.chuyenvien.an&article=eq.${encodeURIComponent(ARTICLE.id)}&source=eq.`)
})

test('get lists only the caller\'s suggestions', async (t) => {
  const { call, calls } = await start(t, { suggestions: savedRules(RULE) })
  const res = await call('GET', `/api/rules/${CODE}/suggestions`)
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json(), savedRules(RULE))
  const url = calls.find((p) => p.startsWith('/data/rule_suggestions'))
  assert.ok(url.includes('created_by=eq.chuyenvien.an') && url.includes(`service_code=eq.${CODE}`) && url.includes('order=created_at.asc'), url)
  assert.equal((await call('GET', '/api/rules/KHONG_HOP_LE/suggestions')).statusCode, 404)
})

test('suggestions list their source and option', async (t) => {
  const option = { fact: 'tinh-trang', value: 'ly-hon-nuoc-ngoai', label: 'Đã ly hôn ở nước ngoài', from: '11111111-1111-4111-8111-111111111111' }
  const { call, calls } = await start(t, { suggestions: [{ article: ARTICLE.id, rules: [RULE], source: 'HD-AAAA-BBBB', option }] })
  const res = await call('GET', `/api/rules/${CODE}/suggestions`)
  assert.deepEqual(res.json(), [{ article: ARTICLE.id, rules: [RULE], source: 'HD-AAAA-BBBB', option }])
  assert.ok(calls.find((p) => p.startsWith('/data/rule_suggestions')).includes('select=article,rules,source,option'))
})

test('the PUT of one source leaves the row of another source alone', async (t) => {
  const option = { fact: 'tinh-trang', value: 'ly-hon-nuoc-ngoai', label: 'Đã ly hôn ở nước ngoài', from: 'x' }
  const rows = [{ article: ARTICLE.id, rules: [RULE], source: '', option: null }, { article: ARTICLE.id, rules: [RULE, OTHER], source: 'HD-AAAA-BBBB', option }]
  const { call, writes } = await start(t, { suggestions: rows })
  const url = `/api/rules/${CODE}/suggestions/${encodeURIComponent(ARTICLE.id)}`
  const res = await call('PUT', `${url}?nguon=HD-AAAA-BBBB`, { rules: [OTHER], option: null })
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(writes.length, 1)
  assert.equal(writes[0].method, 'PATCH')
  assert.ok(writes[0].path.endsWith('&source=eq.HD-AAAA-BBBB'), writes[0].path)
  assert.deepEqual(writes[0].body, { rules: [OTHER], option: null })
  assert.equal((await call('PUT', `${url}?nguon=HD-AAAA-BBBB`, { rules: [OTHER], option: { ...option, label: 'Khác' } })).statusCode, 400)
  assert.equal((await call('PUT', `${url}?nguon=khong-hop-le`, { rules: [] })).statusCode, 400)
  const plain = await call('PUT', url, { rules: [] })
  assert.equal(plain.statusCode, 200, plain.body)
  assert.ok(writes[1].path.endsWith('&source=eq.') && writes[1].method === 'DELETE', writes[1].path)
})

test('put keeps the rules left and deletes an empty set', async (t) => {
  const { call, writes } = await start(t, { suggestions: savedRules(RULE, OTHER) })
  const url = `/api/rules/${CODE}/suggestions/${encodeURIComponent(ARTICLE.id)}`
  const kept = await call('PUT', url, { rules: [OTHER] })
  assert.equal(kept.statusCode, 200, kept.body)
  assert.deepEqual(kept.json(), { rules: [OTHER] })
  assert.equal(writes[0].method, 'PATCH')
  assert.deepEqual(writes[0].body, { rules: [OTHER] })
  assert.ok(writes[0].path.includes('created_by=eq.chuyenvien.an') && writes[0].path.includes(`article=eq.${encodeURIComponent(ARTICLE.id)}`), writes[0].path)
  const gone = await call('PUT', url, { rules: [] })
  assert.equal(gone.statusCode, 200, gone.body)
  assert.deepEqual(gone.json(), { rules: [] })
  assert.equal(writes[1].method, 'DELETE')
})

test('put refuses rules that were not suggested', async (t) => {
  const url = `/api/rules/${CODE}/suggestions/${encodeURIComponent(ARTICLE.id)}`
  const one = await start(t, { suggestions: savedRules(RULE) })
  assert.equal((await one.call('PUT', url, { rules: [THIRD] })).statusCode, 400)
  assert.equal((await one.call('PUT', url, { rules: [RULE, RULE] })).statusCode, 400)
  assert.equal((await one.call('PUT', url, { rules: 'x' })).statusCode, 400)
  const two = await start(t, { suggestions: savedRules(RULE, OTHER) })
  assert.equal((await two.call('PUT', url, { rules: [RULE, OTHER, THIRD] })).statusCode, 400)
  assert.equal(one.writes.length + two.writes.length, 0)
})

test('put needs a stored suggestion, a valid article id and the chuyên viên role', async (t) => {
  const none = await start(t)
  assert.equal((await none.call('PUT', `/api/rules/${CODE}/suggestions/${encodeURIComponent(ARTICLE.id)}`, { rules: [] })).statusCode, 404)
  assert.equal((await none.call('PUT', `/api/rules/${CODE}/suggestions/khong-hop-le`, { rules: [] })).statusCode, 404)
  const ld = await start(t, { user: staff('lanh-dao-so'), suggestions: savedRules(RULE) })
  assert.equal((await ld.call('PUT', `/api/rules/${CODE}/suggestions/${encodeURIComponent(ARTICLE.id)}`, { rules: [] })).statusCode, 403)
})

test('the public facts route shows rules in plain words and hides rule ids', async (t) => {
  const { call } = await start(t)
  const res = await call('GET', `/public/services/${CODE}/facts`)
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json(), {
    facts: [{ id: 'tinh-trang', question: 'Trước đây bạn đã kết hôn chưa?', options: [{ value: 'chua', label: 'Chưa từng' }, { value: 'ly-hon', label: 'Đã ly hôn' }] }],
    rules: [{ when: 'Khi: Đã ly hôn (Trước đây bạn đã kết hôn chưa?)', then: ['Thêm giấy tờ: Giấy chứng minh ly hôn'], basis: { article: ARTICLE.id, quote: QUOTE } }],
  })
  assert.ok(!res.body.includes('"ly-hon","when"') && !res.body.includes('"id":"ly-hon"'), 'the rule id stays on the server')
})

test('the public facts route needs a published procedure and tolerates one without rules', async (t) => {
  const none = await start(t, { published: false })
  assert.equal((await none.call('GET', `/public/services/${CODE}/facts`)).statusCode, 404)
  const bare = await start(t, { rules: null })
  assert.deepEqual((await bare.call('GET', `/public/services/${CODE}/facts`)).json(), { facts: [], rules: [] })
})

test('doc-types lists the code and name of each paper type for the picker', async (t) => {
  const { call } = await start(t)
  const types = (await call('GET', '/api/doc-types')).json()
  assert.ok(types.length > 0 && types.every((d) => typeof d.code === 'string' && typeof d.name === 'string' && !('fields' in d)))
})

test('an option that came from an answer keeps its origin off the public facts', async (t) => {
  const from = '3f2c1b8e-0000-4000-8000-000000000001'
  const facts = [{ ...FACTS[0], options: [...FACTS[0].options, { value: 'moi', label: 'Trường hợp mới', from }] }]
  assert.equal(isFact(facts[0]), true)
  const { call } = await start(t, { rules: { ...STORED, facts } })
  const res = await call('GET', `/public/services/${CODE}/facts`)
  assert.ok(res.json().facts[0].options.some((o) => o.value === 'moi'))
  assert.equal(res.body.includes(from), false)
})

// An option that came from an answer names the question by id; one kept before that was fixed names it by its code.
const FROM_ID = '3f2c1b8e-0000-4000-8000-000000000001'
const DRAFT_ID = '3f2c1b8e-0000-4000-8000-000000000002'
const withFrom = (...froms) => [{ ...FACTS[0], options: [...FACTS[0].options, ...froms.map((from, i) => ({ value: `moi-${i}`, label: `Trường hợp mới ${i}`, from }))] }]

test('the staff rules name the code an option came from', async (t) => {
  // Anything that is neither an id nor a code is officer-written text: it is never put in a query and gets no name.
  const stored = { ...STORED, facts: withFrom(FROM_ID, 'khong),id.neq.(x') }
  const draft = { id: '11111111-1111-4111-8111-111111111111', kind: 'quy-tac', ref: CODE, body: { ...STORED, facts: [...withFrom(DRAFT_ID, 'HD-CU00-0001', FROM_ID), { id: 'dang-soan', options: 'x' }, null] }, status: 'nhap' }
  const questions = [{ id: FROM_ID, code: 'HD-AAAA-0001' }, { id: DRAFT_ID, code: 'HD-BBBB-0002' }]
  const { call, calls } = await start(t, { rules: stored, drafts: [draft], questions })
  const res = await call('GET', `/api/rules/${CODE}`)
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json().origins, { [FROM_ID]: 'HD-AAAA-0001', [DRAFT_ID]: 'HD-BBBB-0002', 'HD-CU00-0001': 'HD-CU00-0001' })
  const asked = calls.filter((p) => p.startsWith('/data/questions'))
  assert.deepEqual(asked.map(decodeURIComponent), [`/data/questions?id=in.(${FROM_ID},${DRAFT_ID})&select=id,code`])

  const none = await start(t)
  assert.deepEqual((await none.call('GET', `/api/rules/${CODE}`)).json().origins, {})
  assert.equal(none.calls.some((p) => p.startsWith('/data/questions')), false)
})

test('the staff rules still open when the question codes cannot be read', async (t) => {
  const stored = { ...STORED, facts: withFrom(FROM_ID, 'HD-CU00-0001') }
  const { call, calls } = await start(t, { rules: stored, questionsDown: true })
  const res = await call('GET', `/api/rules/${CODE}`)
  assert.equal(res.statusCode, 200, res.body)
  assert.deepEqual(res.json().ruleSet, stored)
  // Only the values that are codes themselves can still be named.
  assert.deepEqual(res.json().origins, { 'HD-CU00-0001': 'HD-CU00-0001' })
  assert.ok(calls.some((p) => p.startsWith('/data/questions')), 'the codes were asked for')
})

test('neither the code nor the id reaches the public facts', async (t) => {
  const { call } = await start(t, { rules: { ...STORED, facts: withFrom(FROM_ID, 'HD-CU00-0001') }, questions: [{ id: FROM_ID, code: 'HD-AAAA-0001' }] })
  const res = await call('GET', `/public/services/${CODE}/facts`)
  assert.equal(res.statusCode, 200, res.body)
  assert.equal(res.json().facts[0].options.length, FACTS[0].options.length + 2)
  for (const hidden of [FROM_ID, 'HD-AAAA-0001', 'HD-CU00-0001', 'from', 'origins']) assert.equal(res.body.includes(hidden), false, hidden)
})
