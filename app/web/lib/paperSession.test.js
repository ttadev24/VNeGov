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
import { FILE_KEY, GIAY_KEY, HOI_KEY, PHIEU_KEY, addPaper, checklistBody, clear, confirmed, conversationFor, earlierPapers, fieldIds, fillsForm, formBody, genericName, hasConversations, markNewConversation, paperTitle, papersForAsk, namedExtras, nextSource, rememberConversation, rememberSheet, rememberedProcedure, rememberedSheet, rememberedSheets, sheetBody } from './paperSession.js'

const memory = () => {
  const data = new Map()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k), data }
}
const cccd = { docType: 'can-cuoc', source: 'anh-1', fields: [{ id: 'holderName', value: 'Trần Thị Bình' }, { id: 'id_number', value: '079192000123' }] }

test('confirmed never includes field values', () => {
  const s = memory()
  addPaper(cccd, s)
  assert.deepEqual(confirmed(s), [{ docType: 'can-cuoc', source: 'anh-1' }])
  assert.doesNotMatch(JSON.stringify(confirmed(s)), /Bình|079192000123|holderName/)
})

test('formBody maps docType fields to x:fields ids', () => {
  const s = memory()
  addPaper(cccd, s)
  const values = formBody(['holderName', 'purpose', 'can-cuoc.holderName'], s)
  assert.equal(values.holderName, 'Trần Thị Bình')
  assert.equal(values['can-cuoc.holderName'], 'Trần Thị Bình')
  assert.equal('purpose' in values, false)
})

test('formBody takes the first paper that has the id', () => {
  const s = memory()
  addPaper(cccd, s)
  addPaper({ docType: 'giay-khai-sinh', source: 'anh-2', fields: [{ id: 'holderName', value: 'Người khác' }] }, s)
  assert.equal(formBody(['holderName'], s).holderName, 'Trần Thị Bình')
})

test('a second paper of the same type replaces the first and blank values are dropped', () => {
  const s = memory()
  addPaper(cccd, s)
  addPaper({ docType: 'can-cuoc', source: 'anh-2', fields: [{ id: 'holderName', value: '  ' }, { id: 'id_number', value: '1' }] }, s)
  assert.deepEqual(confirmed(s), [{ docType: 'can-cuoc', source: 'anh-2' }])
  assert.deepEqual(fieldIds(s), ['id_number'])
})

test('nextSource counts the photos, not the downloaded form', () => {
  const s = memory()
  assert.equal(nextSource(s), 'anh-1')
  addPaper(cccd, s)
  addPaper({ docType: 'to-khai', source: 'tai-xuong' }, s)
  assert.equal(nextSource(s), 'anh-2')
})

test('clear empties the session', () => {
  const s = memory()
  addPaper(cccd, s)
  clear(s)
  assert.equal(s.data.has(GIAY_KEY), false)
  assert.deepEqual(confirmed(s), [])
  assert.deepEqual(formBody(['holderName'], s), {})
})

test('clear() of the paper session removes the file too', () => {
  const s = memory()
  s.setItem(FILE_KEY, '{}')
  clear(s)
  assert.equal(s.data.has(FILE_KEY), false)
})

test('the sheet body carries the confirmed papers with their values for the checks', () => {
  const s = memory()
  addPaper(cccd, s)
  rememberConversation({ serviceCode: '1.004873', wardCode: '26740', facts: { a: true } }, s)
  assert.deepEqual(sheetBody('1.004873', s), {
    ...checklistBody('1.004873', s),
    papers: [{ source: 'anh-1', docType: 'can-cuoc', fields: cccd.fields }],
  })
  assert.deepEqual(sheetBody('1.001193', memory()).papers, [])
})

test('a tab remembers one sheet per procedure whatever papers it holds', () => {
  const s = memory()
  rememberSheet({ serviceCode: '1.004873', code: 'PCB-AAAA-BB' }, s)
  assert.equal(rememberedSheet('1.004873', s), 'PCB-AAAA-BB')
  assert.equal(rememberedSheet('1.001193', s), null)
  addPaper(cccd, s)
  addPaper({ docType: 'to-khai', source: 'tai-xuong' }, s)
  rememberConversation({ serviceCode: '1.004873', facts: { a: true } }, s)
  assert.equal(rememberedSheet('1.004873', s), 'PCB-AAAA-BB')
  rememberSheet({ serviceCode: '1.004873', code: 'PCB-CCCC-DD' }, s)
  assert.equal(rememberedSheet('1.004873', s), 'PCB-CCCC-DD')
  assert.doesNotMatch(s.getItem(PHIEU_KEY), /Bình|holderName|079192000123/)
})

test('the procedure of a remembered code is found', () => {
  const s = memory()
  rememberSheet({ serviceCode: '1.004873', code: 'PCB-AAAA-BB' }, s)
  rememberSheet({ serviceCode: '1.001193', code: 'PCB-CCCC-DD' }, s)
  assert.equal(rememberedProcedure('PCB-AAAA-BB', s), '1.004873')
  assert.equal(rememberedProcedure('PCB-CCCC-DD', s), '1.001193')
  assert.equal(rememberedProcedure('PCB-ZZZZ-ZZ', s), null)
  assert.equal(rememberedProcedure(null, s), null)
})

test('an old memo is read as no sheet', () => {
  const s = memory()
  s.setItem(PHIEU_KEY, JSON.stringify({ serviceCode: '1.004873', code: 'PCB-AAAA-BB', confirmed: [], facts: {} }))
  assert.equal(rememberedSheet('1.004873', s), null)
  assert.equal(rememberedProcedure('PCB-AAAA-BB', s), null)
  rememberSheet({ serviceCode: '1.001193', code: 'PCB-CCCC-DD' }, s)
  assert.deepEqual(JSON.parse(s.getItem(PHIEU_KEY)), { '1.001193': 'PCB-CCCC-DD' })
})

test('only the last five procedures are kept', () => {
  const s = memory()
  for (let i = 1; i <= 6; i++) rememberSheet({ serviceCode: `1.00000${i}`, code: `PCB-000${i}-AA` }, s)
  assert.equal(rememberedSheet('1.000001', s), null)
  assert.equal(rememberedSheet('1.000006', s), 'PCB-0006-AA')
  assert.equal(Object.keys(JSON.parse(s.getItem(PHIEU_KEY))).length, 5)
  rememberSheet({ serviceCode: '1.000002', code: 'PCB-0002-BB' }, s)
  rememberSheet({ serviceCode: '1.000007', code: 'PCB-0007-AA' }, s)
  assert.equal(rememberedSheet('1.000002', s), 'PCB-0002-BB', 'a procedure made again counts as the latest')
  assert.equal(rememberedSheet('1.000003', s), null)
})

test('facts from the conversation reach the checklist request', () => {
  const s = memory()
  addPaper(cccd, s)
  assert.deepEqual(checklistBody('1.004873', s), { serviceCode: '1.004873', facts: {}, confirmed: [{ docType: 'can-cuoc', source: 'anh-1' }] })
  rememberConversation({ serviceCode: '1.004873', wardCode: '26740', facts: { daTungKetHon: true, noiCuTru: 'cung-xa' } }, s)
  assert.deepEqual(checklistBody('1.004873', s), {
    serviceCode: '1.004873',
    wardCode: '26740',
    facts: { daTungKetHon: true, noiCuTru: 'cung-xa' },
    confirmed: [{ docType: 'can-cuoc', source: 'anh-1' }],
  })
  assert.deepEqual(conversationFor('1.001193', s), { facts: {} }) // another procedure starts clean
})

test('the conversation keeps only option values and a valid ward, and a later answer replaces the earlier facts', () => {
  const s = memory()
  rememberConversation({ serviceCode: '1.004873', wardCode: '26740', facts: { a: true, 'bad key!': 1, long: 'x'.repeat(101), obj: { x: 1 } } }, s)
  assert.deepEqual(conversationFor('1.004873', s), { wardCode: '26740', facts: { a: true } })
  rememberConversation({ serviceCode: '1.004873', wardCode: 'abc', facts: { b: false } }, s)
  assert.deepEqual(conversationFor('1.004873', s), { wardCode: '26740', facts: { b: false } })
  rememberConversation({ serviceCode: 'not-a-code', facts: { c: true } }, s)
  assert.equal(JSON.stringify(JSON.parse(s.getItem(HOI_KEY))).includes('not-a-code'), false)
})

test('clear also forgets the conversation', () => {
  const s = memory()
  rememberConversation({ serviceCode: '1.004873', facts: { a: true } }, s)
  clear(s)
  assert.deepEqual(conversationFor('1.004873', s), { facts: {} })
})

test('clear also forgets the remembered sheet', () => {
  const s = memory()
  rememberSheet({ serviceCode: '1.004873', code: 'PCB-AAAA-BB' }, s)
  clear(s)
  assert.equal(rememberedSheet('1.004873', s), null)
})

test('a broken or missing storage reads as empty and never throws', () => {
  const broken = { getItem: () => '{not json', setItem: () => { throw new Error('full') }, removeItem: () => { throw new Error('blocked') } }
  assert.deepEqual(confirmed(broken), [])
  assert.doesNotThrow(() => addPaper(cccd, broken))
  assert.doesNotThrow(() => clear(broken))
  assert.deepEqual(confirmed(undefined), [])
  assert.doesNotThrow(() => rememberConversation({ serviceCode: '1.004873', facts: { a: true } }, broken))
  assert.deepEqual(conversationFor('1.004873', broken), { facts: {} })
})

test('the form values are empty until a paper with values is confirmed: the downloaded form alone has none', () => {
  const storage = memory()
  assert.deepEqual(formBody(['holderName'], storage), {})
  addPaper({ docType: 'to-khai', source: 'tai-xuong' }, storage)
  assert.deepEqual(formBody(['holderName'], storage), {})
  addPaper(cccd, storage)
  assert.equal(formBody(['holderName'], storage).holderName, 'Trần Thị Bình')
})

const FORM_1004873 = ['holderName', 'holderBirthDate', 'id_number', 'purpose', 'purpose_detail']
const divorce = { docType: 'quyet-dinh-ly-hon', source: 'anh-1', fields: [{ id: 'issuer', value: 'Tòa án nhân dân Quận 1' }, { id: 'number', value: '47/2024/QĐST-HNGĐ' }, { id: 'partyName', value: 'Nguyễn Văn Mẫu' }] }

test('fillsForm: a divorce decision holds none of the fields of the 1.004873 form, so that form stays blank', () => {
  const storage = memory()
  addPaper(divorce, storage)
  assert.notDeepEqual(formBody(fieldIds(storage), storage), {}) // it has values, just none the form uses
  assert.equal(fillsForm(FORM_1004873, storage), false)
})

test('fillsForm: an ID card fills the 1.004873 form; a layout naming `docType.field` is matched too', () => {
  const storage = memory()
  addPaper(cccd, storage)
  assert.equal(fillsForm(FORM_1004873, storage), true)
  assert.equal(fillsForm(['can-cuoc.holderName'], storage), true)
})

test('fillsForm: no paper, or a sheet that names no form fields, is never called prefilled', () => {
  assert.equal(fillsForm(FORM_1004873, memory()), false)
  const storage = memory()
  addPaper(cccd, storage)
  assert.equal(fillsForm(undefined, storage), false)
  assert.equal(fillsForm([], storage), false)
})

test('formBody sends only the values the form uses: nothing at all for a blank form', () => {
  const storage = memory()
  addPaper(divorce, storage)
  assert.deepEqual(formBody(FORM_1004873, storage), {}) // "Tải tờ khai": the decision's values never leave the tab
  addPaper(cccd, storage)
  assert.deepEqual(formBody(FORM_1004873, storage), { holderName: 'Trần Thị Bình', id_number: '079192000123' })
  assert.deepEqual(formBody(['can-cuoc.holderName'], storage), { 'can-cuoc.holderName': 'Trần Thị Bình' })
  assert.deepEqual(formBody(undefined, storage), {})
})

test('confirmed hands the sheet a form by its type and source only, never its code', () => {
  const s = memory()
  addPaper(cccd, s)
  addPaper({ docType: 'to-khai', form: '1.004873', source: 'anh-2', fields: [{ id: 'purpose', value: 'Kết hôn' }] }, s)
  assert.deepEqual(confirmed(s), [{ docType: 'can-cuoc', source: 'anh-1' }, { docType: 'to-khai', source: 'anh-2' }])
})

test('earlierPapers skips a form kept without a valid code, and a code is kept only on a form', () => {
  const s = memory()
  addPaper({ docType: 'to-khai', source: 'anh-1', fields: [{ id: 'purpose', value: 'x' }] }, s)
  assert.deepEqual(earlierPapers(s), [])
  addPaper({ docType: 'to-khai', form: '../x', source: 'anh-2', fields: [{ id: 'purpose', value: 'x' }] }, s)
  assert.deepEqual(earlierPapers(s), [])
  addPaper({ docType: 'can-cuoc', form: '1.004873', source: 'anh-3', fields: [{ id: 'holderName', value: 'An' }] }, s)
  assert.deepEqual(earlierPapers(s), [{ source: 'anh-3', docType: 'can-cuoc', fields: [{ id: 'holderName', value: 'An' }] }])
})

test('earlierPapers hands the paper reply the confirmed papers with their source, a form under its own code', () => {
  const s = memory()
  addPaper(cccd, s)
  addPaper({ docType: 'to-khai', form: '1.004873', source: 'anh-2', fields: [{ id: 'purpose', value: 'Kết hôn' }] }, s)
  assert.deepEqual(earlierPapers(s), [
    { source: 'anh-1', docType: 'can-cuoc', fields: cccd.fields },
    { source: 'anh-2', docType: 'to-khai-1.004873', fields: [{ id: 'purpose', value: 'Kết hôn' }] },
  ])
  assert.deepEqual(earlierPapers(memory()), [])
  const codeless = memory()
  addPaper({ docType: 'to-khai', source: 'anh-3', fields: [{ id: 'purpose', value: 'x' }] }, codeless)
  assert.deepEqual(earlierPapers(codeless), [], 'a form kept without its code is left out')
})

const generic = (source, name, value = 'Trần Thị Bình') => ({ docType: 'giay-to-khac', name, source, fields: [{ id: 'f1', label: 'Họ và tên', value }, { id: 'f2', label: 'Xếp loại', value: ' ' }] })

test('generic papers are kept one per photo with their title and labels, and only types and sources reach the sheet', () => {
  const s = memory()
  addPaper(cccd, s)
  addPaper(generic('anh-2', 'Bằng tốt nghiệp'), s)
  addPaper(generic('anh-3', 'Biên lai'), s)
  addPaper(generic('anh-3', 'Biên lai thu phí', 'Lê Văn An'), s)
  assert.deepEqual(confirmed(s), [{ docType: 'can-cuoc', source: 'anh-1' }, { docType: 'giay-to-khac', source: 'anh-2' }, { docType: 'giay-to-khac', source: 'anh-3' }])
  assert.deepEqual(earlierPapers(s).slice(1), [
    { source: 'anh-2', docType: 'giay-to-khac', name: 'Bằng tốt nghiệp', fields: [{ id: 'f1', label: 'Họ và tên', value: 'Trần Thị Bình' }] },
    { source: 'anh-3', docType: 'giay-to-khac', name: 'Biên lai thu phí', fields: [{ id: 'f1', label: 'Họ và tên', value: 'Lê Văn An' }] },
  ])
  assert.equal(genericName('anh-2', s), 'Bằng tốt nghiệp')
  assert.equal(genericName('anh-1', s), null, 'a catalogue paper is named by the sheet')
  assert.equal(genericName('anh-9', s), null)
  const extras = [{ docType: 'giay-to-khac', name: 'Giấy tờ khác', source: 'anh-2' }, { docType: 'giay-to-khac', name: 'Giấy tờ khác', source: 'anh-7' }, { docType: 'can-cuoc', name: 'Căn cước', source: 'anh-3' }]
  assert.deepEqual(namedExtras(extras, s).map((p) => p.name), ['Bằng tốt nghiệp', 'Giấy tờ khác', 'Căn cước'], 'a sheet opened elsewhere keeps the type name')
  assert.deepEqual(namedExtras(undefined, s), [])
})

test('formBody keeps the form\'s fields however many fields the confirmed papers hold', () => {
  const s = memory()
  const types = JSON.parse(readFileSync(new URL('../../data/doc-types.json', import.meta.url), 'utf8'))
  let n = 1
  for (const code of ['giay-chung-nhan-ket-hon', 'van-ban-uy-quyen', 'giay-chung-nhan-quyen-su-dung-dat', 'the-bao-hiem-y-te', 'giay-phep-lai-xe', 'can-cuoc']) {
    const fields = types.find((t) => t.code === code).fields.map((f) => ({ id: f.id, value: `${code}-${f.id}` }))
    addPaper({ docType: code, source: `anh-${n++}`, fields }, s)
  }
  assert.deepEqual(formBody(['holderName', 'holderBirthDate', 'id_number'], s), { holderName: 'can-cuoc-holderName', holderBirthDate: 'can-cuoc-holderBirthDate', id_number: 'can-cuoc-id_number' })
})

test('the form takes the applicant from the căn cước, then the passport, before any other paper confirmed earlier', () => {
  const s = memory()
  addPaper({ docType: 'giay-khai-sinh', source: 'anh-1', fields: [{ id: 'holderName', value: 'Con' }, { id: 'id_number', value: '079220000001' }] }, s)
  addPaper({ docType: 'ho-chieu', source: 'anh-2', fields: [{ id: 'id_number', value: '079190000002' }] }, s)
  assert.equal(formBody(['id_number'], s).id_number, '079190000002')
  addPaper({ docType: 'can-cuoc', source: 'anh-3', fields: [{ id: 'holderName', value: 'Mẹ' }, { id: 'id_number', value: '079190000003' }] }, s)
  assert.deepEqual(formBody(['holderName', 'id_number', 'giay-khai-sinh.holderName'], s), { holderName: 'Mẹ', id_number: '079190000003', 'giay-khai-sinh.holderName': 'Con' })
})

test('a generic paper never fills the declaration form: its ids are the server\'s f1, f2...', () => {
  const s = memory()
  addPaper(generic('anh-1', 'Bằng tốt nghiệp'), s)
  assert.deepEqual(fieldIds(s), [])
  assert.deepEqual(formBody(['f1'], s), {})
})

test('rememberedSheets lists the sheets of this tab', () => {
  const s = memory()
  assert.deepEqual(rememberedSheets(s), [])
  rememberSheet({ serviceCode: '1.004873', code: 'PCB-AAAA-BB' }, s)
  rememberSheet({ serviceCode: '1.001193', code: 'PCB-CCCC-DD' }, s)
  assert.deepEqual(rememberedSheets(s), [{ serviceCode: '1.004873', code: 'PCB-AAAA-BB' }, { serviceCode: '1.001193', code: 'PCB-CCCC-DD' }])
})

test('hasConversations tells whether the conversation memo holds a procedure', () => {
  const s = memory()
  assert.equal(hasConversations(s), false)
  rememberConversation({ serviceCode: '1.004873', wardCode: '26734', facts: { 'da-ket-hon': true } }, s)
  assert.equal(hasConversations(s), true)
  s.setItem(HOI_KEY, 'not json')
  assert.equal(hasConversations(s), false, 'a broken memo counts as empty')
  s.setItem(HOI_KEY, '{}')
  assert.equal(hasConversations(s), false)
  assert.equal(hasConversations(null), false, 'blocked storage counts as empty')
})

test('papers confirmed before a new conversation are not sent with its questions', () => {
  const s = memory()
  addPaper({ docType: 'quyet-dinh-ly-hon', source: 'anh-1', fields: [{ id: 'number', value: '47/2024' }] }, s)
  markNewConversation(s)
  addPaper({ docType: 'can-cuoc', source: 'anh-2', fields: [{ id: 'holderName', value: 'Lê Văn An' }] }, s)
  assert.deepEqual(papersForAsk(s).map((p) => p.source), ['anh-2'])
  assert.deepEqual(earlierPapers(s).map((p) => p.source), ['anh-1', 'anh-2'], 'the reply and the sheet still see every paper')
})

test('a second new conversation also leaves out the papers of the one before it', () => {
  const s = memory()
  addPaper({ docType: 'quyet-dinh-ly-hon', source: 'anh-1', fields: [{ id: 'number', value: '47/2024' }] }, s)
  markNewConversation(s)
  addPaper({ ...cccd, source: 'anh-2' }, s)
  markNewConversation(s)
  assert.deepEqual(papersForAsk(s), [])
})

test('every confirmed paper keeps its printed title', () => {
  const s = memory()
  addPaper({ docType: 'quyet-dinh-ly-hon', source: 'anh-1', name: 'Bản án/Quyết định ly hôn', fields: [] }, s)
  assert.equal(paperTitle('anh-1', s), 'Bản án/Quyết định ly hôn')
  assert.equal(paperTitle('anh-9', s), null)
})
