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
import { askPapers, asksSomething, asksWhatItIs, chatToSave, confirmedPaper, corrected, expectedTypes, fitPapers, pagePapers, pickFiles, readAll, readFailure, replyBody, replyFailure, restoredCounters, settled, storedType, takeSource } from './paperTurn.js'
import { readChat, saveChat } from './intent.js'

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

test('replyBody adds the papers confirmed before, for the checks across papers: not this turn\'s, once each, ten papers in all', () => {
  const name = (value) => [{ id: 'holderName', value }]
  const earlier = [
    { source: 'anh-1', docType: 'giay-khai-sinh', fields: name('Trần Thị Bình') },
    { source: 'anh-1', docType: 'giay-khai-sinh', fields: name('Trần Thị Bình') },
    { source: 'anh-3', docType: 'can-cuoc', fields: name('Cũ') },
    { source: 'anh-4', docType: 'can-cuoc', fields: [] },
  ]
  const body = replyBody({ items: [paper('anh-3', name('Mới'))], earlier })
  assert.deepEqual(body.earlier, [{ source: 'anh-1', docType: 'giay-khai-sinh', fields: [{ id: 'holderName', value: 'Trần Thị Bình' }] }])
  assert.deepEqual(body.readings.map((r) => r.source), ['anh-3'])
  const many = Array.from({ length: 12 }, (_, i) => ({ source: `anh-${i + 20}`, docType: 'can-cuoc', fields: name('An') }))
  const items = Array.from({ length: 3 }, (_, i) => paper(`anh-${i + 1}`, name('An')))
  assert.equal(replyBody({ items, earlier: many }).earlier.length, 7)
  assert.equal('earlier' in replyBody({ items }), false, 'no key without a paper from before')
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

// A tab's sessionStorage, for the round trip through readChat and saveChat.
function tabStorage() {
  const data = new Map()
  globalThis.sessionStorage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) }
  return data
}

const photoTurn = () => [
  { id: 2, role: 'user', text: 'giấy này để làm gì', files: [{ key: 0, name: 'cc.png', url: 'blob:x' }, { key: 1, name: 'bang.pdf', url: null }, { key: 2, name: 'mo.png', url: 'blob:y' }] },
  { id: 3, role: 'bot', kind: 'papers', message: 'giấy này để làm gì', serviceCode: '1.004873', followUp: { question: 'giấy này để làm gì', bubble: 2 }, items: [
    { key: 0, source: 'anh-1', name: 'cc.png', url: 'blob:x', file: { name: 'cc.png' }, state: 'paper', confirmed: true,
      reading: { kind: 'paper', docType: 'can-cuoc', name: 'Căn cước', provider: 'local', summary: 'x', pages: [{ preview: 'data:image/png;base64,AAAA' }],
        fields: [{ id: 'holderName', label: 'Họ và tên', value: 'TRẦN B', checked: true, box: [1, 2, 3, 4], page: 0 }, { id: 'id_number', label: 'Số định danh', value: '079123456789', checked: true, box: [5, 6, 7, 8] }] },
      values: { holderName: 'TRẦN BÌNH', id_number: '079123456789' } },
    { key: 1, source: 'anh-2', name: 'bang.pdf', file: { name: 'bang.pdf' }, state: 'none', reading: { kind: 'not-paper', message: 'Ảnh này không phải giấy tờ.', pages: [{ preview: 'data:image/png;base64,BBBB' }] } },
    { key: 2, source: 'anh-3', name: 'mo.png', url: 'blob:y', file: { name: 'mo.png' }, state: 'error', error: 'Chưa đọc được ảnh này.', retry: true },
    { key: 3, source: 'anh-4', name: 'dang.png', url: 'blob:z', file: { name: 'dang.png' }, state: 'reading' },
  ], reply: { text: 'Tôi đã đọc 1 giấy.', serviceCode: '1.004873', blocks: [{ type: 'actions', items: [{ kind: 'upload' }] }], suggestions: ['Căn cước này còn hạn không?'] } },
]

test('chatToSave keeps a turn of photos without the photos: names, corrected fields, the reply, never a file, an address or an image', () => {
  const question = { id: 0, role: 'user', text: 'khai sinh' }
  const answer = { id: 1, role: 'bot', result: { kind: 'answer', text: 'Cần tờ khai.' } }
  const [bubble, turn] = chatToSave([question, answer, ...photoTurn()]).slice(2)
  assert.deepEqual(bubble, { id: 2, role: 'user', text: 'giấy này để làm gì', files: [{ key: 0, name: 'cc.png' }, { key: 1, name: 'bang.pdf' }, { key: 2, name: 'mo.png' }] })
  assert.deepEqual(turn.followUp, { question: 'giấy này để làm gì', bubble: 2 }, 'a question still to ask is asked once the page is back')
  // The value read and the value typed both stay, so a corrected field still says "Đã sửa" after a reload.
  assert.deepEqual(turn.items[0], { key: 0, source: 'anh-1', name: 'cc.png', state: 'paper', confirmed: true,
    reading: { kind: 'paper', docType: 'can-cuoc', name: 'Căn cước', fields: [{ id: 'holderName', label: 'Họ và tên', value: 'TRẦN B', checked: true }, { id: 'id_number', label: 'Số định danh', value: '079123456789', checked: true }] },
    values: { holderName: 'TRẦN BÌNH', id_number: '079123456789' } })
  assert.deepEqual(turn.items[1], { key: 1, source: 'anh-2', name: 'bang.pdf', state: 'none', reading: { kind: 'not-paper', message: 'Ảnh này không phải giấy tờ.' } })
  assert.deepEqual(turn.items[2], { key: 2, source: 'anh-3', name: 'mo.png', state: 'error', error: 'Chưa đọc được ảnh này.', retry: false })
  assert.equal(turn.items[3].state, 'error', 'a card still reading is cut off by the reload')
  assert.equal(turn.items[3].retry, false, 'its file is gone, so it cannot be read again')
  assert.deepEqual(turn.reply, photoTurn()[1].reply)
  assert.doesNotMatch(JSON.stringify(chatToSave(photoTurn())), /blob:|data:image|"box"|"file"|"url"|"pages"|provider|summary/)
})

test('chatToSave keeps a turn whose reply was still coming as one that can ask for it again', () => {
  const [, turn] = photoTurn()
  const [saved] = chatToSave([{ ...turn, reply: undefined, replying: true }])
  assert.equal(saved.replying, undefined)
  assert.match(saved.replyError, /tải lại/)
})

test('a turn of photos comes back from the tab\'s sessionStorage as the page left it, minus what cannot be kept', () => {
  tabStorage()
  saveChat(chatToSave(photoTurn()))
  const back = readChat()
  assert.equal(back.length, 2)
  assert.deepEqual(back, chatToSave(photoTurn()))
  assert.deepEqual(corrected(back[1].items[0]).fields.map((f) => f.value), ['TRẦN BÌNH', '079123456789'])
})

test('the feedback of an answer, of a no-basis reply and of a paper reply survives a save and a reload (spec section 7)', () => {
  tabStorage()
  const [, turn] = photoTurn()
  const chat = [
    { id: 0, role: 'user', text: 'khai sinh' },
    { id: 1, role: 'bot', question: 'khai sinh', result: { kind: 'answer', text: 'Cần tờ khai.' }, feedback: 'good' },
    { id: 2, role: 'bot', question: 'câu lạ', result: { kind: 'no-basis', text: 'Chưa có căn cứ.' }, feedback: 'bad' },
    { ...turn, id: 4, feedback: 'bad' },
  ]
  saveChat(chatToSave(chat))
  assert.deepEqual(readChat().map((m) => m.feedback), [undefined, 'good', 'bad', 'bad'])
})

test('readChat drops a saved turn of photos that is not the shape the page draws', () => {
  tabStorage()
  const [bubble, turn] = chatToSave(photoTurn())
  const fields = Array.from({ length: 21 }, (_, i) => ({ id: `f${i}`, label: 'x', value: 'y', checked: true }))
  saveChat([bubble, { ...turn, items: 'x' }, { ...turn, id: 4, items: [{ key: 0, state: 'paper', reading: {} }] }, { id: 5, role: 'user', text: 'a', files: 'x' },
    { ...turn, id: 6, reply: { text: 3 } }, { ...turn, id: 7, items: [{ key: 0, state: 'none', reading: {} }] }, { ...turn, id: 8, followUp: { question: 3 } },
    { ...turn, id: 9, items: [{ key: 0, state: 'paper', reading: { kind: 'paper', docType: 'can-cuoc', fields } }] }, { ...turn, id: 10, items: Array.from({ length: 21 }, (_, key) => ({ key, state: 'error', error: 'x' })) }])
  assert.deepEqual(readChat(), [bubble])
  saveChat(Array.from({ length: 250 }, (_, id) => ({ id, role: 'user', text: 'a' })))
  assert.equal(readChat().length, 200, 'a saved chat comes back with its newest 200 messages at most')
  assert.equal(readChat()[0].id, 50)
})

test('restoredCounters starts the next file key and photo number past those of the restored chat', () => {
  assert.deepEqual(restoredCounters(chatToSave(photoTurn())), { key: 4, source: 4 })
  assert.deepEqual(restoredCounters([]), { key: 0, source: 0 })
})

test('pagePapers carries every paper read on the page as corrected, then the confirmed ones not on it, the newest ten', () => {
  const turn = photoTurn()[1]
  const earlier = [{ source: 'anh-1', docType: 'can-cuoc', fields: [{ id: 'holderName', value: 'CŨ' }] }, { source: 'anh-9', docType: 'van-bang', fields: [{ id: 'holderName', value: 'PHAN GIA BẢO' }] }]
  const papers = pagePapers([turn], earlier)
  assert.deepEqual(papers, [
    { docType: 'van-bang', fields: [{ id: 'holderName', value: 'PHAN GIA BẢO' }] },
    { docType: 'can-cuoc', fields: [{ id: 'holderName', value: 'TRẦN BÌNH' }, { id: 'id_number', value: '079123456789' }] },
  ], 'the page\'s copy of anh-1 wins, a paper not on the page comes first')
  const many = Array.from({ length: 12 }, (_, i) => ({ key: i, source: `anh-${i + 1}`, state: 'paper', values: {}, reading: { kind: 'paper', docType: 'can-cuoc', fields: [{ id: 'holderName', value: `N${i + 1}` }] } }))
  const kept = pagePapers([{ id: 1, role: 'bot', kind: 'papers', items: many }], [])
  assert.equal(kept.length, 10)
  assert.equal(kept[0].fields[0].value, 'N3', 'the oldest two are left out')
  assert.deepEqual(pagePapers([], []), [])
})

test('fitPapers keeps the newest papers that fit the body under 30 KB with the history, dropping the oldest', () => {
  const generic = (n) => ({ docType: 'giay-to-khac', name: `Giấy tờ dài số ${n} `.padEnd(120, 'ư'), fields: Array.from({ length: 15 }, (_, i) => ({ id: `f${i}`, label: 'Nhãn rất dài '.padEnd(80, 'ơ'), value: 'Giá trị đọc được '.padEnd(200, 'ạ') })) })
  const papers = Array.from({ length: 10 }, (_, i) => generic(i + 1))
  const history = [1, 2, 3].flatMap(() => [{ role: 'user', content: 'Câu hỏi trước '.padEnd(500, 'ữ') }, { role: 'assistant', token: 'a'.repeat(3000) }])
  const body = { question: 'Giấy này dùng để làm gì?'.padEnd(500, 'ể'), history, clarifyRounds: 0 }
  const kept = fitPapers(body, papers)
  const bytes = new TextEncoder().encode(JSON.stringify({ ...body, papers: kept })).length
  assert.ok(bytes <= 30 * 1024, `${bytes} bytes`)
  assert.ok(kept.length >= 1 && kept.length < 10)
  assert.deepEqual(kept, papers.slice(-kept.length), 'the newest are kept')
  assert.deepEqual(fitPapers({ question: 'a' }, papers.slice(0, 1)), papers.slice(0, 1))
  assert.deepEqual(fitPapers(body, []), [])
})

test('asksSomething tells a question from a plain message', () => {
  for (const q of ['giấy tờ của tôi còn hiệu lực không', 'giấy tờ của tôi còn hiệu lực không á', 'giấy này để làm gì', 'giấy này dùng để làm gì?', 'còn hạn không?', 'nộp ở đâu', 'bao giờ hết hạn', 'đây có phải giấy khai sinh', 'làm sao để sửa', 'cái này dùng được không', 'đã đủ chưa']) assert.ok(asksSomething(q), q)
  for (const q of ['giấy tờ của tôi còn hiệu lực ko', 'còn hạn k', 'còn hiệu lực hông', 'giấy này còn dùng được chứ', 'giấy này còn xài được hok', 'giay nay con han khong',
    'giay nay de lam gi', 'giay to cua toi con hieu luc ko', 'giấy này dùng để làm gì?']) assert.ok(asksSomething(q), q)
  for (const q of ['đây là giấy khai sinh của con tôi', 'tôi gửi bản sao căn cước', 'tôi không có bản chính nên gửi bản này', 'giấy này đã sao y', 'có gì sai thì báo giúp tôi',
    'gửi giấy của chú', 'chụp bằng máy ảnh', 'giay khai sinh cua con toi', '', '   ']) assert.ok(!asksSomething(q), q)
})

test('asksWhatItIs tells a message that only asks what the paper is, which the paper reply answers itself', () => {
  for (const q of ['đây là gì', 'Đây là gì?', 'đây là gì vậy ạ', 'đây là cái gì', 'đây là giấy gì', 'đây là giấy tờ gì', 'đây là loại giấy gì', 'cái này là gì',
    'giấy này là gì', 'giấy này là giấy gì', 'này là gì', 'là gì vậy', 'giấy gì đây', 'giấy gì vậy?', 'cái gì đây', 'ảnh này là gì', 'gì đây',
    'cho tôi hỏi đây là gì', 'day la gi', 'day la giay gi vay', 'cai nay la gi']) assert.ok(asksWhatItIs(q), q)
  for (const q of ['giấy này để làm gì', 'giấy này dùng để làm gì?', 'đây là giấy gì, còn hạn không', 'còn hạn không?', 'giấy này nộp ở đâu', 'đây là căn cước của tôi',
    'đây có phải giấy khai sinh', 'tôi cần thêm giấy gì', 'thiếu gì không', '', '   ']) assert.ok(!asksWhatItIs(q), q)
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

test('corrected passes a photo that is no paper, or unreadable, through with its source and no reply body comes of it', () => {
  const none = [{ kind: 'not-paper', message: 'Ảnh này không phải giấy tờ.' }, { kind: 'unreadable', message: 'Chưa đọc được.' }]
  const items = none.map((r, i) => corrected({ source: `anh-${i + 1}`, reading: r, values: undefined }))
  assert.deepEqual(items, [{ ...none[0], source: 'anh-1' }, { ...none[1], source: 'anh-2' }])
  assert.equal(replyBody({ items }), null)
})

const failure = (status, message) => Object.assign(new Error(message), status === undefined ? {} : { status })

test('readFailure: the reader off is the service-off state, a lost line can be tried again, a refusal keeps its own words', () => {
  assert.deepEqual(readFailure(failure(503, 'Lỗi 503')), { error: 'Chưa đọc được ảnh lúc này vì dịch vụ đọc ảnh đang tắt.', down: true, retry: true })
  assert.deepEqual(readFailure(failure(undefined, 'Failed to fetch')), { error: 'Chưa đọc được ảnh này vì đường truyền bị gián đoạn.', retry: true })
  assert.deepEqual(readFailure(failure(500, 'Lỗi 500')), { error: 'Chưa đọc được ảnh này vì đường truyền bị gián đoạn.', retry: true })
  assert.deepEqual(readFailure(failure(413, 'Tệp quá lớn, hãy chụp lại nhỏ hơn hoặc chọn tệp dưới 10 MB')), { error: 'Tệp quá lớn, hãy chụp lại nhỏ hơn hoặc chọn tệp dưới 10 MB', retry: false })
  assert.deepEqual(readFailure(failure(429, 'Bạn hỏi hơi nhanh, vui lòng đợi một phút.')), { error: 'Bạn hỏi hơi nhanh, vui lòng đợi một phút.', retry: true })
  // A refusal with no sentence of its own never shows its code.
  assert.deepEqual(readFailure(failure(422, 'Lỗi 422')), { error: 'Không đọc được tệp này, hãy chụp lại rõ hơn hoặc chọn tệp khác', retry: false })
  const changedDay = Object.assign(new Error('Bạn vừa đổi ngày xem nên yêu cầu này đã bị huỷ. Hãy thử lại.'), { superseded: true })
  assert.deepEqual(readFailure(changedDay), { error: changedDay.message, retry: true })
})

test('replyFailure keeps the server\'s sentence for a refusal and never shows a code', () => {
  assert.equal(replyFailure(failure(413, 'Nội dung gửi lên quá lớn, hãy gửi ít giấy tờ hơn trong một lượt')), 'Nội dung gửi lên quá lớn, hãy gửi ít giấy tờ hơn trong một lượt')
  assert.equal(replyFailure(failure(400, 'Lỗi 400')), 'Chưa kiểm được các giấy vì đường truyền bị gián đoạn.')
  assert.equal(replyFailure(failure(503, 'Dịch vụ tắt')), 'Chưa kiểm được các giấy vì đường truyền bị gián đoạn.')
  assert.equal(replyFailure(failure(undefined, 'Failed to fetch')), 'Chưa kiểm được các giấy vì đường truyền bị gián đoạn.')
})

test('settled: a paper keeps its values to correct; not a paper or unreadable keeps only its sentence', () => {
  const read = reading([{ id: 'holderName', value: 'An', checked: true }])
  assert.deepEqual(settled(read), { state: 'paper', reading: read, values: { holderName: 'An' } })
  assert.deepEqual(settled({ kind: 'not-paper', message: 'Ảnh này không phải giấy tờ.', pages: [] }), { state: 'none', reading: { kind: 'not-paper', message: 'Ảnh này không phải giấy tờ.', pages: [] } })
  assert.equal(settled({ kind: 'unreadable', pages: [] }).reading.message, 'Không đọc được tệp này, hãy chụp lại rõ hơn hoặc chọn tệp khác')
  assert.equal(settled(null).state, 'none')
})

test('takeSource goes past the page\'s own photos and past every confirmed paper, whatever their order', () => {
  assert.deepEqual(takeSource(0, []), { last: 1, source: 'anh-1' })
  assert.deepEqual(takeSource(3, [{ docType: 'can-cuoc', source: 'anh-1' }]), { last: 4, source: 'anh-4' })
  // anh-1 was replaced by a later paper of the same type: the count is 1, the highest number is 2.
  assert.deepEqual(takeSource(0, [{ docType: 'can-cuoc', source: 'anh-2' }, { docType: 'to-khai', source: 'mau' }]), { last: 3, source: 'anh-3' })
})

test('expectedTypes lists the procedure\'s kinds of paper once, without its own declaration form', () => {
  const services = [{ code: '1.004873', documentsRequired: [{ docType: 'to-khai' }, { docType: 'can-cuoc' }, { docType: 'can-cuoc' }, { docType: 'xac-nhan-cu-tru' }, {}] }]
  assert.deepEqual(expectedTypes(services, '1.004873'), ['can-cuoc', 'xac-nhan-cu-tru'])
  assert.deepEqual(expectedTypes(services, '2.000815'), [])
  assert.deepEqual(expectedTypes(undefined, '1.004873'), [])
  assert.deepEqual(expectedTypes(services, undefined), [])
})

test('confirmedPaper keeps the corrected values and files a form as to-khai with its procedure code', () => {
  const item = { source: 'anh-1', reading: { ...reading([{ id: 'purpose', value: 'Kết hôn', checked: false }, { id: 'holderName', value: '', checked: false }]), docType: 'to-khai-1.004873' }, values: { purpose: 'Kết hôn lần đầu', holderName: '' } }
  assert.deepEqual(confirmedPaper(item), { docType: 'to-khai', form: '1.004873', source: 'anh-1', fields: [{ id: 'purpose', value: 'Kết hôn lần đầu' }, { id: 'holderName', value: '' }] })
  const card = { source: 'anh-2', reading: reading([{ id: 'holderName', value: 'An', checked: true }]), values: { holderName: 'An' } }
  assert.deepEqual(confirmedPaper(card), { docType: 'can-cuoc', source: 'anh-2', fields: [{ id: 'holderName', value: 'An' }] })
})

const diploma = (source = 'anh-1', over = {}) => ({ kind: 'paper', source, docType: 'giay-to-khac', name: ' Bằng tốt nghiệp trung học phổ thông ', pages: [], fields: [
  { id: 'f1', label: 'Họ và tên', value: ' Trần Thị Bình ', checked: true, page: 1, box: [1, 2, 3, 4] },
  { id: 'f2', label: 'Xếp loại', value: '  ', checked: false },
], ...over })

test('a generic paper goes to the reply and to a question with its printed title and labels, cut to the server limits', () => {
  const kept = { source: 'anh-1', docType: 'giay-to-khac', name: 'Bằng tốt nghiệp trung học phổ thông', fields: [{ id: 'f1', label: 'Họ và tên', value: 'Trần Thị Bình', checked: true }] }
  assert.deepEqual(replyBody({ items: [diploma()] }).readings, [kept])
  assert.deepEqual(replyBody({ items: [paper('anh-2', [{ id: 'holderName', value: 'An' }])], earlier: [diploma('anh-1')] }).earlier, [{ ...kept, fields: [{ id: 'f1', label: 'Họ và tên', value: 'Trần Thị Bình' }] }])
  assert.deepEqual(askPapers([diploma()]), [{ docType: 'giay-to-khac', name: 'Bằng tốt nghiệp trung học phổ thông', fields: [{ id: 'f1', label: 'Họ và tên', value: 'Trần Thị Bình' }] }])
  const long = diploma('anh-1', { name: 'B'.repeat(200), fields: [{ id: 'f1', label: 'L'.repeat(200), value: 'x', checked: true }] })
  const [cut] = replyBody({ items: [long] }).readings
  assert.equal(cut.name.length, 120)
  assert.equal(cut.fields[0].label.length, 80)
  assert.equal(askPapers([diploma('anh-1', { fields: [{ id: 'f1', label: '  ', value: 'x' }] })]).length, 0, 'a field without its label means nothing to the server')
})

test('confirmedPaper keeps a generic paper\'s title and labels with the corrected values', () => {
  const item = { source: 'anh-3', reading: diploma('anh-3'), values: { f1: 'Trần Thị Bính', f2: '' } }
  assert.deepEqual(confirmedPaper(item), { docType: 'giay-to-khac', name: 'Bằng tốt nghiệp trung học phổ thông', source: 'anh-3', fields: [{ id: 'f1', label: 'Họ và tên', value: 'Trần Thị Bính' }, { id: 'f2', label: 'Xếp loại', value: '' }] })
})
