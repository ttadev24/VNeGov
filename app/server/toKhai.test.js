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
import { existsSync, mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { renderToKhai, formFieldIds, genericLayout, layoutFor, storeBlank, DRAFT_NOTE } from './toKhai.js'

const fontPath = process.env.FONT_PATH ?? '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf'
const skipFont = existsSync(fontPath) ? false : `no Vietnamese font: set FONT_PATH and FONT_BOLD_PATH (tried ${fontPath})`
// pdftotext reads the embedded font's ToUnicode map, so it sees what a reader sees.
const hasPdftotext = spawnSync('pdftotext', ['-v']).error === undefined
const skip = skipFont || (hasPdftotext ? false : 'pdftotext not installed')
const textOf = (bytes) => {
  const dir = mkdtempSync(join(tmpdir(), 'pdf-'))
  try {
    writeFileSync(join(dir, 'a.pdf'), bytes)
    return spawnSync('pdftotext', [join(dir, 'a.pdf'), '-'], { encoding: 'utf8' }).stdout.replace(/\s+/g, ' ')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
const service = JSON.parse(readFileSync(new URL('../data/services/1.004873.jsonld', import.meta.url), 'utf8'))

const serviceOf = (code) => JSON.parse(readFileSync(new URL(`../data/services/${code}.jsonld`, import.meta.url), 'utf8'))
const OFFICIAL = ['1.000894', '1.001193', '1.004746', '1.004873', '1.004884']

test('the five civil status procedures have the official annex layout: no draft, source with its pages, only fields the procedure declares', async () => {
  for (const code of OFFICIAL) {
    const svc = serviceOf(code)
    const layout = await layoutFor(svc)
    assert.equal(layout.draft, undefined, code)
    assert.match(layout.source.url, /^https:\/\/datafiles\.chinhphu\.vn\/cpp\/files\/vbpq\/2024\/8\/3884-vbhn-btp\.pdf$/, code)
    assert.equal(layout.source.sha256, '835213164fbc8ae545d19fe76ef6d23aacdd287dfc3ad244ccf6e6d27b3fe945', code)
    assert.equal(layout.source.pages.length, 2, code)
    assert.ok(layout.blocks.length > 5 && layout.notes.length > 2, code)
    assert.equal(layout.source.amendedBy.url, 'https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/6/tt-08-ban-cuoi.pdf', code)
    assert.equal(layout.source.amendedBy.sha256, 'b42a7be081a4c827fdbc34692223d7730d54f3063a91ec56681814abe449143f', code)
    assert.ok(!JSON.stringify([layout.blocks, layout.notes]).includes('chứng minh nhân dân'), `${code}: TT 08/2025 Điều 12 khoản 2 replaced the phrase`)
    assert.ok(layout.source.amendedBy.points.some((p) => p.includes('02 cấp hành chính hiện hành')), `${code}: TT 08/2025 Điều 12 khoản 3`)
    const declared = new Set(svc['x:fields'].map((f) => f.id))
    for (const id of formFieldIds(layout)) assert.ok(declared.has(id), `${code}: ${id} is not a field of the procedure`)
  }
})

test('the marriage form is the annex table: both sides side by side, the pledge, two signatures and the notes', { skip }, async () => {
  const marriage = serviceOf('1.000894')
  const layout = await layoutFor(marriage)
  assert.deepEqual(formFieldIds(layout), ['bride_name', 'groom_name', 'bride_birth_date', 'groom_birth_date', 'bride_id_number', 'groom_id_number'])
  const text = textOf(await renderToKhai({ service: marriage, layout, values: { bride_name: 'Trần Thị Mai', groom_name: 'Lê Văn Nam', bride_id_number: '079301000001' } }))
  for (const words of ['CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', 'TỜ KHAI ĐĂNG KÝ KẾT HÔN', 'Bên nữ', 'Bên nam', 'Kết hôn lần thứ mấy', 'Luật hôn nhân và gia đình Việt Nam', 'Đề nghị cấp bản sao', 'Chú thích:', 'Trần Thị Mai', 'Lê Văn Nam', '079301000001']) {
    assert.ok(text.includes(words), words)
  }
  assert.ok(!text.includes(DRAFT_NOTE))
})

test('every official form prints where its template comes from: the annex pages, the amending circular and both addresses', { skip }, async () => {
  for (const code of OFFICIAL) {
    const svc = serviceOf(code)
    const layout = await layoutFor(svc)
    const text = textOf(await renderToKhai({ service: svc, layout }))
    for (const words of ['Nguồn mẫu:', '3884/VBHN-BTP', `trang ${layout.source.pages.join('–')}`, 'datafiles.chinhphu.vn/cpp/files/vbpq/2024/8/3884-vbhn-btp.pdf', 'Thông tư 08/2025/TT-BTP', 'tt-08-ban-cuoi.pdf', '02 cấp hành chính hiện hành']) {
      assert.ok(text.includes(words), `${code}: ${words}`)
    }
    assert.ok(text.includes('Thẻ Căn cước công dân/Thẻ căn cước/Căn cước điện tử/Giấy chứng nhận căn cước'), code)
  }
})

test('the marital status form carries the holder and the purpose in the annex wording', { skip }, async () => {
  const text = textOf(await renderToKhai({ service, layout: await layoutFor(service), values: { holderName: 'Nguyễn Văn Á', purpose: 'Đăng ký kết hôn' } }))
  for (const words of ['TỜ KHAI CẤP GIẤY XÁC NHẬN TÌNH TRẠNG HÔN NHÂN', 'Mục đích sử dụng Giấy xác nhận tình trạng hôn nhân:', 'Người yêu cầu', 'Nguyễn Văn Á', 'Đăng ký kết hôn', 'Ghi rõ tên cơ quan cấp giấy XNTTHN.']) {
    assert.ok(text.includes(words), words)
  }
  assert.ok(!text.includes(DRAFT_NOTE))
})

test('a value too long for its dotted line goes on to the next lines, nothing is cut', { skip }, async () => {
  const long = 'Đăng ký kết hôn với ông Nguyễn Văn Bình sinh ngày 01/01/1990 quốc tịch Việt Nam tại Ủy ban nhân dân phường Sài Gòn Thành phố Hồ Chí Minh'
  const text = textOf(await renderToKhai({ service, layout: await layoutFor(service), values: { purpose: long } }))
  assert.ok(text.includes('Thành phố Hồ Chí Minh') && text.includes('Đăng ký kết hôn với ông'))
})

test('blank template has the labels and no values', { skip }, async () => {
  const text = textOf(await renderToKhai({ service, layout: await layoutFor(service) }))
  assert.match(text, /Ngày, tháng, năm sinh/)
  assert.match(text, /Kính gửi:/)
  assert.doesNotMatch(text, /Nguyễn/)
})

test('generic layout is marked as draft', { skip }, async () => {
  const other = { ...service, identifier: '9.999999' }
  const layout = await layoutFor(other)
  assert.equal(layout.draft, true)
  assert.deepEqual(layout.rows.map((r) => r.field), service['x:fields'].map((f) => f.id))
  assert.equal(genericLayout(other).title, `Tờ khai: ${other.name}`)
  assert.ok(textOf(await renderToKhai({ service: other, layout, values: {} })).includes(DRAFT_NOTE))
})

test('draft:true adds the draft note to an official layout too', { skip }, async () => {
  const text = textOf(await renderToKhai({ service, layout: await layoutFor(service), draft: true }))
  assert.ok(text.includes(DRAFT_NOTE))
})

test('a long value wraps and control characters do not break the render', { skip }, async () => {
  const bytes = await renderToKhai({ service, layout: await layoutFor(service), values: { holderName: `${'Nguyễn '.repeat(60)}\u0000\n\u0007x` } })
  assert.equal(Buffer.from(bytes.slice(0, 4)).toString(), '%PDF')
})

test('storeBlank puts mau/<code>.pdf as application/pdf', { skip: skipFont }, async () => {
  const calls = []
  await storeBlank({ service, putFile: async (...args) => calls.push(args) })
  assert.equal(calls.length, 1)
  assert.equal(calls[0][0], 'mau/1.004873.pdf')
  assert.equal(calls[0][2], 'application/pdf')
  assert.equal(calls[0][1].subarray(0, 4).toString(), '%PDF')
})

test('formFieldIds: the citizen fields of a layout, without the agency row and without repeats', async () => {
  const marriage = JSON.parse(readFileSync(new URL('../data/services/1.000894.jsonld', import.meta.url), 'utf8'))
  assert.deepEqual(formFieldIds(genericLayout(marriage)), marriage['x:fields'].map((f) => f.id))
  assert.deepEqual(formFieldIds({ rows: [{ label: 'Kính gửi', field: '@provider' }, { label: 'A', field: 'a' }, { label: 'B' }, { label: 'A lại', field: 'a' }] }), ['a'])
})

test('embeds the fonts whole: a subset drops most Vietnamese glyphs from the drawn text', { skip: skipFont }, async () => {
  const bytes = await renderToKhai({ service, layout: await layoutFor(service), values: { holderName: 'Trần Thị Mai' } })
  assert.ok(bytes.length > 300_000, `PDF is ${bytes.length} bytes: the fonts look subset`) // whole Noto Serif is ~250 KB each, a subset about 10 KB in all
})
