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
import { readFileSync } from 'node:fs'
import { stringify } from 'yaml'
import { buildPackage, readPackage, keyFromSeed } from './package.js'
import {
  FLOW_ROLES, compose, nationalFiles, provinceFiles, excerptOf, hoursOf, defaultFlow, guardErrors, diffServices,
} from './layers.js'

const key = keyFromSeed(Buffer.alloc(32, 7).toString('base64'))
const readJson = (rel) => JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8'))
const yml = (o) => Buffer.from(stringify(o))

const ARTICLES = [
  { id: 'nd-23-2015/dieu-5', text: 'Điều 5... nội dung dài hơn đoạn trích' },
  { id: 'nq-1/dieu-1', text: 'Điều 1 của nghị quyết' },
]
const FIELDS = [{ id: 'document_name', label: 'Tên giấy tờ', type: 'text', required: true }]
const OFFER = { '@type': 'Offer', price: 2000, priceCurrency: 'VND', description: '2.000 đồng/trang' }
const NATIONAL = {
  serviceType: 'Chứng thực',
  provider: 'UBND cấp xã',
  offers: OFFER,
  processingTime: 'P1D',
  'x:processingTimeNote': 'Trong ngày',
  documentsRequired: [{ name: 'Bản chính', required: true }],
  legislation: [{ id: 'nd-23-2015/dieu-5', trich: 'Điều 5...' }],
  'x:jurisdiction': 'bat-ky',
  'dcterms:source': 'https://example.org/2630',
}
const MANIFEST = { dinh_dang: 1, ma: '2.000815', ten: 'Chứng thực bản sao', phien_ban: '1.0.0', hieu_luc_tu: '2026-11-06', tham_dinh: false }
const NATIONAL_REF = '2.000815/quoc-gia@1.0.0'

async function packed(lop, files, over = {}) {
  const base = lop === 'tinh' && !files.has('thu-tuc.yaml') ? NATIONAL_REF : null
  return readPackage(await buildPackage({ ...MANIFEST, lop, nha_phat_hanh: lop === 'tinh' ? 'hcm' : 'quoc-gia', dua_tren: { quoc_gia: base, tinh: null }, ...over }, files, key))
}
const yamls = (o) => new Map(Object.entries(o).filter(([, data]) => data !== undefined).map(([name, data]) => [name, yml(data)]))
const national = async (over = {}) => packed('quoc-gia', yamls({ 'thu-tuc.yaml': { ...NATIONAL, ...over } }))
const layer = (files = {}) => ({
  'luong.yaml': { buoc: defaultFlow('P1D') },
  'to-khai.yaml': { 'x:fields': FIELDS },
  'giay-ket-qua.yaml': { 'x:issuesCertificate': false },
  ...files,
})
const province = async (files = {}) => packed('tinh', yamls(layer(files)))
const standalone = async () => packed('tinh', yamls(layer({ 'thu-tuc.yaml': NATIONAL })))
const ghiDeOf = async (files) => (await packed('tinh', new Map([['ghi-de.yaml', files.get('ghi-de.yaml')]]))).data['ghi-de.yaml']

const NATIONAL_PKG = await national()
const base = compose(NATIONAL_PKG, await province()).service
const refuses = (fn, label) => assert.throws(fn, (e) => e.status === 400 && Array.isArray(e.errors) && e.errors[0].includes(label))

test('compose merges national and province and keeps plain ids in legislation', async () => {
  const { service, excerpts } = compose(NATIONAL_PKG, await province())
  assert.equal(service['@type'], 'GovernmentService')
  assert.equal(service.processingTime, 'P1D')
  assert.deepEqual(service['x:fields'], FIELDS)
  assert.deepEqual(service['x:flow'], defaultFlow('P1D'))
  assert.deepEqual(service.legislation, ['nd-23-2015/dieu-5'])
  assert.deepEqual(excerpts, [{ id: 'nd-23-2015/dieu-5', trich: 'Điều 5...' }])
  assert.equal(service.identifier, '2.000815')
  assert.equal(service.name, 'Chứng thực bản sao')
  assert.equal('x:certificateValidityMonths' in service, false)
})
test('ghi-de replaces the fee and appends province citations', async () => {
  const ghiDe = { offers: { ...OFFER, price: 8000 }, can_cu_them: [{ id: 'nq-1/dieu-1', trich: 'a' }, { id: 'nd-23-2015/dieu-5', trich: 'Điều 5...' }] }
  const { service, excerpts } = compose(NATIONAL_PKG, await province({ 'ghi-de.yaml': ghiDe }))
  assert.equal(service.offers.price, 8000)
  assert.deepEqual(service.legislation, ['nd-23-2015/dieu-5', 'nq-1/dieu-1'])
  assert.equal(excerpts.length, 2)
})
test('compose without a national layer reads thu-tuc.yaml from the province package', async () => {
  assert.equal(compose(null, await standalone()).service.processingTime, 'P1D')
})
test('compose refuses a self-authored package without thu-tuc.yaml', async () => {
  const p = await province()
  assert.throws(() => compose(null, p), { status: 400 })
})
test('compose carries the certificate validity when the layer has it', async () => {
  const p = await province({ 'giay-ket-qua.yaml': { 'x:issuesCertificate': true, 'x:certificateValidityMonths': 12 } })
  const { service } = compose(NATIONAL_PKG, p)
  assert.equal(service['x:issuesCertificate'], true)
  assert.equal(service['x:certificateValidityMonths'], 12)
})
const CITE = { id: 'nq-1/dieu-1', trich: 'a' }
const HOSTILE_PROVINCE = {
  'can_cu_them is not a list': { 'ghi-de.yaml': { can_cu_them: 'abc' } },
  'can_cu_them holds null and a number': { 'ghi-de.yaml': { can_cu_them: [null, 5] } },
  'can_cu_them entry without trich': { 'ghi-de.yaml': { can_cu_them: [{ id: 'nq-1/dieu-1' }] } },
  'can_cu_them entry with a numeric id': { 'ghi-de.yaml': { can_cu_them: [{ id: 5, trich: 'a' }] } },
  'ghi-de fee without any citation': { 'ghi-de.yaml': { offers: OFFER } },
  'ghi-de fee with an empty citation list': { 'ghi-de.yaml': { offers: OFFER, can_cu_them: [] } },
  'ghi-de fee that is a string': { 'ghi-de.yaml': { offers: 'abc', can_cu_them: [CITE] } },
  'ghi-de fee that is null': { 'ghi-de.yaml': { offers: null, can_cu_them: [CITE] } },
  'ghi-de that is a string': { 'ghi-de.yaml': 'abc' },
  'ghi-de that is empty': { 'ghi-de.yaml': null },
  'to-khai missing': { 'to-khai.yaml': undefined },
  'to-khai without x:fields': { 'to-khai.yaml': {} },
  'x:fields that is a string': { 'to-khai.yaml': { 'x:fields': 'abc' } },
  'giay-ket-qua missing': { 'giay-ket-qua.yaml': undefined },
  'x:issuesCertificate that is a string': { 'giay-ket-qua.yaml': { 'x:issuesCertificate': 'yes' } },
  'certificate validity of zero': { 'giay-ket-qua.yaml': { 'x:issuesCertificate': true, 'x:certificateValidityMonths': 0 } },
  'certificate validity that is a string': { 'giay-ket-qua.yaml': { 'x:issuesCertificate': true, 'x:certificateValidityMonths': 'x' } },
  'luong missing': { 'luong.yaml': undefined },
  'luong that is a string': { 'luong.yaml': 'abc' },
}
for (const [what, files] of Object.entries(HOSTILE_PROVINCE)) {
  test(`compose refuses a province layer where ${what}`, async () => {
    const [n, p] = [NATIONAL_PKG, await province(files)]
    assert.throws(() => compose(n, p), (e) => e.status === 400 && e.errors.length > 0)
  })
}
const HOSTILE_NATIONAL = {
  'legislation is a string': { legislation: 'abc' },
  'legislation holds null and a number': { legislation: [null, 5] },
  'legislation entry without trich': { legislation: [{ id: 'nd-23-2015/dieu-5' }] },
  'legislation entry with a numeric trich': { legislation: [{ id: 'nd-23-2015/dieu-5', trich: 5 }] },
  'offers is a string': { offers: 'abc' },
  'documentsRequired is a string': { documentsRequired: 'abc' },
}
for (const [what, over] of Object.entries(HOSTILE_NATIONAL)) {
  test(`compose refuses a national layer where ${what}`, async () => {
    const [n, p] = [await national(over), await province()]
    assert.throws(() => compose(n, p), (e) => e.status === 400 && e.errors.length > 0)
  })
}
test('compose refuses a national thu-tuc.yaml that is not a record, and collects every error', async () => {
  const scalar = await packed('quoc-gia', yamls({ 'thu-tuc.yaml': 'abc' }))
  const p0 = await province()
  assert.throws(() => compose(scalar, p0), (e) => e.status === 400)
  const [n, p] = [NATIONAL_PKG, await province({ 'to-khai.yaml': {}, 'giay-ket-qua.yaml': {} })]
  assert.throws(
    () => compose(n, p),
    (e) => e.status === 400 && e.errors.length === 2,
  )
})
test('nationalFiles then provinceFiles then compose gives the bundled 2.000815 back', async () => {
  const s = readJson('../data/services/2.000815.jsonld')
  const articles = s.legislation.map((id) => ({ id, text: `văn bản ${id}` }))
  const n = await packed('quoc-gia', nationalFiles(s, articles), { ma: s.identifier, ten: s.name })
  const withFlow = { ...s, 'x:flow': defaultFlow('P1D') }
  const files = provinceFiles(withFlow, n, articles)
  const p = await packed('tinh', files, { ma: s.identifier, ten: s.name })
  assert.deepEqual(compose(n, p).service, withFlow)
  assert.deepEqual([...files.keys()].sort(), ['giay-ket-qua.yaml', 'luong.yaml', 'thu-tuc.jsonld', 'to-khai.yaml'])
})
test('thu-tuc.jsonld is the composed service without a context', async () => {
  const files = provinceFiles(base, NATIONAL_PKG, ARTICLES)
  assert.deepEqual(JSON.parse(files.get('thu-tuc.jsonld')), base)
})
test('a self-authored service keeps thu-tuc.yaml and accepts any change', async () => {
  const s = { ...base, processingTime: 'P9D', provider: 'Sở' }
  const files = provinceFiles(s, null, ARTICLES)
  assert.ok(files.has('thu-tuc.yaml'))
  assert.equal(files.has('ghi-de.yaml'), false)
  assert.deepEqual(compose(null, await packed('tinh', files)).service, s)
})
test('a fee with citations round trips through ghi-de', async () => {
  const s = { ...base, offers: { ...OFFER, price: 8000 }, legislation: [...base.legislation, 'nq-1/dieu-1'] }
  const files = provinceFiles(s, NATIONAL_PKG, ARTICLES)
  const ghiDe = await ghiDeOf(files)
  assert.deepEqual(ghiDe.can_cu_them, [{ id: 'nq-1/dieu-1', trich: 'Điều 1 của nghị quyết' }])
  assert.equal(ghiDe.offers.price, 8000)
  assert.deepEqual(compose(NATIONAL_PKG, await packed('tinh', files)).service, s)
})
test('extra citations alone write ghi-de without a fee', async () => {
  const files = provinceFiles({ ...base, legislation: [...base.legislation, 'nq-1/dieu-1'] }, NATIONAL_PKG, ARTICLES)
  assert.equal('offers' in await ghiDeOf(files), false)
})
test('provinceFiles refuses a locked change', async () => {
  refuses(() => provinceFiles({ ...base, processingTime: 'P9D' }, NATIONAL_PKG, ARTICLES), 'Thời hạn')
  refuses(() => provinceFiles({ ...base, documentsRequired: [] }, NATIONAL_PKG, ARTICLES), 'Giấy tờ')
  refuses(() => provinceFiles({ ...base, identifier: 'x' }, NATIONAL_PKG, ARTICLES), 'Mã')
  refuses(() => provinceFiles({ ...base, legislation: [] }, NATIONAL_PKG, ARTICLES), 'Căn cứ')
})
test('provinceFiles requires a citation for a changed fee', async () => {
  refuses(() => provinceFiles({ ...base, offers: { ...base.offers, price: 9000 } }, NATIONAL_PKG, ARTICLES), 'Lệ phí')
})
test('a citation that is not in the law store is an error, not a crash', async () => {
  const s = { ...base, legislation: [...base.legislation, 'nq-9/dieu-9'] }
  assert.throws(() => provinceFiles(s, NATIONAL_PKG, ARTICLES), (e) => e.status === 400 && e.errors[0].includes('nq-9/dieu-9'))
  assert.throws(() => nationalFiles(s, [ARTICLES[0]]), (e) => e.status === 400 && e.errors.length === 1)
  assert.throws(() => provinceFiles(s, null, ARTICLES), (e) => e.status === 400 && e.errors.length === 1)
})
test('excerptOf keeps the first 300 characters', async () => {
  assert.equal(excerptOf('a'.repeat(400)).length, 300)
  assert.equal(excerptOf('ngắn'), 'ngắn')
})
test('hoursOf counts a day as 8 hours and gives up on months', async () => {
  assert.equal(hoursOf('P3D'), 24); assert.equal(hoursOf('P1W'), 40); assert.equal(hoursOf('PT4H'), 4); assert.equal(hoursOf('P1M'), null)
  assert.equal(hoursOf('P'), null); assert.equal(hoursOf(undefined), null); assert.equal(hoursOf('mai'), null)
})
test('defaultFlow splits the deadline', async () => {
  assert.deepEqual(defaultFlow('P1D').map((s) => s.so_gio), [2, 4, 2])
  assert.equal(defaultFlow('P3D').reduce((n, s) => n + s.so_gio, 0), 24)
  assert.equal(defaultFlow('PT1H').length, 1)
  assert.deepEqual(defaultFlow('P1M').map((s) => s.so_gio), [0])
  for (const s of defaultFlow('P1D')) assert.ok(FLOW_ROLES.includes(s.vai))
})

const STEPS = defaultFlow('P1D')
function g({ flow, trich = 'Điều 5...', step, repeatCode, processingTime = 'P1D' } = {}) {
  let steps = flow ? flow.map((so_gio, i) => ({ ...STEPS[0], ma: `b${i}`, so_gio })) : STEPS
  if (step) steps = [{ ...steps[0], ...step }, ...steps.slice(1)]
  if (repeatCode) steps = steps.map((s, i) => (i === 1 ? { ...s, ma: steps[0].ma } : s))
  return { service: { processingTime, 'x:flow': steps }, excerpts: [{ id: 'nd-23-2015/dieu-5', trich }], articles: ARTICLES }
}
test('a valid flow and excerpt pass the guards', async () => { assert.deepEqual(guardErrors(g()), []) })
test('guards reject a flow longer than the deadline', async () => {
  assert.match(guardErrors(g({ flow: [24] }))[0], /vượt/)
})
test('guards reject an excerpt that is not verbatim', async () => { assert.match(guardErrors(g({ trich: 'bịa' }))[0], /nguyên văn/) })
for (const step of [{ so_gio: 'x' }, { so_gio: -1 }, { vai: 'la' }]) {
  test(`guards reject the flow step ${JSON.stringify(step)}`, async () => { assert.equal(guardErrors(g({ step })).length, 1) })
}
test('guards reject a repeated step code', async () => { assert.equal(guardErrors(g({ repeatCode: true })).length, 1) })
test('guards skip the hour check when the deadline has no hour value', async () => { assert.deepEqual(guardErrors(g({ processingTime: 'P1M', flow: [999] })), []) })
test('guards turn malformed package data into messages instead of throwing', async () => {
  const ok = g()
  for (const bad of [
    { ...ok, service: { ...ok.service, 'x:flow': 'abc' } },
    { ...ok, service: { ...ok.service, 'x:flow': [] } },
    { ...ok, service: { ...ok.service, 'x:flow': [null, 'x', 7, []] } },
    { ...ok, service: { processingTime: 'P1D' } },
    { ...ok, excerpts: [{ id: 'nd-23-2015/dieu-5' }, null] },
    { ...ok, excerpts: 'abc' },
    { ...ok, excerpts: [{ id: 'nq-9/dieu-9', trich: 'x' }] },
  ]) {
    const errors = guardErrors(bad)
    assert.ok(errors.length > 0 && errors.every((e) => typeof e === 'string'), JSON.stringify(bad))
  }
})

const a = { ...base }
const changed = [{ ma: 'xu-ly', ten: 'Xử lý', vai: 'cong-chuc', so_gio: 8 }]
const fee = { ...OFFER, price: 8000 }
test('diffServices splits layers', async () => {
  const d = diffServices(a, { ...a, processingTime: 'P2D', 'x:flow': changed, offers: fee })
  assert.deepEqual(d.national.map((c) => c.field), ['processingTime'])
  assert.deepEqual(d.province.map((c) => c.field), ['offers', 'x:flow'])
  assert.deepEqual(d.national[0], { field: 'processingTime', label: 'Thời hạn', before: 'P1D', after: 'P2D' })
})
test('diffServices lists a legislation change as national with both sides', async () => {
  const after = { ...a, legislation: [...a.legislation, 'nq-1/dieu-1'] }
  const d = diffServices(a, after)
  assert.deepEqual(d.national.map((c) => [c.field, c.label, c.before, c.after]), [['legislation', 'Căn cứ', a.legislation, after.legislation]])
  assert.deepEqual(d.province, [])
})
test('diffServices finds nothing between equal services and copes with a missing before', async () => {
  assert.deepEqual(diffServices(a, structuredClone(a)), { national: [], province: [] })
  assert.ok(diffServices(null, a).national.length > 0)
})
