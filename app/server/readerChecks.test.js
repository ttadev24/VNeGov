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
import { FIELD_ID, RESERVED } from './designer.js'
import { extractText } from './docText.js'
import {
  checkField, checkPaper, cleanLabel, cleanText, fieldIds, finishItems, hasExpression, noBars, normalizeField, normText, quoteSpan,
} from './readerChecks.js'

const LONG_QUOTE = 'Nhận hồ sơ, viết Phiếu tiếp nhận và hẹn trả kết quả; chuyển hồ sơ cho công chức Tư pháp - Hộ tịch'
const mk = (...texts) => texts.map((text, i) => ({ n: i + 1, p: 1, text }))

test('normText and noBars', () => {
  assert.equal(normText('  a \n\t b  '), 'a b')
  assert.equal(normText('é'), 'é')
  assert.equal(noBars('a | b'), 'a b')
  assert.equal(noBars('a|b'), 'a|b')
})

test('quoteSpan: verbatim on one line, ignoring spacing', () => {
  const lines = mk('Điều 1', 'Công chức   nhận hồ sơ', 'Điều 2')
  assert.deepEqual(quoteSpan('nhận hồ sơ', lines), { status: 'verbatim', span: { from: 2, to: 2 } })
})

test('quoteSpan: a quote with a cell bar is still verbatim', () => {
  const lines = mk('B1 Nhận hồ sơ | Công chức | 0,5 giờ')
  assert.equal(quoteSpan('Nhận hồ sơ | Công chức', lines).status, 'verbatim')
  assert.equal(quoteSpan('Nhận hồ sơ Công chức', lines).status, 'verbatim')
})

test('quoteSpan: a quote across two lines gives both line numbers', () => {
  const lines = mk('x', 'Nhận hồ sơ và', 'viết phiếu', 'y')
  assert.deepEqual(quoteSpan('hồ sơ và viết phiếu', lines), { status: 'verbatim', span: { from: 2, to: 3 } })
})

test('quoteSpan: words interleaved by a wrapped table cell are rebuilt', () => {
  const lines = mk('B1 Nhận hồ sơ, viết Phiếu tiếp nhận và | Công chức Bộ phận | 0,5 giờ làm', 'trả kết quả | Một cửa | việc')
  const r = quoteSpan('Nhận hồ sơ, viết Phiếu tiếp nhận và trả kết quả', lines)
  assert.deepEqual(r, { status: 'rebuilt', span: { from: 1, to: 2 } })
})

test('quoteSpan: different case is rebuilt, swapped words and far-apart words are missing', () => {
  const lines = mk('Nhận hồ sơ của công dân')
  assert.equal(quoteSpan('NHẬN HỒ SƠ', lines).status, 'rebuilt')
  assert.deepEqual(quoteSpan('sơ hồ nhận', lines), { status: 'missing', span: null })
  const far = mk(`alpha ${'x '.repeat(20)}beta`)
  assert.equal(quoteSpan('alpha beta', far).status, 'missing')
  const near = mk(`alpha ${'x '.repeat(12)}beta`)
  assert.equal(quoteSpan('alpha beta', near).status, 'rebuilt')
})

test('quoteSpan: empty or punctuation-only is missing', () => {
  const lines = mk('abc ... def')
  assert.deepEqual(quoteSpan('', lines), { status: 'missing', span: null })
  assert.deepEqual(quoteSpan(' ... ; ', lines), { status: 'missing', span: null })
  assert.deepEqual(quoteSpan(undefined, lines), { status: 'missing', span: null })
})

test('quoteSpan: first match from fromLine, else from the top', () => {
  const lines = mk('đóng dấu', 'giữa', 'đóng dấu', 'cuối')
  assert.equal(quoteSpan('đóng dấu', lines).span.from, 1)
  assert.equal(quoteSpan('đóng dấu', lines, 2).span.from, 3)
  assert.equal(quoteSpan('đóng dấu', lines, 4).span.from, 1)
  assert.equal(quoteSpan('ĐÓNG DẤU', lines, 2).span.from, 3)
})

test('fieldIds', () => {
  assert.deepEqual(fieldIds(['Họ, chữ đệm, tên (Bên nữ)', 'Họ, chữ đệm, tên (Bên nam)']), ['hoChuDemTenBenNu', 'hoChuDemTenBenNam'])
  const [long] = fieldIds([`${'Nơi cư trú hiện tại của công dân '.repeat(2)}(Bên nữ)`])
  assert.ok(long.endsWith('BenNu') && long.length <= 31, long)
  assert.deepEqual(fieldIds(['Ghi chú'], ['ghiChu']), ['ghiChu2'])
  assert.deepEqual(fieldIds(['Ghi chú', 'Ghi chú']), ['ghiChu', 'ghiChu2'])
})

test('fieldIds: valid, never reserved, fallbacks', () => {
  const ids = fieldIds(['holder name', 'Initiator', 'a', '', '2024 năm', '!!!', 'Đ'.repeat(80)])
  for (const id of ids) {
    assert.match(id, /^[a-zA-Z][a-zA-Z0-9_]{1,30}$/)
    assert.ok(!RESERVED.includes(id), id)
  }
  assert.equal(ids[0], 'holderName', 'holderName is no longer a system field')
  assert.equal(ids[1], 'initiator2', 'a reserved id gets a number')
  assert.equal(ids[2], 'truong')
  assert.equal(ids[3], 'truong2')
  assert.equal(ids[4], 'truong2024Nam')
  assert.equal(new Set(ids).size, ids.length)
})

test('cleanText and hasExpression', () => {
  assert.deepEqual(cleanText('a\u0007b', 80), { text: 'ab', cut: false })
  assert.deepEqual(cleanText('  Tên   bước ', 80), { text: 'Tên bước', cut: false })
  const r = cleanText('x'.repeat(100), 80)
  assert.equal(r.text.length, 80)
  assert.equal(r.cut, true)
  assert.equal(hasExpression('Đặt tên ${process.exit()}'), true)
  assert.equal(hasExpression('Đặt #{x}'), true)
  assert.equal(hasExpression('$\u0001{x}'), true)
  assert.equal(hasExpression('$ {'), false)
})

const weird = ['', ' ', '123', 'đ', '\u0301\u0302', '😀😀', 'x'.repeat(200), 'svc', 'SVC thử', 'svc-svc-svc', 'issue', 'start', 'xac-minh', 'Xác minh', 'supplement', 'end-approved',
  'Ghi chú', 'Ghi chú', 'Ghi chú (' + 'b'.repeat(40) + ')', 'Ghi chú (' + 'b'.repeat(40) + ')', `${'a'.repeat(60)} (Bên nữ)`, '(Bên nữ)', '()', 'a', '9', 'holder name', 'result', 'Quá trình (2)', '$%^&*', 'a_b']

test('fieldIds: every output is valid, free, unique for odd input', () => {
  for (const names of [weird, [...weird].reverse(), [...weird, ...weird]]) {
    const ids = fieldIds(names)
    assert.equal(ids.length, names.length)
    assert.equal(new Set(ids).size, ids.length)
    for (const id of ids) assert.ok(FIELD_ID.test(id) && !RESERVED.includes(id), id)
  }
  assert.ok(fieldIds(['Ghi chú (' + 'b'.repeat(40) + ')'])[0].length <= 31)
})

test('cleanText removes invisible and invalid characters', () => {
  for (const [name, bad] of [['format', 'a\u200Bb\u202Ec\u00ADd\u2066e'], ['noncharacter', 'a\uFFFEb\uFFFFc'], ['lone surrogate', 'a\uD800b\uDC00c'], ['control', 'a\u0000b\u007Fc\u0085d']]) {
    const t = cleanText(bad, 80).text
    assert.match(t, /^[a-e]+$/, name)
  }
  assert.equal(cleanText('Nguyễn 😀 Văn', 80).text, 'Nguyễn 😀 Văn')
})

test('hasExpression sees through hidden characters', () => {
  assert.equal(hasExpression('$\u200B{x}'), true)
  assert.equal(hasExpression('#\u202E{x}'), true)
  assert.equal(hasExpression('$\uFFFF{x}'), true)
})

const sampleLines = async (file) => (await extractText(await readFile(new URL(`../eval/docs/${file}`, import.meta.url)),
  file.endsWith('.pdf') ? 'pdf' : 'docx', { timeoutMs: 20000, maxPages: 50 })).lines
const codesOf = (item) => item.flags.map((f) => f.code)
const flag = (item, code) => item.flags.find((f) => f.code === code)
const field = (quote, label = 'Nhận') => ({ label, type: 'text', required: false, quote })
const ctx = (lines, index, fromLine) => ({ lines, index, fromLine, nextFrom: Infinity })

test('a short quote counts only when its words stand together in the text', async () => {
  const lines = await sampleLines('qt1-khai-sinh-ha-noi.pdf')
  // Three or four common words in order within the window are rebuilt by quoteSpan, but prove nothing.
  assert.equal(quoteSpan('hồ sơ kết quả', lines).status, 'rebuilt')
  const short = checkField(field('hồ sơ kết quả'), ctx(lines, 0, 1))
  assert.equal(short.quoteStatus, 'missing')
  assert.match(flag(short, 'quote-missing').message, /ngắn/)
  // Only the letter case differs: the words stand together, so it is evidence.
  const cased = checkField(field('trình lãnh đạo', 'Trình ký'), ctx(lines, 3, 17))
  assert.equal(cased.quoteStatus, 'rebuilt')
  assert.deepEqual(cased.span, { from: 22, to: 22 })
  // A long honest quote across wrapped cells stays rebuilt.
  const long = checkField(field(LONG_QUOTE), ctx(lines, 0, 1))
  assert.equal(long.quoteStatus, 'rebuilt')
  assert.deepEqual(long.flags, [])
})

test('the word minimum for a scattered quote: five words are not enough, six are', async () => {
  const lines = await sampleLines('qt1-khai-sinh-ha-noi.pdf')
  // Five words picked from lines 9-10 in order, never side by side.
  assert.equal(quoteSpan('nhận hồ sơ kết quả', lines).status, 'rebuilt')
  assert.equal(checkField(field('nhận hồ sơ kết quả'), ctx(lines, 4, 22)).quoteStatus, 'missing')
  // Six words of one cell cut by the hours and result cells (lines 24-25): an honest quote that only rebuilding finds.
  const honest = checkField(field('Chủ tịch hoặc Phó Chủ tịch', 'Ký Giấy khai sinh'), ctx(lines, 4, 22))
  assert.deepEqual([honest.quoteStatus, honest.span, honest.flags], ['rebuilt', { from: 24, to: 25 }, []])
})

test('a scattered quote is placed at its tightest match, not at an earlier scatter (qt1 B1)', async () => {
  const lines = await sampleLines('qt1-khai-sinh-ha-noi.pdf')
  // "nhận … hồ sơ … viết" from line 9 on also fits the window, but the cell itself is lines 14-16.
  assert.deepEqual(quoteSpan(LONG_QUOTE, lines), { status: 'rebuilt', span: { from: 14, to: 16 } })
})

test('a lower-case quote finds its own row, not an earlier scatter of the same words (qt1 B5, qt5 row 5)', async () => {
  const qt1 = await sampleLines('qt1-khai-sinh-ha-noi.pdf')
  // "ký Giấy" on line 22 starts a scatter of the same words over lines 22-25; the row of B5 is the tight match.
  assert.equal(quoteSpan('ký giấy khai sinh chủ tịch', qt1, 22).span.from, 24)
  const b5 = checkField(field('ký giấy khai sinh chủ tịch', 'Ký'), ctx(qt1, 4, 22))
  assert.deepEqual([b5.span, b5.flags], [{ from: 24, to: 24 }, []])
  const qt5 = await sampleLines('qt5-khai-sinh-o-gop.docx')
  const r5 = checkField(field('ký giấy khai sinh', 'Ký'), ctx(qt5, 4, 10))
  assert.deepEqual([r5.span, r5.flags], [{ from: 12, to: 12 }, []])
})

test('normalizeField and checkField', () => {
  assert.equal(normalizeField({ type: 'text' }), null)
  assert.equal(normalizeField({ label: 'Tên', type: 'image' }), null)
  assert.deepEqual(normalizeField({ label: 'Tên', type: 'text', required: 'yes', quote: 'Tên' }), { label: 'Tên', type: 'text', required: false, quote: 'Tên' })
  assert.deepEqual(normalizeField({ label: 'Giới tính', type: 'choice', required: true, options: ['Nam', 1, ' Nữ '] }).options, ['Nam', 'Nữ'])
  const lines = mk('Giới tính (*): ☐ Nam ☐ Nữ', 'Họ, chữ đệm, tên (*): ....')
  const ctx = (index) => ({ lines, rows: [], index, fromLine: 1, nextFrom: Infinity })
  const choice = checkField({ label: 'Giới tính', type: 'choice', required: true, quote: 'Giới tính (*): ☐ Nam ☐ Nữ' }, ctx(0))
  assert.deepEqual([choice.key, choice.kind, choice.quoteStatus, codesOf(choice)], ['f1', 'field', 'verbatim', ['choice-options']])
  assert.deepEqual(choice.value, { id: 'gioiTinh', label: 'Giới tính', type: 'choice', required: true })
  const ok = checkField({ label: 'Giới tính', type: 'choice', required: true, options: ['Nam', 'Nữ'], quote: 'Giới tính (*): ☐ Nam ☐ Nữ' }, ctx(0))
  assert.deepEqual([ok.value.options, ok.flags], [['Nam', 'Nữ'], []])
  const bad = checkField({ label: '#{x} '.repeat(60), type: 'text', required: false, quote: 'không có' }, ctx(1))
  assert.deepEqual(codesOf(bad), ['name-expression', 'name-cut', 'quote-missing'])
})

test('finishItems: field ids over the whole form', () => {
  const lines = mk('Nhận hồ sơ', 'Nhận hồ sơ')
  const fields = [0, 1].map((index) => checkField({ label: 'Ghi chú', type: 'text', required: false, quote: 'Nhận hồ sơ' }, ctx(lines, index, 1)))
  assert.deepEqual(finishItems(fields).map((it) => it.value.id), ['ghiChu', 'ghiChu2'])
})

test('finishItems: fields of a two-column form with the same label are flagged, never blocked (tk2)', () => {
  const lines = mk('Thông tin | Bên nữ | Bên nam', 'Họ, chữ đệm, tên (*) | .... | ....', 'Dân tộc | .... | ....', 'Nơi cư trú (*) | .... | ....')
  const ctx = (index) => ({ lines, rows: [], index, fromLine: 1, nextFrom: Infinity })
  const raws = [
    { label: 'Họ, chữ đệm, tên (*)', type: 'text', required: true, quote: 'Họ, chữ đệm, tên (*)' },
    { label: 'Dân tộc', type: 'text', required: false, quote: 'Dân tộc' },
    { label: 'Nơi cư trú (*)', type: 'text', required: true, quote: 'Nơi cư trú (*)' },
    { label: 'họ,  chữ đệm, tên (*)', type: 'text', required: true, quote: 'Họ, chữ đệm, tên (*)' },
    { label: 'Dân tộc', type: 'text', required: false, quote: 'Dân tộc' },
    { label: 'Nơi cư trú (bên nam)', type: 'text', required: true, quote: 'Nơi cư trú (*)' },
  ]
  const items = raws.map((raw, index) => checkField(raw, ctx(index)))
  const done = finishItems(items)
  const dup = ['label-duplicate']
  assert.deepEqual(done.map(codesOf), [dup, dup, [], dup, dup, []])
  assert.equal(flag(done[0], 'label-duplicate').message, 'Trường này trùng nhãn với trường khác: hãy ghi rõ của ai')
  assert.equal(flag(done[0], 'label-duplicate').suggest, undefined)
  // Calling it again does not stack the flag, and the input items are left as they were.
  assert.deepEqual(finishItems(done).map(codesOf), [dup, dup, [], dup, dup, []])
  assert.deepEqual(items.map(codesOf), [[], [], [], [], [], []])
  // Once the person names the side, the flag goes on the next pass.
  done[4].value.label = 'Dân tộc (bên nam)'
  assert.deepEqual(finishItems(done).map(codesOf), [dup, [], [], dup, [], []])
})

// The same cases as the web's cleaned() test in app/web/lib/reader.test.js ("cleaned matches the server cleanText"):
// web code may not import the server, so each side holds this table; change both together.
const CLEAN_CASES = [
  ['a\u0007b', 'ab'],
  ['  Họ   tên  ', 'Họ tên'],
  ['Nữ'.normalize('NFD'), 'Nữ'.normalize('NFC')],
  ['Nam\u200b', 'Nam'],
  ['\u200b\u200d', ''],
  ['Họ\u00a0tên', 'Họ tên'],
  ['a\ufffeb\uffff', 'ab'],
  ['x\ud800y', 'xy'],
  ['dòng\nhai\tba', 'dònghaiba'],
]

test('cleaned text matches the web', () => {
  for (const [input, want] of CLEAN_CASES) assert.equal(cleanText(input, 1000).text, want, JSON.stringify(input))
})


test('cleanLabel: drops numbers, fill-in lines and the colon, keeps words in brackets', () => {
  const cases = [
    ['Họ, chữ đệm, tên: (1) ..........', 'Họ, chữ đệm, tên'],
    ['2. Ngày, tháng, năm sinh:', 'Ngày, tháng, năm sinh'],
    ['Nơi cư trú ……………', 'Nơi cư trú'],
    ['Họ tên (mẹ):', 'Họ tên (mẹ)'],
    ['a) Số định danh cá nhân ___', 'Số định danh cá nhân'],
    ['....', '....'],
  ]
  for (const [input, want] of cases) assert.equal(cleanLabel(input), want)
})

test('checkField: the label is cleaned, the quote is not', () => {
  const quote = 'Họ, chữ đệm, tên: (1) ....'
  const lines = mk(quote)
  const it = checkField({ label: quote, type: 'text', required: false, quote }, { lines, rows: [], index: 0, fromLine: 1, nextFrom: Infinity })
  assert.equal(it.value.label, 'Họ, chữ đệm, tên')
  assert.equal(it.value.id, fieldIds(['Họ, chữ đệm, tên'])[0])
  assert.equal(it.quote, quote)
})

test('finishItems: labels that differ only by a list number still repeat', () => {
  const lines = mk('(1) Họ tên', '(2) Họ tên')
  const items = lines.map((l, index) => checkField({ label: l.text, type: 'text', required: false, quote: l.text }, { lines, rows: [], index, fromLine: 1, nextFrom: Infinity }))
  assert.ok(finishItems(items).every((it) => it.flags.some((f) => f.code === 'label-duplicate')))
})

const PAPER_LINES = mk('Thành phần hồ sơ:', 'Tờ khai đăng ký khai tử theo mẫu', 'Giấy uỷ quyền (nếu có)', 'Bản chính giấy báo tử')
const paper = (name, quote, extra = {}) => ({ name, quote, ...extra })
const pctx = (index, documents = []) => ({ lines: PAPER_LINES, index, fromLine: 1, nextFrom: Infinity, documents })

test('a paper is required unless its sentence says it depends', () => {
  const must = checkPaper(paper('Tờ khai đăng ký khai tử theo mẫu', 'Tờ khai đăng ký khai tử theo mẫu'), pctx(0))
  assert.deepEqual([must.key, must.kind, must.value.name, must.value.required, must.quoteStatus, must.span], ['p1', 'paper', 'Tờ khai đăng ký khai tử theo mẫu', true, 'verbatim', { from: 2, to: 2 }])
  assert.deepEqual(must.flags, [])
  const maybe = checkPaper(paper('Giấy uỷ quyền (nếu có)', 'Giấy uỷ quyền (nếu có)', { required: true }), pctx(1))
  assert.equal(maybe.value.required, false)
  assert.equal(checkPaper(paper('Giấy tờ khác', 'Bản chính giấy báo tử trong trường hợp chết tại nhà'), pctx(2)).value.required, false)
})

test('a paper type is kept only when doc-types.json has it, and a list number is dropped from the name', () => {
  assert.equal(checkPaper(paper('Căn cước', 'Bản chính giấy báo tử', { docType: 'can-cuoc' }), pctx(0)).value.docType, 'can-cuoc')
  assert.equal(Object.hasOwn(checkPaper(paper('Căn cước', 'Bản chính giấy báo tử', { docType: 'la-hoac' }), pctx(0)).value, 'docType'), false)
  assert.equal(checkPaper(paper('1. Bản chính giấy báo tử:', 'Bản chính giấy báo tử'), pctx(0)).value.name, 'Bản chính giấy báo tử')
})

test('a paper not in the text is flagged, one already on the list says so, one without a name is dropped', () => {
  assert.ok(codesOf(checkPaper(paper('Hộ chiếu', 'Bản sao hộ chiếu còn hạn của người đi khai'), pctx(0))).includes('quote-missing'))
  const dup = checkPaper(paper('GIẤY ỦY QUYỀN (nếu có)', 'Giấy uỷ quyền (nếu có)'), pctx(0, ['Giấy uỷ quyền (nếu có)']))
  assert.equal(flag(dup, 'paper-exists').message, 'Đã có trong danh sách')
  assert.equal(checkPaper({ name: '  ', quote: 'x' }, pctx(0)), null)
})
