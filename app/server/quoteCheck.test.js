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
import { readData, articleId } from './seed.js'
import { checkQuotes, quoteIn } from './quoteCheck.js'

const data = readData()
const rowsOf = (slug) => data.laws.find((l) => l.slug === slug).articles.map((a) => ({ id: articleId(slug, a), number: a.number, text: a.text }))
const oldArticles = rowsOf('luat-ho-tich-2014')
const newArticles = rowsOf('luat-ho-tich-2026')
const oldArticle = (n) => oldArticles.find((a) => a.number === n)
const newText = (n) => newArticles.find((a) => a.number === n).text

// Luật 2026 Điều 3 khoản 3, and Luật 2014 Điều 5 khoản 3: both verbatim in the stored texts.
const QUOTE_24H = 'Đối với việc đăng ký hộ tịch mà pháp luật về hộ tịch không quy định thời hạn giải quyết thì phải được giải quyết trong 24 giờ kể từ thời điểm nhận đủ hồ sơ hợp lệ.'
const QUOTE_15H = 'trường hợp nhận hồ sơ sau 15 giờ mà không giải quyết được ngay thì trả kết quả trong ngày làm việc tiếp theo.'
const proposal = (to, extra = {}) => ({ source: 'ai', quote_old: QUOTE_15H, note: '', to, ...extra })
const ctx5 = { oldArticle: oldArticle(5), newArticles }

test('a verbatim quote passes, one changed letter fails and is dropped from to', () => {
  const out = checkQuotes(proposal([{ article: 3, quote_new: QUOTE_24H }, { article: 3, quote_new: QUOTE_24H.replace('24 giờ', '12 giờ') }]), ctx5, { strict: false })
  assert.deepEqual(out.to, [{ article: 3, quote_new: QUOTE_24H }])
  assert.deepEqual(out.checks, { old: true, new: [true] })
  const old = checkQuotes(proposal([], { quote_old: QUOTE_15H.replace('15 giờ', '16 giờ') }), ctx5, { strict: false })
  assert.equal(old.checks.old, false)
})

test('a quote in NFD form or with other spacing still matches', () => {
  const odd = QUOTE_24H.normalize('NFD').replace(/ /g, '  \n ')
  assert.notEqual(odd, QUOTE_24H)
  const out = checkQuotes(proposal([{ article: 3, quote_new: odd }], { quote_old: `  ${QUOTE_15H.normalize('NFD')}\t` }), ctx5, { strict: true })
  assert.equal(out.to.length, 1)
  assert.deepEqual(out.checks, { old: true, new: [true] })
  // What is stored is the article's own text, so the raw comparison of the release guard passes.
  assert.equal(out.to[0].quote_new, QUOTE_24H)
  assert.ok(newText(3).includes(out.to[0].quote_new))
  assert.ok(oldArticle(5).text.includes(out.quote_old))
})

test('a quote across a clause break matches, and the stored span keeps the line break of the article', () => {
  const across = 'quyền nhân thân của cá nhân. 2. Mọi sự kiện hộ tịch'
  assert.ok(!newText(3).includes(across))
  const out = checkQuotes(proposal([{ article: 3, quote_new: across }]), ctx5, { strict: true })
  assert.equal(out.to.length, 1)
  assert.equal(out.to[0].quote_new, 'quyền nhân thân của cá nhân.\n2. Mọi sự kiện hộ tịch')
  assert.ok(newText(3).includes(out.to[0].quote_new))
})

test('regex characters in a quote are literal: they neither match other letters nor throw', () => {
  const dotted = QUOTE_24H.replace('hợp lệ', 'hợp l.')
  const out = checkQuotes(proposal([{ article: 3, quote_new: dotted }, { article: 3, quote_new: '(((' }, { article: 3, quote_new: '.*' }]), ctx5, { strict: false })
  assert.deepEqual(out.to, [])
})

test('strict refuses a quote under 20 characters and a copy of the whole article; non-strict accepts both', () => {
  const short = 'giải quyết trong 24' // 19 characters, verbatim
  assert.ok(newText(3).includes(short) && short.length < 20)
  const whole = oldArticle(13).text
  const input = { source: 'ai', quote_old: whole, note: '', to: [{ article: 3, quote_new: short }, { article: 3, quote_new: newText(3) }] }
  const ctx = { oldArticle: oldArticle(13), newArticles }
  const strict = checkQuotes(input, ctx, { strict: true })
  assert.deepEqual(strict.to, [])
  assert.equal(strict.checks.old, false)
  const loose = checkQuotes(input, ctx, { strict: false })
  assert.equal(loose.to.length, 2)
  assert.deepEqual(loose.checks, { old: true, new: [true, true] })
  // The rules measure the raw span: spacing the quote out does not make it long enough, and collapsing the whole
  // article's line breaks does not hide that it is the whole article.
  const padded = checkQuotes(proposal([{ article: 3, quote_new: 'giải   quyết  trong   24' }, { article: 3, quote_new: newText(3).replace(/\n/g, ' ') }]), ctx5, { strict: true })
  assert.deepEqual(padded.to, [])
})

test('strict refuses a quote covering 95% of the article', () => {
  const text = newText(3)
  const nearly = text.slice(0, Math.ceil(text.length * 0.97))
  const out = checkQuotes(proposal([{ article: 3, quote_new: nearly }]), ctx5, { strict: true })
  assert.deepEqual(out.to, [])
})

test('unknown articles, empty or non-string quotes and junk entries are dropped, and nothing throws', () => {
  const out = checkQuotes(proposal([{ article: 99, quote_new: QUOTE_24H }, { article: '3', quote_new: QUOTE_24H }, { article: 3, quote_new: '' }, { article: 3, quote_new: 7 }, null, 'x']), ctx5, { strict: false })
  assert.deepEqual(out.to, [])
  assert.deepEqual(out.checks.new, [])
  assert.match(out.note, /^Không ghép được: đoạn trích không có trong điều luật/m)
  assert.equal(checkQuotes(proposal('nope'), ctx5, { strict: true }).to.length, 0)
  assert.equal(checkQuotes(proposal([], { quote_old: '' }), ctx5, { strict: false }).checks.old, false)
  assert.equal(checkQuotes(proposal([], { quote_old: undefined }), { newArticles }, { strict: false }).checks.old, false)
})

test('the "Không ghép được" note is added once, only when entries existed and none passed', () => {
  const empty = checkQuotes(proposal([], { note: 'Bỏ' }), ctx5, { strict: false })
  assert.equal(empty.note, 'Bỏ')
  const failed = checkQuotes(proposal([{ article: 3, quote_new: 'không có' }], { note: 'Ghi chú' }), ctx5, { strict: false })
  assert.match(failed.note, /^Ghi chú\nKhông ghép được/)
  const again = checkQuotes({ ...failed, to: [{ article: 3, quote_new: 'không có' }] }, ctx5, { strict: false })
  assert.equal(again.note, failed.note)
})

test('checkQuotes does not change its input', () => {
  const input = proposal([{ article: 3, quote_new: QUOTE_24H }, { article: 99, quote_new: 'x' }], { checks: { old: false, new: [] } })
  const before = structuredClone(input)
  const out = checkQuotes(input, ctx5, { strict: true })
  assert.deepEqual(input, before)
  assert.notEqual(out.to, input.to)
})

test('an oversized or pathological quote is not verified, without throwing and fast', () => {
  const huge = checkQuotes(proposal([{ article: 3, quote_new: 'giải quyết '.repeat(5000) }], { quote_old: 'x'.repeat(50000) }), ctx5, { strict: false })
  assert.deepEqual(huge.to, [])
  assert.equal(huge.checks.old, false)
  const long = { number: 1, text: 'a '.repeat(50000) }
  const started = performance.now()
  const out = checkQuotes(proposal([{ article: 1, quote_new: `${'a '.repeat(5000)}b` }, { article: 1, quote_new: 'a '.repeat(5000) }]), { newArticles: [long] }, { strict: false })
  assert.ok(performance.now() - started < 500, 'well under a second')
  assert.equal(out.to.length, 1, 'the quote with b is not in the text; the plain one is')
  assert.ok(long.text.includes(out.to[0].quote_new))
})

test('quoteIn matches a quote that differs only in whitespace and reports where it sits', () => {
  const text = newText(3)
  const spaced = QUOTE_24H.replace(/ /g, '  \n ')
  const out = quoteIn(spaced, text)
  assert.equal(out.ok, true)
  assert.equal(text.slice(out.span.start, out.span.end), QUOTE_24H)
})

test('quoteIn does not match when one word is changed', () => {
  const out = quoteIn(QUOTE_24H.replace('24 giờ', '12 giờ'), newText(3))
  assert.deepEqual(out, { ok: false, span: null })
})

test('quoteIn refuses a quote under 20 characters even when it is verbatim, unless minChars allows it', () => {
  const short = 'giải quyết trong 24' // 19 characters, verbatim
  assert.ok(newText(3).includes(short) && short.length < 20)
  assert.deepEqual(quoteIn(short, newText(3)), { ok: false, span: null })
  assert.equal(quoteIn(short, newText(3), { minChars: 10 }).ok, true)
})

test('quoteIn never throws on junk input', () => {
  assert.equal(quoteIn(undefined, newText(3)).ok, false)
  assert.equal(quoteIn(QUOTE_24H, null).ok, false)
  assert.equal(quoteIn('(((' .repeat(10), newText(3)).ok, false)
})
