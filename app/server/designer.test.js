// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateService, toBpmn, publish } from './designer.js'
import { buildApp } from './index.js'
import { HttpError } from './forms.js'

const ARTICLES = ['luat-ho-tich-2014/dieu-16']
const service = (over = {}) => ({
  '@type': 'GovernmentService',
  identifier: '9.000001',
  name: 'Thủ tục thử nghiệm',
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'VND', description: 'Miễn phí' },
  processingTime: 'P1D',
  documentsRequired: [{ name: 'Tờ khai', required: true }],
  legislation: ['luat-ho-tich-2014/dieu-16'],
  'x:jurisdiction': 'noi-cu-tru',
  'x:fields': [
    { id: 'full_name', label: 'Họ tên', type: 'text', required: true },
    { id: 'count', label: 'Số bản', type: 'number', required: true },
    { id: 'when', label: 'Ngày', type: 'date', required: false },
    { id: 'kind', label: 'Loại', type: 'choice', required: true, options: ['A', 'B'] },
    { id: 'scan', label: 'Bản chụp', type: 'file', required: false },
  ],
  'x:issuesCertificate': false,
  ...over,
})

test('a valid service has no errors', () => {
  assert.deepEqual(validateService(service(), [], ARTICLES), [])
})

test('rejects duplicate code', () => {
  assert.equal(validateService(service(), ['9.000001'], ARTICLES).length, 1)
  assert.match(validateService(service(), ['9.000001'], ARTICLES)[0], /Mã thủ tục/)
})

test('rejects reserved field id', () => {
  const fields = [...service()['x:fields'], { id: 'decision', label: 'Quyết định', type: 'text' }]
  assert.match(validateService(service({ 'x:fields': fields }), [], ARTICLES).join('\n'), /decision/)
})

test('rejects missing legislation / unknown article', () => {
  assert.equal(validateService(service({ legislation: [] }), [], ARTICLES).length, 1)
  assert.match(validateService(service({ legislation: ['khong-co/dieu-1'] }), [], ARTICLES).join('\n'), /khong-co\/dieu-1/)
})

test('rejects no required document', () => {
  assert.equal(validateService(service({ documentsRequired: [{ name: 'Bản sao', required: false }] }), [], ARTICLES).length, 1)
})

test('rejects bad field shapes, jurisdiction, duration and price', () => {
  const errors = validateService(service({
    'x:fields': [
      { id: '1bad', label: 'X', type: 'text' },
      { id: 'dup', label: 'X', type: 'text' },
      { id: 'dup', label: 'Y', type: 'text' },
      { id: 'pick', label: 'Z', type: 'choice', options: ['only'] },
      { id: 'blob', label: 'W', type: 'image' },
    ],
    'x:jurisdiction': 'tinh',
    processingTime: '3 ngày',
    offers: { price: -1 },
  }), [], ARTICLES)
  assert.equal(errors.length, 7, errors.join('\n'))
})

test('a certificate needs holderName (text), holderBirthDate (date) and a validity in months', () => {
  const cert = { 'x:issuesCertificate': true, 'x:certificateValidityMonths': 6 }
  assert.equal(validateService(service(cert), [], ARTICLES).length, 2)
  const holder = [{ id: 'holderName', label: 'Họ tên', type: 'text', required: true }, { id: 'holderBirthDate', label: 'Ngày sinh', type: 'date', required: true }]
  assert.deepEqual(validateService(service({ ...cert, 'x:fields': holder }), [], ARTICLES), [])
  assert.equal(validateService(service({ ...cert, 'x:fields': holder, 'x:certificateValidityMonths': 0 }), [], ARTICLES).length, 1)
  // Outside a certificate the holder ids are reserved like the others.
  assert.equal(validateService(service({ 'x:fields': holder }), [], ARTICLES).length, 2)
})

test('toBpmn escapes XML in names', () => {
  const xml = toBpmn(service({ name: 'A & <B>', 'x:fields': [{ id: 'kind', label: 'Loại "x"', type: 'choice', options: ['<1>', '2 & 3'] }] }))
  assert.match(xml, /<process id="svc-9-000001" name="A &amp; &lt;B&gt;"/)
  assert.match(xml, /name="Loại &quot;x&quot;"/)
  assert.match(xml, /<flowable:value id="2 &amp; 3" name="2 &amp; 3"\/>/)
  assert.equal(xml.includes('<B>'), false)
})

test('toBpmn includes issue task only when issuesCertificate', () => {
  assert.equal(toBpmn(service()).includes('issue-document'), false)
  assert.match(toBpmn(service({ 'x:issuesCertificate': true })), /flowable:topic="issue-document"/)
  for (const xml of [toBpmn(service()), toBpmn(service({ 'x:issuesCertificate': true }))]) {
    assert.match(xml, /flowable:candidateStarterGroups="citizen"/)
    assert.match(xml, /<userTask id="review"[^>]*flowable:candidateGroups="officer"/)
    assert.match(xml, /flowable:topic="ai-notes"/)
    assert.match(xml, /<endEvent id="end-approved"/)
    assert.equal(/\{\{|<!-- (issue|direct):/.test(xml), false)
  }
})

test('toBpmn maps field types', () => {
  const xml = toBpmn(service())
  assert.match(xml, /id="full_name" name="Họ tên" type="string" required="true"/)
  assert.match(xml, /id="count" name="Số bản" type="long" required="true"/)
  assert.match(xml, /id="when" name="Ngày" type="date" datePattern="yyyy-MM-dd" required="false"/)
  assert.match(xml, /id="kind" name="Loại" type="enum" required="true">\s*<flowable:value id="A" name="A"\/>/)
  assert.match(xml, /id="scan" name="Bản chụp" type="string" required="false"/)
  assert.match(xml, /id="wardCode" name="Phường\/xã" type="string" writable="false"/)
  // The supplement task asks for the start fields again.
  assert.equal(xml.match(/id="full_name"/g).length, 2)
})

function recordingGw({ deployed = 0 } = {}) {
  const calls = []
  const gw = async (_token, path, opts = {}) => {
    calls.push(`${opts.method ?? 'GET'} ${path.split('?')[0]}`)
    if (path.startsWith('/data/services?')) return [{ code: '1.001193' }]
    if (path.startsWith('/data/law_articles?')) return ARTICLES.map((id) => ({ id }))
    if (path.startsWith('/workflow/repository/deployments?')) return { total: deployed, data: [] }
    return opts.method === 'POST' && path.startsWith('/data/') ? [] : {}
  }
  return { calls, gw, sync: async () => { calls.push('sync'); return {} } }
}

test('publish deploys then upserts then embeds, in that order', async () => {
  const { calls, gw, sync } = recordingGw()
  assert.deepEqual(await publish('svc', service(), 'quantri', { gw, sync }), { code: '9.000001', processKey: 'svc-9-000001' })
  assert.deepEqual(calls.filter((c) => !c.startsWith('GET')), ['POST /workflow/repository/deployments', 'POST /data/services', 'sync'])
})

test('publish skips the deployment when the same BPMN is already deployed', async () => {
  const { calls, gw, sync } = recordingGw({ deployed: 1 })
  await publish('svc', service(), 'quantri', { gw, sync })
  assert.deepEqual(calls.filter((c) => !c.startsWith('GET')), ['POST /data/services', 'sync'])
})

test('publish of an invalid service deploys nothing and lists the errors', async () => {
  const { calls, gw, sync } = recordingGw()
  await assert.rejects(publish('svc', service({ legislation: [] }), 'quantri', { gw, sync }), (e) => e.status === 400 && e.errors.length === 1)
  assert.equal(calls.some((c) => !c.startsWith('GET')), false)
})

async function app(t, roles) {
  const writes = []
  const instance = await buildApp({ logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username: 'u', roles, token: 'user' } },
    bffToken: async () => 'service',
    gw: async (_token, path, opts = {}) => {
      if (opts.method && opts.method !== 'GET') writes.push(path)
      if (path.startsWith('/data/services?code=eq.')) return [{ code: '9.000001', jsonld: service({ legislation: [] }) }]
      if (path.startsWith('/data/services?')) return []
      if (path.startsWith('/data/law_articles?')) return []
      return []
    },
  })
  t.after(() => instance.close())
  const call = (method, url, payload) => instance.inject({ method, url, headers: { authorization: 'Bearer x' }, payload })
  return { call, writes }
}

test('non-designer gets 403 on publish', async (t) => {
  const { call, writes } = await app(t, ['officer'])
  assert.equal((await call('POST', '/api/designer/services/9.000001/publish')).statusCode, 403)
  assert.equal((await call('GET', '/api/designer/services')).statusCode, 403)
  assert.equal((await call('PUT', '/api/designer/services/9.000001', service())).statusCode, 403)
  assert.deepEqual(writes, [])
})

test('designer routes: draft is saved as nhap, invalid publish answers 400 with errors', async (t) => {
  const { call, writes } = await app(t, ['designer'])
  assert.equal((await call('GET', '/api/designer/services')).statusCode, 200)
  assert.equal((await call('PUT', '/api/designer/services/9.000001', service({ identifier: 'khac' }))).statusCode, 400)
  const saved = await call('PUT', '/api/designer/services/9.000001', service())
  assert.equal(saved.statusCode, 200, saved.body)
  assert.deepEqual(writes, ['/data/services'])
  const res = await call('POST', '/api/designer/services/9.000001/publish')
  assert.equal(res.statusCode, 400)
  assert.ok(res.json().errors.length > 0)
  assert.ok(res.json().message)
  assert.deepEqual(writes, ['/data/services'])
})
