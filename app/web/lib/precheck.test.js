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
import { FILE_KEY, afterSave, answerRows, relabelPending, waitingCells, issuesByCard, confirmedBody, fromPapers, initial, leftCount, startFile, maskedParts, officeLines, officeProblem, previewBody, recall, reduce, remember, saidInSession, sealText, sheetRows, statusLine } from './precheck.js'
import { saveChat } from './intent.js'
import { addPaper, earlierPapers } from './paperSession.js'
import { confirmedPaper } from './paperTurn.js'

const memory = () => {
  const data = new Map()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k), data }
}
const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') }, removeItem: () => { throw new Error('blocked') } }

const SERVICE = '1.004873'
const FACT = 'tinh-trang-truoc'
const fields = [
  { id: 'holderName', label: 'Họ tên', type: 'text', required: true },
  { id: 'holderBirthDate', label: 'Ngày sinh', type: 'date', required: true },
  { id: 'id_number', label: 'Số định danh', type: 'text', required: true },
  { id: 'purpose', label: 'Mục đích', type: 'choice', required: false, options: ['Đăng ký kết hôn', 'Mục đích khác'] },
]
const questions = [{ id: FACT, question: 'Trước đây bạn đã từng kết hôn chưa?' }]
const NO_SESSION = { confirmed: [], papers: [] }
const play = (state, ...actions) => actions.reduce(reduce, state)
const body = (state) => confirmedBody(state, NO_SESSION)
const row = (state, id) => sheetRows(fields, state).find((r) => r.id === id)
const talk = (values) => ({ type: 'fill', from: 'loi-ke', values })
const paper = (values) => ({ type: 'fill', from: 'giay', source: 'Căn cước', values })
const guess = (value, extra = {}) => ({ type: 'guess', guesses: [{ fact: FACT, value, quote: 'tôi ly hôn năm 2019', ...extra }] })

test('a new file starts at step 1 with nothing in it', () => {
  assert.deepEqual(initial(SERVICE), { serviceCode: SERVICE, step: 1, facts: {}, others: {}, form: {}, unknownPapers: [], ticked: [], confirmed: [], code: null, marks: { facts: {}, form: {} } })
})

test('answers from Hỏi đáp start as kept', () => {
  const s = initial(SERVICE, { facts: { [FACT]: 'ly-hon' } })
  assert.deepEqual(s.facts, { [FACT]: 'ly-hon' })
  assert.deepEqual(s.marks.facts[FACT], { state: 'kept', value: 'ly-hon' })
  assert.deepEqual(body(s).facts, { [FACT]: 'ly-hon' })
})

test('a guess marks a question and "Đúng vậy" turns it to ink', () => {
  const guessed = play(initial(SERVICE), guess('ly-hon'))
  assert.deepEqual(guessed.marks.facts[FACT], { state: 'ai', value: 'ly-hon', quote: 'tôi ly hôn năm 2019' })
  const kept = play(guessed, { type: 'confirmGuess', fact: FACT })
  assert.equal(kept.marks.facts[FACT].state, 'kept')
  assert.deepEqual(body(kept).facts, { [FACT]: 'ly-hon' })
})

test('a guessed answer that was not confirmed is not in the body', () => {
  const s = play(initial(SERVICE), guess('ly-hon'))
  assert.deepEqual(body(s).facts, {})
  assert.deepEqual(body(s).others, {})
  const other = play(initial(SERVICE), guess('khac', { other: 'Ly hôn ở nước ngoài' }))
  assert.deepEqual(body(other).facts, {})
  assert.deepEqual(body(other).others, {})
})

test('a guess never replaces a confirmed answer', () => {
  const answered = play(initial(SERVICE), { type: 'answer', fact: FACT, value: 'chua' })
  assert.deepEqual(play(answered, guess('ly-hon')), answered)
  const other = play(initial(SERVICE), { type: 'other', fact: FACT, text: 'Chuyện khác' })
  assert.deepEqual(play(other, guess('ly-hon')), other)
})

test('answering a guessed question replaces the guess', () => {
  const s = play(initial(SERVICE), guess('ly-hon'), { type: 'answer', fact: FACT, value: 'chua' })
  assert.deepEqual(s.marks.facts[FACT], { state: 'kept', value: 'chua' })
  assert.deepEqual(body(s).facts, { [FACT]: 'chua' })
})

test('rejecting a guess leaves the question unanswered', () => {
  const s = play(initial(SERVICE), guess('ly-hon'), { type: 'rejectGuess', fact: FACT })
  assert.equal(s.marks.facts[FACT].state, 'rejected')
  assert.deepEqual(body(s).facts, {})
  assert.equal(answerRows([{ id: FACT, question: 'q', options: [{ value: 'ly-hon', label: 'Đã ly hôn' }] }], s)[0].state, 'empty')
})

test('a rejected guess is not shown again for the same value, but another value is', () => {
  const s = play(initial(SERVICE), guess('ly-hon'), { type: 'rejectGuess', fact: FACT })
  assert.equal(play(s, guess('ly-hon')), s)
  assert.equal(play(s, guess('goa')).marks.facts[FACT].state, 'ai')
})

test('confirming or rejecting does nothing to a confirmed answer', () => {
  const s = play(initial(SERVICE), { type: 'answer', fact: FACT, value: 'chua' })
  assert.equal(play(s, { type: 'rejectGuess', fact: FACT }), s)
  assert.equal(play(s, { type: 'confirmGuess', fact: FACT }), s)
})

test('a guessed "khac" carries its sentence and the citizen can edit it', () => {
  const guessed = play(initial(SERVICE), guess('khac', { other: 'Ly hôn ở nước ngoài' }))
  assert.equal(guessed.marks.facts[FACT].other, 'Ly hôn ở nước ngoài')
  const kept = play(guessed, { type: 'confirmGuess', fact: FACT })
  assert.deepEqual(body(kept).others, { [FACT]: 'Ly hôn ở nước ngoài' })
  assert.deepEqual(body(kept).facts, {})
  const edited = play(guessed, { type: 'other', fact: FACT, text: 'Ly hôn ở Hàn Quốc' })
  assert.equal(edited.marks.facts[FACT].state, 'kept')
  assert.deepEqual(body(edited).others, { [FACT]: 'Ly hôn ở Hàn Quốc' })
})

test('an option and an other case never both stand for a question', () => {
  const other = play(initial(SERVICE), { type: 'answer', fact: FACT, value: 'chua' }, { type: 'other', fact: FACT, text: 'Chuyện khác' })
  assert.deepEqual([body(other).facts, body(other).others], [{}, { [FACT]: 'Chuyện khác' }])
  const back = play(other, { type: 'answer', fact: FACT, value: 'ly-hon' })
  assert.deepEqual([body(back).facts, body(back).others], [{ [FACT]: 'ly-hon' }, {}])
})

test('an other case with no sentence stays chosen but unanswered, and a long one is cut to 200', () => {
  const empty = play(initial(SERVICE), { type: 'answer', fact: FACT, value: 'chua' }, { type: 'other', fact: FACT, text: '  ' })
  assert.deepEqual(empty.marks.facts[FACT], { state: 'kept', value: 'khac', other: '  ' })
  assert.deepEqual([body(empty).facts, body(empty).others], [{}, {}])
  const long = play(initial(SERVICE), { type: 'other', fact: FACT, text: 'a'.repeat(250) })
  assert.equal(body(long).others[FACT].length, 200)
})

test('a field from a paper is marked ai with its paper as source', () => {
  const s = play(initial(SERVICE), paper([{ field: 'holderName', value: 'Trần Văn H' }]))
  assert.deepEqual(s.marks.form.holderName, { state: 'ai', value: 'Trần Văn H', from: 'giay', source: 'Căn cước' })
  assert.deepEqual(row(s, 'holderName'), { id: 'holderName', label: 'Họ tên', value: 'Trần Văn H', state: 'ai', note: 'từ Căn cước' })
  const own = play(initial(SERVICE), paper([{ field: 'holderName', value: 'Trần Văn H', source: 'Hộ chiếu' }]))
  assert.equal(row(own, 'holderName').note, 'từ Hộ chiếu')
})

test('a field from the talk keeps its quote and says where it came from', () => {
  const s = play(initial(SERVICE), talk([{ field: 'holderName', value: 'Trần Văn H', quote: 'tôi là Trần Văn H' }]))
  assert.equal(s.marks.form.holderName.quote, 'tôi là Trần Văn H')
  assert.equal(row(s, 'holderName').note, 'từ câu hỏi của bạn')
})

test('a value read from a paper wins over one taken from the talk', () => {
  const fromTalk = talk([{ field: 'holderName', value: 'Trần Văn Hai' }])
  const fromPaper = paper([{ field: 'holderName', value: 'Trần Văn H' }])
  for (const s of [play(initial(SERVICE), fromTalk, fromPaper), play(initial(SERVICE), fromPaper, fromTalk)]) {
    assert.equal(s.marks.form.holderName.value, 'Trần Văn H')
    assert.equal(s.marks.form.holderName.from, 'giay')
  }
})

test('a fill never replaces what the citizen confirmed or typed', () => {
  const s = play(initial(SERVICE),
    paper([{ field: 'holderName', value: 'Trần Văn H' }]), { type: 'confirmField', field: 'holderName' },
    { type: 'editField', field: 'id_number', value: '079' },
    talk([{ field: 'holderBirthDate', value: '01/01/1990' }]), { type: 'editField', field: 'holderBirthDate', value: '02/01/1990' })
  const filled = play(s, paper([{ field: 'holderName', value: 'Khác' }, { field: 'id_number', value: '1' }, { field: 'holderBirthDate', value: '03/01/1990' }]))
  assert.deepEqual(filled.form, { holderName: 'Trần Văn H', id_number: '079', holderBirthDate: '02/01/1990' })
  assert.deepEqual(filled.marks, s.marks)
})

test('editing a field makes it edited with the note "đã sửa"', () => {
  const s = play(initial(SERVICE), paper([{ field: 'holderName', value: 'Tran Van H' }]),
    { type: 'editField', field: 'holderName', value: 'Trần Văn H' }, { type: 'editField', field: 'holderName', value: 'Trần Văn Hà' })
  assert.deepEqual(row(s, 'holderName'), { id: 'holderName', label: 'Họ tên', value: 'Trần Văn Hà', state: 'edited', note: 'đã sửa' })
  assert.deepEqual(body(s).form, { holderName: 'Trần Văn Hà' })
})

test('typing into an empty field is the citizen\'s own value, not a correction', () => {
  const s = play(initial(SERVICE), { type: 'editField', field: 'holderName', value: 'T' }, { type: 'editField', field: 'holderName', value: 'Tr' })
  assert.deepEqual(row(s, 'holderName'), { id: 'holderName', label: 'Họ tên', value: 'Tr', state: 'kept', note: '' })
})

test('an erased field is empty, left out of the body, and not refilled until it is cleared', () => {
  const erased = play(initial(SERVICE), paper([{ field: 'holderName', value: 'Trần Văn H' }]), { type: 'editField', field: 'holderName', value: ' ' })
  assert.equal(row(erased, 'holderName').state, 'empty')
  assert.deepEqual(body(erased).form, {})
  assert.deepEqual(play(erased, paper([{ field: 'holderName', value: 'Khác' }])), erased)
  const cleared = play(erased, { type: 'clearField', field: 'holderName' })
  assert.deepEqual(row(cleared, 'holderName'), { id: 'holderName', label: 'Họ tên', value: '', state: 'empty', note: '' })
  assert.equal(play(cleared, paper([{ field: 'holderName', value: 'Khác' }])).marks.form.holderName.value, 'Khác')
})

test('a typed value is cut to 200 and a blank fill is ignored', () => {
  const s = play(initial(SERVICE), { type: 'editField', field: 'holderName', value: 'a'.repeat(250) }, paper([{ field: 'id_number', value: '  ' }]))
  assert.equal(s.form.holderName.length, 200)
  assert.equal('id_number' in s.marks.form, false)
})

test('an AI field that was not confirmed is not in the body', () => {
  const s = play(initial(SERVICE),
    paper([{ field: 'holderName', value: 'Trần Văn H' }, { field: 'holderBirthDate', value: '01/01/1990' }, { field: 'id_number', value: '079' }]),
    talk([{ field: 'purpose', value: 'Đăng ký kết hôn' }]),
    { type: 'confirmField', field: 'id_number' })
  assert.deepEqual(Object.keys(body(s).form), ['id_number'])
  assert.doesNotMatch(JSON.stringify(body(s)), /Trần Văn H|01\/01\/1990|Đăng ký kết hôn/)
})

test('the body carries the ward, the confirmed papers, the ticks and the unknown papers', () => {
  const session = { wardCode: '26734', confirmed: [{ docType: 'can-cuoc', source: 'anh-1' }], papers: [{ source: 'anh-1', docType: 'can-cuoc', fields: [] }] }
  const s = play(initial(SERVICE), { type: 'tick', key: 'qd' }, { type: 'unknownPaper', source: 'anh-2', name: 'Trích lục' })
  assert.deepEqual(confirmedBody(s, session), { ...session, facts: {}, others: {}, ticked: ['qd'], form: {}, unknownPapers: [{ source: 'anh-2', name: 'Trích lục' }] })
  assert.equal('wardCode' in confirmedBody(s, NO_SESSION), false)
})

test('a saved file sends its code with the body, a new one sends none', () => {
  assert.equal('code' in body(initial(SERVICE)), false)
  assert.equal(body(play(initial(SERVICE), { type: 'saved', code: 'PCB-ABCD-12' })).code, 'PCB-ABCD-12')
})

test('without a session given, the body reads the tab\'s papers and conversation', () => {
  const tab = memory()
  tab.setItem('vnegov.giay', JSON.stringify([{ docType: 'can-cuoc', source: 'anh-1', fields: [] }]))
  tab.setItem('vnegov.hoi', JSON.stringify({ [SERVICE]: { wardCode: '26734', facts: {} } }))
  globalThis.sessionStorage = tab
  try {
    const made = confirmedBody(initial(SERVICE))
    assert.equal(made.wardCode, '26734')
    assert.deepEqual(made.confirmed, [{ docType: 'can-cuoc', source: 'anh-1' }])
    assert.deepEqual(made.papers, [{ source: 'anh-1', docType: 'can-cuoc', fields: [] }])
  } finally {
    delete globalThis.sessionStorage
  }
})

test('a tick is kept once and can be taken back', () => {
  const s = play(initial(SERVICE), { type: 'tick', key: 'qd' }, { type: 'tick', key: 'qd' }, { type: 'tick', key: 'cc' })
  assert.deepEqual(s.ticked, ['qd', 'cc'])
  assert.deepEqual(play(s, { type: 'untick', key: 'qd' }).ticked, ['cc'])
})

test('an unknown paper has a name, one per photo, five at most', () => {
  const add = (source, name) => ({ type: 'unknownPaper', source, name })
  assert.deepEqual(play(initial(SERVICE), add('anh-1', '  ')).unknownPapers, [])
  assert.deepEqual(play(initial(SERVICE), add('anh-1', 'Cũ'), add('anh-1', ' Mới ')).unknownPapers, [{ source: 'anh-1', name: 'Mới' }])
  assert.equal(play(initial(SERVICE), add('anh-1', 'a'.repeat(100))).unknownPapers[0].name.length, 80)
  const six = play(initial(SERVICE), ...[1, 2, 3, 4, 5, 6].map((n) => add(`anh-${n}`, 'Giấy')))
  assert.deepEqual(six.unknownPapers.map((p) => p.source), ['anh-2', 'anh-3', 'anh-4', 'anh-5', 'anh-6'])
  assert.deepEqual(play(six, { type: 'dropUnknown', source: 'anh-3' }).unknownPapers.map((p) => p.source), ['anh-2', 'anh-4', 'anh-5', 'anh-6'])
})

test('steps stay between 1 and 4, a saved file has its code and an unknown action changes nothing', () => {
  const s = initial(SERVICE)
  assert.equal(play(s, { type: 'go', step: 3 }).step, 3)
  assert.equal(play(s, { type: 'go', step: 9 }).step, 4)
  assert.equal(play(s, { type: 'go', step: 0 }).step, 1)
  assert.equal(play(s, { type: 'saved', code: 'PCB-ABCD-12' }).code, 'PCB-ABCD-12')
  assert.equal(play(s, { type: 'nope' }), s)
})

test('a loaded file shows step 4 with its answers, cells, ticks and code as confirmed', () => {
  const precheck = {
    questions: [{ id: FACT, answer: 'khac', other: 'Chuyện khác' }, { id: 'noi-cu-tru', answer: 'xa', other: null }, { id: 'chua-hoi', answer: null, other: null }],
    others: { [FACT]: 'Chuyện khác' },
    form: { holderName: 'Trần Văn H' },
    unknownPapers: [{ source: 'anh-2', name: 'Trích lục' }],
  }
  const checklist = { items: [{ key: 'qd', docType: 'quyet-dinh-ly-hon', source: 'tu-danh-dau' }, { key: 'cc', docType: 'can-cuoc', source: 'anh-1' }, { key: 'tk', docType: 'to-khai' }], extraPapers: [] }
  const stale = play(initial(SERVICE), { type: 'editField', field: 'id_number', value: '1' })
  const s = play(stale, { type: 'loaded', precheck, checklist, code: 'PCB-ABCD-12' })
  assert.equal(s.step, 4)
  assert.equal(s.code, 'PCB-ABCD-12')
  assert.deepEqual(body(s), {
    code: 'PCB-ABCD-12', facts: { 'noi-cu-tru': 'xa' }, others: { [FACT]: 'Chuyện khác' }, confirmed: [{ docType: 'can-cuoc', source: 'anh-1' }], papers: [], ticked: ['qd'],
    form: { holderName: 'Trần Văn H' }, unknownPapers: [{ source: 'anh-2', name: 'Trích lục' }],
  })
  assert.deepEqual(s.marks.facts, { [FACT]: { state: 'kept', value: 'khac', other: 'Chuyện khác' }, 'noi-cu-tru': { state: 'kept', value: 'xa' } })
  assert.deepEqual(row(s, 'holderName'), { id: 'holderName', label: 'Họ tên', value: 'Trần Văn H', state: 'kept', note: '' })
})

const savedFile = { questions: [], others: {}, form: {}, unknownPapers: [] }
const reopen = (checklist) => play(initial(SERVICE), { type: 'loaded', precheck: savedFile, checklist, code: 'PCB-ABCD-12' })

test('a reopened file still sends the papers it stored, as type and source only', () => {
  const s = reopen({
    items: [
      { key: 'cc', docType: 'can-cuoc', source: 'anh-1', title: 'Căn cước' },
      { key: 'cc-vo', docType: 'can-cuoc', source: 'anh-1' },
      { key: 'tk', docType: 'to-khai', source: 'tai-xuong' },
      { key: 'qd', docType: 'quyet-dinh-ly-hon', source: 'tu-danh-dau' },
      { key: 'ks', docType: 'giay-khai-sinh' },
    ],
    extraPapers: [
      { docType: 'giay-to-khac', name: 'Giấy tờ khác', source: 'anh-2' },
      { docType: 'giay-to-khac', name: 'Giấy tờ khác', source: 'anh-3' },
    ],
  })
  assert.deepEqual(body(s).confirmed, [
    { docType: 'can-cuoc', source: 'anh-1' },
    { docType: 'to-khai', source: 'tai-xuong' },
    { docType: 'giay-to-khac', source: 'anh-2' },
    { docType: 'giay-to-khac', source: 'anh-3' },
  ])
})

test('a paper of the tab replaces the stored one of its type, a generic paper only the one of its photo', () => {
  const s = reopen({
    items: [{ key: 'cc', docType: 'can-cuoc', source: 'anh-1' }, { key: 'ks', docType: 'giay-khai-sinh', source: 'anh-5' }],
    extraPapers: [{ docType: 'giay-to-khac', source: 'anh-2' }, { docType: 'giay-to-khac', source: 'anh-3' }],
  })
  const held = [{ docType: 'can-cuoc', source: 'anh-4' }, { docType: 'giay-to-khac', source: 'anh-3' }, { docType: 'giay-to-khac', source: 'anh-6' }]
  assert.deepEqual(confirmedBody(s, { confirmed: held, papers: [] }).confirmed, [
    { docType: 'can-cuoc', source: 'anh-4' },
    { docType: 'giay-khai-sinh', source: 'anh-5' },
    { docType: 'giay-to-khac', source: 'anh-2' },
    { docType: 'giay-to-khac', source: 'anh-3' },
    { docType: 'giay-to-khac', source: 'anh-6' },
  ])
})

test('fromPapers fills the fields a confirmed paper holds, named by the paper', () => {
  const names = new Map([['can-cuoc', 'Căn cước'], ['giay-khai-sinh', 'Giấy khai sinh']])
  const papers = [
    { docType: 'giay-khai-sinh', source: 'anh-1', fields: [{ id: 'holderName', value: 'Trần Văn Con' }, { id: 'holderBirthDate', value: '02/02/2020' }] },
    { docType: 'giay-to-khac', source: 'anh-2', fields: [{ id: 'id_number', value: 'từ giấy lạ' }] },
    { docType: 'can-cuoc', source: 'anh-3', fields: [{ id: 'holderName', value: 'Trần Văn H' }, { id: 'holderSex', value: 'Nam' }, { id: 'holderBirthDate', value: ' ' }] },
  ]
  assert.deepEqual(fromPapers(fields, papers, names), [
    { field: 'holderName', value: 'Trần Văn H', source: 'Căn cước' },
    { field: 'holderBirthDate', value: '02/02/2020', source: 'Giấy khai sinh' },
  ])
})

test('fromPapers leaves out a value that is not one of the choices, and names a paper of no known type', () => {
  const held = (value) => [{ docType: 'to-khai-1.004873', source: 'anh-1', fields: [{ id: 'purpose', value }] }]
  assert.deepEqual(fromPapers(fields, held('Đi du lịch'), new Map()), [])
  assert.deepEqual(fromPapers(fields, held('Mục đích khác'), new Map()), [{ field: 'purpose', value: 'Mục đích khác', source: 'giấy đã đọc' }])
})

// Papers confirmed in Hỏi đáp («Xác nhận, thêm vào phiếu») fill the declaration as soon as the file opens, as a photo of step 2 does.
const opening = {
  checklist: { items: [{ docType: 'can-cuoc', title: 'Căn cước của người yêu cầu (bản chính)' }, { docType: 'to-khai' }] },
  precheck: { questions: [{ id: FACT, options: [{ value: 'ly-hon' }, { value: 'chua' }] }], fields },
}
const idCard = [{ docType: 'can-cuoc', source: 'anh-1', fields: [{ id: 'holderName', value: 'TRẦN THỊ BÍCH PHƯỢNG' }, { id: 'id_number', value: '099900123456' }] }]

test('startFile opens a new file with the answers of Hỏi đáp and the cells of the papers confirmed there', () => {
  const s = startFile(SERVICE, { first: opening, said: { [FACT]: 'ly-hon' }, papers: idCard })
  assert.equal(s.facts[FACT], 'ly-hon')
  assert.deepEqual(s.marks.form.holderName, { state: 'ai', value: 'TRẦN THỊ BÍCH PHƯỢNG', from: 'giay', source: 'Căn cước của người yêu cầu (bản chính)' })
  assert.equal(s.marks.form.id_number.value, '099900123456')
  assert.equal(leftCount(fields, s), 3, 'a filled cell waits for the citizen before it counts')
})

test('a card confirmed in Hỏi đáp reaches the declaration of the file opened afterwards', () => {
  const tab = memory()
  const card = { source: 'anh-1', reading: { docType: 'can-cuoc', fields: [{ id: 'holderName', value: 'TRAN THI BICH PHUONG' }, { id: 'id_number', value: '099900123456' }] }, values: { holderName: 'TRẦN THỊ BÍCH PHƯỢNG' } }
  addPaper(confirmedPaper(card), tab)
  const s = startFile(SERVICE, { first: opening, papers: earlierPapers(tab) })
  assert.equal(s.marks.form.holderName.value, 'TRẦN THỊ BÍCH PHƯỢNG', 'the value the citizen corrected on the card')
  assert.equal(s.marks.form.id_number.value, '099900123456')
  assert.deepEqual(waitingCells(s).sort(), ['holderName', 'id_number'])
})

test('startFile keeps what the tab remembers over a paper: a typed cell stays, an empty one is filled', () => {
  const recalled = play(initial(SERVICE), { type: 'editField', field: 'holderName', value: 'Tên tự gõ' })
  const s = startFile(SERVICE, { first: opening, recalled, said: {}, papers: idCard })
  assert.equal(s.marks.form.holderName.value, 'Tên tự gõ')
  assert.equal(s.marks.form.id_number.from, 'giay')
})

test('leftCount counts required fields only', () => {
  assert.equal(leftCount(fields, initial(SERVICE)), 3)
  const s = play(initial(SERVICE),
    { type: 'editField', field: 'holderName', value: 'Trần Văn H' }, { type: 'editField', field: 'purpose', value: 'Mục đích khác' },
    paper([{ field: 'id_number', value: '079' }]))
  assert.equal(leftCount(fields, s), 2)
})

test('a field named like an object property starts empty', () => {
  const odd = [{ id: 'constructor', label: 'Ô lạ', type: 'text', required: true }]
  assert.equal(sheetRows(odd, initial(SERVICE))[0].state, 'empty')
  assert.equal(leftCount(odd, initial(SERVICE)), 1)
})

test('the seal sentence names the number of things left', () => {
  assert.equal(sealText({ outcome: 'du', missing: [] }), 'Kết quả kiểm trước: Đủ điều kiện theo căn cứ hiện có')
  assert.equal(sealText({ outcome: 'thieu', missing: [{}, {}] }), 'Kết quả kiểm trước: Còn thiếu 2 việc')
  assert.equal(sealText({ outcome: 'chua-du-can-cu', missing: [{}] }), 'Kết quả kiểm trước: Chưa đủ căn cứ')
})

test('statusLine says what changed and null when nothing did', () => {
  const say = (before, ...actions) => statusLine(before, play(before, ...actions), fields, questions)
  const start = initial(SERVICE)
  const filled = play(start, paper([{ field: 'holderName', value: 'Trần Văn H' }]))
  assert.equal(say(start, paper([{ field: 'holderName', value: 'Trần Văn H' }])), 'Ô Họ tên: đã điền, chờ bạn xác nhận')
  assert.equal(say(filled, { type: 'confirmField', field: 'holderName' }), 'Ô Họ tên: đã xác nhận')
  assert.equal(say(filled, { type: 'editField', field: 'holderName', value: 'Hà' }), 'Ô Họ tên: đã sửa')
  assert.equal(say(filled, { type: 'clearField', field: 'holderName' }), 'Ô Họ tên: đang trống')
  const guessed = play(start, guess('ly-hon'))
  assert.equal(say(start, guess('ly-hon')), 'Câu «Trước đây bạn đã từng kết hôn chưa?»: đã đoán, chờ bạn xác nhận')
  assert.equal(say(guessed, { type: 'confirmGuess', fact: FACT }), 'Câu «Trước đây bạn đã từng kết hôn chưa?»: đã trả lời')
  assert.equal(say(guessed, { type: 'rejectGuess', fact: FACT }), 'Câu «Trước đây bạn đã từng kết hôn chưa?»: chưa trả lời')
  assert.equal(say(start, { type: 'other', fact: FACT, text: '' }), null)
  assert.equal(say(start, paper([{ field: 'holderName', value: 'A' }, { field: 'id_number', value: '1' }])), '2 mục vừa thay đổi')
  assert.equal(say(filled, { type: 'go', step: 2 }), null)
  const edited = play(filled, { type: 'editField', field: 'holderName', value: 'Hà' })
  assert.equal(say(edited, { type: 'editField', field: 'holderName', value: 'Hàn' }), null)
})

test('what the citizen said skips choices and photos, keeps 20 lines of 500 characters', () => {
  // A photo gives no line of its own; words typed with it are still the citizen's.
  const tab = memory()
  globalThis.sessionStorage = tab
  try {
    saveChat([
      { id: 1, role: 'user', text: 'câu cũ nhất' },
      { id: 2, role: 'bot', result: { kind: 'answer', text: 'trả lời' } },
      { id: 3, role: 'user', text: 'Đã ly hôn', choice: true },
      { id: 4, role: 'user', text: '', files: [{ key: 1, name: 'anh.jpg' }] },
      { id: 5, role: 'user', text: 'đọc giúp tôi', files: [{ key: 2, name: 'anh.jpg' }] },
      { id: 6, role: 'user', text: '   ' },
      ...Array.from({ length: 19 }, (_, i) => ({ id: 7 + i, role: 'user', text: `câu ${i}` })),
      { id: 40, role: 'user', text: 'x'.repeat(600) },
    ])
  } finally {
    delete globalThis.sessionStorage
  }
  const said = saidInSession(tab)
  assert.equal(said.length, 20)
  assert.equal(said[0], 'câu 0')
  assert.equal(said.at(-1), 'x'.repeat(500))
  tab.setItem('chat', JSON.stringify([
    { id: 1, role: 'user', text: 'Đã ly hôn', choice: true },
    { id: 2, role: 'user', text: ' tôi ly hôn ' },
    { id: 3, role: 'user', text: '', files: [{ key: 1, name: 'anh.jpg' }] },
    { id: 4, role: 'user', text: 'tôi ở Hàn Quốc', files: [{ key: 2, name: 'to-an.jpg' }] },
    null,
  ]))
  assert.deepEqual(saidInSession(tab), ['tôi ly hôn', 'tôi ở Hàn Quốc'])
})

test('a blocked storage gives no lines and no remembered file', () => {
  assert.deepEqual(saidInSession(blocked), [])
  assert.deepEqual(saidInSession(null), [])
  assert.deepEqual(saidInSession(memory()), [])
  assert.equal(recall(SERVICE, blocked), null)
  assert.equal(recall(SERVICE, null), null)
  assert.doesNotThrow(() => remember(initial(SERVICE), blocked))
  const broken = memory()
  for (const text of ['not json', '[]', 'null', JSON.stringify({ [SERVICE]: { serviceCode: SERVICE } })]) {
    broken.setItem(FILE_KEY, text)
    broken.setItem('chat', text)
    assert.equal(recall(SERVICE, broken), null)
    assert.deepEqual(saidInSession(broken), [])
  }
})

test('remember then recall gives the same state back', () => {
  const tab = memory()
  const s = play(initial(SERVICE, { facts: { [FACT]: 'chua' } }), paper([{ field: 'holderName', value: 'Trần Văn H' }]), { type: 'tick', key: 'qd' }, { type: 'go', step: 3 })
  remember(s, tab)
  assert.equal(FILE_KEY, 'vnegov.ho-so')
  assert.deepEqual(recall(SERVICE, tab), s)
  assert.equal(recall('1.000894', tab), null)
})

test('five procedures are remembered, the oldest goes first', () => {
  const tab = memory()
  const codes = [1, 2, 3, 4, 5, 6].map((n) => `1.00000${n}`)
  for (const code of codes.slice(0, 5)) remember(initial(code), tab)
  remember(initial(codes[0]), tab)
  remember(initial(codes[5]), tab)
  assert.equal(recall(codes[1], tab), null)
  for (const code of [codes[0], ...codes.slice(2)]) assert.equal(recall(code, tab).serviceCode, code)
})

test('answerRows ticks an answered question and leaves a blank other case empty', () => {
  const questions = [{ id: FACT, question: 'Trước đây bạn đã từng kết hôn chưa?', options: [{ value: 'chua', label: 'Chưa từng' }, { value: 'ly-hon', label: 'Đã ly hôn' }] }]
  assert.deepEqual(answerRows(questions, initial(SERVICE)), [{ id: `q:${FACT}`, label: questions[0].question, value: '', state: 'empty', note: '' }])
  assert.equal(answerRows(questions, reduce(initial(SERVICE), { type: 'answer', fact: FACT, value: 'ly-hon' }))[0].value, 'Đã ly hôn')
  assert.equal(answerRows(questions, reduce(initial(SERVICE), { type: 'answer', fact: FACT, value: 'ly-hon' }))[0].state, 'kept')
  assert.equal(answerRows(questions, reduce(initial(SERVICE), { type: 'other', fact: FACT, text: '' }))[0].state, 'empty')
  assert.equal(answerRows(questions, reduce(initial(SERVICE), { type: 'other', fact: FACT, text: 'ly hôn ở Hàn' }))[0].value, 'Trường hợp khác: ly hôn ở Hàn')
})

test('a warning that names a paper type lands on that card only, one that names none on the card its title starts like', () => {
  const items = [{ key: 'a', docType: 'can-cuoc', title: 'Căn cước của người nam' }, { key: 'b', docType: 'can-cuoc-nu', title: 'Căn cước của người nữ' }, { key: 'c', docType: null, title: 'Hộ chiếu cũ' }]
  const typedIssue = { text: 'Căn cước chỉ có giá trị đến 2020.', papers: ['can-cuoc-nu'] }
  const loose = { text: 'Hộ chiếu cũ ghi sai.' }
  const alone = { text: 'Giấy lạ ghi sai.' }
  const { of, homeless } = issuesByCard(items, [typedIssue, loose, alone])
  assert.deepEqual(of(items[0]), [])
  assert.deepEqual(of(items[2]), [loose])
  assert.deepEqual(of(items[1]), [typedIssue])
  assert.deepEqual(homeless, [alone])
})

const OFFICE = [
  { kind: 'fact', id: 'muc-dich-truoc', label: 'Lần đầu?', text: 'Đúng' },
  { kind: 'other', id: FACT, label: 'Đã kết hôn chưa?', text: '  ly hôn ở nước ngoài với [đã ẩn] ' },
  { kind: 'paper', id: 'anh-1', label: 'Giấy chưa biết loại', text: 'Bản án nước ngoài' },
]
const typing = (...texts) => OFFICE.map((line, i) => (i === 0 ? line : { ...line, text: texts[i - 1] }))

test('the preview is asked with the situation only', () => {
  const s = play(initial(SERVICE), { type: 'answer', fact: 'muc-dich-truoc', value: 'dung' }, { type: 'other', fact: FACT, text: 'ly hôn' }, { type: 'editField', field: 'holderName', value: 'Nguyễn Văn Mẫu' })
  const asked = previewBody(body(s))
  assert.deepEqual(asked, { facts: { 'muc-dich-truoc': 'dung' }, others: { [FACT]: 'ly hôn' }, unknownPapers: [] })
})

test('only the boxes the citizen reads are sent to the department, as they read', () => {
  assert.deepEqual(officeLines(OFFICE), { facts: ['muc-dich-truoc'], others: { [FACT]: 'ly hôn ở nước ngoài với [đã ẩn]' }, papers: ['Bản án nước ngoài'] })
})

test('only the listed answers the dialog showed are named, so an answer withdrawn since a save stays behind', () => {
  assert.deepEqual(officeLines(OFFICE.slice(1)).facts, [])
})

test('an emptied box is left out', () => {
  assert.deepEqual(officeLines(typing('  ', 'Bản án')), { facts: ['muc-dich-truoc'], others: {}, papers: ['Bản án'] })
  assert.deepEqual(officeLines(typing('ly hôn', '')), { facts: ['muc-dich-truoc'], others: { [FACT]: 'ly hôn' }, papers: [] })
})

test('nothing is sent when every box is empty or one is over 200 characters', () => {
  assert.equal(officeProblem(OFFICE), '')
  assert.equal(officeProblem(typing('', 'Bản án')), '')
  // The server would write the unknown papers in their own words if nothing was sent.
  assert.equal(officeProblem(typing(' ', '')), 'Hãy mô tả điều bạn muốn hỏi cán bộ')
  assert.equal(officeProblem([OFFICE[0]]), 'Hãy mô tả điều bạn muốn hỏi cán bộ')
  assert.equal(officeProblem(typing('a'.repeat(200), '')), '')
  assert.equal(officeProblem(typing('a'.repeat(201), '')), 'Mỗi ô tối đa 200 ký tự. Hãy rút gọn ô dài hơn.')
})

test('the hidden segments of a line are told apart', () => {
  assert.deepEqual(maskedParts('Tôi tên [đã ẩn], gọi [đã ẩn]'), [{ text: 'Tôi tên ', hidden: false }, { text: '[đã ẩn]', hidden: true }, { text: ', gọi ', hidden: false }, { text: '[đã ẩn]', hidden: true }])
  assert.deepEqual(maskedParts('không có gì'), [{ text: 'không có gì', hidden: false }])
  assert.deepEqual(maskedParts(''), [])
})

test('a file keeps the code of its question once it is sent, saved or reopened', () => {
  const saved = play(initial(SERVICE), { type: 'saved', code: 'PCB-ABCD-12' })
  assert.equal('questionCode' in saved, false)
  const sent = play(saved, { type: 'sent', questionCode: 'HD-AAAA-BBBB' })
  assert.equal(sent.questionCode, 'HD-AAAA-BBBB')
  // A later save that names no question keeps it, and the code never goes into a body.
  const again = play(sent, { type: 'saved', code: 'PCB-ABCD-12' })
  assert.equal(again.questionCode, 'HD-AAAA-BBBB')
  assert.equal('questionCode' in body(again), false)
  assert.equal(play(saved, { type: 'saved', code: 'PCB-ABCD-12', questionCode: 'HD-CCCC-DDDD' }).questionCode, 'HD-CCCC-DDDD')
  const opened = play(initial(SERVICE), { type: 'loaded', precheck: { ...savedFile, questionCode: 'HD-EEEE-FFFF' }, checklist: { items: [], extraPapers: [] }, code: 'PCB-ABCD-12' })
  assert.equal(opened.questionCode, 'HD-EEEE-FFFF')
})

test('a cell with a value waiting for the citizen is not called empty', () => {
  const issues = [{ kind: 'field', step: 3, key: 'holderName', text: 'Tờ khai còn trống ô: Họ, chữ đệm và tên' }, { kind: 'paper', step: 2, key: 'x', text: 'Căn cước còn thiếu' }]
  const out = relabelPending(issues, ['holderName'])
  assert.equal(out[0].text, 'Tờ khai: ô Họ, chữ đệm và tên đang chờ bạn xác nhận')
  assert.equal(out[0].step, 3)
  assert.deepEqual(out[1], issues[1])
  assert.deepEqual(relabelPending(issues, []), issues)
})

test('waitingCells lists the cells the AI filled and the citizen has not confirmed', () => {
  let s = initial('1.004873')
  s = reduce(s, { type: 'fill', from: 'loi', values: [{ field: 'holderName', value: 'Lê Văn An' }, { field: 'purpose', value: 'Đăng ký kết hôn' }] })
  assert.deepEqual(waitingCells(s).sort(), ['holderName', 'purpose'])
  s = reduce(s, { type: 'confirmField', field: 'purpose' })
  assert.deepEqual(waitingCells(s), ['holderName'])
})

test('"Giữ tất cả ô đã điền" confirms every waiting cell at once', () => {
  let s = initial('1.004873')
  s = reduce(s, { type: 'fill', from: 'loi', values: [{ field: 'holderName', value: 'Lê Văn An' }, { field: 'purpose', value: 'Đăng ký kết hôn' }] })
  s = reduce(s, { type: 'confirmAll' })
  assert.deepEqual(waitingCells(s), [])
  assert.deepEqual(s.form, { holderName: 'Lê Văn An', purpose: 'Đăng ký kết hôn' })
})

test('a save of the body just checked keeps the read-aloud of that check', () => {
  const checked = { key: 'k1', res: { speech: { result: [{ token: 't' }] } } }
  assert.deepEqual(afterSave({ code: 'PCB-1', speech: [{ token: 's' }] }, checked, 'k1').speech, { result: [{ token: 't' }] })
  assert.deepEqual(afterSave({ code: 'PCB-1', speech: [{ token: 's' }] }, checked, 'k2').speech, [{ token: 's' }], 'another body: nothing borrowed')
  assert.deepEqual(afterSave({ code: 'PCB-1', speech: { result: [] } }, checked, 'k1').speech, { result: [] }, 'a save that brings its own wins')
})
