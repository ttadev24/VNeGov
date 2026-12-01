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
import { DEFAULT_PROMPT, errorText, extractCode, intakeReducer, intakeStart, isBusyRun, request, transcript, unsent } from './agentIntake.js'

const NO_CODE = 'Chào bạn. Bạn muốn dựng thủ tục nào? Gõ mã thủ tục (ví dụ 1.004873), rồi thả các tài liệu bạn có vào đây.'
const MISSING = 'Bạn cho mình mã thủ tục nhé (ví dụ 1.004873).'
const send = (text, files = []) => ({ type: 'send', text, files })
const run = (state, ...actions) => actions.reduce(intakeReducer, state)
const FILES = [{ name: 'to-khai.docx', label: 'to-khai' }, { name: 'qd.pdf', label: 'quyet-dinh' }]

test('extractCode takes the first catalogue code out of the sentence', () => {
  assert.deepEqual(extractCode('1.004873'), { code: '1.004873', rest: '' })
  assert.deepEqual(extractCode('Mã 9.000001, dựng từ 2 tệp này'), { code: '9.000001', rest: 'dựng từ 2 tệp này' })
  assert.deepEqual(extractCode('1.004873 và 2.000635'), { code: '1.004873', rest: 'và 2.000635' })
  assert.deepEqual(extractCode('dựng giúp tôi'), { code: null, rest: 'dựng giúp tôi' })
})
test('extractCode drops «mã» and «thủ tục» before the code and tidies what is left', () => {
  assert.deepEqual(extractCode('Dựng  thủ tục mã: 1.004873, từ\ntệp này'), { code: '1.004873', rest: 'Dựng, từ tệp này' })
  assert.deepEqual(extractCode('Dựng giúp mình Thủ tục 1.004873.'.normalize('NFD')), { code: '1.004873', rest: 'Dựng giúp mình' })
  assert.equal(extractCode('số 11.0048731 và 123.004873').code, null)
})
test('extractCode takes no code that has a letter in it or glued to it', () => {
  assert.equal(extractCode('mã 1.00487a dựng').code, null)
  assert.equal(extractCode('abc1.004873').code, null)
  assert.equal(extractCode('1.004873abc').code, null)
})

test('a new procedure asks the code, looks it up, asks name and place, then is ready', () => {
  let s = intakeStart({})
  assert.equal(s.says.at(-1), NO_CODE)
  s = run(s, send('dựng giúp tôi'))
  assert.equal(s.phase, 'code')
  assert.equal(s.says.at(-1), MISSING)
  s = run(s, send('9.000001 dựng từ 2 tệp', FILES))
  assert.equal(s.phase, 'lookup')
  assert.equal(s.code, '9.000001')
  s = run(s, { type: 'looked', found: false })
  assert.equal(s.phase, 'name')
  assert.equal(s.says.at(-1), 'Mã 9.000001 chưa có trong danh mục quốc gia. Bạn vẫn dựng được. Thủ tục tên là gì?')
  s = run(s, send('Cấp bản sao trích lục hộ tịch'))
  assert.equal(s.phase, 'place')
  assert.equal(s.says.at(-1), 'Hồ sơ nộp ở đâu?')
  s = run(s, { type: 'place', jurisdiction: 'bat-ky' })
  assert.equal(s.phase, 'ready')
  assert.deepEqual(request(s), {
    code: '9.000001', body: { prompt: 'dựng từ 2 tệp', name: 'Cấp bản sao trích lục hộ tịch', jurisdiction: 'bat-ky' }, files: FILES,
  })
})
test('a catalogue code is ready after the lookup', () => {
  const s = run(intakeStart({}), send('1.004873'), { type: 'looked', found: true })
  assert.equal(s.phase, 'ready')
  assert.deepEqual(request(s), { code: '1.004873', body: { prompt: DEFAULT_PROMPT }, files: [] })
  assert.equal(DEFAULT_PROMPT, 'Dựng thủ tục từ các tệp này')
})
test('files sent before the code go with the run', () => {
  const s = run(intakeStart({}), send('dựng giúp tôi', [FILES[0]]), send('1.004873', [FILES[1]]), { type: 'looked', found: true })
  assert.deepEqual(request(s).files, FILES)
})
test('a newer form from a later message wins and the assistant names the file that changed', () => {
  const older = { name: 'quy-trinh-a.docx', label: 'to-khai' }
  const newer = { name: 'mau-moi.docx', label: 'to-khai' }
  const s = run(intakeStart({}), send('dựng giúp tôi', [older]), send('đây là bản đúng', [newer]))
  assert.deepEqual(s.files, [{ ...older, label: 'quy-trinh' }, newer])
  assert.deepEqual(s.says.slice(-2), ['«quy-trinh-a.docx» không còn là «Mẫu tờ khai»: bạn chỉ gửi được một mẫu tờ khai.', MISSING])
})
test('a sixth file from a later message is refused with its sentence', () => {
  const six = ['1.docx', '2.pdf', '3.pdf', '4.pdf', '5.pdf', 'mau.docx']
    .map((name) => ({ name, label: name.endsWith('.docx') ? 'to-khai' : 'quyet-dinh' }))
  const s = run(intakeStart({}), send('dựng giúp tôi', six.slice(0, 3)), send('1.004873', six.slice(3)))
  assert.equal(s.phase, 'lookup')
  assert.deepEqual(s.files, six.slice(0, 5)) // a refused form takes the label from no file
  assert.deepEqual(s.says.slice(-2), [MISSING, 'Tối đa 5 tệp.'])
})

test('an opened procedure skips the code', () => {
  const start = intakeStart({ code: '1.004873', name: 'Cấp giấy xác nhận…' })
  assert.equal(start.says.at(-1), 'Mình dựng tiếp thủ tục 1.004873 Cấp giấy xác nhận…. Bạn thả tài liệu vào đây, rồi nói mình cần làm gì.')
  const s = run(start, send('Phác quy trình'))
  assert.equal(s.phase, 'ready')
  assert.deepEqual(request(s), { code: '1.004873', body: { prompt: 'Phác quy trình' }, files: [] })
})
test('an opened procedure keeps its own code and strips it from the prompt', () => {
  const start = intakeStart({ code: '2.000635', name: 'Cấp bản sao' })
  assert.equal(request(run(start, send('2.000635 Dựng thủ tục từ hai tệp mẫu này'))).body.prompt, 'Dựng thủ tục từ hai tệp mẫu này')
  assert.equal(request(run(start, send('  '))).body.prompt, DEFAULT_PROMPT)
  const other = run(start, send('làm giống 1.004873'))
  assert.equal(other.code, '2.000635')
  assert.equal(request(other).body.prompt, 'làm giống 1.004873')
})
test('a name over 300 characters is asked again', () => {
  const asked = run(intakeStart({}), send('9.000001'), { type: 'looked', found: false })
  const s = run(asked, send('a'.repeat(301)))
  assert.equal(s.phase, 'name')
  assert.equal(s.says.at(-1), 'Tên thủ tục cần dưới 300 ký tự.')
  assert.equal(run(s, send('a'.repeat(300))).phase, 'place')
})
test('an empty name or typed place is asked again', () => {
  const asked = run(intakeStart({}), send('9.000001'), { type: 'looked', found: false })
  const empty = run(asked, send(' ', FILES))
  assert.equal(empty.phase, 'name')
  assert.equal(empty.says.at(-1), asked.says.at(-1))
  assert.deepEqual(empty.files, FILES)
  const typed = run(empty, send('Cấp bản sao'), send('ở phường'))
  assert.equal(typed.phase, 'place')
  assert.equal(typed.says.at(-1), 'Hồ sơ nộp ở đâu?')
})
test('a failure says the message and takes the message again', () => {
  const failed = { type: 'failed', message: 'Tệp đã hết hạn giữ, hãy thả lại tệp' }
  const typed = run(intakeStart({}), send('1.004873', FILES), { type: 'looked', found: true }, failed)
  assert.equal(typed.says.at(-1), failed.message)
  assert.equal(typed.phase, 'code')
  assert.equal(typed.code, null) // a typed code is looked up again
  assert.deepEqual(typed.files, []) // the message was not sent, so sending it again must not double the files
  assert.deepEqual(request(run(typed, send('1.004873', FILES), { type: 'looked', found: true })).files, FILES)
  const opened = run(intakeStart({ code: '2.000635', name: 'Cấp bản sao' }), send('Phác quy trình'), failed)
  assert.equal(run(opened, send('Phác lại')).phase, 'ready')
})
test('a message or answer that comes at the wrong moment changes nothing', () => {
  const looking = run(intakeStart({}), send('1.004873'))
  assert.equal(run(looking, send('2.000635')), looking)
  assert.equal(run(looking, { type: 'place', jurisdiction: 'bat-ky' }), looking)
  const start = intakeStart({})
  assert.equal(run(start, { type: 'looked', found: true }), start)
})

test('words typed before the code are the prompt when the code comes alone', () => {
  const asked = run(intakeStart({}), send('dựng giúp tôi từ hai tệp'), send(' ', [FILES[0]]))
  assert.equal(request(run(asked, send('mã 1.004873'))).body.prompt, 'dựng giúp tôi từ hai tệp')
  assert.equal(request(run(asked, send('1.004873 chỉ phác quy trình'))).body.prompt, 'chỉ phác quy trình')
})
test('the greeting of a procedure without a name yet says no «null»', () => {
  assert.equal(intakeStart({ code: '1.004873' }).says[0], 'Mình dựng tiếp thủ tục 1.004873. Bạn thả tài liệu vào đây, rồi nói mình cần làm gì.')
})
test('a failure outside a lookup or a start changes nothing', () => {
  const failed = { type: 'failed', message: 'Lỗi 500' }
  const asked = run(intakeStart({}), send('9.000001'), { type: 'looked', found: false })
  assert.equal(run(asked, failed), asked)
  const start = intakeStart({})
  assert.equal(run(start, failed), start)
})
test('unsent gives the message back so that sending it again asks for the same run', () => {
  const ready = run(intakeStart({}), send('9.000001 dựng từ 2 tệp', FILES))
  assert.deepEqual(unsent(ready), { text: '9.000001 dựng từ 2 tệp', files: FILES })
  assert.deepEqual(unsent(run(intakeStart({}), send('1.004873'))), { text: '1.004873', files: [] })
  const opened = intakeStart({ code: '2.000635' })
  assert.deepEqual(unsent(run(opened, send('Phác quy trình'))), { text: 'Phác quy trình', files: [] })
  assert.deepEqual(unsent(run(opened, send('', FILES))), { text: '', files: FILES })
  assert.deepEqual(unsent(run(opened, send('2.000635'))), { text: '2.000635', files: [] })
})
test('the transcript puts each message of the officer before the answer to it', () => {
  const s = run(intakeStart({}), send('dựng giúp tôi', [FILES[0]]), send('9.000001'), { type: 'looked', found: false },
    send('Cấp bản sao'), { type: 'place', jurisdiction: 'bat-ky' })
  assert.deepEqual(transcript(s).map((t) => [t.me, t.text]), [
    [false, NO_CODE],
    [true, 'dựng giúp tôi'],
    [false, MISSING],
    [true, '9.000001'],
    [false, 'Mã 9.000001 chưa có trong danh mục quốc gia. Bạn vẫn dựng được. Thủ tục tên là gì?'],
    [true, 'Cấp bản sao'],
    [false, 'Hồ sơ nộp ở đâu?'],
    [true, 'Bất kỳ đâu'],
  ])
  assert.deepEqual(transcript(s)[1].files, [FILES[0]])
  assert.deepEqual(transcript(s)[3].files, [])
})
test('a sent file shows the label it has now, and keeps it when the message fails', () => {
  const older = { name: 'quy-trinh-a.docx', label: 'to-khai' }
  const newer = { name: 'mau-moi.docx', label: 'to-khai' }
  const s = run(intakeStart({}), send('dựng giúp tôi', [older]), send('1.004873', [newer]))
  assert.deepEqual(transcript(s)[1].files, [{ ...older, label: 'quy-trinh' }])
  const failed = run(s, { type: 'failed', message: 'Lỗi 500' })
  assert.deepEqual(transcript(failed)[1].files, [{ ...older, label: 'quy-trinh' }])
  assert.deepEqual(transcript(failed)[3].files, [newer])
  assert.equal(transcript(failed).at(-1).text, 'Lỗi 500')
})
test('files still in the box when the place is chosen go with the run', () => {
  const asked = run(intakeStart({}), send('9.000001', [FILES[0]]), { type: 'looked', found: false }, send('Cấp bản sao'))
  const s = run(asked, { type: 'place', jurisdiction: 'noi-cu-tru', files: [FILES[1]] })
  assert.deepEqual(request(s).files, FILES)
  assert.deepEqual(transcript(s).at(-1), { me: true, text: 'Nơi cư trú', files: [FILES[1]] })
})
test('isBusyRun is the 409 of a run already going, not another refusal', () => {
  assert.equal(isBusyRun({ status: 409, message: 'Đang có một lượt chạy cho thủ tục này' }), true)
  assert.equal(isBusyRun({ status: 409, message: 'Thủ tục có phần đang chờ duyệt' }), false)
  assert.equal(isBusyRun({ status: 400, message: 'Đang có một lượt chạy cho thủ tục này' }), false)
})

test('a request the browser could not send at all is said in Vietnamese, and every other error keeps its words', () => {
  // fetch() rejects with a TypeError, whose English words («Failed to fetch») mean nothing to the officer.
  assert.equal(errorText(new TypeError('Failed to fetch')), 'Không kết nối được máy chủ. Bạn kiểm tra mạng rồi thử lại.')
  assert.equal(errorText(Object.assign(new Error('Đang có một lượt chạy cho thủ tục này'), { status: 409 })), 'Đang có một lượt chạy cho thủ tục này')
  // A sentence of the page itself has no status either.
  assert.equal(errorText(new Error('Không còn thấy lượt đang chạy. Bạn gửi lại tin nhắn nhé.')), 'Không còn thấy lượt đang chạy. Bạn gửi lại tin nhắn nhé.')
})
