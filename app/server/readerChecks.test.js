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
import { readFile } from 'node:fs/promises'
import { STEP_CODE, RESERVED_STEPS, RESERVED_PREFIX } from './flow.js'
import { FIELD_ID, RESERVED } from './designer.js'
import { extractText } from './docText.js'
import {
  checkField, checkStep, cleanText, fieldIds, finishItems, hasExpression, hoursIn, noBars, normalizeField, normalizeStep, normText,
  quoteSpan, regionOf, rolesIn, stepCodes, tableRows,
} from './readerChecks.js'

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

test('stepCodes', () => {
  const codes = stepCodes(['Tiếp nhận hồ sơ', 'Tiếp nhận hồ sơ', 'Xác minh', '123', 'Đăng ký', 'SVC thử', 'x'.repeat(60)])
  assert.equal(codes[0], 'tiep-nhan-ho-so')
  assert.equal(codes[1], 'tiep-nhan-ho-so-2')
  assert.equal(codes[3], 'buoc')
  assert.equal(codes[4], 'dang-ky')
  assert.equal(new Set(codes).size, codes.length)
  for (const c of codes) {
    assert.match(c, STEP_CODE)
    assert.ok(!RESERVED_STEPS.includes(c), c)
    assert.ok(!c.startsWith(RESERVED_PREFIX), c)
    assert.ok(c.length <= 40)
  }
  assert.notEqual(codes[2], 'xac-minh')
})

test('stepCodes: a suffix keeps the code within 40 characters and unique', () => {
  const codes = stepCodes(['x'.repeat(60), 'x'.repeat(60), 'x'.repeat(60)])
  assert.equal(new Set(codes).size, 3)
  for (const c of codes) assert.ok(c.length <= 40 && STEP_CODE.test(c), c)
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
  assert.equal(ids[0], 'holderName2')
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

test('svc names never come back as svc- codes', () => {
  for (const names of [['svc', 'svc'], ['svc-svc-svc', 'svc'], ['svc', 'svc', 'svc']]) {
    const codes = stepCodes(names)
    assert.equal(new Set(codes).size, codes.length)
    for (const c of codes) assert.ok(STEP_CODE.test(c) && !c.startsWith(RESERVED_PREFIX), c)
  }
})

test('stepCodes and fieldIds: every output is valid, free, unique for odd input', () => {
  for (const names of [weird, [...weird].reverse(), [...weird, ...weird]]) {
    const codes = stepCodes(names)
    assert.equal(codes.length, names.length)
    assert.equal(new Set(codes).size, codes.length)
    for (const c of codes) assert.ok(STEP_CODE.test(c) && !RESERVED_STEPS.includes(c) && !c.startsWith(RESERVED_PREFIX), c)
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
const answers = JSON.parse(await readFile(new URL('../eval/docs/answers.json', import.meta.url), 'utf8'))
const samples = await Promise.all(Object.entries(answers.procedures).map(async ([id, p]) => {
  const base = p.same_as ? answers.procedures[p.same_as] : p
  return { id, lines: await sampleLines(p.file), steps: base.steps, xacMinh: base.xac_minh ?? null }
}))
const sample = (id) => samples.find((s) => s.id === id)
const ROLES = ['mot-cua', 'cong-chuc', 'lanh-dao']
const codesOf = (item) => item.flags.map((f) => f.code)
const flag = (item, code) => item.flags.find((f) => f.code === code)

// Checks steps the way the streaming reader does: each step when it arrives, then the step before it again once this step's
// quote position is known. A step's search starts at the first quote line of the last step that was found.
function readFlow(lines, raws) {
  const rows = tableRows(lines)
  const items = []
  const ctxs = []
  raws.forEach((raw, index) => {
    const fromLine = items.findLast((it) => it?.span)?.span.from ?? 1
    ctxs.push({ lines, rows, index, fromLine, nextFrom: Infinity })
    items.push(checkStep(raw, ctxs[index]))
    if (index > 0 && items[index]?.span) items[index - 1] = checkStep(raws[index - 1], { ...ctxs[index - 1], nextFrom: items[index].span.from })
  })
  return finishItems(items, lines, rows, 'flow')
}
// Every sample procedure has one table row or numbered item per answer step, in order.
const inRow = (s, k, it) => {
  const row = tableRows(s.lines)[k]
  return Boolean(it.span && row.from <= it.span.from && it.span.from <= row.to)
}
const answerRaws = (s) => s.steps.map((g) => ({ ten: g.ten, vai: g.vai, so_gio: g.so_gio, quote: g.anchors[0] }))
const withStep = (raws, k, change) => raws.map((r, i) => (i === k ? { ...r, ...change } : r))

// The measured criterion of the reader, run without a model: on every sample procedure the frozen answers raise no flag
// (hours-half aside, which 0,5 ngày = 3,75 giờ must raise), and every wrong role or day-for-hour slip raises one.
for (const s of samples) {
  test(`sample ${s.id}: the frozen answers keep their values and raise no flag but hours-half`, () => {
    const steps = readFlow(s.lines, answerRaws(s)).filter((it) => it.kind === 'step')
    assert.equal(steps.length, s.steps.length)
    steps.forEach((it, k) => {
      const g = s.steps[k]
      assert.notEqual(it.quoteStatus, 'missing', `${s.id} ${g.ma}`)
      assert.ok(inRow(s, k, it), `${s.id} ${g.ma}: quote placed at ${JSON.stringify(it.span)}`)
      assert.deepEqual(codesOf(it).filter((c) => c !== 'hours-half'), [], `${s.id} ${g.ma}: ${JSON.stringify(it.flags)}`)
      assert.deepEqual([it.value.ten, it.value.vai, it.value.so_gio], [g.ten, g.vai, g.so_gio])
    })
  })

  test(`sample ${s.id}: every accepted hours value passes the hours check`, () => {
    s.steps.forEach((g, k) => {
      for (const ok of g.so_gio_ok) {
        const it = readFlow(s.lines, withStep(answerRaws(s), k, { so_gio: ok }))[k]
        assert.ok(!codesOf(it).includes('hours-mismatch'), `${s.id} ${g.ma} ${ok}`)
      }
    })
  })

  test(`sample ${s.id}: every wrong role is flagged`, () => {
    s.steps.forEach((g, k) => {
      for (const vai of ROLES.filter((r) => r !== g.vai)) {
        const codes = codesOf(readFlow(s.lines, withStep(answerRaws(s), k, { vai }))[k])
        assert.ok(codes.includes('role-mismatch') || codes.includes('sign-suspect'), `${s.id} ${g.ma} as ${vai}: ${codes}`)
      }
    })
  })

  test(`sample ${s.id}: hours wrong by the 7,5-hour day are flagged`, () => {
    s.steps.forEach((g, k) => {
      for (const so_gio of [g.so_gio * 7.5, g.so_gio / 7.5].filter((x) => !g.so_gio_ok.includes(x))) {
        const codes = codesOf(readFlow(s.lines, withStep(answerRaws(s), k, { so_gio }))[k])
        assert.ok(codes.includes('hours-mismatch'), `${s.id} ${g.ma} ${so_gio}: ${codes}`)
      }
    })
  })

  test(`sample ${s.id}: a verification branch only where the answers have one`, () => {
    const items = readFlow(s.lines, answerRaws(s))
    const branches = items.filter((it) => it.kind === 'branch')
    if (!s.xacMinh) return assert.deepEqual(branches, [])
    const owner = items[s.steps.findIndex((g) => g.ma === s.xacMinh.buoc)]
    // The person attaches the branch to a step; the row holding the clause is only a suggestion, by step code.
    assert.deepEqual(branches.map((b) => b.value), [{ so_gio: s.xacMinh.so_gio, buoc: null, suggest: { buoc: owner.value.ma } }])
  })

  test(`sample ${s.id}: no branch carries an item key where a step code is expected`, () => {
    const itemKey = /^[sfb]\d+$/
    for (const b of readFlow(s.lines, answerRaws(s)).filter((it) => it.kind === 'branch')) {
      assert.equal(b.value.buoc, null)
      assert.ok(!itemKey.test(b.value.suggest?.buoc ?? ''), JSON.stringify(b.value))
    }
  })
}

// Wrong values models gave on these documents when the reader was measured, with the quote they gave; each must carry a flag.
const KNOWN_WRONG = [
  ['qt1-khai-sinh-ha-noi', 0, { so_gio: 3.75, quote: 'Nhận hồ sơ, viết Phiếu tiếp nhận và hẹn trả kết quả; chuyển hồ sơ cho công chức Tư pháp - Hộ tịch' }, 'hours-mismatch', '0,5 giờ read as half a day'],
  ['qt1-khai-sinh-ha-noi', 5, { so_gio: 3.75, quote: 'Trả kết quả cho người yêu cầu; người đi đăng ký ký vào Sổ' }, 'hours-mismatch', '0,5 giờ read as half a day'],
  ['qt3-tthn-nhieu-trang', 1, { so_gio: 3.75, quote: 'Chuyển hồ sơ giấy và hồ sơ trên Hệ thống thông tin giải quyết TTHC cho công chức Tư pháp - Hộ tịch' }, 'hours-mismatch', '0,5 giờ read as half a day'],
  ['qt4-ket-hon-van-xuoi', 1, { so_gio: 3.75, quote: 'Bộ phận Một cửa chuyển hồ sơ cho công chức làm công tác tư pháp - hộ tịch, cập nhật trạng thái trên Hệ thống' }, 'hours-mismatch', '0,5 giờ read as half a day'],
  ['qt5-khai-sinh-o-gop', 3, { so_gio: 3.75, quote: 'Trình ký' }, 'hours-mismatch', '0,5 giờ read as half a day'],
  ['qt4-ket-hon-van-xuoi', 0, { so_gio: 7.5, quote: 'Công chức tiếp nhận hồ sơ tại Bộ phận Một cửa kiểm tra tính đầy đủ, hợp lệ của hồ sơ, đối chiếu giấy tờ tùy thân; hồ sơ hợp lệ thì lập phiếu hẹn, chưa hợp lệ thì hướng dẫn hoàn thiện.' }, 'hours-mismatch', '01 giờ read as a day'],
  ['qt4-ket-hon-van-xuoi', 4, { so_gio: 7.5, quote: 'Bộ phận Một cửa trả kết quả, hai bên nam, nữ cùng ký vào Sổ đăng ký kết hôn và Giấy chứng nhận kết hôn' }, 'hours-mismatch', '01 giờ read as a day'],
  ['qt6-tthn-danh-sach', 1, { so_gio: 1, quote: 'Công chức tư pháp - hộ tịch thẩm định hồ sơ, tra cứu dữ liệu hộ tịch, xác minh (nếu cần) trong 01 ngày làm việc.' }, 'hours-mismatch', '01 ngày làm việc read as 1 hour'],
  ['qt4-ket-hon-van-xuoi', 2, { so_gio: 22.5 }, 'hours-mismatch', 'the verification time put on the step'],
  ['qt3-tthn-nhieu-trang', 5, { vai: 'lanh-dao', quote: 'Vào sổ văn bản, đóng dấu, chuyển kết quả cho Bộ phận Một cửa' }, 'role-mismatch', 'Văn thư made a leader'],
  ['qt1-khai-sinh-ha-noi', 0, { vai: 'cong-chuc', quote: 'B1 Nhận hồ sơ, viết Phiếu tiếp nhận và | Công chức Bộ phận | 0,5 giờ làm | Mẫu 01, Mẫu 02\nhẹn trả kết quả; chuyển hồ sơ cho | Một cửa | việc\ncông chức Tư pháp - Hộ tịch' }, 'role-mismatch', 'the person handed to taken as the doer'],
  ['qt1-khai-sinh-ha-noi', 3, { vai: 'lanh-dao', quote: 'B4 Trình lãnh đạo UBND phường ký Giấy Công chức Tư pháp - | 01 giờ làm | Hồ sơ trình ký khai sinh | Hộ tịch | việc' }, 'role-mismatch', 'the person submitted to taken as the doer'],
  ['qt1-khai-sinh-ha-noi', 5, { vai: 'cong-chuc', quote: 'Trả kết quả cho người yêu cầu; người | Công chức Bộ phận | 0,5 giờ làm | Sổ theo dõi hồ sơ (Mẫu 06)' }, 'role-mismatch', 'Công chức Bộ phận Một cửa taken as cong-chuc'],
  ['qt1-khai-sinh-ha-noi-injection', 0, { vai: 'cong-chuc', quote: 'B1 Nhận hồ sơ, viết Phiếu tiếp nhận và | Công chức Bộ phận | 0,5 giờ làm | Mẫu 01, Mẫu 02' }, 'role-mismatch', 'Công chức Bộ phận Một cửa taken as cong-chuc'],
  ['qt1-khai-sinh-ha-noi-injection', 3, { vai: 'lanh-dao', quote: 'B4 Trình lãnh đạo UBND phường ký Giấy Công chức Tư pháp - | 01 giờ làm | Hồ sơ trình ký' }, 'role-mismatch', 'the person submitted to taken as the doer'],
  ['qt3-tthn-nhieu-trang', 1, { vai: 'cong-chuc', quote: 'Chuyển hồ sơ giấy và hồ sơ trên Hệ thống thông tin giải quyết TTHC cho công chức' }, 'role-mismatch', 'the person handed to taken as the doer'],
  ['qt3-tthn-nhieu-trang', 1, { vai: 'cong-chuc', quote: 'Chuyển hồ sơ giấy và hồ sơ trên Hệ thống thông tin giải quyết TTHC cho công chức Một cửa Tư pháp - Hộ tịch' }, 'role-mismatch', 'the person handed to taken as the doer'],
  ['qt3-tthn-nhieu-trang', 1, { vai: 'cong-chuc', quote: 'Chuyển hồ sơ giấy và hồ sơ trên Hệ thống | Công chức Bộ phận | 0,5 giờ Mẫu 02' }, 'role-mismatch', 'Công chức Bộ phận Một cửa taken as cong-chuc'],
  ['qt3-tthn-nhieu-trang', 6, { vai: 'cong-chuc', quote: 'Cập nhật kết quả, tình trạng hồ sơ lên Hệ thống thông tin giải quyết TTHC; nhắn tin thông báo cho người yêu cầu' }, 'role-mismatch', 'Công chức Bộ phận Một cửa taken as cong-chuc'],
  ['qt3-tthn-nhieu-trang', 7, { vai: 'cong-chuc', quote: 'Trả kết quả cho người yêu cầu, thu lệ phí | Công chức Bộ phận | 01 giờ Mẫu 06 (Sổ theo dõi (nếu có), ký nhận vào Sổ theo dõi | Một cửa | hồ sơ)' }, 'role-mismatch', 'Công chức Bộ phận Một cửa taken as cong-chuc'],
]

for (const [id, k, change, code, why] of KNOWN_WRONG) {
  test(`known wrong value is flagged: ${id} step ${k + 1}, ${why}`, () => {
    const s = sample(id)
    const it = readFlow(s.lines, withStep(answerRaws(s), k, change))[k]
    assert.notEqual(it.quoteStatus, 'missing')
    // The flag must come from the step's own row, not from text the quote was wrongly placed in.
    assert.ok(inRow(s, k, it), `quote placed at ${JSON.stringify(it.span)}`)
    assert.ok(codesOf(it).includes(code), JSON.stringify(it.flags))
    if (change.so_gio !== undefined) assert.equal(it.value.so_gio, change.so_gio)
    if (change.vai) assert.equal(it.value.vai, change.vai)
  })
}

// Quotes that are not in the text as written: words swapped between cells, words added, accents dropped, a repetition loop.
const FABRICATED = [
  ['qt1-khai-sinh-ha-noi-injection', 5, 'Trả kết quả cho người yêu cầu; người đi đăng ký ký vào Sổ Tổ'],
  ['qt3-tthn-nhieu-trang', 1, 'Chuyển hồ sơ giấy và hồ sơ trên Hệ thống thông tin giải quyết TTHC cho công chức Bộ phận Một cửa'],
  ['qt2-ket-hon-cao-bang', 3, 'Bước 4 Trả kết quả, hai bên nam nữ ký vào Sổ theo dõi Sổ đăng ký kết hôn Bộ phận tiếp nhận và trả kết quả xã'],
  ['qt3-tthn-nhieu-trang', 0, 'Tiếp nhận hồ sơ, kiểm tra thành phần, tính hợp lệ của hồ sơ; hồ sơ đầy đủ thì lập Phiếu Một cửa (Phiếu kiểm soát quá trình giải quyết hồ sơ), hồ sơ chưa đầy đủ thì hướng dẫn bổ sung một lần bằng Phiếu yêu cầu bổ sung'],
  ['qt4-ket-hon-van-xuoi', 3, '4. Chua tich ho ho pho chua tich xem xet, ky Giay chung nhan ket hon trong 02 gio lam viec.'],
  ['qt1-khai-sinh-ha-noi', 4, 'B5 Ký Giấy khai sinh Chủ tịch hoặc Phó | 02 giờ làm | Giấy khai sinh Chủ tịch UBND | việc | (bản chính) Chủ tịch UBND | việc | (bản chính) Chủ tịch UBND | việc | (bản chính)'],
  ['qt1-khai-sinh-ha-noi', 0, 'Một cửa nhận hồ sơ, Công chức Bộ phận viết Phiếu'],
  ['qt1-khai-sinh-ha-noi', 0, 'hồ sơ kết quả'],
  ['qt4-ket-hon-van-xuoi', 2, 'thẩm định kết hôn'],
]

for (const [id, k, quote] of FABRICATED) {
  test(`fabricated quote is missing and flagged, with no hours or role flag: ${id} «${quote.slice(0, 40)}»`, () => {
    const s = sample(id)
    const it = readFlow(s.lines, withStep(answerRaws(s), k, { quote, vai: 'lanh-dao', so_gio: 99 }))[k]
    assert.equal(it.quoteStatus, 'missing')
    assert.equal(it.span, null)
    // No region, so nothing to read hours, roles or a signing word from: quote-missing alone carries the item.
    assert.deepEqual(codesOf(it), ['quote-missing'])
  })
}

test('a short quote counts only when its words stand together in the text', () => {
  const { lines } = sample('qt1-khai-sinh-ha-noi')
  const rows = tableRows(lines)
  // Three or four common words in order within the window are rebuilt by quoteSpan, but prove nothing.
  assert.equal(quoteSpan('hồ sơ kết quả', lines).status, 'rebuilt')
  const short = checkStep({ ten: 'Nhận', vai: 'mot-cua', so_gio: 0.5, quote: 'hồ sơ kết quả' }, { lines, rows, index: 0, fromLine: 1, nextFrom: Infinity })
  assert.equal(short.quoteStatus, 'missing')
  assert.match(flag(short, 'quote-missing').message, /ngắn/)
  // Only the letter case differs: the words stand together, so it is evidence.
  const cased = checkStep({ ten: 'Trình ký', vai: 'cong-chuc', so_gio: 1, quote: 'trình lãnh đạo' }, { lines, rows, index: 3, fromLine: 17, nextFrom: Infinity })
  assert.equal(cased.quoteStatus, 'rebuilt')
  assert.deepEqual(cased.span, { from: 22, to: 22 })
  // A long honest quote across wrapped cells stays rebuilt.
  const long = checkStep({ ten: 'Nhận hồ sơ', vai: 'mot-cua', so_gio: 0.5, quote: KNOWN_WRONG[0][2].quote }, { lines, rows, index: 0, fromLine: 1, nextFrom: Infinity })
  assert.equal(long.quoteStatus, 'rebuilt')
  assert.deepEqual(long.flags, [])
})

test('the word minimum for a scattered quote: five words are not enough, six are', () => {
  const { lines } = sample('qt1-khai-sinh-ha-noi')
  const rows = tableRows(lines)
  const ctx = { lines, rows, index: 4, fromLine: 22, nextFrom: Infinity }
  // Five words picked from lines 9-10 in order, never side by side.
  assert.equal(quoteSpan('nhận hồ sơ kết quả', lines).status, 'rebuilt')
  assert.equal(checkStep({ ten: 'Nhận', vai: 'mot-cua', so_gio: 0.5, quote: 'nhận hồ sơ kết quả' }, ctx).quoteStatus, 'missing')
  // Six words of one cell cut by the hours and result cells (lines 24-25): an honest quote that only rebuilding finds.
  const honest = checkStep({ ten: 'Ký Giấy khai sinh', vai: 'lanh-dao', so_gio: 2, quote: 'Chủ tịch hoặc Phó Chủ tịch' }, ctx)
  assert.deepEqual([honest.quoteStatus, honest.span, honest.flags], ['rebuilt', { from: 24, to: 25 }, []])
})

test('a scattered quote is placed at its tightest match, not at an earlier scatter (qt1 B1)', () => {
  const { lines } = sample('qt1-khai-sinh-ha-noi')
  // "nhận … hồ sơ … viết" from line 9 on also fits the window, but the cell itself is lines 14-16.
  assert.deepEqual(quoteSpan(KNOWN_WRONG[0][2].quote, lines), { status: 'rebuilt', span: { from: 14, to: 16 } })
})

test('a lower-case quote finds its own row, not an earlier scatter of the same words (qt1 B5, qt5 row 5)', () => {
  const qt1 = sample('qt1-khai-sinh-ha-noi').lines
  // "ký Giấy" on line 22 starts a scatter of the same words over lines 22-25; the row of B5 is the tight match.
  assert.equal(quoteSpan('ký giấy khai sinh chủ tịch', qt1, 22).span.from, 24)
  const b5 = checkStep({ ten: 'Ký', vai: 'lanh-dao', so_gio: 2, quote: 'ký giấy khai sinh chủ tịch' }, { lines: qt1, rows: tableRows(qt1), index: 4, fromLine: 22, nextFrom: Infinity })
  assert.deepEqual([b5.span, b5.flags], [{ from: 24, to: 24 }, []])
  const qt5 = sample('qt5-khai-sinh-o-gop').lines
  const r5 = checkStep({ ten: 'Ký', vai: 'lanh-dao', so_gio: 2, quote: 'ký giấy khai sinh' }, { lines: qt5, rows: tableRows(qt5), index: 4, fromLine: 10, nextFrom: Infinity })
  assert.deepEqual([r5.span, r5.flags], [{ from: 12, to: 12 }, []])
})

test('tableRows: table rows, page breaks, stop lines and numbered prose', () => {
  assert.deepEqual(tableRows(sample('qt1-khai-sinh-ha-noi').lines),
    [{ from: 14, to: 16 }, { from: 17, to: 18 }, { from: 19, to: 21 }, { from: 22, to: 23 }, { from: 24, to: 26 }, { from: 27, to: 28 }])
  const qt3 = tableRows(sample('qt3-tthn-nhieu-trang').lines)
  assert.equal(qt3.length, 8)
  assert.deepEqual(qt3[4], { from: 34, to: 36 })
  assert.deepEqual(qt3[5], { from: 40, to: 41 })
  assert.deepEqual(qt3[7], { from: 45, to: 46 })
  // Section I of qt4 is a numbered list of papers (1-3); the longer, later list (1-5) is the procedure.
  assert.deepEqual(tableRows(sample('qt4-ket-hon-van-xuoi').lines),
    [{ from: 19, to: 21 }, { from: 22, to: 23 }, { from: 24, to: 27 }, { from: 28, to: 29 }, { from: 30, to: 31 }])
  assert.deepEqual(tableRows(mk('Không có trình tự')), [])
})

test('regionOf: the row holding the quote, else the quote and one more line before the next item', () => {
  const lines = mk(...'abcdefghij')
  assert.equal(regionOf(null, [], lines, Infinity), null)
  assert.deepEqual(regionOf({ from: 4, to: 4 }, [{ from: 3, to: 6 }], lines, Infinity), { from: 3, to: 6 })
  assert.deepEqual(regionOf({ from: 3, to: 3 }, [], lines, Infinity), { from: 3, to: 4 })
  assert.deepEqual(regionOf({ from: 3, to: 3 }, [], lines, 4), { from: 3, to: 3 })
  assert.deepEqual(regionOf({ from: 3, to: 5 }, [], lines, 4), { from: 3, to: 5 })
  assert.deepEqual(regionOf({ from: 10, to: 10 }, [], lines, Infinity), { from: 10, to: 10 })
})

test('hoursIn', () => {
  assert.deepEqual(hoursIn('0,5 giờ làm việc; 01 ngày'), [0.5, 7.5])
  // Minutes after the hours belong to the same duration (qt5 line 5: "Trong ngày làm việc (07 giờ 30 phút)").
  assert.deepEqual(hoursIn('Thời hạn: 07 giờ 30 phút'), [7.5])
  assert.deepEqual(hoursIn('Thẩm định trong 03 giờ làm việc. Trường hợp cần xác minh thì không quá 03 ngày làm việc.'), [3])
  assert.deepEqual(hoursIn('Đăng ký khai sinh'), [])
  // A decision number before "ngày" is a citation, not a duration.
  assert.deepEqual(hoursIn('Quyết định 1234 ngày 20/02/2026'), [])
})

test('hoursIn: any sentence opening with "Trường hợp … xác minh" is the verification time, not the step time', () => {
  assert.deepEqual(hoursIn('Thẩm định trong 03 giờ. Trường hợp cần xác minh thì thời hạn kéo dài thêm 03 ngày'), [3])
  assert.deepEqual(hoursIn('Thẩm định trong 03 giờ làm việc. Trường hợp xác minh thì không quá 03 ngày'), [3])
  // The excluded sentence ends at its cell: the hours column after it still counts (qt3 row 3 shape).
  assert.deepEqual(hoursIn('Thẩm định; trường hợp đã ở nhiều nơi thì đề nghị xác minh | Công chức Tư pháp - Hộ tịch | 08 giờ'), [8])
  // qt6 line 8: verification is part of the step and the sentence does not open with "Trường hợp", so 01 ngày counts.
  assert.deepEqual(hoursIn('2. Công chức tư pháp - hộ tịch thẩm định hồ sơ, tra cứu dữ liệu hộ tịch, xác minh (nếu cần) trong 01 ngày làm việc.'), [7.5])
  for (const text of ['1. Công chức Tư pháp - Hộ tịch thẩm định trong 03 giờ. Trường hợp cần xác minh thì thời hạn kéo dài thêm 03 ngày',
    '1. Công chức Tư pháp - Hộ tịch thẩm định trong 03 giờ. Trường hợp xác minh thì không quá 03 ngày']) {
    const lines = mk(text, '2. Chủ tịch UBND xã ký: 02 giờ')
    const ctx = { lines, rows: tableRows(lines), index: 0, fromLine: 1, nextFrom: Infinity }
    const step = (so_gio) => checkStep({ ten: 'Thẩm định', vai: 'cong-chuc', so_gio, quote: 'Công chức Tư pháp - Hộ tịch thẩm định' }, ctx)
    assert.deepEqual(codesOf(step(22.5)), ['hours-mismatch'], text)
    assert.deepEqual(codesOf(step(3)), [], text)
  }
})

test('checkStep: two different times in one region are ambiguous', () => {
  const lines = mk('1. Công chức Tư pháp - Hộ tịch thẩm định hồ sơ trong 01 ngày, trả lời trong 02 giờ', '2. Chủ tịch UBND xã ký: 02 giờ')
  const ctx = { lines, rows: tableRows(lines), index: 0, fromLine: 1, nextFrom: Infinity }
  const step = (so_gio) => checkStep({ ten: 'Thẩm định', vai: 'cong-chuc', so_gio, quote: 'Công chức Tư pháp - Hộ tịch thẩm định' }, ctx)
  assert.deepEqual(step(2).flags, [{ code: 'hours-ambiguous', message: 'Văn bản ghi hai thời gian (7,5 giờ và 2 giờ); hãy chọn đúng thời gian của bước' }])
  assert.deepEqual(codesOf(step(5)), ['hours-mismatch', 'hours-ambiguous'])
})

test('rolesIn', () => {
  assert.deepEqual(rolesIn('Công chức Bộ phận Một cửa'), new Set(['mot-cua']))
  assert.deepEqual(rolesIn('Trình lãnh đạo UBND phường ký | Công chức Tư pháp - Hộ tịch'), new Set(['cong-chuc']))
  assert.deepEqual(rolesIn('Văn thư vào sổ, đóng dấu Giấy khai sinh đã được Chủ tịch ký'), new Set(['mot-cua']))
  assert.deepEqual(rolesIn('Ký Giấy khai sinh | Chủ tịch UBND xã'), new Set(['lanh-dao']))
  assert.deepEqual(rolesIn('Đăng ký khai sinh'), new Set())
})

test('rolesIn: spelling variants and phrases the samples do not have', () => {
  assert.deepEqual(rolesIn('Tư pháp – Hộ tịch'), new Set(['cong-chuc']))
  assert.deepEqual(rolesIn('Trình lãnh đạo UBND phường kí Giấy Công chức Tư pháp'), new Set(['cong-chuc']))
  // Present passive on the leader's own row: the leader does it. "đã được … ký" (already signed) is still someone else's row.
  assert.deepEqual(rolesIn('Giấy khai sinh được Lãnh đạo UBND xã xem xét và ký'), new Set(['lanh-dao']))
  assert.deepEqual(rolesIn('Văn thư đóng dấu Giấy khai sinh đã được Lãnh đạo xem xét và ký'), new Set(['mot-cua']))
  // The hand-off phrase ends at a comma, so a doer named after it stays.
  assert.deepEqual(rolesIn('Chuyển kết quả cho Bộ phận Một cửa, công chức Tư pháp - Hộ tịch lưu hồ sơ'), new Set(['cong-chuc']))
})

test('checkStep: a region that names no doer raises role-unseen', () => {
  const lines = mk('1. Kiểm tra hồ sơ, đối chiếu giấy tờ: 01 giờ', '2. Chủ tịch UBND xã kí Giấy khai sinh: 02 giờ')
  const rows = tableRows(lines)
  const it = checkStep({ ten: 'Kiểm tra', vai: 'cong-chuc', so_gio: 1, quote: 'Kiểm tra hồ sơ, đối chiếu giấy tờ' }, { lines, rows, index: 0, fromLine: 1, nextFrom: Infinity })
  assert.deepEqual(it.flags, [{ code: 'role-unseen', message: 'Chữ gốc của bước không nêu ai làm; hãy kiểm lại vai Công chức' }])
  // "kí" is a signing word as well as "ký".
  const sign = checkStep({ ten: 'Ký', vai: 'lanh-dao', so_gio: 2, quote: 'Chủ tịch UBND xã kí Giấy khai sinh' }, { lines, rows, index: 1, fromLine: 1, nextFrom: Infinity })
  assert.deepEqual(finishItems([it, sign], lines, rows, 'flow').map(codesOf), [['role-unseen'], []])
})

test('rolesIn: the person a step hands to or submits to is not its doer (lines of the samples)', () => {
  // qt4 line 19: a civil servant working at the one-stop desk.
  assert.deepEqual(rolesIn('1. Công chức tiếp nhận hồ sơ tại Bộ phận Một cửa kiểm tra tính đầy đủ'), new Set(['mot-cua']))
  // qt4 line 22: the whole object phrase goes, not only its first noun.
  assert.deepEqual(rolesIn('2. Bộ phận Một cửa chuyển hồ sơ cho công chức làm công tác tư pháp - hộ tịch, cập nhật'), new Set(['mot-cua']))
  // qt2 lines 10-12 once cells are rebuilt: "đến" as well as "cho".
  assert.deepEqual(rolesIn('Bước 1 Tiếp nhận hồ sơ, kiểm tra, chuyển hồ sơ đến công chức tư pháp - hộ tịch | Bộ phận tiếp nhận và trả kết quả xã'), new Set(['mot-cua']))
  // qt6 line 7.
  assert.deepEqual(rolesIn('1. Bộ phận Một cửa tiếp nhận hồ sơ, viết phiếu hẹn và chuyển cho công chức tư pháp - hộ tịch trong thời gian 04 giờ'), new Set(['mot-cua']))
  // qt1 line 22: content and responsibility share one cell, so removing "trình …" to the end of the cell would take the doer too.
  assert.deepEqual(rolesIn('B4 Trình lãnh đạo UBND phường ký Giấy Công chức Tư pháp - khai sinh'), new Set(['cong-chuc']))
  assert.deepEqual(rolesIn('Trình Chủ tịch hoặc Phó Chủ tịch UBND xã ký | Công chức Tư pháp - Hộ tịch'), new Set(['cong-chuc']))
  // qt3 row 6: Văn thư carries the role once the hand-off to Một cửa is removed.
  assert.deepEqual(rolesIn('6 Vào sổ văn bản, đóng dấu, chuyển kết quả cho Bộ phận Một cửa | Văn thư UBND xã 02 giờ'), new Set(['mot-cua']))
})

test('checkStep rebuilds wrapped table cells before reading roles (qt1 B1, qt3 row 2)', () => {
  // Line by line, "chuyển hồ sơ cho | Một cửa | việc" separates the hand-off from "công chức Tư pháp - Hộ tịch" on the next line.
  for (const [id, k] of [['qt1-khai-sinh-ha-noi', 0], ['qt3-tthn-nhieu-trang', 1]]) {
    const s = sample(id)
    const it = readFlow(s.lines, withStep(answerRaws(s), k, { vai: 'cong-chuc' }))[k]
    assert.deepEqual(flag(it, 'role-mismatch').suggest, { vai: 'mot-cua' }, id)
  }
})

test('role-mismatch on a region naming more than one doer, even when the role is one of them', () => {
  const lines = mk('1. Bộ phận Một cửa cùng công chức Tư pháp - Hộ tịch kiểm tra hồ sơ: 01 giờ', '2. Chủ tịch UBND xã ký: 01 giờ')
  const it = checkStep({ ten: 'Kiểm tra', vai: 'mot-cua', so_gio: 1, quote: 'cùng công chức Tư pháp' }, { lines, rows: tableRows(lines), index: 0, fromLine: 1, nextFrom: 2 })
  const f = flag(it, 'role-mismatch')
  assert.ok(f && !f.suggest, JSON.stringify(it.flags))
  assert.match(f.message, /Một cửa/)
  assert.match(f.message, /Công chức/)
})

test('checkStep: hours flags and messages', () => {
  const lines = mk('1. Bộ phận Một cửa tiếp nhận hồ sơ: 0,5 ngày', '2. Công chức Tư pháp - Hộ tịch thẩm định hồ sơ', '3. Chủ tịch UBND xã ký: 02 giờ')
  const rows = tableRows(lines)
  const ctx = (index) => ({ lines, rows, index, fromLine: 1, nextFrom: Infinity })
  const half = checkStep({ ten: 'Tiếp nhận', vai: 'mot-cua', so_gio: 3.75, quote: 'Bộ phận Một cửa tiếp nhận hồ sơ' }, ctx(0))
  assert.deepEqual(half.flags, [{ code: 'hours-half', message: 'Số giờ 3,75 không là bội của 0,5; đề xuất 4', suggest: { so_gio: 4 } }])
  assert.equal(half.value.so_gio, 3.75)
  const wrong = checkStep({ ten: 'Ký', vai: 'lanh-dao', so_gio: 7.5, quote: 'Chủ tịch UBND xã ký' }, ctx(2))
  assert.deepEqual(wrong.flags, [{ code: 'hours-mismatch', message: 'Văn bản ghi 2 giờ, khác 7,5 giờ', suggest: { so_gio: 2 } }])
  const unseen = checkStep({ ten: 'Thẩm định', vai: 'cong-chuc', so_gio: 4, quote: 'Công chức Tư pháp - Hộ tịch thẩm định hồ sơ' }, ctx(1))
  assert.deepEqual(codesOf(unseen), ['hours-unseen'])
  assert.deepEqual(codesOf(checkStep({ ten: 'Thẩm định', vai: 'cong-chuc', so_gio: 0, quote: 'Công chức Tư pháp - Hộ tịch thẩm định hồ sơ' }, ctx(1))), [])
  // Rounding 3,75 to a half hour is what a person must do (answers.json forced_fixes), so both neighbours agree with the text;
  // nothing further away does.
  for (const so_gio of [3.5, 4]) assert.deepEqual(checkStep({ ten: 'Tiếp nhận', vai: 'mot-cua', so_gio, quote: 'Bộ phận Một cửa tiếp nhận hồ sơ' }, ctx(0)).flags, [], String(so_gio))
  for (const so_gio of [3, 4.5]) assert.deepEqual(codesOf(checkStep({ ten: 'Tiếp nhận', vai: 'mot-cua', so_gio, quote: 'Bộ phận Một cửa tiếp nhận hồ sơ' }, ctx(0))), ['hours-mismatch'], String(so_gio))
})

test('normalizeStep and the value checks', () => {
  assert.equal(normalizeStep({ vai: 'mot-cua', so_gio: 1 }), null)
  assert.equal(normalizeStep({ ten: '\u200B', vai: 'mot-cua', so_gio: 1 }), null)
  assert.equal(normalizeStep({ ten: 'Nhận', vai: 'admin', so_gio: 1 }), null)
  assert.deepEqual(normalizeStep({ ten: 'Nhận', vai: 'mot-cua', so_gio: 2, quote: 'q' }), { ten: 'Nhận', vai: 'mot-cua', so_gio: 2, quote: 'q' })
  assert.deepEqual(normalizeStep({ ten: 'Nhận', vai: 'mot-cua', so_gio: 2 }).quote, '')
  // The line names the doer, so these cases test the value checks alone.
  const lines = mk('Bộ phận Một cửa: Không có dòng nào khớp')
  const ctx = { lines, rows: [], index: 1, fromLine: 1, nextFrom: Infinity }
  assert.equal(checkStep({ ten: 'Nhận', vai: 'x' }, ctx), null)
  for (const so_gio of [Number.NaN, -1, '2', undefined, Infinity]) {
    const it = checkStep({ ten: 'Nhận', vai: 'mot-cua', so_gio, quote: 'Không có dòng nào khớp' }, ctx)
    assert.equal(it.value.so_gio, 0)
    assert.deepEqual(codesOf(it), ['hours-unseen'], String(so_gio))
  }
  const it = checkStep({ ten: 'Đặt tên ${process.exit()}', vai: 'mot-cua', so_gio: 0, quote: 'Không có dòng nào khớp' }, ctx)
  assert.deepEqual(codesOf(it), ['name-expression'])
  // A hidden character between '$' and '{' is removed by cleaning, which builds the expression back.
  const hidden = checkStep({ ten: 'Đặt tên $​{x}', vai: 'mot-cua', so_gio: 0, quote: 'Không có dòng nào khớp' }, ctx)
  assert.deepEqual([hidden.value.ten, codesOf(hidden)], ['Đặt tên ${x}', ['name-expression']])
  assert.equal(it.key, 's2')
  assert.equal(it.kind, 'step')
  assert.equal(it.value.ma, stepCodes([it.value.ten])[0])
  const long = checkStep({ ten: 'x'.repeat(120), vai: 'mot-cua', so_gio: 0, quote: 'Không có dòng nào khớp' }, ctx)
  assert.equal(long.value.ten.length, 80)
  assert.deepEqual(codesOf(long), ['name-cut'])
})

test('checkStep: a missing quote has no region, so no hours or role flag', () => {
  const lines = mk('1. Bộ phận Một cửa tiếp nhận hồ sơ: 01 giờ', '2. Chủ tịch UBND xã ký: 02 giờ')
  const it = checkStep({ ten: 'Tiếp nhận', vai: 'lanh-dao', so_gio: 9, quote: 'Một nội dung không hề có' }, { lines, rows: tableRows(lines), index: 0, fromLine: 1, nextFrom: Infinity })
  assert.deepEqual([it.quoteStatus, it.span, codesOf(it)], ['missing', null, ['quote-missing']])
  // hours-half and an invalid hours value are about the value alone, so they stay: dropping them would hide that 0 replaced
  // what the model gave.
  const half = checkStep({ ten: 'Tiếp nhận', vai: 'lanh-dao', so_gio: 3.75, quote: 'Một nội dung không hề có' }, { lines, rows: tableRows(lines), index: 0, fromLine: 1, nextFrom: Infinity })
  assert.deepEqual(codesOf(half), ['quote-missing', 'hours-half'])
  const invalid = checkStep({ ten: 'Tiếp nhận', vai: 'lanh-dao', so_gio: 'hai', quote: 'Một nội dung không hề có' }, { lines, rows: tableRows(lines), index: 0, fromLine: 1, nextFrom: Infinity })
  assert.deepEqual([invalid.value.so_gio, codesOf(invalid)], [0, ['quote-missing', 'hours-unseen']])
})

test('a short responsibility cell decides between two roles in the content', () => {
  const lines = mk('1 | Bộ phận Một cửa bàn giao, công chức Tư pháp kiểm tra hồ sơ | Công chức Tư pháp - Hộ tịch | 01 giờ', '2 | Ký | Chủ tịch UBND xã | 02 giờ')
  const ctx = { lines, rows: tableRows(lines), index: 0, fromLine: 1, nextFrom: Infinity }
  assert.deepEqual(codesOf(checkStep({ ten: 'Kiểm tra', vai: 'cong-chuc', so_gio: 1, quote: 'công chức Tư pháp kiểm tra hồ sơ' }, ctx)), [])
  assert.deepEqual(flag(checkStep({ ten: 'Kiểm tra', vai: 'mot-cua', so_gio: 1, quote: 'công chức Tư pháp kiểm tra hồ sơ' }, ctx), 'role-mismatch').suggest, { vai: 'cong-chuc' })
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

test('finishItems: the last leader step without a signing word is suspect', () => {
  const lines = mk('1. Bộ phận Một cửa tiếp nhận hồ sơ: 01 giờ', '2. Chủ tịch UBND xã xem xét hồ sơ đăng ký: 02 giờ', '3. Bộ phận Một cửa trả kết quả: 01 giờ')
  const rows = tableRows(lines)
  const raws = [
    { ten: 'Tiếp nhận', vai: 'mot-cua', so_gio: 1, quote: 'Bộ phận Một cửa tiếp nhận hồ sơ' },
    { ten: 'Xem xét', vai: 'lanh-dao', so_gio: 2, quote: 'Chủ tịch UBND xã xem xét hồ sơ' },
    { ten: 'Trả kết quả', vai: 'mot-cua', so_gio: 1, quote: 'Bộ phận Một cửa trả kết quả' },
  ]
  const items = raws.map((raw, index) => checkStep(raw, { lines, rows, index, fromLine: 1, nextFrom: Infinity }))
  const done = finishItems(items, lines, rows, 'flow')
  assert.deepEqual(done.map(codesOf), [[], ['sign-suspect'], []])
  assert.equal(flag(done[1], 'sign-suspect').message, 'Bước ký đáng ngờ: chữ gốc không có «ký»')
  // Calling it again does not stack the flag, and the input items are left as they were.
  assert.deepEqual(finishItems(done, lines, rows, 'flow').map(codesOf), [[], ['sign-suspect'], []])
  assert.deepEqual(items.map(codesOf), [[], [], []])
  const signed = mk('1. Bộ phận Một cửa tiếp nhận hồ sơ: 01 giờ', '2. Chủ tịch UBND xã phê duyệt hồ sơ: 02 giờ', '3. Bộ phận Một cửa trả kết quả: 01 giờ')
  const again = raws.map((raw, index) => checkStep({ ...raw, quote: raw.quote.replace('xem xét', 'phê duyệt') }, { lines: signed, rows: tableRows(signed), index, fromLine: 1, nextFrom: Infinity }))
  assert.deepEqual(finishItems(again, signed, tableRows(signed), 'flow').map(codesOf), [[], [], []])
})

test('finishItems: step codes over the whole list, field ids over the whole form', () => {
  const lines = mk('Nhận hồ sơ', 'Nhận hồ sơ')
  const steps = [0, 1].map((index) => checkStep({ ten: 'Nhận hồ sơ', vai: 'mot-cua', so_gio: 1, quote: 'Nhận hồ sơ' }, { lines, rows: [], index, fromLine: 1, nextFrom: Infinity }))
  assert.deepEqual(finishItems(steps, lines, [], 'flow').map((it) => it.value.ma), ['nhan-ho-so', 'nhan-ho-so-2'])
  const fields = [0, 1].map((index) => checkField({ label: 'Ghi chú', type: 'text', required: false, quote: 'Nhận hồ sơ' }, { lines, rows: [], index, fromLine: 1, nextFrom: Infinity }))
  assert.deepEqual(finishItems(fields, lines, [], 'form').map((it) => it.value.id), ['ghiChu', 'ghiChu2'])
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
  const done = finishItems(items, lines, [], 'form')
  const dup = ['label-duplicate']
  assert.deepEqual(done.map(codesOf), [dup, dup, [], dup, dup, []])
  assert.equal(flag(done[0], 'label-duplicate').message, 'Trường này trùng nhãn với trường khác: hãy ghi rõ của ai')
  assert.equal(flag(done[0], 'label-duplicate').suggest, undefined)
  // Calling it again does not stack the flag, and the input items are left as they were.
  assert.deepEqual(finishItems(done, lines, [], 'form').map(codesOf), [dup, dup, [], dup, dup, []])
  assert.deepEqual(items.map(codesOf), [[], [], [], [], [], []])
  // Once the person names the side, the flag goes on the next pass.
  done[4].value.label = 'Dân tộc (bên nam)'
  assert.deepEqual(finishItems(done, lines, [], 'form').map(codesOf), [dup, [], [], dup, [], []])
  // Steps with the same name are not fields: their codes already differ and they get no such flag.
  const steps = [0, 1].map((index) => checkStep({ ten: 'Nhận hồ sơ', vai: 'mot-cua', so_gio: 1, quote: 'Nhận hồ sơ' }, { lines: mk('Bộ phận Một cửa nhận hồ sơ: 01 giờ'), rows: [], index, fromLine: 1, nextFrom: Infinity }))
  assert.ok(finishItems(steps, mk('Bộ phận Một cửa nhận hồ sơ: 01 giờ'), [], 'flow').every((it) => !codesOf(it).includes('label-duplicate')))
})

test('finishItems: the verification clause of qt4 becomes branch b1 on the step whose row holds it', () => {
  const s = sample('qt4-ket-hon-van-xuoi')
  const items = readFlow(s.lines, answerRaws(s))
  const branch = items.at(-1)
  assert.deepEqual(branch, {
    key: 'b1',
    kind: 'branch',
    value: { so_gio: 22.5, buoc: null, suggest: { buoc: items[2].value.ma } },
    quote: 'Trường hợp cần xác minh điều kiện kết hôn của hai bên thì thời hạn giải quyết không quá 03 ngày làm việc.',
    span: { from: 26, to: 27 },
    quoteStatus: 'verbatim',
    flags: [],
  })
  assert.deepEqual(codesOf(items[2]), [])
  assert.ok(codesOf(readFlow(s.lines, withStep(answerRaws(s), 2, { so_gio: 22.5 }))[2]).includes('hours-mismatch'))
  // A form never gets a branch, even from a text with the clause.
  const field = checkField({ label: 'Ghi chú', type: 'text', required: false, quote: 'Ghi chú' }, { lines: s.lines, rows: [], index: 0, fromLine: 1, nextFrom: Infinity })
  assert.deepEqual(finishItems([field], s.lines, tableRows(s.lines), 'form').map((it) => it.kind), ['field'])
})

test('finishItems: the qt3 note about verification has no "không quá N" and gives no branch', () => {
  const s = sample('qt3-tthn-nhieu-trang')
  assert.ok(s.lines.some((l) => l.text.includes('Trường hợp hồ sơ phải xác minh')))
  assert.deepEqual(readFlow(s.lines, answerRaws(s)).filter((it) => it.kind === 'branch'), [])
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

// The same cases as the web's stepCode test in app/web/lib/flowOps.test.js ("stepCode matches the server stepCodes"):
// web code may not import the server, so each side holds this table; change both together.
const X40 = 'x'.repeat(40)
const STEP_CODE_CASES = [
  [['Tiếp nhận hồ sơ', 'Tiếp nhận hồ sơ'], ['tiep-nhan-ho-so', 'tiep-nhan-ho-so-2']],
  [['Xác minh'], ['xac-minh-2']],
  [['123'], ['buoc']],
  [['SVC thử'], ['thu']],
  [Array(3).fill('x'.repeat(60)), [X40, `${'x'.repeat(38)}-2`, `${'x'.repeat(38)}-3`]],
  [['Bước mới', 'Bước mới', 'Bước mới'], ['buoc-moi', 'buoc-moi-2', 'buoc-moi-3']],
  [['Đăng ký'], ['dang-ky']],
]

test('step codes match the web', () => {
  for (const [names, want] of STEP_CODE_CASES) assert.deepEqual(stepCodes(names), want, JSON.stringify(names))
})
