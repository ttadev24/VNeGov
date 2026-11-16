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
import { askPapers, chatToSave, corrected, pagePapers, pickFiles, readAll, replyBody, storedType } from './paperTurn.js'

const MB = 1024 * 1024
const file = (name, type, size = 1000) => ({ name, type, size })

test('pickFiles refuses HEIC and a 12 MB photo with the reader\'s words', () => {
  const ok = file('a.jpg', 'image/jpeg')
  const heic = file('b.heic', 'image/heic')
  const big = file('c.png', 'image/png', 12 * MB)
  const { files, refused } = pickFiles([ok, heic, big], { max: 4 })
  assert.deepEqual(files, [ok])
  assert.deepEqual(refused, [
    { name: 'b.heic', reason: 'Chỉ đọc được ảnh JPEG, PNG, WebP hoặc tệp PDF' },
    { name: 'c.png', reason: 'Tệp quá lớn, hãy chụp lại nhỏ hơn hoặc chọn tệp dưới 10 MB' },
  ])
})

test('pickFiles takes JPEG, PNG, WebP and PDF up to exactly 10 MB', () => {
  const all = [file('a', 'image/jpeg'), file('b', 'image/png'), file('c', 'image/webp'), file('d', 'application/pdf', 10 * MB)]
  assert.deepEqual(pickFiles(all, { max: 4 }), { files: all, refused: [] })
})

test('pickFiles refuses the fifth file when max is 4', () => {
  const five = ['a', 'b', 'c', 'd', 'e'].map((n) => file(n, 'image/jpeg'))
  const { files, refused } = pickFiles(five, { max: 4 })
  assert.deepEqual(files, five.slice(0, 4))
  assert.deepEqual(refused, [{ name: 'e', reason: 'Mỗi lần gửi tối đa 4 tệp' }])
})

test('pickFiles does not count a refused file against max', () => {
  const list = [file('x.heic', 'image/heic'), ...['a', 'b'].map((n) => file(n, 'image/png'))]
  assert.equal(pickFiles(list, { max: 2 }).files.length, 2)
})

test('pickFiles reads a FileList-like object', () => {
  const a = file('a', 'image/png')
  assert.deepEqual(pickFiles({ 0: a, length: 1 }, { max: 4 }).files, [a])
  assert.deepEqual(pickFiles(null, { max: 4 }), { files: [], refused: [] })
})

test('readAll keeps reading after a failed file', async () => {
  const files = [file('a', 'image/png'), file('b', 'image/png'), file('c', 'image/png')]
  const seen = []
  const results = await readAll(files, async (f) => {
    seen.push(f.name)
    if (f.name === 'b') throw new Error('Không đọc được tệp này, hãy chụp lại rõ hơn hoặc chọn tệp khác')
    return { kind: 'paper', docType: 'can-cuoc', fields: [] }
  })
  assert.deepEqual(seen, ['a', 'b', 'c'])
  assert.equal(results[0].file, files[0])
  assert.equal(results[0].reading.kind, 'paper')
  assert.deepEqual(results[1], { file: files[1], error: 'Không đọc được tệp này, hãy chụp lại rõ hơn hoặc chọn tệp khác' })
  assert.equal(results[2].reading.kind, 'paper')
})

test('readAll reads one file at a time, in order', async () => {
  let running = 0
  let peak = 0
  await readAll([file('a'), file('b'), file('c')], async () => {
    peak = Math.max(peak, ++running)
    await new Promise((r) => setTimeout(r, 1))
    running--
    return { kind: 'unreadable' }
  })
  assert.equal(peak, 1)
})

test('readAll gives an error without a message a Vietnamese fallback', async () => {
  const [r] = await readAll([file('a')], async () => { throw new Error('') })
  assert.match(r.error, /^Không đọc được/)
})

const paper = (source, fields, extra = {}) => ({ kind: 'paper', source, docType: 'can-cuoc', name: 'CCCD', pages: [{ width: 1, height: 1 }], provider: 'local', fields, ...extra })

test('replyBody carries no box and no not-paper reading', () => {
  const body = replyBody({
    message: '  giấy này có ổn không?  ',
    items: [
      paper('anh-1', [{ id: 'holderName', label: 'Họ tên', value: ' Trần Thị Bình ', checked: true, page: 0, box: [1, 2, 3, 4] }, { id: 'dob', label: 'Ngày sinh', value: '  ', checked: false }]),
      { kind: 'not-paper', source: 'anh-2', message: 'Không phải giấy tờ' },
      { kind: 'unreadable', source: 'anh-3' },
    ],
    serviceCode: '1.004873',
  })
  assert.deepEqual(body, {
    message: 'giấy này có ổn không?',
    readings: [{ source: 'anh-1', docType: 'can-cuoc', fields: [{ id: 'holderName', value: 'Trần Thị Bình', checked: true }] }],
    serviceCode: '1.004873',
  })
  assert.doesNotMatch(JSON.stringify(body), /box|pages|label|page"/)
})

test('replyBody returns null when no reading is a paper, so the caller skips the call', () => {
  assert.equal(replyBody({ message: 'hi', items: [{ kind: 'not-paper', source: 'anh-1' }] }), null)
  assert.equal(replyBody({ message: 'hi', items: [] }), null)
  assert.equal(replyBody({ message: 'hi' }), null)
})

test('replyBody keeps a paper with no field, so the server can ask for a retake', () => {
  assert.deepEqual(replyBody({ items: [paper('anh-1', [])] }).readings, [{ source: 'anh-1', docType: 'can-cuoc', fields: [] }])
})

test('replyBody leaves out a bad serviceCode and cuts message, values, fields and readings to the server limits', () => {
  const many = Array.from({ length: 25 }, (_, i) => ({ id: `f${i}`, value: 'x'.repeat(300), checked: true }))
  const items = Array.from({ length: 12 }, (_, i) => paper(`anh-${i + 1}`, many))
  const body = replyBody({ message: 'm'.repeat(600), items, serviceCode: '../x' })
  assert.equal(body.message.length, 500)
  assert.equal(body.readings.length, 10)
  assert.equal(body.readings[0].fields.length, 20)
  assert.equal(body.readings[0].fields[0].value.length, 200)
  assert.equal('serviceCode' in body, false)
})

test('askPapers sends only docType, id and non-empty trimmed value', () => {
  const papers = askPapers([
    paper('anh-1', [{ id: 'holderName', label: 'Họ tên', value: ' Trần Thị Bình ', checked: true, box: [1, 2, 3, 4] }, { id: 'dob', value: '' }]),
    paper('anh-2', [{ id: 'x', value: '   ' }]),
    { kind: 'not-paper', source: 'anh-3' },
    { docType: 'khai-sinh', source: 'anh-4', fields: [{ id: 'childName', value: 'An' }] },
  ])
  assert.deepEqual(papers, [
    { docType: 'can-cuoc', fields: [{ id: 'holderName', value: 'Trần Thị Bình' }] },
    { docType: 'khai-sinh', fields: [{ id: 'childName', value: 'An' }] },
  ])
})

test('askPapers is empty without papers and keeps within 10 papers of 20 fields of 200 characters', () => {
  assert.deepEqual(askPapers(undefined), [])
  const many = Array.from({ length: 25 }, (_, i) => ({ id: `f${i}`, value: 'y'.repeat(250) }))
  const papers = askPapers(Array.from({ length: 12 }, (_, i) => paper(`anh-${i}`, many)))
  assert.equal(papers.length, 10)
  assert.equal(papers[0].fields.length, 20)
  assert.equal(papers[0].fields[0].value.length, 200)
})

test('chatToSave leaves out every message of a turn of photos, so no value read and no photo address is saved', () => {
  const question = { id: 0, role: 'user', text: 'khai sinh' }
  const answer = { id: 1, role: 'bot', result: { kind: 'answer', text: 'Cần tờ khai.' } }
  const photos = { id: 2, role: 'user', text: 'kiểm giúp tôi', files: [{ key: 0, name: 'cc.png', url: 'blob:x' }] }
  const turn = { id: 3, role: 'bot', kind: 'papers', items: [{ key: 0, state: 'paper', reading: { fields: [{ id: 'idNumber', value: '079123456789' }] } }] }
  assert.deepEqual(chatToSave([question, answer, photos, turn]), [question, answer])
  assert.doesNotMatch(JSON.stringify(chatToSave([question, answer, photos, turn])), /079123456789|blob:/)
})

test('storedType files a declaration form under the procedure row\'s name, other papers keep theirs', () => {
  assert.equal(storedType('to-khai-1.004873'), 'to-khai')
  assert.equal(storedType('can-cuoc'), 'can-cuoc')
})

const reading = (fields) => ({ kind: 'paper', docType: 'can-cuoc', name: 'Căn cước', fields, pages: [] })

test('corrected takes the citizen\'s values and a changed value no longer counts as checked', () => {
  const item = {
    source: 'anh-2',
    reading: reading([{ id: 'holderName', value: 'Trần Bình', checked: true, page: 1, box: [1, 2, 3, 4] }, { id: 'holderBirthDate', value: '14/03/1985', checked: true }, { id: 'issuedAt', value: '01/01/2020', checked: false }]),
    values: { holderName: 'Trần Thị Bình', holderBirthDate: '14/03/1985' },
  }
  const paper = corrected(item)
  assert.equal(paper.source, 'anh-2')
  assert.equal(paper.docType, 'can-cuoc')
  assert.deepEqual(paper.fields.map(({ id, value, checked }) => ({ id, value, checked })), [
    { id: 'holderName', value: 'Trần Thị Bình', checked: false },
    { id: 'holderBirthDate', value: '14/03/1985', checked: true },
    { id: 'issuedAt', value: '01/01/2020', checked: false },
  ])
})

test('pagePapers keeps the papers read in the page, newest first and one per type, without failed or unread files', () => {
  const card = (source, docType, value, state = 'paper') => ({ source, state, reading: { ...reading([{ id: 'holderName', value }]), docType }, values: { holderName: value } })
  const messages = [
    { id: 1, role: 'bot', kind: 'papers', items: [card('anh-1', 'can-cuoc', 'Cũ'), card('anh-2', 'giay-khai-sinh', 'Con')] },
    { id: 2, role: 'bot', result: { kind: 'answer' } },
    { id: 3, role: 'bot', kind: 'papers', items: [card('anh-3', 'can-cuoc', 'Mới'), { source: 'anh-4', state: 'error', error: 'x' }, { source: 'anh-5', state: 'none', reading: { kind: 'not-paper', message: 'x' } }] },
  ]
  assert.deepEqual(pagePapers(messages).map((p) => [p.source, p.docType, p.fields[0].value]), [['anh-3', 'can-cuoc', 'Mới'], ['anh-2', 'giay-khai-sinh', 'Con']])
  assert.deepEqual(pagePapers([]), [])
})
