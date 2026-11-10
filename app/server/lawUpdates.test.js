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
import { readData, articleId } from './seed.js'
import { readCrosswalk } from './crosswalk.js'
import { lawImpact } from './lawImpact.js'
import { HttpError } from './forms.js'
import { checkQuotes, proposalFromCrosswalk, buildItems, checkNote, claimTokens, decide, resultingLegislation } from './lawUpdates.js'

const FROM = 'luat-ho-tich-2014'
const TO = 'luat-ho-tich-2026'
const data = readData()
const crosswalk = readCrosswalk()
const rowsOf = (slug) => data.laws.find((l) => l.slug === slug).articles.map((a) => ({ id: articleId(slug, a), number: a.number, text: a.text }))
const oldArticles = rowsOf(FROM)
const newArticles = rowsOf(TO)
const allArticles = [...oldArticles, ...newArticles]
const oldArticle = (n) => oldArticles.find((a) => a.number === n)
const newText = (n) => newArticles.find((a) => a.number === n).text
const textOf = (id) => data.laws.flatMap((l) => l.articles.map((a) => [articleId(l.slug, a), a.text])).find(([k]) => k === id)[1]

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

test('the crosswalk proposal for Điều 5 points at Luật 2026 Điều 3, with every quote checked', () => {
  const p = proposalFromCrosswalk(`${FROM}/dieu-5`, crosswalk, newArticles, oldArticle(5))
  assert.equal(p.source, 'bang-doi-chieu')
  assert.ok(p.to.some((t) => t.article === 3))
  assert.equal(new Set(p.to.map((t) => t.article)).size, p.to.length, 'one entry per new article')
  assert.ok(Array.isArray(p.quote_old) && p.quote_old.length > 1)
  assert.equal(p.checks.old, true)
  assert.ok(p.checks.new.length === p.to.length && p.checks.new.every(Boolean))
})

const rowNote = (id) => crosswalk.rows.find((r) => r.id === id).note

test('cho-nghi-dinh and bo rows point at nothing (D6); their notes say why, in the words of the table', () => {
  const p = proposalFromCrosswalk(`${FROM}/dieu-11`, crosswalk, newArticles, oldArticle(11))
  // ht-11-2-nop and ht-11-2-bo-tai-chinh map to Điều 12; Điều 29 comes only from the cho-nghi-dinh row ht-11-2-ban-sao.
  assert.deepEqual(p.to.map((t) => t.article), [12])
  assert.ok(p.note.includes(`Chờ nghị định hướng dẫn (ht-11-2-ban-sao): ${rowNote('ht-11-2-ban-sao')}`))
  assert.ok(p.note.includes(`Bỏ (ht-11-1): ${rowNote('ht-11-1')}`))
  const khaiSinh = proposalFromCrosswalk(`${FROM}/dieu-16`, crosswalk, newArticles, oldArticle(16))
  assert.ok(!khaiSinh.to.some((t) => t.article === 3), 'Điều 3 comes only from the cho-nghi-dinh row ht-16-1')
  assert.ok(khaiSinh.note.includes(`Chờ nghị định hướng dẫn (ht-16-1): ${rowNote('ht-16-1')}`))
  const only = proposalFromCrosswalk(`${FROM}/dieu-11`, { ...crosswalk, rows: crosswalk.rows.filter((r) => r.id === 'ht-11-2-ban-sao') }, newArticles, oldArticle(11))
  assert.deepEqual(only.to, [])
  assert.equal(only.note, `Chờ nghị định hướng dẫn (ht-11-2-ban-sao): ${rowNote('ht-11-2-ban-sao')}`)
  assert.doesNotMatch(only.note, /Không ghép được/)
})

test('an article with no crosswalk row has no new article and a note saying why; without the old article the old side is unchecked', () => {
  const p = proposalFromCrosswalk(`${FROM}/dieu-99`, crosswalk, newArticles)
  assert.deepEqual(p.to, [])
  assert.match(p.note, /không có hàng nào/)
  assert.equal(proposalFromCrosswalk(`${FROM}/dieu-5`, crosswalk, newArticles).checks.old, false)
})

const impact = lawImpact({
  fromLaw: FROM,
  toLaw: TO,
  crosswalk,
  services: data.services.map((s) => ({ code: s.identifier, name: s.name, status: 'xuat-ban', jsonld: s, draft: null })),
  packages: [],
  catalogs: data.nationalOnly.map((s) => ({ code: s.identifier, name: s.name, layer: 'quoc-gia', legislation: s.legislation })),
})

test('buildItems gives one checked line per cited old article, in article order', () => {
  const items = buildItems({ impact, crosswalk, articles: allArticles })
  assert.deepEqual(items.map((i) => i.old_article), [5, 11, 13, 16, 17, 18].map((n) => `${FROM}/dieu-${n}`))
  for (const item of items) {
    assert.equal(item.proposal.checks.old, true, item.old_article)
    assert.ok(item.proposal.checks.new.every(Boolean), item.old_article)
    const targets = new Set(crosswalk.rows.filter((r) => `${FROM}/dieu-${r.from.article}` === item.old_article && !['bo', 'cho-nghi-dinh'].includes(r.change)).flatMap((r) => r.to.map((t) => t.article)))
    assert.equal(item.proposal.to.length, targets.size, `${item.old_article}: every crosswalk target survives the check`)
    // The publish guard (layers.excerptErrors) compares raw text: a crosswalk quote must pass it without normalising.
    for (const t of item.proposal.to) assert.ok(newText(t.article).includes(t.quote_new), `${item.old_article} -> Điều ${t.article}`)
    if (item.proposal.to.length) assert.equal(decide({ ...item, decision: 'chua', review: [] }, 'chap-nhan', {}, { by: 'bo', at: '2026-11-10T00:00:00Z', oldArticle: allArticles.find((a) => a.id === item.old_article), newArticles }).decision, 'chap-nhan')
  }
})

test('buildItems refuses a crosswalk for another pair of laws', () => {
  assert.throws(() => buildItems({ impact, crosswalk: { ...crosswalk, to: 'khac' }, articles: allArticles }), (e) => e instanceof HttpError && e.code === 'crosswalk-missing')
})

test('claimTokens finds the amounts and deadlines the seed check reads', () => {
  assert.deepEqual(claimTokens('8.000 đồng, sau 15 giờ, 02 (hai) ngày làm việc, 3 tháng, 05 ngày làm việc'), ['8.000', '15 giờ', '02 (hai) ngày làm việc', '3 tháng', '05 ngày làm việc'])
  for (let i = 0; i < 2; i++) assert.deepEqual(claimTokens('trong 24 giờ'), ['24 giờ'], 'no state is kept between calls')
  assert.deepEqual(claimTokens(undefined), [])
})

test('checkNote: 15 giờ is not in Luật 2026 Điều 3, 24 giờ is, and the price 8.000 is in TT 281 Điều 4', () => {
  const cited = [newText(3)]
  assert.deepEqual(checkNote({ text: 'nhận hồ sơ sau 15 giờ', citedTexts: cited }), { ok: false, problems: [{ kind: 'time', value: '15 giờ' }] })
  assert.deepEqual(checkNote({ text: 'giải quyết trong 24 giờ', citedTexts: cited }), { ok: true, problems: [] })
  const tt281 = textOf('tt-281-2016-btc/dieu-4')
  assert.deepEqual(checkNote({ text: 'Phí 8.000 đồng', citedTexts: [tt281], price: 8000 }), { ok: true, problems: [] })
  assert.deepEqual(checkNote({ text: 'Phí 8.000 đồng', citedTexts: cited, price: 8000 }), { ok: false, problems: [{ kind: 'amount', value: '8.000' }, { kind: 'price', value: '8.000' }] })
})

test('checkNote: the 1.000894 note fails against Luật 2026 on 15 giờ and its 05-day ceiling, and passes against its own citations', () => {
  const s = data.services.find((x) => x.identifier === '1.000894')
  const text = `${s.offers.description} ${s['x:processingTimeNote']}`
  const own = checkNote({ text, citedTexts: s.legislation.map(textOf), price: s.offers.price, verificationTime: s['x:verificationTime'] })
  assert.deepEqual(own, { ok: true, problems: [] })
  const out = checkNote({ text, citedTexts: [newText(3)], price: s.offers.price, verificationTime: s['x:verificationTime'] })
  assert.equal(out.ok, false)
  assert.deepEqual(out.problems, [{ kind: 'time', value: '15 giờ' }, { kind: 'time', value: '05 ngày làm việc' }, { kind: 'verification', value: '05 ngày làm việc' }])
})

test('checkNote: the ceiling must be stated in the text, and a ceiling that is not whole days fails closed', () => {
  const cited = ['thời hạn không quá 05 ngày làm việc']
  assert.deepEqual(checkNote({ text: 'Giải quyết ngay', citedTexts: cited, verificationTime: 'P5D' }).problems, [{ kind: 'verification', value: '05 ngày làm việc' }])
  assert.equal(checkNote({ text: 'không quá 05 ngày làm việc', citedTexts: cited, verificationTime: 'P1W' }).ok, true)
  assert.deepEqual(checkNote({ text: 'x', citedTexts: cited, verificationTime: 'PT4H' }).problems, [{ kind: 'verification', value: 'PT4H' }])
  assert.deepEqual(checkNote({ text: 'không quá 05 ngày làm việc', citedTexts: cited, verificationTime: 'P5DT8H' }).problems, [{ kind: 'verification', value: 'P5DT8H' }])
})

const AT = '2026-11-10T09:00:00Z'
const item = () => ({ id: 'i1', old_article: `${FROM}/dieu-5`, proposal: checkQuotes(proposal([{ article: 3, quote_new: QUOTE_24H }]), ctx5, { strict: true }), decision: 'chua', final: null, review: [] })

test('decide records the decision first in the trail, with before, after, by and at, and leaves the proposal alone', () => {
  const start = item()
  const snapshot = structuredClone(start)
  const accepted = decide(start, 'chap-nhan', {}, { by: 'bo1', at: AT, ...ctx5 })
  assert.deepEqual(start, snapshot)
  assert.deepEqual(accepted.proposal, snapshot.proposal)
  assert.equal(accepted.decision, 'chap-nhan')
  assert.deepEqual(accepted.final.to, [{ article: 3, quote_new: QUOTE_24H }])
  assert.deepEqual(accepted.review, [{ action: 'chap-nhan', before: { decision: 'chua', final: null }, after: { decision: 'chap-nhan', final: accepted.final }, by: 'bo1', at: AT }])
  const refused = decide(accepted, 'bac', { reason: '  chờ nghị định hướng dẫn  ' }, { by: 'bo2', at: '2026-11-10T10:00:00Z' })
  assert.deepEqual(refused.final, { to: [], reason: 'chờ nghị định hướng dẫn' })
  assert.equal(refused.review.length, 2)
  assert.equal(refused.review[0].action, 'bac')
  assert.deepEqual(refused.review[0].before, { decision: 'chap-nhan', final: accepted.final })
  assert.deepEqual(refused.review[1], accepted.review[0])
  refused.review[1].after.final.to[0].article = 0
  assert.equal(accepted.final.to[0].article, 3, 'the returned item shares nothing with its input')
})

test('bac needs a reason of at least 10 characters', () => {
  for (const reason of [undefined, '', '   ngắn    ', 7]) {
    assert.throws(() => decide(item(), 'bac', { reason }, { by: 'bo', at: AT }), (e) => e instanceof HttpError && e.code === 'reason-short')
  }
})

test('chap-nhan needs a proposal with a new article and every check passed', () => {
  const empty = { ...item(), proposal: checkQuotes(proposal([]), ctx5, { strict: true }) }
  assert.throws(() => decide(empty, 'chap-nhan', {}, { by: 'bo', at: AT, ...ctx5 }), (e) => e instanceof HttpError && e.code === 'proposal-unchecked')
  const badOld = { ...item(), proposal: checkQuotes(proposal([{ article: 3, quote_new: QUOTE_24H }], { quote_old: 'không có trong điều' }), ctx5, { strict: true }) }
  assert.throws(() => decide(badOld, 'chap-nhan', {}, { by: 'bo', at: AT, ...ctx5 }), (e) => e.code === 'proposal-unchecked')
  // Stored checks are not trusted: a forged quote marked as passed, or a proposal checked against other text, is refused.
  const forged = { ...item(), proposal: { ...item().proposal, to: [{ article: 3, quote_new: 'giải quyết trong 12 giờ kể từ thời điểm' }], checks: { old: true, new: [true] } } }
  assert.throws(() => decide(forged, 'chap-nhan', {}, { by: 'bo', at: AT, ...ctx5 }), (e) => e.code === 'proposal-unchecked')
  const changed = newArticles.map((a) => (a.number === 3 ? { ...a, text: 'Điều đã sửa' } : a))
  assert.throws(() => decide(item(), 'chap-nhan', {}, { by: 'bo', at: AT, ...ctx5, newArticles: changed }), (e) => e.code === 'proposal-unchecked')
  assert.throws(() => decide(item(), 'chap-nhan', {}, { by: 'bo', at: AT }), (e) => e.code === 'proposal-unchecked', 'no articles, nothing to check against')
})

test('sua re-checks the quotes and refuses any entry that is not verbatim, naming it', () => {
  const ctx = { by: 'bo', at: AT, ...ctx5 }
  const edited = decide(item(), 'sua', { to: [{ article: 15, quote_new: 'Ủy ban nhân dân cấp xã thực hiện đăng ký khai sinh' }], note: 'Sửa tay' }, ctx)
  assert.equal(edited.decision, 'sua')
  assert.deepEqual(edited.final.to, [{ article: 15, quote_new: 'Ủy ban nhân dân cấp xã thực hiện đăng ký khai sinh' }])
  assert.equal(edited.final.note, 'Sửa tay')
  assert.throws(
    () => decide(item(), 'sua', { to: [{ article: 3, quote_new: QUOTE_24H }, { article: 15, quote_new: 'bịa ra' }] }, ctx),
    (e) => e instanceof HttpError && e.code === 'quote-unchecked' && /Điều 15/.test(e.message),
  )
  assert.throws(() => decide(item(), 'sua', { to: [] }, ctx), (e) => e.code === 'quote-unchecked')
  assert.throws(() => decide(item(), 'giu', {}, ctx), (e) => e instanceof HttpError && e.code === 'decision-unknown')
})

test('resultingLegislation for 1.001193: Điều 5 and 16 become Điều 3 and 15, Điều 13 is dropped, Điều 11 is unresolved', () => {
  const ids = data.services.find((s) => s.identifier === '1.001193').legislation
  const ctx = (n) => ({ by: 'bo', at: AT, oldArticle: oldArticle(n), newArticles })
  const KHAI_SINH = 'Ủy ban nhân dân cấp xã thực hiện đăng ký khai sinh'
  const items = [
    decide(item(), 'chap-nhan', {}, ctx(5)),
    decide({ ...item(), old_article: `${FROM}/dieu-16` }, 'sua', { to: [{ article: 15, quote_new: KHAI_SINH }, { article: 3, quote_new: QUOTE_24H }] }, ctx(16)),
    decide({ ...item(), old_article: `${FROM}/dieu-13` }, 'bac', { reason: 'chờ nghị định hướng dẫn' }, ctx(13)),
    { ...item(), old_article: `${FROM}/dieu-11` },
  ]
  const out = resultingLegislation(ids, items, newArticles, FROM)
  const kept = ids.filter((id) => !id.startsWith(`${FROM}/`))
  // Luật 2014 cites 13, 16, 5, 11 in that order: the replacement of 16 comes first, and Điều 3 only once.
  assert.deepEqual(out.legislation.map((c) => c.id), [`${TO}/dieu-15`, `${TO}/dieu-3`, ...kept])
  assert.deepEqual(out.legislation.slice(0, 2).map((c) => c.trich), [KHAI_SINH, QUOTE_24H])
  assert.ok(out.legislation.slice(2).every((c) => c.trich === null))
  assert.deepEqual(out.dropped, [`${FROM}/dieu-13`])
  assert.deepEqual(out.unresolved, [`${FROM}/dieu-11`])
})

test('resultingLegislation never passes an old-law article through without a line, and keeps the excerpt of a kept citation', () => {
  const items = [decide(item(), 'chap-nhan', {}, { by: 'bo', at: AT, ...ctx5 })]
  const out = resultingLegislation([`${FROM}/dieu-18`, { id: 'tt-281-2016-btc/dieu-4', trich: 'Mức thu phí' }, `${FROM}/dieu-5`], items, newArticles, FROM)
  assert.deepEqual(out.unresolved, [`${FROM}/dieu-18`])
  assert.deepEqual(out.legislation, [{ id: 'tt-281-2016-btc/dieu-4', trich: 'Mức thu phí' }, { id: `${TO}/dieu-3`, trich: QUOTE_24H }])
})

test('resultingLegislation is told the old law: with no lines at all, its citations are unresolved, not passed through', () => {
  const out = resultingLegislation([`${FROM}/dieu-5`, 'tt-281-2016-btc/dieu-4'], [], newArticles, FROM)
  assert.deepEqual(out, { legislation: [{ id: 'tt-281-2016-btc/dieu-4', trich: null }], dropped: [], unresolved: [`${FROM}/dieu-5`] })
  assert.throws(() => resultingLegislation([], [], newArticles), TypeError)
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
