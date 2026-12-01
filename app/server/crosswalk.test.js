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
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readData } from './seed.js'
import { normalizeQuote, readCrosswalk } from './crosswalk.js'

const FILE = 'luat-ho-tich-2014-2026.json'
const SOURCE = new URL(`../data/crosswalk/${FILE}`, import.meta.url).pathname
const laws = readData().laws
const lawText = (slug, n) => laws.find((l) => l.slug === slug).articles.find((a) => a.number === n).text

// Writes a changed copy of the real table to a scratch directory, so a test can break one row at a time.
const withTable = (edit) => {
  const dir = mkdtempSync(join(tmpdir(), 'crosswalk-'))
  const table = JSON.parse(readFileSync(SOURCE, 'utf8'))
  edit(table)
  writeFileSync(join(dir, FILE), JSON.stringify(table))
  return dir
}
const readEdited = (edit) => {
  const dir = withTable(edit)
  try {
    return readCrosswalk(dir)
  } finally {
    rmSync(dir, { recursive: true })
  }
}
const row = (table, pick) => table.rows.find(pick)

test('normalizeQuote composes to NFC, collapses whitespace and trims', () => {
  assert.equal(normalizeQuote('  Ủy ban \n  nhân\tdân  '), 'Ủy ban nhân dân')
  assert.equal(normalizeQuote('Ủy'.normalize('NFD')), 'Ủy'.normalize('NFC'))
  assert.equal(normalizeQuote(''), '')
})

test('the real table loads and links the two laws', () => {
  const table = readCrosswalk()
  assert.equal(table.from, 'luat-ho-tich-2014')
  assert.equal(table.to, 'luat-ho-tich-2026')
  assert.ok(table.rows.length > 0)
  assert.equal(new Set(table.rows.map((r) => r.id)).size, table.rows.length, 'row ids must be unique')
})

test('every 2014 article the system cites has at least one row', () => {
  const table = readCrosswalk()
  const articles = new Set(table.rows.map((r) => r.from.article))
  for (const n of [5, 11, 13, 16, 17, 18]) assert.ok(articles.has(n), `no row for Luật Hộ tịch 2014 Điều ${n}`)
})

test('Điều 5 khoản 3 (the 15:00 rule) changes its deadline and maps to Điều 3 of the 2026 law', () => {
  const r = row(readCrosswalk(), (x) => x.from.article === 5 && x.from.quote.includes('15 giờ'))
  assert.ok(r, 'no row quotes the 15:00 rule')
  assert.equal(r.change, 'doi-thoi-han')
  assert.ok(r.to.some((t) => t.article === 3 && t.quote.includes('24 giờ')))
})

test('the certified-copy row is delegated to a decree and flagged for verification', () => {
  const r = row(readCrosswalk(), (x) => x.from.article === 11 && x.from.quote.includes('trích lục'))
  assert.ok(r, 'no row for the certified-copy fee')
  assert.equal(r.change, 'cho-nghi-dinh')
  assert.equal(r.confidence, 'can-xac-minh')
  assert.deepEqual(r.to.map((t) => t.article).sort((a, b) => a - b), [12, 29])
  assert.match(r.note, /123\/2015/)
})

test('every quote on both sides is a verbatim part of its article', () => {
  const table = readCrosswalk()
  for (const r of table.rows) {
    const sides = [[table.from, r.from], ...r.to.map((t) => [table.to, t])]
    for (const [slug, side] of sides) {
      assert.ok(side.quote.trim(), `${r.id}: empty quote`)
      assert.ok(
        normalizeQuote(lawText(slug, side.article)).includes(normalizeQuote(side.quote)),
        `${r.id}: quote is not in ${slug} Điều ${side.article}`,
      )
    }
  }
})

test('a quote that differs by one word is rejected and the row id is named', () => {
  assert.throws(
    () => readEdited((t) => { t.rows[0].from.quote = t.rows[0].from.quote.replace('Tôn trọng', 'Tôn kính') }),
    new RegExp(`${readCrosswalk().rows[0].id}.*quote`),
  )
})

test('a quote from another article than the one it names is rejected', () => {
  const id = readCrosswalk().rows[0].id
  assert.throws(() => readEdited((t) => { t.rows[0].from.article = 13 }), new RegExp(id))
})

test('a quote typed in decomposed Unicode (NFD) with odd spacing is accepted and returned as given', () => {
  const real = readCrosswalk().rows[0]
  const nfd = real.from.quote.normalize('NFD')
  assert.notEqual(nfd, real.from.quote, 'the fixture must really differ in Unicode form')
  const spaced = `  ${real.to[0].quote.normalize('NFD').replace(/ /g, '  ')} `
  const table = readEdited((t) => {
    t.rows[0].from.quote = nfd
    t.rows[0].to[0].quote = spaced
  })
  assert.equal(table.rows[0].id, real.id)
  assert.equal(table.rows[0].from.quote, nfd)
  assert.equal(table.rows[0].to[0].quote, spaced)
})

test('a row that is not an object is rejected with its position', () => {
  for (const bad of [null, 'ht-5-1', 7, []]) {
    assert.throws(() => readEdited((t) => { t.rows[1] = bad }), /crosswalk #1: .*object/, String(bad))
  }
})

test('the certified-copy row cites the database fee (Điều 12 khoản 2) and the delegation (Điều 29 khoản 4 điểm c)', () => {
  const r = row(readCrosswalk(), (x) => x.from.article === 11 && x.from.quote.includes('trích lục'))
  const fee = r.to.find((t) => t.article === 12)
  assert.match(fee.quote, /khai thác, sử dụng Cơ sở dữ liệu hộ tịch phải nộp phí/)
  assert.match(r.to.find((t) => t.article === 29).quote, /cấp bản sao giấy tờ hộ tịch/)
  assert.doesNotMatch(r.note, /Điều 12 chỉ nói lệ phí hộ tịch/)
})

test('the marriage-condition check is reworded, not dropped: Điều 3 khoản 2 still bars an ineligible registration', () => {
  const r = row(readCrosswalk(), (x) => x.from.article === 18 && x.from.quote.includes('Luật hôn nhân và gia đình'))
  assert.ok(r)
  assert.notEqual(r.change, 'bo')
  assert.ok(r.to.some((t) => t.article === 3 && t.quote.includes('không đủ điều kiện đăng ký hộ tịch')))
})

test('a row that needs verification must explain why', () => {
  const id = readCrosswalk().rows.find((r) => r.confidence === 'can-xac-minh').id
  for (const note of ['', '   ']) {
    assert.throws(
      () => readEdited((t) => { t.rows.find((r) => r.id === id).note = note }),
      new RegExp(`${id}.*note`),
    )
  }
})

test('a row with an unknown change, confidence or article is rejected with its id', () => {
  const id = readCrosswalk().rows[0].id
  const edits = {
    change: (t) => { t.rows[0].change = 'sua-doi' },
    confidence: (t) => { t.rows[0].confidence = 'chac-chan' },
    fromArticle: (t) => { t.rows[0].from.article = 999 },
    toArticle: (t) => { t.rows[0].to[0].article = 999 },
    note: (t) => { delete t.rows[0].note },
  }
  for (const [name, edit] of Object.entries(edits)) {
    assert.throws(() => readEdited(edit), new RegExp(id), name)
  }
})

test('a row that keeps or changes a rule must point at the 2026 article that holds it', () => {
  const r = readCrosswalk().rows.find((x) => x.change === 'giu-nguyen')
  assert.throws(() => readEdited((t) => { t.rows.find((x) => x.id === r.id).to = [] }), new RegExp(r.id))
})

test('a table whose id is duplicated is rejected', () => {
  assert.throws(() => readEdited((t) => { t.rows[1].id = t.rows[0].id }), /duplicate/i)
})

test('a missing table file is an error, not an empty table', () => {
  const dir = mkdtempSync(join(tmpdir(), 'crosswalk-'))
  try {
    assert.throws(() => readCrosswalk(dir), /luat-ho-tich-2014-2026/)
  } finally {
    rmSync(dir, { recursive: true })
  }
})
