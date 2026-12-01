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

test('renders the 1.004873 layout (draft until the official annex is checked) for 1.004873 with the holder name', { skip }, async () => {
  const layout = await layoutFor(service)
  assert.equal(layout.draft, true) // labels not yet checked against the official annex
  assert.ok(layout.source.checked)
  const text = textOf(await renderToKhai({ service, layout, values: { holderName: 'Nguyễn Văn Á', purpose: 'Đăng ký kết hôn' } }))
  assert.match(text, /CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM/)
  assert.match(text, /Tờ khai cấp Giấy xác nhận tình trạng hôn nhân/)
  assert.match(text, /Nguyễn Văn Á/)
  assert.match(text, /Đăng ký kết hôn/)
  assert.ok(text.includes(DRAFT_NOTE))
})

test('blank template has the labels and no values', { skip }, async () => {
  const text = textOf(await renderToKhai({ service, layout: await layoutFor(service) }))
  assert.match(text, /Ngày, tháng, năm sinh/)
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
