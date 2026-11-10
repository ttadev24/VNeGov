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
import { parse, stringify } from 'yaml'
import { buildPackage, readPackage, keyFromSeed } from './package.js'
import { loadWorkCalendar } from './workHours.js'
import {
  FLOW_ROLES, LOCKED_FIELDS, compose, nationalFiles, provinceFiles, excerptOf, hoursOf, defaultFlow, guardErrors, diffServices, flowErrors, flowRules,
  nationalService, citationStatus,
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
test('the verification branch survives provinceFiles, the package and compose', async () => {
  const xacMinh = { vai: 'cong-chuc', so_gio: 4 }
  const withBranch = { ...base, 'x:xacMinh': xacMinh }
  const articles = [{ id: 'nd-23-2015/dieu-5', text: 'Điều 5... nội dung dài hơn đoạn trích' }]
  const files = provinceFiles(withBranch, NATIONAL_PKG, articles)
  assert.deepEqual(parse(files.get('luong.yaml').toString()), { buoc: base['x:flow'], xac_minh: xacMinh })
  assert.deepEqual(compose(NATIONAL_PKG, await packed('tinh', files)).service['x:xacMinh'], xacMinh)
  const plain = provinceFiles(base, NATIONAL_PKG, articles)
  assert.equal('xac_minh' in parse(plain.get('luong.yaml').toString()), false)
  assert.equal(compose(NATIONAL_PKG, await packed('tinh', plain)).service['x:xacMinh'], undefined)
})
test('xac_minh.buoc survives provinceFiles, the package and compose', async () => {
  const xacMinh = { buoc: 'tham-dinh', vai: 'cong-chuc', so_gio: 4 }
  const files = provinceFiles({ ...base, 'x:xacMinh': xacMinh }, NATIONAL_PKG, [{ id: 'nd-23-2015/dieu-5', text: 'Điều 5... nội dung dài hơn đoạn trích' }])
  assert.deepEqual(compose(NATIONAL_PKG, await packed('tinh', files)).service['x:xacMinh'], xacMinh)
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
test('x:verificationTime is a locked national field', () => {
  assert.ok(LOCKED_FIELDS.includes('x:verificationTime'))
})
test('compose carries the national verification deadline, and leaves it out when the layer has none', async () => {
  const withKey = compose(await national({ 'x:verificationTime': 'P5D' }), await province()).service
  assert.equal(withKey['x:verificationTime'], 'P5D')
  assert.equal('x:verificationTime' in base, false)
})
for (const bad of ['5 ngày', 'P1M', 'P', null]) {
  test(`compose refuses a national x:verificationTime of ${JSON.stringify(bad)}`, async () => {
    const [n, p] = [await national({ 'x:verificationTime': bad }), await province()]
    assert.throws(() => compose(n, p), (e) => e.status === 400 && e.errors.includes('thu-tuc.yaml x:verificationTime: phải là thời hạn ISO 8601 quy ra giờ được, ví dụ P5D'))
  })
}
test('provinceFiles refuses a draft that changes or drops the national verification deadline', async () => {
  const n = await national({ 'x:verificationTime': 'P5D' })
  const draft = compose(n, await province()).service
  assert.doesNotThrow(() => provinceFiles(draft, n, ARTICLES))
  refuses(() => provinceFiles({ ...draft, 'x:verificationTime': 'P9D' }, n, ARTICLES), 'Thời hạn khi xác minh do lớp quốc gia quy định, tỉnh không được đổi')
  const { 'x:verificationTime': _dropped, ...without } = draft
  refuses(() => provinceFiles(without, n, ARTICLES), 'Thời hạn khi xác minh do lớp quốc gia quy định, tỉnh không được đổi')
})
test('nationalFiles writes the verification deadline into thu-tuc.yaml, after the deadline note', async () => {
  const draft = { ...base, 'x:verificationTime': 'P5D' }
  const yaml = nationalFiles(draft, ARTICLES).get('thu-tuc.yaml').toString()
  assert.equal(parse(yaml)['x:verificationTime'], 'P5D')
  assert.ok(yaml.indexOf('x:processingTimeNote') < yaml.indexOf('x:verificationTime') && yaml.indexOf('x:verificationTime') < yaml.indexOf('documentsRequired'))
  assert.equal('x:verificationTime' in parse(nationalFiles(base, ARTICLES).get('thu-tuc.yaml').toString()), false)
})
test('nationalFiles keeps a reviewed excerpt that is verbatim and refuses one that is not', () => {
  const reviewed = { ...base, legislation: [{ id: 'nd-23-2015/dieu-5', trich: 'nội dung dài' }, 'nq-1/dieu-1'] }
  const cites = parse(nationalFiles(reviewed, ARTICLES).get('thu-tuc.yaml').toString()).legislation
  assert.deepEqual(cites, [{ id: 'nd-23-2015/dieu-5', trich: 'nội dung dài' }, { id: 'nq-1/dieu-1', trich: 'Điều 1 của nghị quyết' }])
  for (const trich of ['nội dung  dài', '', undefined]) {
    assert.throws(() => nationalFiles({ ...base, legislation: [{ id: 'nd-23-2015/dieu-5', trich }] }, ARTICLES), /nguyên văn/, String(trich))
  }
  assert.throws(() => nationalFiles({ ...base, legislation: [{ id: 'nd-23-2015/dieu-9', trich: 'x' }] }, ARTICLES), /không có trong kho luật/)
})
test('diffServices lists a changed verification deadline as national', () => {
  const diff = diffServices({ 'x:verificationTime': 'P5D' }, { 'x:verificationTime': 'P6D' })
  assert.deepEqual(diff.national, [{ field: 'x:verificationTime', label: 'Thời hạn khi xác minh', before: 'P5D', after: 'P6D' }])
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
test('hoursOf counts a day as the calendar day and gives up on months', () => {
  assert.equal(hoursOf('P1D'), 7.5); assert.equal(hoursOf('P3D'), 22.5); assert.equal(hoursOf('P1W'), 37.5); assert.equal(hoursOf('PT4H'), 4); assert.equal(hoursOf('P1M'), null)
  assert.equal(hoursOf('P'), null); assert.equal(hoursOf(undefined), null); assert.equal(hoursOf('mai'), null)
})
test('hoursOf follows the working calendar it is given', () => {
  assert.equal(hoursOf('P2D', loadWorkCalendar({ WORK_HOURS: '08:00-12:00,13:00-17:00' })), 16)
})
test('defaultFlow is always the three-step spine and its hours add up to the deadline', () => {
  assert.deepEqual(defaultFlow('P1D').map((s) => [s.ma, s.vai, s.so_gio]), [['tiep-nhan', 'mot-cua', 2], ['tham-dinh', 'cong-chuc', 3.5], ['ky', 'lanh-dao', 2]])
  assert.deepEqual(defaultFlow('P3D').map((s) => s.so_gio), [5.5, 11.5, 5.5])
  assert.deepEqual(defaultFlow('PT1H').map((s) => s.so_gio), [0.5, 0, 0.5])
  assert.deepEqual(defaultFlow('P1M').map((s) => [s.ma, s.so_gio]), [['tiep-nhan', 0], ['tham-dinh', 0], ['ky', 0]])
  assert.deepEqual(defaultFlow('invalid').map((s) => s.so_gio), [0, 0, 0])
  for (const iso of ['P1D', 'P3D', 'P1W', 'PT1H', 'PT5H']) {
    assert.equal(defaultFlow(iso).reduce((n, s) => n + s.so_gio, 0), hoursOf(iso), iso)
    assert.deepEqual(guardErrors({ service: { processingTime: iso, 'x:flow': defaultFlow(iso) }, excerpts: [], articles: [] }), [], iso)
  }
  for (const s of defaultFlow('P1D')) assert.ok(FLOW_ROLES.includes(s.vai))
})

const STEPS = defaultFlow('P1D')
const RESULT = { ma: 'tra-ket-qua', ten: 'Trả kết quả', vai: 'mot-cua', so_gio: 0 }
function g({ flow, trich = 'Điều 5...', step, steps: given, xacMinh, processingTime = 'P1D' } = {}) {
  let steps = given ?? (flow ? flow.map((so_gio, i) => ({ ...STEPS[i], so_gio })) : STEPS)
  if (step) steps = [{ ...steps[0], ...step }, ...steps.slice(1)]
  return { service: { processingTime, 'x:flow': steps, 'x:xacMinh': xacMinh }, excerpts: [{ id: 'nd-23-2015/dieu-5', trich }], articles: ARTICLES }
}
test('a valid flow and excerpt pass the guards', () => { assert.deepEqual(guardErrors(g()), []) })
test('guards reject a flow longer than the deadline', () => {
  assert.match(guardErrors(g({ flow: [4, 4, 4] }))[0], /vượt/)
})
test('guards reject an excerpt that is not verbatim', () => { assert.match(guardErrors(g({ trich: 'bịa' }))[0], /nguyên văn/) })
for (const step of [{ so_gio: 'x' }, { so_gio: -1 }, { so_gio: 1.3 }, { so_gio: 8 }, { so_gio: 1e9 }, { vai: 'la' }, { vai: 'lanh-dao' }, { ma: 'Xu-ly' }]) {
  test(`guards reject the flow step ${JSON.stringify(step)}`, () => { assert.equal(guardErrors(g({ step })).length, 1) })
}
const flowOf = (...pairs) => pairs.map(([ma, vai], i) => ({ ma, ten: `Bước ${i + 1}`, vai, so_gio: 0.5 }))
const MC = 'mot-cua'
const CC = 'cong-chuc'
const LD = 'lanh-dao'
const flowErrs = (steps, extra) => guardErrors(g({ steps, ...extra })).join('\n')
test('guards name the structural problems of a flow in Vietnamese', () => {
  assert.match(flowErrs(flowOf(['a', MC], ['b', CC], ['c', CC])), /Lãnh đạo/)
  assert.match(flowErrs([STEPS[1], STEPS[0], STEPS[2]]), /Bước đầu/)
  assert.match(flowErrs(flowOf(['a', MC], ['b', MC], ['c', LD])), /cong-chuc.*trước bước ký/)
  assert.match(flowErrs(flowOf(['a', MC], ['b', CC], ['c', LD], ['d', CC])), /Bước 4/)
  assert.match(flowErrs([...STEPS, RESULT, RESULT]), /Bước 5/)
})
test('guards count the steps: 3 to 12', () => {
  assert.match(flowErrs(flowOf(['a', MC])), /từ 3 đến 12/)
  assert.match(flowErrs(flowOf(['a', MC], ['b', LD])), /từ 3 đến 12/)
  const many = (n) => flowOf(['s0', MC], ...Array.from({ length: n - 3 }, (_, i) => [`s${i + 1}`, CC]), ['sl', LD], ['sm', MC])
  assert.match(flowErrs(many(13)), /từ 3 đến 12/)
  assert.deepEqual(guardErrors(g({ steps: many(12) })), [])
  assert.deepEqual(guardErrors(g({ steps: flowOf(['a', MC], ['b', CC], ['c', CC], ['d', LD], ['e', MC]) })), [])
})
test('guards reject bad step codes and names', () => {
  const withStep = (over) => [STEPS[0], { ...STEPS[1], ...over }, STEPS[2]]
  for (const ma of ['1a', 'start', 'xac-minh', 'issue', 'ai-notes', 'supplement', 'end-approved', 'end-rejected', 'tiếp', 'a_b', '', 'a'.repeat(41)]) {
    assert.match(flowErrs(withStep({ ma })), /Bước 2/, ma)
  }
  assert.match(flowErrs(withStep({ ma: 'svc-9-000001' })), /Bước 2.*svc-9-000001.*do hệ thống dùng/)
  assert.deepEqual(guardErrors(g({ steps: withStep({ ma: 'kiem-svc' }) })), [])
  assert.match(flowErrs(withStep({ ma: 'tiep-nhan' })), /trùng/)
  assert.match(flowErrs(withStep({ ten: '' })), /tên/)
  assert.match(flowErrs(withStep({ ten: '   ' })), /tên/)
  assert.match(flowErrs(withStep({ ten: 'x'.repeat(81) })), /tên/)
  assert.deepEqual(guardErrors(g({ steps: withStep({ ma: 'a'.repeat(40), ten: 'x'.repeat(80) }) })), [])
})
test('guards refuse a step name Flowable would evaluate, and leave ordinary text alone', () => {
  const named = (ten) => [STEPS[0], { ...STEPS[1], ten }, STEPS[2]]
  for (const ten of ['Ký${execution.setVariable(\'trinh_by\',\'x\')}', 'Ký#{1+1}', 'Ký$\u0001{1+1}', 'Ký#\uFFFF{1+1}']) {
    assert.match(flowErrs(named(ten)), /Bước 2: tên bước không được chứa/, ten)
  }
  for (const ten of ['Thu 50$ lệ phí', 'Mục {1}', 'Hồ sơ #1', '$ {x}', '# {x}']) assert.deepEqual(guardErrors(g({ steps: named(ten) })), [], ten)
})
test('guards accept any flow shape: the last lanh-dao signs and earlier ones are ordinary', () => {
  assert.deepEqual(guardErrors(g({ steps: flowOf(['a', MC], ['b', CC], ['c', LD], ['d', LD]) })), [])
  assert.deepEqual(guardErrors(g({ steps: flowOf(['a', MC], ['b', MC], ['c', CC], ['d', CC], ['e', LD], ['f', LD], ['g', MC], ['h', MC]) })), [])
  assert.deepEqual(guardErrors(g({ steps: flowOf(['a', MC], ['b', CC], ['c', LD], ['xu-ly', MC]) })), [])
})
test('guards accept the result step at the end with or without it', () => {
  assert.deepEqual(guardErrors(g({ steps: [...STEPS, RESULT] })), [])
  assert.deepEqual(guardErrors(g({ steps: [...STEPS, { ...RESULT, vai: 'cong-chuc' }] })).length, 1)
})
test('guards reject an own step named tra-ket-qua when the result step would be added', () => {
  assert.match(flowErrs(flowOf(['tra-ket-qua', MC], ['b', CC], ['c', LD])), /tra-ket-qua/)
})
test('guards check the verification branch on its own, outside the total', () => {
  assert.deepEqual(guardErrors(g({ xacMinh: { vai: 'cong-chuc', so_gio: 4 } })), [])
  assert.deepEqual(guardErrors(g({ xacMinh: { vai: 'cong-chuc', so_gio: 12 } })), [], 'longer than the legal deadline of P1D is fine')
  assert.deepEqual(guardErrors(g({ xacMinh: null })), [])
  for (const xacMinh of [{ vai: 'lanh-dao', so_gio: 4 }, { vai: 'cong-chuc', so_gio: 1.3 }, { vai: 'cong-chuc', so_gio: -1 }, { vai: 'cong-chuc', so_gio: 1e9 }, { vai: 'cong-chuc' }, 'abc', []]) {
    assert.equal(guardErrors(g({ xacMinh })).length, 1, JSON.stringify(xacMinh))
  }
})
test('guards check xac_minh.buoc: a clerk step before the sign step, or absent', () => {
  const steps = flowOf(['nhan', MC], ['kiem-tra', CC], ['tham-dinh', CC], ['trinh-ky', LD], ['ky', LD], ['tra', MC])
  const xm = (buoc) => ({ vai: 'cong-chuc', so_gio: 1, buoc })
  assert.deepEqual(guardErrors(g({ steps, xacMinh: xm('tham-dinh') })), [])
  assert.deepEqual(guardErrors(g({ steps, xacMinh: xm(undefined) })), [])
  for (const bad of ['trinh-ky', 'ky', 'tra', 'nhan', 'khong-co', 7]) {
    assert.equal(guardErrors(g({ steps, xacMinh: xm(bad) })).length, 1, String(bad))
  }
  assert.match(guardErrors(g({ steps, xacMinh: xm('khong-co') })).join(), /khong-co/)
})
test('guards still bound hours by an absurd limit when the deadline has no hour value', () => {
  assert.deepEqual(guardErrors(g({ processingTime: 'P1M', flow: [1, 1, 1], xacMinh: { vai: 'cong-chuc', so_gio: 20 } })), [])
  assert.equal(guardErrors(g({ processingTime: 'P1M', step: { so_gio: 1e9 } })).length, 1)
  assert.equal(guardErrors(g({ processingTime: 'P1M', xacMinh: { vai: 'cong-chuc', so_gio: 1e9 } })).length, 1)
})
test('guards turn malformed package data into messages instead of throwing', () => {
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
const changed = defaultFlow('P2D')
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

const ruleMap = (flow, processingTime = 'P1D') => Object.fromEntries(flowRules(flow, processingTime).map((r) => [r.id, r.ok]))
test('flowRules lists the rules in order and passes the default flow', () => {
  const rules = flowRules(defaultFlow('P1D'), 'P1D')
  assert.deepEqual(rules.map((r) => r.id), ['step-count', 'first-mot-cua', 'clerk-before-sign', 'sign-lanh-dao', 'after-sign-mot-cua', 'hours'])
  assert.ok(rules.every((r) => r.ok))
})
test('flowRules flags each broken rule', () => {
  const at = (i, over) => defaultFlow('P1D').map((s, j) => (i === j ? { ...s, ...over } : s))
  assert.equal(ruleMap(at(0, { vai: 'cong-chuc' }))['first-mot-cua'], false)
  assert.equal(ruleMap([...defaultFlow('P1D'), { ma: 'x', ten: 'X', vai: 'cong-chuc', so_gio: 0 }])['after-sign-mot-cua'], false)
  assert.equal(ruleMap(defaultFlow('P1D').slice(0, 2))['step-count'], false)
  assert.equal(ruleMap(at(0, { so_gio: 20 }))['hours'], false)
  assert.equal(ruleMap(at(2, { vai: 'cong-chuc' }))['sign-lanh-dao'], false)
  assert.equal(ruleMap(at(1, { vai: 'mot-cua' }))['clerk-before-sign'], false)
})
test('the hours rule passes when the deadline has no hours, and flowRules survives non-arrays', () => {
  assert.equal(ruleMap(defaultFlow('P1M'), 'P1M').hours, true)
  assert.equal(ruleMap(defaultFlow('P1D').map((s) => ({ ...s, so_gio: 99 })), 'P1M').hours, true)
  for (const junk of [null, undefined, 7, 'x', {}, [null, 3]]) assert.equal(ruleMap(junk)['step-count'], false)
})
// Holds for flows whose steps (codes, names, roles, hours format) and xacMinh are otherwise valid: those errors have no rule of their own.
test('flowErrors is empty exactly when every flowRules entry is ok, for otherwise valid flows', () => {
  let seed = 7
  const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n }
  const roles = ['mot-cua', 'cong-chuc', 'lanh-dao']
  let valid = 0
  let invalid = 0
  for (let n = 0; n < 600; n++) {
    const length = 1 + rand(14)
    const flow = Array.from({ length }, (_, i) => ({ ma: `buoc-${i}`, ten: `Bước ${i + 1}`, vai: roles[rand(3)], so_gio: rand(5) * 0.5 }))
    // Bias a share of flows toward the valid shape so both outcomes are well covered.
    if (n % 3 === 0 && length >= 3) {
      flow[0].vai = 'mot-cua'
      flow[1].vai = 'cong-chuc'
      flow[2].vai = 'lanh-dao'
      for (let i = 3; i < length; i++) flow[i].vai = 'mot-cua'
    }
    const processingTime = ['P1D', 'PT4H', 'P1W', 'P1M'][rand(4)]
    const ok = flowRules(flow, processingTime).every((r) => r.ok)
    assert.equal(flowErrors(flow, processingTime).length === 0, ok, JSON.stringify({ flow, processingTime }))
    if (ok) valid++
    else invalid++
  }
  assert.ok(valid > 30 && invalid > 30, `valid ${valid}, invalid ${invalid}`)
})

test('known divergence: a tra-ket-qua code on the sign step is a flowErrors error that no flowRules entry shows', () => {
  const flow = [
    { ma: 'tiep-nhan', ten: 'Tiếp nhận', vai: 'mot-cua', so_gio: 1 },
    { ma: 'tham-dinh', ten: 'Thẩm định', vai: 'cong-chuc', so_gio: 1 },
    { ma: 'tra-ket-qua', ten: 'Ký duyệt', vai: 'lanh-dao', so_gio: 1 },
  ]
  assert.ok(flowRules(flow, 'P1D').every((r) => r.ok))
  assert.match(flowErrors(flow, 'P1D').join('\n'), /tra-ket-qua/)
})

const branchOf = (so_gio) => ({ vai: 'cong-chuc', so_gio })
const capSentence = (branch, max, main) => `Nhánh xác minh ${branch} giờ, tối đa ${max} giờ (thời hạn khi xác minh 37.5 giờ, đường chính đã dùng ${main} giờ)`
test('the main line plus the branch stays within the national verification deadline', () => {
  assert.deepEqual(flowErrors(defaultFlow('P1D'), 'P1D', branchOf(30), 'P5D'), [])
  assert.deepEqual(flowErrors(defaultFlow('P1D'), 'P1D', branchOf(30.5), 'P5D'), [capSentence(30.5, 30, 7.5)])
})
// The two readings of the cap differ here: 31 hours alone is under 37.5, but 7.5 on the main line plus 31 is over.
test('the cap counts the main line: a 31-hour branch under a 37.5-hour cap is refused after 7.5 main-line hours', () => {
  assert.deepEqual(flowErrors(defaultFlow('P1D'), 'P1D', branchOf(31), 'P5D'), [capSentence(31, 30, 7.5)])
})
test('without a cap the branch has no legal bound, and a malformed branch gets only its own sentence', () => {
  assert.deepEqual(flowErrors(defaultFlow('P1D'), 'P1D', branchOf(12)), [])
  assert.deepEqual(flowErrors(defaultFlow('P1D'), 'P1D', branchOf(31), undefined), [])
  assert.deepEqual(flowErrors(defaultFlow('P1D'), 'P1D', branchOf('x'), 'P5D'), ['Nhánh xác minh: số giờ phải là số không âm, bội của 0,5'])
  assert.deepEqual(flowErrors(defaultFlow('P1D'), 'P1D', branchOf(1e9), 'P5D'), ['Nhánh xác minh: số giờ (1000000000) vượt mức tối đa'])
  assert.deepEqual(flowErrors(defaultFlow('P1D'), 'P1D', 'abc', 'P5D'), ['Nhánh xác minh: không phải một bản ghi'])
})
test('a main line over both deadlines gets the total sentence and a cap sentence that blames the main line', () => {
  const flow = flowOf(['a', MC], ['b', CC], ['c', CC], ['d', CC], ['e', LD], ['f', MC]).map((s) => ({ ...s, so_gio: 7.5 }))
  assert.deepEqual(flowErrors(flow, 'P1D', branchOf(1), 'P5D'), ['Tổng số giờ của luồng (45) vượt thời hạn giải quyết (7.5 giờ)', 'Đường chính đã dùng 45 giờ, vượt thời hạn khi xác minh 37.5 giờ'])
})
// A national deadline with verification shorter than the processing time leaves the branch nothing, whatever its hours.
test('a verification deadline under the main line blames the main line, also for a branch of 0 hours', () => {
  for (const verificationTime of ['P0D', 'PT4H']) {
    const cap = hoursOf(verificationTime)
    for (const so_gio of [0, 1]) {
      assert.deepEqual(flowErrors(defaultFlow('P1D'), 'P1D', branchOf(so_gio), verificationTime), [`Đường chính đã dùng 7.5 giờ, vượt thời hạn khi xác minh ${cap} giờ`], `${verificationTime} ${so_gio}`)
      assert.equal(flowRules(defaultFlow('P1D'), 'P1D', branchOf(so_gio), verificationTime).at(-1).ok, false)
    }
  }
})
test('a main line that uses the whole cap leaves the branch 0 hours, and a branch of 0 hours fits', () => {
  assert.deepEqual(flowErrors(defaultFlow('P1D'), 'P1D', branchOf(0.5), 'P1D'), ['Nhánh xác minh 0.5 giờ, tối đa 0 giờ (thời hạn khi xác minh 7.5 giờ, đường chính đã dùng 7.5 giờ)'])
  assert.deepEqual(flowErrors(defaultFlow('P1D'), 'P1D', branchOf(0), 'P1D'), [])
})
test('flowRules adds branch-hours, last, only when there is a cap', () => {
  const ids = (...args) => flowRules(...args).map((r) => r.id)
  const six = ['step-count', 'first-mot-cua', 'clerk-before-sign', 'sign-lanh-dao', 'after-sign-mot-cua', 'hours']
  assert.deepEqual(ids(defaultFlow('P1D'), 'P1D', branchOf(31)), six)
  assert.deepEqual(ids(defaultFlow('P1D'), 'P1D', branchOf(31), undefined), six)
  assert.deepEqual(ids(defaultFlow('P1D'), 'P1D', branchOf(31), 'P5D'), [...six, 'branch-hours'])
  const branchOk = (xacMinh) => flowRules(defaultFlow('P1D'), 'P1D', xacMinh, 'P5D').at(-1).ok
  assert.equal(branchOk(branchOf(31)), false)
  assert.equal(branchOk(branchOf(30)), true)
  for (const xacMinh of [null, undefined, branchOf('x'), 'abc']) assert.equal(branchOk(xacMinh), true, JSON.stringify(xacMinh))
})
test('guards refuse the bundled 1.000894 with a branch over its verification deadline, and pass it as shipped', () => {
  const s = readJson('../data/services/1.000894.jsonld')
  const guards = (xacMinh) => guardErrors({ service: { ...s, 'x:flow': defaultFlow(s.processingTime), 'x:xacMinh': xacMinh }, excerpts: [], articles: [] })
  assert.deepEqual(guards(s['x:xacMinh']), [])
  assert.deepEqual(guards(branchOf(31)), [capSentence(31, 30, 7.5)])
})
// Same property as above with a valid branch and a cap: the branch-hours rule and the cap sentence agree.
test('flowErrors is empty exactly when every flowRules entry is ok, with a branch and a verification deadline', () => {
  let seed = 11
  // The high bits of the generator, since its low bits repeat with a short period.
  const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n }
  let valid = 0
  let invalid = 0
  for (let n = 0; n < 600; n++) {
    const length = 3 + rand(4)
    const flow = Array.from({ length }, (_, i) => ({ ma: `buoc-${i}`, ten: `Bước ${i + 1}`, vai: i === 0 ? 'mot-cua' : i === length - 1 ? 'lanh-dao' : 'cong-chuc', so_gio: rand(5) * 0.5 }))
    const processingTime = ['P1D', 'P1W', 'P1M'][rand(3)]
    const verificationTime = [undefined, 'PT8H', 'P1D', 'P5D'][rand(4)]
    const xacMinh = rand(5) ? branchOf(rand(30) * 0.5) : null
    const ok = flowRules(flow, processingTime, xacMinh, verificationTime).every((r) => r.ok)
    assert.equal(flowErrors(flow, processingTime, xacMinh, verificationTime).length === 0, ok, JSON.stringify({ flow, processingTime, xacMinh, verificationTime }))
    if (ok) valid++
    else invalid++
  }
  assert.ok(valid > 30 && invalid > 30, `valid ${valid}, invalid ${invalid}`)
})

// Which step a branch may hang off, by step code: a Công chức step before the sign step (the last Lãnh đạo), any Công
// chức step when there is no sign step, or none named. Shared with the page's mirror, which keeps its own copy.
const BRANCH_STEP_CASES = [
  { name: 'two clerks, two leaders', flow: [['nhan', MC], ['kiem-tra', CC], ['tham-dinh', CC], ['trinh-ky', LD], ['ky', LD], ['tra', MC]], ok: ['kiem-tra', 'tham-dinh'], bad: ['nhan', 'trinh-ky', 'ky', 'tra', 'khong-co'] },
  { name: 'a clerk after signing', flow: [['nhan', MC], ['xet', CC], ['ky', LD], ['sau', CC]], ok: ['xet'], bad: ['ky', 'sau'] },
  { name: 'no sign step', flow: [['nhan', MC], ['a', CC], ['b', CC]], ok: ['a', 'b'], bad: ['nhan'] },
  { name: 'step not named', flow: [['nhan', MC], ['xet', CC], ['ky', LD]], ok: ['xet', undefined, null], bad: [] },
]
test('the branch hangs only off a clerk step before the sign step, on the shared cases', () => {
  for (const { name, flow, ok, bad } of BRANCH_STEP_CASES) {
    const steps = flowOf(...flow)
    const stepSentence = (buoc) => flowErrors(steps, 'P1D', { vai: 'cong-chuc', so_gio: 1, ...(buoc === undefined ? {} : { buoc }) }).some((e) => e.startsWith('Nhánh xác minh: bước'))
    for (const buoc of ok) assert.equal(stepSentence(buoc), false, `${name}: ${buoc}`)
    for (const buoc of bad) assert.equal(stepSentence(buoc), true, `${name}: ${buoc}`)
  }
})
test('a step over the processing time still counts toward the cap, so the branch row is not ticked', () => {
  const flow = defaultFlow('P1D').map((s, i) => (i === 1 ? { ...s, so_gio: 40 } : s))
  assert.equal(flowRules(flow, 'P1D', branchOf(30), 'P5D').at(-1).ok, false)
  assert.equal(flowRules(flow, 'P1D', branchOf(30), 'P5D').find((r) => r.id === 'hours').ok, false)
  assert.ok(flowErrors(flow, 'P1D', branchOf(30), 'P5D').includes('Đường chính đã dùng 44 giờ, vượt thời hạn khi xác minh 37.5 giờ'))
})
test('the cap sentence rounds hours to two decimals when the working day is not whole half-hours', () => {
  const before = process.env.WORK_HOURS
  process.env.WORK_HOURS = '07:30-11:30,13:30-17:20'
  try {
    const flow = flowOf(['a', MC], ['b', CC], ['c', LD]).map((s) => ({ ...s, so_gio: 2.5 }))
    assert.deepEqual(flowErrors(flow, 'P1D', branchOf(32), 'P5D'), ['Nhánh xác minh 32 giờ, tối đa 31.67 giờ (thời hạn khi xác minh 39.17 giờ, đường chính đã dùng 7.5 giờ)'])
  } finally {
    if (before === undefined) delete process.env.WORK_HOURS
    else process.env.WORK_HOURS = before
  }
})

const LAW_ROWS = [{ slug: 'luat-ho-tich-2014', number: '60/2014/QH13' }]
const ARTICLE_ROWS = [
  { id: 'luat-ho-tich-2014/dieu-16', law_slug: 'luat-ho-tich-2014', number: 16, title: 'Thủ tục đăng ký khai sinh', replaced_by: null },
  { id: 'luat-ho-tich-2014/dieu-3', law_slug: 'luat-ho-tich-2014', number: 3, title: 'Nội dung đăng ký hộ tịch', replaced_by: 'luat-ho-tich-2014/dieu-16' },
  { id: 'luat-ho-tich-2014/phu-luc', law_slug: 'luat-ho-tich-2014', number: null, title: 'Phụ lục biểu mẫu', replaced_by: null },
  { id: 'luat-khac/dieu-1', law_slug: 'luat-khac', number: 1, title: 'Điều của một luật không có trong kho', replaced_by: null },
]
test('citationStatus reports each citation as ok, replaced or missing, with the label the picker shows', () => {
  const ids = ['luat-ho-tich-2014/dieu-16', 'luat-ho-tich-2014/dieu-3', 'khong-co/dieu-9', 'luat-ho-tich-2014/phu-luc']
  assert.deepEqual(citationStatus(ids, ARTICLE_ROWS, LAW_ROWS), [
    { id: 'luat-ho-tich-2014/dieu-16', status: 'ok', label: '60/2014/QH13 – Điều 16. Thủ tục đăng ký khai sinh', replacedBy: null },
    { id: 'luat-ho-tich-2014/dieu-3', status: 'replaced', label: '60/2014/QH13 – Điều 3. Nội dung đăng ký hộ tịch', replacedBy: 'luat-ho-tich-2014/dieu-16' },
    { id: 'khong-co/dieu-9', status: 'missing', label: null, replacedBy: null },
    { id: 'luat-ho-tich-2014/phu-luc', status: 'ok', label: '60/2014/QH13 – Phụ lục. Phụ lục biểu mẫu', replacedBy: null },
  ])
})
test('citationStatus counts an article whose law is not in the store as missing, and copes with no citations', () => {
  assert.deepEqual(citationStatus(['luat-khac/dieu-1'], ARTICLE_ROWS, LAW_ROWS), [{ id: 'luat-khac/dieu-1', status: 'missing', label: null, replacedBy: null }])
  assert.deepEqual(citationStatus([], ARTICLE_ROWS, LAW_ROWS), [])
})
test('citationStatus marks an article of a law not yet in force as pending, and in force from the effective day itself', () => {
  const laws = [...LAW_ROWS, { slug: 'luat-moi', number: '03/2026/QH16', effective_from: '2027-03-01' }]
  const articles = [
    { id: 'luat-moi/dieu-1', law_slug: 'luat-moi', number: 1, title: 'Phạm vi điều chỉnh', replaced_by: null },
    { id: 'luat-moi/dieu-2', law_slug: 'luat-moi', number: 2, title: 'Điều đã bị thay', replaced_by: 'luat-moi/dieu-1' },
  ]
  assert.deepEqual(citationStatus(['luat-moi/dieu-1', 'khong-co/dieu-9'], articles, laws, '2027-02-28'), [
    { id: 'luat-moi/dieu-1', status: 'pending', label: '03/2026/QH16 – Điều 1. Phạm vi điều chỉnh', replacedBy: null, effectiveFrom: '2027-03-01' },
    { id: 'khong-co/dieu-9', status: 'missing', label: null, replacedBy: null },
  ])
  assert.equal(citationStatus(['luat-moi/dieu-1'], articles, laws, '2027-03-01')[0].status, 'ok')
  assert.equal(citationStatus(['luat-moi/dieu-2'], articles, laws, '2027-02-28')[0].status, 'replaced', 'replaced outranks pending')
})
test('citationStatus marks an article of a law that has ended as expired, with the last day, and ok on that last day', () => {
  const laws = [...LAW_ROWS, { slug: 'luat-cu', number: '60/2014/QH13', effective_from: '2015-01-01', effective_to: '2027-02-28' }]
  const articles = [
    { id: 'luat-cu/dieu-1', law_slug: 'luat-cu', number: 1, title: 'Phạm vi', replaced_by: null },
    { id: 'luat-cu/dieu-2', law_slug: 'luat-cu', number: 2, title: 'Điều đã bị thay', replaced_by: 'luat-cu/dieu-1' },
  ]
  assert.deepEqual(citationStatus(['luat-cu/dieu-1', 'khong-co/dieu-9'], articles, laws, '2027-03-01'), [
    { id: 'luat-cu/dieu-1', status: 'expired', label: '60/2014/QH13 – Điều 1. Phạm vi', replacedBy: null, effectiveTo: '2027-02-28' },
    { id: 'khong-co/dieu-9', status: 'missing', label: null, replacedBy: null },
  ])
  assert.equal(citationStatus(['luat-cu/dieu-1'], articles, laws, '2027-02-28')[0].status, 'ok')
  assert.equal(citationStatus(['luat-cu/dieu-2'], articles, laws, '2027-03-01')[0].status, 'replaced', 'replaced outranks expired')
})
test('citationStatus lets expired win over pending when a law reads as both', () => {
  const laws = [{ slug: 'luat-la', number: '1/2000', effective_from: '2028-01-01', effective_to: '2027-02-28' }]
  const articles = [{ id: 'luat-la/dieu-1', law_slug: 'luat-la', number: 1, title: 'X', replaced_by: null }]
  assert.equal(citationStatus(['luat-la/dieu-1'], articles, laws, '2027-06-01')[0].status, 'expired')
})
test('nationalService gives the national values with plain citation ids and drops absent keys', async () => {
  const s = nationalService(NATIONAL_PKG)
  assert.deepEqual(s, { '@type': 'GovernmentService', identifier: '2.000815', name: 'Chứng thực bản sao', ...NATIONAL, legislation: ['nd-23-2015/dieu-5'] })
  assert.equal('x:verificationTime' in s, false)
  assert.equal(nationalService(await national({ 'x:verificationTime': 'P5D' }))['x:verificationTime'], 'P5D')
})

// Tiêu chí 3: a draft filled from the lookup answer, after the JSON trip to the page, releases without a lock error.
const overTheWire = (o) => JSON.parse(JSON.stringify(o))
const draftFrom = (service) => ({ ...service, 'x:fields': FIELDS, 'x:flow': defaultFlow(service.processingTime), 'x:issuesCertificate': false })
test('a draft built from nationalService passes provinceFiles', async () => {
  for (const n of [NATIONAL_PKG, await national({ 'x:verificationTime': 'P5D' })]) {
    assert.doesNotThrow(() => provinceFiles(draftFrom(overTheWire(nationalService(n))), n, ARTICLES))
  }
})
for (const code of ['1.000894', '2.000815']) {
  test(`a draft built from nationalService of the bundled ${code} passes provinceFiles`, async () => {
    const s = readJson(`../data/services/${code}.jsonld`)
    const articles = s.legislation.map((id) => ({ id, text: `văn bản ${id}` }))
    const n = await packed('quoc-gia', nationalFiles(s, articles), { ma: s.identifier, ten: s.name })
    const looked = overTheWire(nationalService(n))
    assert.deepEqual(looked.legislation, s.legislation)
    assert.deepEqual(looked.offers, s.offers)
    assert.doesNotThrow(() => provinceFiles(draftFrom(looked), n, articles))
  })
}

// The same cases as the web's stepNameProblem test in app/web/lib/flowOps.test.js ("stepNameProblem matches flowErrors"):
// web code may not import the server, so each side holds this table; change both together.
const STEP_NAME_CASES = [
  ['Thẩm định', false],
  ['  ', true],
  ['a'.repeat(80), false],
  ['a'.repeat(81), true],
  ['Bước ${x}', true],
  ['Bước #{x}', true],
  // xmlChars drops the NUL, which joins "$" and "{".
  ['Bước $\u0000{x}', true],
  // A zero-width space is a legal XML character and stays, so the server accepts it (the reader's nameProblem cleans first and would not).
  ['Bước $​{x}', false],
]

test('flowErrors refuses a step name exactly as the cases say', () => {
  const base = defaultFlow('P3D')
  for (const [ten, refused] of STEP_NAME_CASES) {
    const flow = base.map((s, i) => (i === 1 ? { ...s, ten } : s))
    assert.equal(flowErrors(flow, 'P3D').some((e) => e.startsWith('Bước 2: tên bước')), refused, JSON.stringify(ten))
  }
})
