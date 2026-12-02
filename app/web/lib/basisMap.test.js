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
import { basisMap, changeDays, monthStops, nextKey, standIn, stepBack, stopIndex } from './basisMap.js'
import { related } from './graphLines.js'

const OLD = 'luat-ho-tich-2014/dieu-5'
const OTHER = 'luat-ho-tich-2014/dieu-32'
const DECREE = 'nd-123-2015/dieu-22'
const NEW = 'luat-ho-tich-2026/dieu-3'
const kt = (n) => `KT-${String(n).padStart(4, '0')}`

const article = (id, status = 'dang-dung', extra = {}) => ({ id, label: `Nhãn ${id}`, law: id.split('/')[0], status, until: null, from: '2016-01-01', uses: 0, ...extra })
const item = (n, extra = {}) => ({ id: kt(n), title: `Hỏi số ${n}`, serviceCode: '1.004873', status: 'dang-dung', until: null, replacedBy: null, ...extra })

// A graph as the server sends it: uses counts the links of an article.
function graph({ items, links = [], articles = [], crosswalk = [], asOf = '2026-12-01', today = '2026-12-01', crosswalkFailed = false }) {
  const codes = [...new Set(items.map((i) => i.serviceCode).filter(Boolean))].sort()
  return {
    asOf, today, items, links, crosswalk, crosswalkFailed,
    services: codes.map((code) => ({ code, name: `Thủ tục số ${code}` })),
    articles: articles.map((a) => ({ ...a, uses: links.filter(([, id]) => id === a.id).length })),
    counts: { review: 0, soon: 0 },
  }
}

const ITEMS = [item(1, { serviceCode: '1.001193' }), item(2), item(3), item(4, { serviceCode: null })]
const LINKS = [[kt(1), DECREE], [kt(2), OLD], [kt(3), OLD], [kt(3), OTHER]]
const END = { until: '2027-02-28' }
const NOW = graph({
  items: ITEMS.map((i) => (i.id === kt(2) || i.id === kt(3) ? { ...i, status: 'sap-het', ...END } : i)),
  links: LINKS,
  articles: [article(OLD, 'sap-het', END), article(OTHER, 'sap-het', END), article(DECREE)],
})
const LATER = graph({
  asOf: '2027-03-01',
  items: ITEMS.map((i) => (i.id === kt(2) || i.id === kt(3) ? { ...i, status: 'het-hieu-luc', ...END } : i)),
  links: LINKS,
  articles: [article(OLD, 'het-hieu-luc', END), article(OTHER, 'het-hieu-luc', END), article(NEW, 'dang-dung', { from: '2027-03-01' }), article(DECREE)],
  crosswalk: [{ from: OLD, to: [NEW], changes: ['doi-noi-dung'], confidence: 'can-xac-minh' }],
})

const node = (map, key) => map.nodes.find((n) => n.key === key)
const keys = (map, kind) => map.nodes.filter((n) => n.kind === kind).map((n) => n.key)
const places = (map) => Object.fromEntries(map.nodes.filter((n) => n.kind !== 'next').map((n) => [n.key, [n.x, n.y, n.w, n.h]]))
const many = (count, extra = () => ({}), options = {}) => {
  const items = Array.from({ length: count }, (_, i) => item(i + 1, { serviceCode: i < 30 ? '1.001193' : '1.004873', ...extra(i + 1) }))
  return graph({ items, links: items.map((i) => [i.id, OLD]), articles: [article(OLD)], ...options })
}

test('two days give the same places', () => {
  const now = basisMap(NOW)
  const later = basisMap(LATER)
  assert.deepEqual(places(later), places(now))
  assert.deepEqual(keys(now, 'next'), [])
  assert.deepEqual(keys(later, 'next'), [`n:${NEW}`])
  assert.deepEqual(keys(later, 'article'), [`a:${OLD}`, `a:${OTHER}`, `a:${DECREE}`])
  const rightmost = Math.max(...later.nodes.filter((n) => n.kind !== 'next').map((n) => n.x + n.w))
  assert.ok(node(later, `n:${NEW}`).x > rightmost)
  assert.deepEqual(now.heads.map((h) => h.label), ['Thủ tục', 'Mục tri thức', 'Điều luật'])
  assert.deepEqual(later.heads.map((h) => h.label), ['Thủ tục', 'Mục tri thức', 'Điều luật', 'Nay là'])
  assert.ok(later.width > now.width)
})

test('the nodes are listed by column, a procedure centred on its entries', () => {
  const map = basisMap(NOW)
  assert.deepEqual(keys(map, 'service'), ['s:1.001193', 's:1.004873'])
  assert.deepEqual(keys(map, 'item'), [kt(1), kt(2), kt(3), kt(4)].map((id) => `k:${id}`))
  assert.deepEqual(keys(map, 'group'), [])
  const [s, first, last] = ['s:1.004873', `k:${kt(2)}`, `k:${kt(3)}`].map((k) => node(map, k))
  assert.equal(s.y + s.h / 2, (first.y + last.y + last.h) / 2)
  assert.ok(!map.links.some(([, to]) => to === `k:${kt(4)}`), 'an entry of no procedure has no line from one')
  assert.equal(map.edges.length, map.links.length)
  assert.ok(map.edges.every((e) => e.d.startsWith('M')))
  for (const n of map.nodes) assert.ok(n.x + n.w <= map.width && n.y + n.h <= map.height, n.key)
})

test('what the table says of an ended article is told beside it', () => {
  const map = basisMap(LATER)
  assert.deepEqual(map.nowIs, {
    [`a:${OLD}`]: { to: [`n:${NEW}`], changes: ['doi-noi-dung'], confidence: 'can-xac-minh', removed: false, missing: false },
    [`a:${OTHER}`]: { to: [], changes: [], confidence: null, removed: false, missing: true },
  })
  assert.deepEqual(map.edges.filter((e) => e.next).map((e) => [e.from, e.to]), [[`a:${OLD}`, `n:${NEW}`]])
  assert.equal(node(map, `a:${OLD}`).unsure, true)
  assert.equal(node(map, `n:${NEW}`).unsure, true)
  assert.match(node(map, `a:${OLD}`).aria, /Cần xác minh/)
  assert.match(node(map, `a:${OTHER}`).aria, /Chưa có đối chiếu/)
  assert.match(node(map, `n:${NEW}`).aria, /^Nay là /)
  assert.deepEqual([...related(map.links, `n:${NEW}`)].sort(), [`a:${OLD}`, `k:${kt(2)}`, `k:${kt(3)}`, `n:${NEW}`, 's:1.004873'])
})

test('a table that cannot be read claims nothing about an ended article', () => {
  const map = basisMap({ ...LATER, crosswalk: [], crosswalkFailed: true })
  assert.deepEqual(map.nowIs, {})
  assert.doesNotMatch(node(map, `a:${OTHER}`).aria, /Chưa có đối chiếu/)
  assert.equal(map.heads.length, 3)
})

test('an article that became two is drawn with both, none on top of another', () => {
  const second = 'luat-ho-tich-2026/dieu-8'
  const map = basisMap({ ...LATER, crosswalk: [{ from: OLD, to: [NEW, second], changes: ['gop'], confidence: 'cao' }, { from: OTHER, to: [second], changes: ['gop'], confidence: 'cao' }], articles: [...LATER.articles, article(second)] })
  assert.deepEqual(keys(map, 'next'), [`n:${NEW}`, `n:${second}`])
  const [a, b] = keys(map, 'next').map((k) => node(map, k))
  assert.ok(b.y >= a.y + a.h)
  assert.equal(map.edges.filter((e) => e.next).length, 3)
})

test('an article five entries rest on is taller than one', () => {
  const items = Array.from({ length: 5 }, (_, i) => item(i + 1))
  const links = [...items.map((i) => [i.id, OLD]), [kt(1), OTHER], [kt(2), OTHER], [kt(1), DECREE]]
  const input = graph({ items, links, articles: [article(OLD), article(OTHER), article(DECREE)] })
  const map = basisMap(input)
  assert.deepEqual([OLD, OTHER, DECREE].map((id) => node(map, `a:${id}`).h), [96, 80, 64])
  assert.deepEqual([OLD, OTHER, DECREE].map((id) => node(map, `a:${id}`).uses), [5, 2, 1])
  assert.deepEqual([OLD, OTHER, DECREE].map((id) => node(basisMap(input, { large: true }), `a:${id}`).h), [144, 120, 96])
  assert.equal(node(basisMap(input, { large: true }), `k:${kt(1)}`).h, 96)
})

test('a replaced entry keeps its line and no longer counts for the article', () => {
  const items = Array.from({ length: 5 }, (_, i) => item(i + 1))
  const links = [...items.map((i) => [i.id, OLD]), [kt(4), OTHER], [kt(5), OTHER], [kt(1), DECREE], [kt(2), DECREE], [kt(3), DECREE], [kt(4), DECREE]]
  const input = graph({ items, links, articles: [article(OLD), article(OTHER), article(DECREE)] })
  const replaced = { ...input, items: items.map((i, n) => (n < 3 ? i : { ...i, status: 'da-thay', replacedBy: kt(1) })) }
  const map = basisMap(replaced)
  const nodes = [OLD, OTHER, DECREE].map((id) => node(map, `a:${id}`))
  assert.deepEqual(nodes.map((n) => [n.uses, n.h, n.note]), [[3, 80, '3 mục dựa vào'], [0, 64, '0 mục dựa vào'], [3, 80, '3 mục dựa vào']])
  assert.match(nodes[1].aria, /0 mục dựa vào$/)
  assert.deepEqual(map.links, basisMap(input).links)
  const cited = basisMap({ ...replaced, crosswalk: [{ from: OLD, to: [OTHER], changes: ['gop'], confidence: 'cao' }] })
  assert.equal(node(cited, `n:${OTHER}`).uses, 0)
})

test('an article is called removed only when every row of the table removes it', () => {
  const lineFor = (changes, to = []) => basisMap({ ...LATER, crosswalk: [{ from: OLD, to, changes, confidence: 'cao' }] })
  const told = (map) => [map.nowIs[`a:${OLD}`].removed, /Đã bỏ/.test(node(map, `a:${OLD}`).aria)]
  assert.deepEqual(told(lineFor(['bo'])), [true, true])
  assert.deepEqual(told(lineFor(['cho-nghi-dinh'])), [false, false])
  assert.deepEqual(told(lineFor(['bo', 'cho-nghi-dinh'])), [false, false])
  assert.deepEqual(told(lineFor(['bo', 'gop'], [NEW])), [false, false])
  assert.equal(lineFor(['bo']).nowIs[`a:${OTHER}`].removed, false)
})

test('sixty-one entries fold by procedure and sixty do not', () => {
  const sixty = basisMap(many(60))
  assert.equal(keys(sixty, 'item').length, 60)
  assert.deepEqual(keys(sixty, 'group'), [])
  const folded = basisMap(many(61))
  assert.deepEqual(keys(folded, 'item'), [])
  assert.deepEqual(keys(folded, 'group'), ['g:1.001193', 'g:1.004873'])
  assert.deepEqual([node(folded, 'g:1.001193').uses, node(folded, 'g:1.001193').open], [30, false])
  assert.ok(folded.links.some(([f, t]) => f === 's:1.001193' && t === 'g:1.001193'))
  assert.equal(folded.links.filter(([f, t]) => f === 'g:1.001193' && t === `a:${OLD}`).length, 1)
  assert.equal(node(folded, `a:${OLD}`).uses, 61)
  const opened = basisMap(many(61), { open: new Set(['g:1.001193']) })
  assert.equal(keys(opened, 'item').length, 30)
  assert.equal(node(opened, 'g:1.001193').open, true)
  assert.ok(!opened.links.some(([f, t]) => f === 'g:1.001193' || (t === 'g:1.001193' && f !== 's:1.001193')))
})

test('a group that needs review today starts open, whatever the day on view, and can be folded', () => {
  const ended = { status: 'het-hieu-luc', until: '2026-11-30' }
  const later = { status: 'het-hieu-luc', until: '2027-02-28' }
  const input = (asOf) => many(61, (n) => (n === 40 ? ended : n === 2 ? (asOf > '2027-02-28' ? later : { until: later.until }) : n === 3 ? { status: 'da-thay', until: ended.until, replacedBy: kt(4) } : {}), { asOf })
  const now = basisMap(input('2026-12-01'))
  assert.deepEqual(now.nodes.filter((n) => n.kind === 'group').map((n) => n.open), [false, true])
  assert.deepEqual(places(basisMap(input('2027-03-01'))), places(now))
  assert.deepEqual(basisMap(input('2026-12-01'), { closed: new Set(['g:1.004873']) }).nodes.filter((n) => n.kind === 'group').map((n) => n.open), [false, false])
})

test('arrows walk columns and links and stop at the edge', () => {
  const map = basisMap(LATER)
  const k = (n) => `k:${kt(n)}`
  assert.equal(nextKey(map, k(1), 'ArrowDown'), k(2))
  assert.equal(nextKey(map, k(2), 'ArrowUp'), k(1))
  assert.equal(nextKey(map, k(1), 'ArrowUp'), k(1))
  assert.equal(nextKey(map, k(4), 'ArrowDown'), k(4))
  assert.equal(nextKey(map, k(2), 'ArrowLeft'), 's:1.004873')
  assert.equal(nextKey(map, 's:1.004873', 'ArrowLeft'), 's:1.004873')
  assert.equal(nextKey(map, k(4), 'ArrowLeft'), k(4))
  assert.equal(nextKey(map, k(4), 'ArrowRight'), k(4))
  assert.equal(nextKey(map, `a:${OLD}`, 'ArrowRight'), `n:${NEW}`)
  assert.equal(nextKey(map, `n:${NEW}`, 'ArrowRight'), `n:${NEW}`)
  assert.equal(nextKey(map, `n:${NEW}`, 'ArrowLeft'), `a:${OLD}`)
  const mid = (key) => node(map, key).y + node(map, key).h / 2
  const nearest = [`a:${OLD}`, `a:${OTHER}`].sort((a, b) => Math.abs(mid(a) - mid(k(3))) - Math.abs(mid(b) - mid(k(3))))[0]
  assert.equal(nextKey(map, k(3), 'ArrowRight'), nearest)
  assert.equal(nextKey(map, k(3), 'Home'), k(3))
  assert.equal(nextKey(map, 'k:KT-9999', 'ArrowDown'), 'k:KT-9999')
})

test('every node is named in full', () => {
  const map = basisMap(LATER)
  assert.equal(node(map, `k:${kt(3)}`).aria, `${kt(3)}, Hỏi số 3, Cần rà lại, 2 căn cứ`)
  assert.equal(node(map, 's:1.004873').aria, 'Thủ tục 1.004873, Thủ tục số 1.004873, Cần rà lại, 2 mục tri thức')
  assert.equal(node(map, `a:${OTHER}`).aria, `Nhãn ${OTHER}, Cần rà lại, 1 mục dựa vào, Chưa có đối chiếu`)
  assert.equal(node(map, `n:${NEW}`).aria, `Nay là Nhãn ${NEW}, Đang dùng, thay cho Nhãn ${OLD}, Cần xác minh`)
  assert.equal(node(basisMap(many(61)), 'g:1.001193').aria, 'Nhóm thủ tục 1.001193, 30 mục tri thức, Đang dùng')
  for (const n of map.nodes) assert.ok(n.title && n.aria && typeof n.note === 'string', n.key)
})

test('each state is said in words, with the days left and the first day', () => {
  const items = [
    item(1, { status: 'sap-het', until: '2027-02-28' }),
    item(2, { status: 'chua-hieu-luc', until: '2027-02-28' }),
    item(3, { status: 'da-thay', replacedBy: kt(1) }),
    item(4),
    item(5, { serviceCode: '2.000815', status: 'da-thay', replacedBy: kt(1) }),
  ]
  const map = basisMap(graph({ items, links: [[kt(1), OLD], [kt(2), NEW], [kt(2), OLD]], articles: [article(OLD, 'sap-het', END), article(NEW, 'chua-hieu-luc', { from: '2027-03-01' })] }))
  assert.deepEqual([1, 2, 3, 4].map((n) => node(map, `k:${kt(n)}`).chip), ['Còn 90 ngày', 'Từ 01/03/2027', `thay bằng ${kt(1)}`, ''])
  assert.deepEqual([OLD, NEW].map((id) => node(map, `a:${id}`).chip), ['Còn 90 ngày', 'Từ 01/03/2027'])
  assert.match(node(map, `k:${kt(4)}`).aria, /Đang dùng, 0 căn cứ$/)
  assert.deepEqual(['s:1.004873', 's:2.000815'].map((k) => [node(map, k).state, node(map, k).chip]), [['chua-hieu-luc', 'Từ 01/03/2027'], ['da-thay', 'Đã thay']])
})

test('the last day of a law still counts as one day left', () => {
  const map = basisMap(graph({ asOf: '2027-02-28', items: [item(1, { status: 'sap-het', ...END })], links: [[kt(1), OLD]], articles: [article(OLD, 'sap-het', END)] }))
  assert.deepEqual([`k:${kt(1)}`, `a:${OLD}`].map((k) => node(map, k).chip), ['Còn 1 ngày', 'Còn 1 ngày'])
})

test('an empty graph has no nodes', () => {
  const map = basisMap(graph({ items: [] }))
  assert.deepEqual([map.nodes, map.links, map.edges, map.nowIs], [[], [], [], {}])
  assert.ok(map.width > 0 && map.height > 0)
})

test('the scrubber stops today and on the first of each later month', () => {
  const stops = monthStops('2026-11-15')
  assert.deepEqual(stops.slice(0, 4), ['2026-11-15', '2026-12-01', '2027-01-01', '2027-02-01'])
  assert.equal(stops.at(-1), '2027-12-01')
  assert.ok(stops.includes('2027-03-01'))
  assert.deepEqual(monthStops('2026-12-01', '2027-02-01'), ['2026-12-01', '2027-01-01', '2027-02-01'])
  assert.deepEqual(monthStops('2028-01-05'), ['2028-01-05'])
})

test('a node folded away is stood in for by the group of its entry', () => {
  const input = many(61)
  const folded = basisMap(input)
  assert.equal(standIn(input, folded, `k:${kt(40)}`), 'g:1.004873')
  assert.equal(standIn(input, folded, 'g:1.001193'), 'g:1.001193')
  assert.equal(standIn(input, basisMap(input, { open: new Set(['g:1.004873']) }), `k:${kt(40)}`), `k:${kt(40)}`)
  const none = many(61, (n) => (n === 2 ? { serviceCode: null } : {}))
  assert.equal(standIn(none, basisMap(none), `k:${kt(2)}`), 'g:-')
})

test('a node that is gone altogether has no stand-in', () => {
  const map = basisMap(LATER)
  for (const key of [null, undefined, 'n:luat-ho-tich-2026/dieu-99', 'k:KT-9999']) assert.equal(standIn(LATER, map, key), null, String(key))
})

test('the scrubber stands at the last stop reached by the day on view', () => {
  const stops = ['2026-12-01', '2027-01-01', '2027-02-01']
  const at = (day) => stopIndex(stops, day)
  assert.deepEqual(['2020-05-05', '2026-12-01', '2026-12-31', '2027-01-01', '2027-01-15', '2027-02-01', '2030-01-01'].map(at), [0, 0, 0, 1, 1, 2, 2])
})

test('a law changes the day after its last day and on its first day, once each, between today and the last stop', () => {
  const articles = [
    { from: '2016-01-01', until: '2027-02-28' },
    { from: '2027-03-01', until: null },
    { from: null, until: '2027-02-28' },
    { from: '2026-12-01', until: '2026-11-30' },
    { from: '2027-07-01', until: '2027-12-31' },
    { from: '2028-01-01', until: null },
  ]
  assert.deepEqual(changeDays(articles, '2026-12-01', '2027-12-01'), ['2027-03-01', '2027-07-01'])
  assert.deepEqual(changeDays([], '2026-12-01', '2027-12-01'), [])
})

test('a step back from between two stops goes to the stop just passed', () => {
  const stops = monthStops('2026-12-05', '2027-03-01')
  assert.equal(stepBack(stops, '2027-02-15'), '2027-02-01')
  assert.equal(stepBack(stops, '2026-12-20'), '2026-12-05')
  assert.equal(stepBack(stops, '2027-06-10'), '2027-03-01')
  assert.equal(stepBack(stops, '2027-02-01'), null)
  assert.equal(stepBack(stops, '2026-12-05'), null)
  assert.equal(stepBack(stops, '2026-01-01'), null)
})
