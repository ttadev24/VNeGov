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
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { TRIAL_SAMPLES, samplePapers, runAiStep } from './trialJobs.js'

const rules = JSON.parse(readFileSync(new URL('../data/rules/1.004873.json', import.meta.url), 'utf8'))
const png = { name: 'a.png', type: 'image/png', buf: Buffer.from('x') }
const page = { pages: [{ width: 1, height: 1, lines: [{ text: 'x', box: [0, 0, 1, 1] }] }] }

const spy = (reply) => {
  const f = async (...a) => { f.calls.push(a); return typeof reply === 'function' ? reply(...a) : reply }
  f.calls = []
  return f
}
const paper = (extra = {}) => ({ docType: 'can-cuoc', name: 'Căn cước', fields: [{ id: 'so', label: 'Số', value: '012345678901' }], dropped: 0, ...extra })
const deps = (over = {}) => ({
  readPages: async () => page,
  readWithVision: spy(paper()),
  readPaper: spy(paper()),
  paperProvider: () => 'anthropic',
  now: () => new Date('2026-11-23T00:00:00Z'),
  ...over,
})
const answer = (text, citations) => ({ tool_calls: [{ function: { name: 'answer', arguments: JSON.stringify({ text, citations }) } }] })

test('own files never reach the cloud models', async () => {
  const visionChat = spy(null)
  const chat = spy(answer('Phiếu', []))
  const localChat = spy(answer('Phiếu', []))
  const d = deps()
  const base = { papers: [png], own: true, service: {}, ruleSet: rules, facts: {}, prior: {}, articles: [], chat, localChat, visionChat, deps: d }
  await runAiStep('doc-giay', base)
  await runAiStep('soan', base)
  assert.equal(visionChat.calls.length, 0)
  assert.equal(chat.calls.length, 0)
  assert.equal(d.readWithVision.calls.length, 0)
  assert.equal(d.readPaper.calls.length, 1)
  assert.equal(d.readPaper.calls[0][0].chat, localChat)
  assert.equal(localChat.calls.length, 1)
})

test('sample files use vision when the provider is anthropic', async () => {
  const visionChat = spy(null)
  const d = deps()
  const r = await runAiStep('doc-giay', { papers: [png], own: false, prior: {}, chat: spy(), localChat: spy(), visionChat, deps: d })
  assert.equal(d.readWithVision.calls.length, 1)
  assert.equal(d.readWithVision.calls[0][0].chat, visionChat)
  assert.equal(d.readPaper.calls.length, 0)
  assert.deepEqual(r.data.read, [{ file: 'a.png', docType: 'can-cuoc', name: 'Căn cước', ok: true }])
})

test('sample files fall back to the local reader when vision gives nothing', async () => {
  const d = deps({ readWithVision: spy(null) })
  const r = await runAiStep('doc-giay', { papers: [png], own: false, prior: {}, chat: spy(), localChat: spy(), visionChat: spy(), deps: d })
  assert.equal(d.readPaper.calls.length, 1)
  assert.equal(r.ok, true)
})

test('the check runs the draft rule set on the facts and the papers read', async () => {
  const [a, b] = ['can-cuoc', 'giay-khai-sinh']
  const service = { documentsRequired: [
    { key: 'cc', name: 'Căn cước', docType: a, required: true },
    { key: 'ks', name: 'Giấy khai sinh', docType: b, required: true },
    { key: 'cu', name: 'Xác nhận cư trú', docType: 'xac-nhan-cu-tru', required: false },
  ] }
  const ctx = (read) => ({ service, ruleSet: rules, facts: {}, prior: { read }, deps: deps() })
  const r = await runAiStep('doi-chieu', ctx([{ file: 'a.png', docType: a, name: 'Căn cước', ok: true }]))
  assert.deepEqual(r.data.check, { have: ['Căn cước'], missing: ['Giấy khai sinh'], maybe: ['Xác nhận cư trú'] })
  assert.match(r.text, /thiếu 1 giấy bắt buộc/)
  const full = await runAiStep('doi-chieu', ctx([{ file: 'a', docType: a, ok: true }, { file: 'b', docType: b, ok: true }]))
  assert.match(full.text, /đủ giấy bắt buộc/)
  const none = await runAiStep('doi-chieu', ctx(undefined))
  assert.match(none.text, /thiếu 2 giấy bắt buộc/)
})

test('the draft cites only the given articles', async () => {
  const chat = spy(answer('Cần bổ sung giấy.', ['article:luat/1', 'article:x']))
  const r = await runAiStep('soan', { own: false, prior: { check: { have: [], missing: ['Căn cước'], maybe: [] } }, articles: [{ id: 'luat/1', text: 'Điều 1' }], chat, localChat: spy(), visionChat: spy(), deps: deps() })
  assert.deepEqual(r.data.draft.citations.map((c) => c.id), ['article:luat/1'])
  const prompt = JSON.stringify(chat.calls[0][0])
  assert.match(prompt, /phiếu yêu cầu bổ sung/)
  const done = spy(answer('Đạt.', []))
  await runAiStep('soan', { own: false, prior: { check: { have: ['a'], missing: [], maybe: [] } }, articles: [], chat: done, localChat: spy(), visionChat: spy(), deps: deps() })
  assert.match(JSON.stringify(done.calls[0][0]), /văn bản kết quả/)
})

test('a draft with no articles says so', async () => {
  const r = await runAiStep('soan', { own: false, prior: {}, articles: [], chat: spy(answer('Đạt.', [])), localChat: spy(), visionChat: spy(), deps: deps() })
  assert.match(r.text, /\(không có Điều luật để trích\)/)
  assert.deepEqual(r.data.draft.citations, [])
})

test('a failing job reports instead of throwing', async () => {
  const d = deps({ readPages: async () => { throw new Error('boom') } })
  const r = await runAiStep('doc-giay', { papers: [png], own: false, prior: {}, chat: spy(), localChat: spy(), visionChat: spy(), deps: d })
  assert.equal(r.ok, false)
  assert.equal(r.text, 'Đọc giấy tờ: không chạy được (OCR không trả lời)')
  const s = await runAiStep('soan', { own: true, prior: {}, articles: [], chat: spy(), localChat: async () => { throw new Error('x') }, visionChat: spy(), deps: deps() })
  assert.equal(s.ok, false)
  assert.match(s.text, /^Soạn văn bản: không chạy được \(/)
})

test('results are redacted', async () => {
  const r = await runAiStep('doc-giay', { papers: [png], own: false, prior: {}, chat: spy(), localChat: spy(), visionChat: spy(), deps: deps() })
  assert.match(r.text, /\[đã ẩn\]/)
  assert.doesNotMatch(r.text, /012345678901/)
})

test('the three samples exist on disk', () => {
  assert.deepEqual(TRIAL_SAMPLES.map((s) => s.id), ['ba-giay', 'hai-giay', 'chup-nghieng'])
  for (const s of TRIAL_SAMPLES) for (const f of s.papers) assert.ok(existsSync(new URL(`../data/sample-papers/${f}`, import.meta.url)), f)
})

test('samplePapers reads the files and refuses an unknown set', () => {
  const got = samplePapers('hai-giay')
  assert.deepEqual(got.map((p) => [p.name, p.type]), [['can-cuoc.png', 'image/png'], ['giay-khai-sinh.png', 'image/png']])
  assert.ok(got[0].buf.length > 0)
  assert.throws(() => samplePapers('khong-co'), /không có bộ mẫu khong-co/)
})

test('the draft is redacted and shortened in text and data', async () => {
  const long = `Số 012345678901 cần bổ sung. ${'Câu dài thêm vào đây. '.repeat(100)}`
  const r = await runAiStep('soan', { own: false, prior: { check: { missing: ['a'] } }, articles: [{ id: 'luat/1', text: 'x' }], chat: spy(answer(long, ['article:luat/1'])), localChat: spy(), visionChat: spy(), deps: deps() })
  assert.doesNotMatch(r.data.draft.text, /012345678901/)
  assert.match(r.data.draft.text, /\[đã ẩn\]/)
  assert.ok(r.data.draft.text.length <= 1200)
  assert.match(r.data.draft.text, /\.$/)
  assert.ok(r.text.split('\n').length <= 3)
  assert.ok(r.text.length < 400)
  assert.match(r.text, /^Soạn phiếu yêu cầu bổ sung \(trích luat\/1\)/)
})

test('a generic paper name is redacted in data', async () => {
  const d = deps({ readWithVision: spy(paper({ name: 'Giấy của 012345678901' })) })
  const r = await runAiStep('doc-giay', { papers: [png], own: false, prior: {}, chat: spy(), localChat: spy(), visionChat: spy(), deps: d })
  assert.doesNotMatch(r.data.read[0].name, /012345678901/)
})

test('a busy local model fails the read job; an unrecognised paper does not', async () => {
  const { HttpError } = await import('./forms.js')
  const busy = deps({ paperProvider: () => 'local', readPaper: async () => { throw new HttpError(503, 'Trợ lý AI đang không khả dụng') } })
  const r = await runAiStep('doc-giay', { papers: [png], own: true, prior: {}, chat: spy(), localChat: spy(), visionChat: spy(), deps: busy })
  assert.equal(r.ok, false)
  assert.equal(r.text, 'Đọc giấy tờ: không chạy được (mô hình đang bận)')
  const unknown = deps({ paperProvider: () => 'local', readPaper: async () => { throw new HttpError(422, 'Chưa nhận ra loại giấy tờ này') } })
  const u = await runAiStep('doc-giay', { papers: [png], own: true, prior: {}, chat: spy(), localChat: spy(), visionChat: spy(), deps: unknown })
  assert.equal(u.ok, true)
  assert.deepEqual(u.data.read, [{ file: 'a.png', docType: null, name: null, ok: false }])
})

test('an undefined own is treated as the officer\'s own files', async () => {
  const visionChat = spy(null)
  const chat = spy(answer('x', []))
  const localChat = spy(answer('Phiếu', []))
  const d = deps()
  await runAiStep('doc-giay', { papers: [png], prior: {}, chat, localChat, visionChat, deps: d })
  await runAiStep('soan', { prior: {}, articles: [], chat, localChat, visionChat, deps: d })
  assert.equal(d.readWithVision.calls.length, 0)
  assert.equal(chat.calls.length, 0)
  assert.equal(visionChat.calls.length, 0)
  assert.equal(localChat.calls.length, 1)
})

test('a run with dropped files logs only the paper type, never a field value', async () => {
  const fields = [{ id: 'ho-ten', label: 'Họ và tên', value: 'Nguyễn Văn An' }, { id: 'so', label: 'Số định danh', value: '079200001234' }]
  const d = deps({ paperProvider: () => 'local', readPaper: spy(paper({ name: 'Giấy của Nguyễn Văn An', fields })) })
  for (const own of [true, undefined]) {
    const r = await runAiStep('doc-giay', { papers: [{ ...png, name: 'Tệp 1' }], own, prior: {}, chat: spy(), localChat: spy(), visionChat: spy(), deps: d })
    assert.equal(r.ok, true)
    assert.equal(r.text, 'Đọc giấy tờ: nhận ra 1/1 giấy\nTệp 1: Căn cước/Căn cước công dân')
    assert.deepEqual(r.data.read, [{ file: 'Tệp 1', docType: 'can-cuoc', name: 'Căn cước/Căn cước công dân', ok: true }])
    const all = JSON.stringify(r)
    for (const f of fields) assert.ok(!all.includes(f.value) && !all.includes(f.label), f.id)
    assert.doesNotMatch(all, /đã ẩn/)
  }
})

test('a sample run still shows the first two field values', async () => {
  const fields = [{ id: 'ho-ten', label: 'Họ và tên', value: 'Nguyễn Văn An' }, { id: 'ns', label: 'Ngày sinh', value: '01/02/2000' }]
  const d = deps({ readWithVision: spy(paper({ name: 'Giấy khai sinh', docType: 'giay-khai-sinh', fields })) })
  const r = await runAiStep('doc-giay', { papers: [png], own: false, prior: {}, chat: spy(), localChat: spy(), visionChat: spy(), deps: d })
  assert.equal(r.text, 'Đọc giấy tờ: nhận ra 1/1 giấy\na.png: Giấy khai sinh (Họ và tên Nguyễn Văn An, Ngày sinh 01/02/2000)')
})
