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
import {
  checkChip, toneMark, hoursText, clipText, searchProcesses, compareRows, crosswalkRows, evidenceView,
  claimFilters, filterClaimGroups, crosswalkFilters, filterCrosswalk, pageSummary,
} from './evidence.js'

const data = (path) => JSON.parse(readFileSync(new URL(`../../data/${path}`, import.meta.url), 'utf8'))

// The shape GET /public/evidence answers, built from the shipped data files: the step remark is left out, as the route does.
function realPayload() {
  const qtnb = data('qtnb/hcm-3424.json')
  return {
    evidence: data('evidence/evidence.json'),
    crosswalk: data('crosswalk/luat-ho-tich-2014-2026.json'),
    qtnb: { source: qtnb.source, processes: qtnb.processes.map((p) => ({ ...p, branches: p.branches.map((b) => ({ ...b, steps: b.steps.map(({ remark, ...s }) => s) })) })) },
    provinces: data('qtnb/2.000635-cac-tinh.json'),
    generatedAt: '2026-11-10T00:00:00.000Z',
  }
}

const doc = (id, extra = {}) => ({ id, title: `Văn bản ${id}`, number: '01/2026', issuer: 'Cơ quan', url: `https://example.org/${id}.pdf`, retrievedAt: '2026-11-10', sha256: null, textLayer: true, note: '', ...extra })
const claim = (extra = {}) => ({
  id: 'c1', subject: '2.000635', field: 'deadline', value: 'Ngay trong ngày',
  sources: [{ doc: 'd1', locator: 'Điều 5', quote: 'giải quyết ngay trong ngày' }], conflicts: [], check: 'khop-van-ban-goc', note: '', ...extra,
})
const small = () => ({
  evidence: { documents: [doc('d1'), doc('d2')], claims: [claim()], verify: [{ id: 'v1', question: 'Có miễn không?', why: 'Vì sao', sources: ['d1'] }] },
  crosswalk: { from: 'luat-ho-tich-2014', to: 'luat-ho-tich-2026', rows: [{ id: 'r1', from: { article: 5, quote: 'cũ' }, to: [{ article: 3, quote: 'mới' }], change: 'doi-thoi-han', confidence: 'cao', note: '' }] },
  qtnb: { source: { number: '3424/QĐ-UBND', date: '2025-12-25', issuer: 'UBND', url: 'https://example.org/3424' }, processes: [{ stt: 'C.1', code: '2.000635', name: 'Cấp bản sao', form: 'Trực tuyến', deadline: 'Ngay', fee: '8.000 đồng', branches: [{ name: null, steps: [{ no: 'Bước 1', content: 'Tiếp nhận', role: 'Một cửa', time: '01 giờ làm việc', hours: 1, days: null }], totalHours: 1, totalDays: null, computed: true, note: '' }] }] },
  provinces: { code: '2.000635', provinces: [{ id: 'x', name: 'Tỉnh X', status: 'co-van-ban', document: { number: '1/QĐ', date: '2026-01-02', issuer: 'UBND', url: 'https://example.org/x' }, afterRestructure: true, steps: [{ no: 'B1', content: 'Làm', role: 'CB', time: '0,5 giờ làm việc', hours: 0.5, days: null }], totalHours: 0.5, computed: true, note: 'ghi chú' }] },
})

test('the check chip says its level in words and tone; an unknown level is muted', () => {
  assert.deepEqual(checkChip('khop-van-ban-goc'), { label: 'Khớp văn bản gốc', tone: 'ok' })
  assert.deepEqual(checkChip('cac-nguon-lech-nhau'), { label: 'Các nguồn lệch nhau', tone: 'warn' })
  assert.deepEqual(checkChip('chua-doi-chieu-duoc'), { label: 'Chưa đối chiếu được', tone: 'muted' })
  for (const odd of ['da-tham-dinh', '', undefined, null, 3, {}]) assert.deepEqual(checkChip(odd), { label: 'Chưa đối chiếu được', tone: 'muted' }, String(odd))
})

test('every tone has a glyph, so colour is never the only signal', () => {
  assert.equal(toneMark('ok'), '✓')
  assert.equal(toneMark('warn'), '!')
  assert.equal(toneMark('muted'), '○')
  assert.equal(toneMark('anything else'), '○')
})

test('hours use the decimal comma', () => {
  assert.equal(hoursText(8), '8 giờ')
  assert.equal(hoursText(0.5), '0,5 giờ')
  assert.equal(hoursText(7.25), '7,25 giờ')
})

test('only text over the limit is clipped, at a word, with its full text kept by the caller', () => {
  assert.deepEqual(clipText('ngắn', 200), { short: 'ngắn', clipped: false })
  const long = `${'từ '.repeat(100)}cuối`
  const r = clipText(long, 50)
  assert.equal(r.clipped, true)
  assert.ok(r.short.endsWith('…'))
  assert.ok(r.short.length <= 51)
  assert.ok(long.startsWith(r.short.slice(0, -1)))
  assert.deepEqual(clipText(undefined, 10), { short: '', clipped: false })
})

test('evidenceView is never ready for a missing, empty or malformed answer', () => {
  for (const bad of [null, undefined, 'x', 3, [], {}, { evidence: { claims: [] } }, { evidence: null }]) {
    assert.notEqual(evidenceView(bad).status, 'ready', JSON.stringify(bad))
    assert.equal(evidenceView(bad).sections, null)
  }
  assert.equal(evidenceView(null).status, 'error')
  assert.equal(evidenceView({}).status, 'error')
})

test('an answer of the right shape with nothing in a list is empty, not ready', () => {
  for (const cut of [(p) => { p.evidence.claims = [] }, (p) => { p.crosswalk.rows = [] }, (p) => { p.provinces.provinces = [] }, (p) => { p.qtnb.processes = [] }, (p) => { p.evidence.verify = [] }]) {
    const p = small()
    cut(p)
    const v = evidenceView(p)
    assert.equal(v.status, 'empty')
    assert.equal(v.sections, null)
  }
})

test('a full answer is ready', () => {
  const v = evidenceView(small())
  assert.equal(v.status, 'ready')
  assert.deepEqual(Object.keys(v.sections).sort(), ['claimGroups', 'crosswalk', 'documents', 'hcm', 'provinces', 'verify'])
  // The documents the sources page lists, each as a link with its date read; none of the raw fields beyond those.
  assert.ok(v.sections.documents.length > 0)
  for (const d of v.sections.documents) assert.deepEqual(Object.keys(d).sort(), ['id', 'issuer', 'number', 'retrievedAt', 'title', 'url'])
  // An open point keeps the ids of the documents it cites, which tell the source pages whose point it is.
  assert.deepEqual(v.sections.verify.map((x) => x.docs), [['d1']])
})

test('a wrong shape anywhere is an error, not a ready page with a chip', () => {
  const breaks = {
    'claim without a value': (p) => { p.evidence.claims[0].value = '' },
    'source of an unknown document': (p) => { p.evidence.claims[0].sources[0].doc = 'nope' },
    'quote that is neither text nor null': (p) => { p.evidence.claims[0].sources[0].quote = 5 },
    'conflict of an unknown document': (p) => { p.evidence.claims[0].conflicts = [{ doc: 'nope', value: 'x' }] },
    'document address that is not https': (p) => { p.evidence.documents[0].url = 'javascript:alert(1)' },
    'document address that is http': (p) => { p.evidence.documents[0].url = 'http://example.org/a.pdf' },
    'a claim that matches but rests on a document with no checked text layer': (p) => { p.evidence.documents[0].textLayer = null },
    'a conflict on a claim that says it matches': (p) => { p.evidence.claims[0].conflicts = [{ doc: 'd2', value: 'khác' }] },
    'verify question of an unknown document': (p) => { p.evidence.verify[0].sources = ['nope'] },
    'documents that are not a list': (p) => { p.evidence.documents = {} },
    'crosswalk rows that are not a list': (p) => { p.crosswalk.rows = 'x' },
    'crosswalk side without an article': (p) => { p.crosswalk.rows[0].from.article = 'năm' },
    'qtnb without processes': (p) => { delete p.qtnb.processes },
    'a step without a time': (p) => { delete p.qtnb.processes[0].branches[0].steps[0].time },
    'provinces without a list': (p) => { p.provinces = { code: 'x' } },
    'a province that has a document but no steps': (p) => { p.provinces.provinces[0].steps = [] },
    'a province with an unknown status': (p) => { p.provinces.provinces[0].status = 'moi' },
    'a province that was not found but has a document': (p) => { p.provinces.provinces[0].status = 'khong-tim-thay' },
  }
  for (const [name, mutate] of Object.entries(breaks)) {
    const p = small()
    mutate(p)
    assert.equal(evidenceView(p).status, 'error', name)
  }
})

test('the shipped data files give a ready page', () => {
  const v = evidenceView(realPayload())
  assert.equal(v.status, 'ready')
  const claims = v.sections.claimGroups.flatMap((g) => g.claims)
  assert.equal(claims.length, 18)
  assert.deepEqual(['ok', 'warn', 'muted'].map((t) => claims.filter((c) => c.chip.tone === t).length), [8, 6, 4])
  assert.equal(v.sections.provinces.length, 7)
  assert.equal(v.sections.hcm.processes.length, 55)
  assert.equal(v.sections.verify.length, 16)
  assert.equal(v.sections.crosswalk.length, 26)
})

test('a claim lists its sources with the quote word for word, and its conflicts beside its value', () => {
  const real = evidenceView(realPayload()).sections.claimGroups
  const name = real.flatMap((g) => g.claims).find((c) => c.id === '2000635-name')
  assert.equal(name.chip.label, 'Các nguồn lệch nhau')
  assert.equal(name.value, 'Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh')
  assert.equal(name.sources[0].quote, 'Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh')
  assert.ok(name.sources.every((s) => s.url.startsWith('https://')))
  assert.deepEqual(name.conflicts.map((c) => c.value), ['Thủ tục cấp bản sao Trích lục hộ tịch', 'Cấp bản sao trích lục hộ tịch'])
  assert.ok(name.conflicts.every((c) => c.title && c.url))
  const jurisdiction = real.flatMap((g) => g.claims).find((c) => c.field === 'jurisdiction')
  assert.ok(jurisdiction.sources.some((s) => s.quote === null))
  assert.equal(name.fieldLabel, 'Tên thủ tục')
})

test('claims are grouped by subject, a procedure by its code and a law by its title', () => {
  const groups = evidenceView(realPayload()).sections.claimGroups
  assert.equal(groups[0].label, 'Thủ tục 2.000635')
  assert.ok(groups.some((g) => g.label.startsWith('Luật Hộ tịch')))
  const circular = groups.find((g) => g.subject === 'tt-281-2016-btc')
  assert.equal(circular.label, 'TT 281/2016/TT-BTC')
  assert.match(circular.title, /^Thông tư quy định mức thu/)
  assert.equal(groups.find((g) => g.subject === 'luat-ho-tich-2026').title, undefined)
  assert.equal(groups[0].title, undefined)
  assert.equal(new Set(groups.map((g) => g.subject)).size, groups.length)
})

test('compareRows gives one row per province with the time of each step as the document words it', () => {
  const rows = compareRows(data('qtnb/2.000635-cac-tinh.json').provinces)
  assert.deepEqual(rows.map((r) => r.id), ['tp-hcm', 'ha-noi', 'cao-bang', 'lang-son', 'an-giang', 'hue', 'dong-nai'])
  const hcm = rows[0]
  assert.deepEqual(hcm.steps.map((s) => s.time), ['01 giờ làm việc', '0,5 giờ làm việc', '04 giờ làm việc', '0,5 giờ làm việc', '01 giờ làm việc', '01 giờ làm việc', 'Theo Giấy hẹn'])
  assert.equal(hcm.stepCount, 7)
  assert.deepEqual(hcm.total, { text: '8 giờ', by: 'do ta cộng' })
  assert.deepEqual(hcm.restructure, { label: 'Sau sáp nhập', tone: 'muted' })
  assert.equal(hcm.document.date, '25/12/2025')
})

test('only a total the team added says «do ta cộng»; a total the document states says so', () => {
  const rows = Object.fromEntries(compareRows(data('qtnb/2.000635-cac-tinh.json').provinces).map((r) => [r.id, r]))
  assert.equal(rows['tp-hcm'].total.by, 'do ta cộng')
  for (const id of ['cao-bang', 'lang-son', 'an-giang', 'hue']) assert.deepEqual(rows[id].total, { text: '8 giờ', by: 'văn bản ghi' }, id)
  assert.deepEqual(rows['ha-noi'].total, { text: 'Không có tổng giờ', by: null })
  assert.deepEqual(rows['lang-son'].restructure, { label: 'Trước sáp nhập', tone: 'warn' })
})

test('the province with no document shows no number at all', () => {
  const dn = compareRows(data('qtnb/2.000635-cac-tinh.json').provinces).find((r) => r.id === 'dong-nai')
  assert.equal(dn.found, false)
  assert.equal(dn.statusText, 'không tìm thấy văn bản')
  assert.deepEqual(dn.steps, [])
  assert.equal(dn.stepCount, null)
  assert.equal(dn.total, null)
  assert.equal(dn.document, null)
  assert.equal(dn.restructure, null)
  assert.match(dn.note, /Không tìm thấy quy trình nội bộ/)
  // Nothing the page prints for the row may be a count or a total.
  assert.doesNotMatch(JSON.stringify({ stepCount: dn.stepCount, total: dn.total }), /\d/)
})

test('a step keeps its own text and flags the long ones', () => {
  const ha = compareRows(data('qtnb/2.000635-cac-tinh.json').provinces).find((r) => r.id === 'ha-noi')
  assert.ok(ha.steps.some((s) => s.clip.clipped))
  const first = ha.steps[0]
  assert.equal(first.content, data('qtnb/2.000635-cac-tinh.json').provinces[1].steps[0].content)
})

test('crosswalkRows names the change and confidence and keeps every quote', () => {
  const rows = crosswalkRows(data('crosswalk/luat-ho-tich-2014-2026.json'))
  assert.equal(rows.length, 26)
  const first = rows[0]
  assert.equal(first.id, 'ht-5-1')
  assert.deepEqual(first.change, { key: 'giu-nguyen', label: 'Giữ nguyên' })
  assert.deepEqual(first.confidence, { label: 'Độ tin cậy cao', tone: 'muted' })
  assert.equal(first.from.article, 5)
  assert.equal(first.to[0].article, 3)
  const removed = rows.find((r) => r.change.key === 'bo')
  assert.deepEqual(removed.to, [])
  assert.deepEqual(rows.find((r) => r.confidence.tone === 'warn').confidence.label, 'Cần xác minh')
  assert.ok(rows.every((r) => r.confidence.tone !== 'ok'))
})

test('an unknown change or confidence gets a plain fallback, not a crash and not green', () => {
  const [row] = crosswalkRows({ rows: [{ id: 'r', from: { article: 1, quote: 'a' }, to: [], change: 'la', confidence: 'la', note: '' }] })
  assert.equal(row.change.label, 'Chưa phân loại')
  assert.equal(row.confidence.tone, 'muted')
})

test('searching the TP.HCM processes ignores accents, case and the order of words', () => {
  const list = evidenceView(realPayload()).sections.hcm.processes
  assert.equal(searchProcesses(list, '').length, 55)
  assert.equal(searchProcesses(list, '   ').length, 55)
  const found = searchProcesses(list, 'CAP BAN SAO')
  assert.ok(found.length > 0 && found.length < 55)
  assert.ok(found.some((p) => p.code === '2.000635'))
  assert.deepEqual(searchProcesses(list, '2.000635').map((p) => p.code), ['2.000635'])
  assert.deepEqual(searchProcesses(list, 'C.1').map((p) => p.stt), ['C.1'])
  assert.deepEqual(searchProcesses(list, 'sao cấp'), searchProcesses(list, 'cap sao'))
  assert.deepEqual(searchProcesses(list, 'zzzz không có'), [])
  assert.equal(searchProcesses(list, 'Đ').length, searchProcesses(list, 'd').length)
})

test('a TP.HCM process keeps its branches, with a total in hours or days, or none', () => {
  const list = evidenceView(realPayload()).sections.hcm.processes
  const c1 = list.find((p) => p.code === '2.000635')
  assert.equal(c1.branches.length, 2)
  assert.deepEqual(c1.branches.map((b) => b.name), ['Cấp xã', 'Sở Tư pháp'])
  const several = list.find((p) => p.branches.length === 3)
  assert.match(several.branches[0].name, /^Trường hợp 1/)
  const totals = list.flatMap((p) => p.branches.map((b) => b.total.text))
  assert.ok(totals.some((t) => /ngày$/.test(t)))
  assert.ok(totals.some((t) => /giờ$/.test(t)))
  assert.ok(totals.includes('Không có tổng'))
  assert.ok(list.some((p) => p.branches.some((b) => b.name === null)))
})

test('claim filters count each check level present, «Tất cả» first, in the order of the levels', () => {
  const groups = evidenceView(realPayload()).sections.claimGroups
  assert.deepEqual(claimFilters(groups).map((f) => [f.key, f.label, f.count]), [
    ['all', 'Tất cả', 18], ['khop-van-ban-goc', 'Khớp văn bản gốc', 8], ['cac-nguon-lech-nhau', 'Các nguồn lệch nhau', 6], ['chua-doi-chieu-duoc', 'Chưa đối chiếu được', 4],
  ])
  const onlyOk = [{ subject: 's', claims: [{ check: 'khop-van-ban-goc' }] }]
  assert.deepEqual(claimFilters(onlyOk).map((f) => f.key), ['all', 'khop-van-ban-goc'])
})

test('a claim of an unknown level is counted and filtered as not checked, never as matching', () => {
  const v = evidenceView({ ...small(), evidence: { ...small().evidence, claims: [claim({ check: 'la' })] } })
  const [c] = v.sections.claimGroups[0].claims
  assert.equal(c.check, 'chua-doi-chieu-duoc')
  assert.equal(filterClaimGroups(v.sections.claimGroups, 'khop-van-ban-goc').length, 0)
})

test('filtering claims keeps only the groups that still hold one, in their order', () => {
  const groups = evidenceView(realPayload()).sections.claimGroups
  assert.equal(filterClaimGroups(groups, 'all'), groups)
  const warn = filterClaimGroups(groups, 'cac-nguon-lech-nhau')
  assert.equal(warn.flatMap((g) => g.claims).length, 6)
  assert.ok(warn.every((g) => g.claims.length > 0 && g.claims.every((c) => c.check === 'cac-nguon-lech-nhau')))
  const order = groups.map((g) => g.subject)
  assert.deepEqual(warn.map((g) => g.subject), order.filter((s) => warn.some((g) => g.subject === s)))
})

test('claim groups carry an anchor under #bang-chung, unique and made of plain letters', () => {
  const groups = evidenceView(realPayload()).sections.claimGroups
  assert.equal(groups[0].anchor, 'bang-chung-2-000635')
  assert.ok(groups.every((g) => /^bang-chung-[a-z0-9-]+$/.test(g.anchor)))
  assert.equal(new Set(groups.map((g) => g.anchor)).size, groups.length)
})

test('crosswalk filters list the kinds present, the most frequent first, after «Tất cả»', () => {
  const rows = crosswalkRows(data('crosswalk/luat-ho-tich-2014-2026.json'))
  const filters = crosswalkFilters(rows)
  assert.deepEqual(filters[0], { key: 'all', label: 'Tất cả', count: 26 })
  assert.deepEqual(filters[1], { key: 'doi-noi-dung', label: 'Đổi nội dung', count: 15 })
  assert.equal(filters.reduce((n, f) => (f.key === 'all' ? n : n + f.count), 0), 26)
  assert.ok(filters.slice(1).every((f, i, a) => i === 0 || a[i - 1].count >= f.count))
  assert.equal(filterCrosswalk(rows, 'all'), rows)
  assert.ok(filterCrosswalk(rows, 'bo').every((r) => r.change.key === 'bo'))
})

test('a crosswalk row is the same text only when its one target quote equals its source', () => {
  const rows = crosswalkRows(data('crosswalk/luat-ho-tich-2014-2026.json'))
  assert.deepEqual(rows.filter((r) => r.same).map((r) => r.id), ['ht-5-1', 'ht-5-2', 'ht-5-7'])
  const [two] = crosswalkRows({ rows: [{ id: 'r', from: { article: 1, quote: 'a' }, to: [{ article: 2, quote: 'a' }, { article: 3, quote: 'a' }], change: 'gop', confidence: 'cao', note: '' }] })
  assert.equal(two.same, false)
})

test('the summary counts each section from the data', () => {
  const s = pageSummary(evidenceView(realPayload()).sections)
  assert.deepEqual(s.map((t) => [t.id, t.count]), [['bang-chung', 18], ['doi-chieu', 26], ['quy-trinh', 7], ['can-xac-minh', 16]])
  assert.equal(s[0].detail, '8 khớp văn bản gốc, 6 nguồn lệch nhau, 4 chưa đối chiếu được')
  assert.equal(s[1].detail, '15 đổi nội dung, 3 bỏ, 3 giữ nguyên')
  assert.equal(s[2].detail, '6 có văn bản, 55 quy trình của TP.HCM')
  assert.ok(s.every((t) => t.label && t.detail && !/[—–]/.test(t.detail)))
})
