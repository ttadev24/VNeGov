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
import { readFile } from 'node:fs/promises'
import { findCitations, citeFiles, tools } from './legal.js'

const tool = (name) => tools.find((t) => t.name === name)
const lines = (...texts) => texts.map((text, i) => ({ n: i + 1, text }))
const found = (...texts) => findCitations(lines(...texts)).map((c) => [c.law, c.article, c.line])

test('findCitations reads an article with the law named by title or by number', () => {
  assert.deepEqual(found('Căn cứ Điều 16 Luật Hộ tịch;', 'Theo Điều 3, Nghị định 123/2015/NĐ-CP.'), [['Luật Hộ tịch', '16', 1], ['Nghị định 123/2015/NĐ-CP', '3', 2]])
  assert.deepEqual(found('khoản 1 Điều 2 của Thông tư số: 04/2020/TT-BTP ngày 28/5/2020'), [['Thông tư 04/2020/TT-BTP', '2', 1]])
})

test('findCitations keeps the year the document gives', () => {
  assert.deepEqual(found('Điều 16 Luật Hộ tịch năm 2014'), [['Luật Hộ tịch năm 2014', '16', 1]])
  assert.deepEqual(found('Điều 16 Luật Hộ tịch ngày 20 tháng 11 năm 2014'), [['Luật Hộ tịch năm 2014', '16', 1]])
})

test('findCitations reads several articles of one law', () => {
  assert.deepEqual(found('Điều 3, 4 và 5 Nghị định 123/2015/NĐ-CP').map((c) => c[1]), ['3', '4', '5'])
  assert.deepEqual(found('Điều 16, Điều 35 Luật Hộ tịch').map((c) => c[1]), ['16', '35'])
})

test('findCitations looks on the next line and credits the line of the article', () => {
  assert.deepEqual(found('Căn cứ Điều 16', 'Luật Hộ tịch;'), [['Luật Hộ tịch', '16', 1]])
  assert.deepEqual(found('Căn cứ Điều 16 Luật', 'Hộ tịch;'), [['Luật Hộ tịch', '16', 1]])
})

test('findCitations reads decomposed text', () => {
  assert.deepEqual(found('Điều 16 Luật Hộ tịch'.normalize('NFD')), [['Luật Hộ tịch', '16', 1]])
})

test('findCitations does not guess', () => {
  assert.deepEqual(found('Đủ điều kiện theo Luật Hộ tịch', 'điều kiện 2 Luật Hộ tịch'), [])
  assert.deepEqual(found('Điều 5 Quyết định này và các Luật Hộ tịch'), [])
  assert.deepEqual(found('Điều 5. Hiệu lực thi hành', 'Điều 6 Luật này'), [])
  assert.deepEqual(found('Điều 7 | Luật Hộ tịch'), [])
})

test('findCitations does not take the instrument a document replaces for the document itself', () => {
  assert.deepEqual(found('Điều 6 Thông tư này thay thế văn bản số 15/2015/TT-BTP'), [])
  assert.deepEqual(found('Điều 7 Thông tư liên tịch này thay thế Thông tư số 15/2015/TT-BTP'), [])
  assert.deepEqual(found('Điều 8 Nghị định này bãi bỏ Nghị định số 158/2005/NĐ-CP'), [])
})

const LAWS = [
  { slug: 'luat-ho-tich-2014', number: '60/2014/QH13', title: 'Luật Hộ tịch', effective_from: '2016-01-01', effective_to: '2027-02-28' },
  { slug: 'luat-ho-tich-2026', number: '03/2026/QH16', title: 'Luật Hộ tịch', effective_from: '2027-03-01', effective_to: null },
  { slug: 'nd-123-2015', number: '123/2015/NĐ-CP', title: 'Nghị định quy định chi tiết Luật Hộ tịch', effective_from: '2016-01-01', effective_to: null },
]
const ARTICLES = [
  { id: 'luat-ho-tich-2014/dieu-16', title: 'Thủ tục đăng ký khai sinh' },
  { id: 'luat-ho-tich-2026/dieu-16', title: 'Đăng ký khai sinh' },
  { id: 'nd-123-2015/dieu-3', title: 'Cách thức nộp' },
]

function fakeCtx({ files = {}, now = '2026-11-25T00:00:00Z' } = {}) {
  const calls = []
  const progress = []
  const kept = []
  const gw = async (_token, path, opts = {}) => {
    // The one thing the tool writes: the lines of a file it cites from, so the sentence can be shown later.
    if (path === '/data/workflow_sources') { kept.push(opts.body); return null }
    assert.equal(opts.method, undefined, 'công cụ chỉ đọc')
    calls.push(path)
    if (path.startsWith('/data/laws?')) return LAWS
    const wanted = decodeURIComponent(/id=in\.([^&]+)/.exec(path)[1]).slice(1, -1).split(',')
    return ARTICLES.filter((a) => wanted.includes(a.id))
  }
  const get = (id, username) => (username === 'cv1' ? files[id] ?? null : null)
  return { calls, progress, kept, ctx: { gw, bffToken: async () => 'svc', user: { username: 'cv1' }, files: { get }, now: () => new Date(now), progress: (t) => progress.push(t) } }
}
const FILE = { name: 'quyet-dinh.pdf', label: 'Quyết định công bố', body: Buffer.from('x'), docKind: 'pdf' }
const reader = (...texts) => async () => ({ sha256: 'a'.repeat(64), lines: lines(...texts) })

test('trich_can_cu returns only the articles the catalogue has, with file and line references', async () => {
  const { ctx, progress } = fakeCtx({ files: { f1: FILE } })
  const r = await citeFiles({ fileIds: ['f1'] }, ctx, reader(
    'Căn cứ Điều 16 Luật Hộ tịch;', 'Điều 99 Luật Hộ tịch', 'Điều 3, Nghị định 123/2015/NĐ-CP', 'Điều 4 Luật Cư trú', 'Điều 16 Luật Hộ tịch',
  ))
  assert.deepEqual(r.data, { articles: ['luat-ho-tich-2014/dieu-16', 'nd-123-2015/dieu-3'] })
  assert.deepEqual(r.sources, [1, 3, 5].map((line) => ({ sha256: 'a'.repeat(64), line })))
  assert.equal(r.summary, 'Tìm thấy 2 Điều làm căn cứ trong tài liệu.')
  assert.deepEqual(progress, ['Đang đọc tệp «quyet-dinh.pdf»'])
})

test('a law named without a year is the one in force; a year or a number picks its own', async () => {
  const cite = async (text, now) => (await citeFiles({ fileIds: ['f1'] }, fakeCtx({ files: { f1: FILE }, now }).ctx, reader(text))).data.articles
  assert.deepEqual(await cite('Điều 16 Luật Hộ tịch', '2027-04-01T00:00:00Z'), ['luat-ho-tich-2026/dieu-16'])
  assert.deepEqual(await cite('Điều 16 Luật Hộ tịch năm 2014', '2027-04-01T00:00:00Z'), ['luat-ho-tich-2014/dieu-16'])
  assert.deepEqual(await cite('Điều 16 Luật Hộ tịch số 03/2026/QH16'), ['luat-ho-tich-2026/dieu-16'])
  assert.deepEqual(await cite('Điều 16 Luật Hộ tịch năm 2000'), [])
})

test('trich_can_cu keeps the lines of each file it cites from, and of no other', async () => {
  const files = { f1: FILE, f2: { ...FILE, name: 'khong-can-cu.pdf' }, f3: { ...FILE, name: 'ngoai-kho.pdf' } }
  const { ctx, kept } = fakeCtx({ files })
  const read = ['Điều 16 Luật Hộ tịch', 'không có căn cứ', 'Điều 99 Luật Hộ tịch']
  let n = 0
  await citeFiles({ fileIds: ['f1', 'f2', 'f3'] }, ctx, async () => ({ sha256: String(n).repeat(64), lines: lines(read[n++]) }))
  assert.deepEqual(kept, [{ sha256: '0'.repeat(64), name: 'quyet-dinh.pdf', lines: lines(read[0]), created_by: 'cv1' }])
})

test('trich_can_cu reads the file with the extractor of the upload route', async () => {
  const body = await readFile(new URL('../../../test-fixtures/qt-cap-ban-sao.docx', import.meta.url))
  const { ctx, calls } = fakeCtx({ files: { f1: { ...FILE, body, docKind: 'docx' } } })
  const r = await tool('trich_can_cu').run({ fileIds: ['f1'] }, ctx)
  assert.deepEqual(r, { summary: 'Chưa tìm thấy căn cứ trong tài liệu.', data: { articles: [] }, sources: [] })
  assert.deepEqual(calls, [])
})

test('trich_can_cu asks for the file again when it is gone or belongs to someone else', async () => {
  const gone = (e) => e.code === 'file-expired' && e.message === 'Tệp đã hết hạn giữ, hãy thả lại tệp'
  await assert.rejects(tool('trich_can_cu').run({ fileIds: ['f9'] }, fakeCtx().ctx), gone)
  const { ctx } = fakeCtx({ files: { f1: FILE } })
  await assert.rejects(citeFiles({ fileIds: ['f1'] }, { ...ctx, user: { username: 'cv2' } }, reader()), gone)
})

test('trich_can_cu stops when the run is cancelled', async () => {
  const { ctx } = fakeCtx({ files: { f1: FILE } })
  await assert.rejects(citeFiles({ fileIds: ['f1'] }, { ...ctx, signal: AbortSignal.abort() }, reader()), { name: 'AbortError' })
})

test('tra_dieu_luat returns the titles of the ids it finds and drops the others', async () => {
  const { ctx, calls } = fakeCtx()
  const r = await tool('tra_dieu_luat').run({ ids: ['nd-123-2015/dieu-3', 'khong-co/dieu-1', 'x),id=neq.(', 'luat-ho-tich-2014/dieu-16', 'nd-123-2015/dieu-3'] }, ctx)
  assert.deepEqual(r.data, { articles: [ARTICLES[2], ARTICLES[0]] })
  assert.deepEqual(r.sources, [{ article: 'nd-123-2015/dieu-3' }, { article: 'luat-ho-tich-2014/dieu-16' }])
  assert.equal(r.summary, 'Có 2 Điều trong kho điều luật.')
  assert.ok(!decodeURIComponent(calls[0]).includes('neq'))
})

test('tra_dieu_luat asks nothing for an empty list', async () => {
  const { ctx, calls } = fakeCtx()
  const r = await tool('tra_dieu_luat').run({ ids: [] }, ctx)
  assert.deepEqual(r, { summary: 'Không có Điều nào trong kho điều luật.', data: { articles: [] }, sources: [] })
  assert.deepEqual(calls, [])
})
