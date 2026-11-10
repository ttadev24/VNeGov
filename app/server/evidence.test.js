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
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readData } from './seed.js'
import { readQtnb } from './qtnb.js'
import { CHECKS, readEvidence } from './evidence.js'
import { buildApp } from './index.js'
import { HttpError } from './forms.js'

const FILE = 'evidence.json'
const SOURCE = new URL(`../data/evidence/${FILE}`, import.meta.url).pathname
const DOCS = new URL('../../docs/', import.meta.url).pathname
const GUIDE = new URL('../../docs/du-lieu-can-xac-minh.md', import.meta.url).pathname
const laws = readData().laws
const qtnb = readQtnb()
const real = () => readEvidence({ laws, qtnb })

// Writes a changed copy of the real register to a scratch directory, so a test can break one rule at a time.
const withRegister = (edit) => {
  const dir = mkdtempSync(join(tmpdir(), 'evidence-'))
  const data = JSON.parse(readFileSync(SOURCE, 'utf8'))
  edit(data)
  writeFileSync(join(dir, FILE), JSON.stringify(data))
  return dir
}
const readEdited = (edit) => {
  const dir = withRegister(edit)
  try {
    return readEvidence({ dir, laws, qtnb })
  } finally {
    rmSync(dir, { recursive: true })
  }
}
const claim = (data, id) => data.claims.find((c) => c.id === id)
const lawSource = (data) => {
  for (const c of data.claims) {
    const s = c.sources.find((x) => x.quote !== null && /\/dieu-\d+$/.test(x.locator))
    if (s) return { c, s }
  }
  throw new Error('no claim quotes a law article')
}

test('the real register loads and has documents, claims and points to verify', () => {
  const { documents, claims, verify } = real()
  assert.ok(documents.length > 0 && claims.length > 0 && verify.length > 0)
  assert.deepEqual(CHECKS, ['khop-van-ban-goc', 'cac-nguon-lech-nhau', 'chua-doi-chieu-duoc'])
  for (const c of claims) assert.ok(CHECKS.includes(c.check), `${c.id}: ${c.check}`)
})

test('the fee of 2.000635 is flagged as sources that disagree, with the old portal as a conflict', () => {
  const fee = real().claims.find((c) => c.subject === '2.000635' && c.field === 'fee')
  assert.ok(fee, 'no fee claim for 2.000635')
  assert.equal(fee.check, 'cac-nguon-lech-nhau')
  assert.ok(fee.conflicts.length > 0)
  assert.ok(fee.conflicts.some((x) => x.doc === 'cong-dvc-cu-2000635' && x.value.includes('Miễn')))
})

test('2.000635 has every required field', () => {
  const fields = new Set(real().claims.filter((c) => c.subject === '2.000635').map((c) => c.field))
  for (const f of ['name', 'deadline', 'fee', 'documents', 'legalBasis']) assert.ok(fields.has(f), `no ${f} claim`)
})

test('the internal process claim says what hcm-3424.json holds for C.1', () => {
  const c = real().claims.find((x) => x.subject === '2.000635' && x.field === 'internalProcess')
  const p = qtnb.processes.find((x) => x.code === '2.000635')
  const ward = p.branches.find((b) => b.name === 'Cấp xã')
  assert.equal(ward.steps.length, 7)
  assert.equal(ward.totalHours, 8)
  assert.ok(c.value.includes('Cấp xã: 7 bước, 8 giờ'))
})

test('the claims on Luật Hộ tịch 2026 agree with the stored law', () => {
  const law = laws.find((l) => l.slug === 'luat-ho-tich-2026')
  const { claims } = real()
  const of = (field) => claims.find((c) => c.subject === 'luat-ho-tich-2026' && c.field === field)
  assert.equal(of('effectiveFrom').value, law.effectiveFrom)
  assert.equal(of('articleCount').value, `${law.articles.length} điều`)
  assert.equal(law.articles.length, 30)
  // The absence claim holds only as long as no article says «trích lục».
  assert.ok(of('trichLuc'))
  assert.ok(law.articles.every((a) => !/trích lục/iu.test(a.text.normalize('NFC'))))
})

test('a law quote that differs by one word is refused and names the claim', () => {
  let id
  assert.throws(() => readEdited((d) => {
    const { c, s } = lawSource(d)
    id = c.id
    s.quote = `${s.quote.slice(0, -1)}X`
  }), (e) => e.message.includes(id) && /not a verbatim part/.test(e.message))
})

test('a law quote in NFD with other whitespace still matches', () => {
  assert.doesNotThrow(() => readEdited((d) => {
    const { s } = lawSource(d)
    s.quote = `  ${s.quote.normalize('NFD').replaceAll(' ', ' \n ')}  `
  }))
})

test('a law locator must name the same law and an article that exists, even without a quote', () => {
  assert.throws(() => readEdited((d) => {
    const { s } = lawSource(d)
    s.locator = s.locator.replace(/^[^/]+/, 'luat-hon-nhan-gia-dinh-2014')
  }), /locator/)
  assert.throws(() => readEdited((d) => {
    const { s } = lawSource(d)
    s.locator = s.locator.replace(/dieu-\d+$/, 'dieu-99')
    s.quote = null
  }), /no Điều 99/)
  assert.throws(() => readEdited((d) => {
    const { s } = lawSource(d)
    s.locator = `${s.locator}-khoan-3`
  }), /locator/)
  assert.throws(() => readEdited((d) => {
    const { s } = lawSource(d)
    s.locator = s.doc
  }), /whole of/)
})

test('a law locator is checked whatever document the source names', () => {
  // The bypass a reviewer found: the scan of the 2026 law is not a stored law, so the quote went unchecked.
  assert.throws(() => readEdited((d) => {
    claim(d, 'luat-2026-hieu-luc').sources.push({ doc: 'luat-ho-tich-2026-ban-quet', locator: 'luat-ho-tich-2026/dieu-29', quote: 'Luật này có hiệu lực từ năm 2099.' })
  }), (e) => e.message.includes('luat-2026-hieu-luc'))
  // Even a verbatim quote must name the document that carries the stored text.
  assert.throws(() => readEdited((d) => {
    claim(d, 'luat-2026-hieu-luc').sources.push({ doc: 'luat-ho-tich-2026-ban-quet', locator: 'luat-ho-tich-2026/dieu-29', quote: null })
  }), /must name the document luat-ho-tich-2026/)
  assert.throws(() => readEdited((d) => {
    claim(d, 'luat-2026-hieu-luc').sources.push({ doc: 'luat-ho-tich-2026-ban-quet', locator: 'luat-ho-tich-2026', quote: null })
  }), /must name the document luat-ho-tich-2026/)
  // A locator in the form of a law article must name a stored law.
  assert.throws(() => readEdited((d) => {
    claim(d, 'luat-2026-hieu-luc').sources.push({ doc: 'luat-ho-tich-2026-ban-quet', locator: 'nd-87-2020/dieu-5', quote: null })
  }), /not a stored law/)
  // An annex is checked like an article.
  assert.throws(() => readEdited((d) => {
    d.documents.push({ ...d.documents.find((x) => x.id === 'luat-ho-tich-2026'), id: 'nq-18-2026-hdnd-hcm' })
    claim(d, 'luat-2026-hieu-luc').sources.push({ doc: 'nq-18-2026-hdnd-hcm', locator: 'nq-18-2026-hdnd-hcm/phu-luc', quote: 'Cấp bản sao trích lục: 99.000' })
  }), /not a verbatim part of nq-18-2026-hdnd-hcm phu-luc/)
})

test('the deadline of 2.000635 is flagged as sources that disagree, with the new portal as a conflict', () => {
  const c = real().claims.find((x) => x.subject === '2.000635' && x.field === 'deadline')
  assert.equal(c.check, 'cac-nguon-lech-nhau')
  assert.ok(c.conflicts.some((x) => x.doc === 'cong-dvc-moi-2000635' && x.value.includes('Không có thông tin')))
})

test('a claim can match the original only through documents with a text layer', () => {
  // Luật Hộ tịch 2014: the official PDF is a scan, so its stored text cannot be checked against it.
  assert.throws(() => readEdited((d) => {
    const c = claim(d, 'luat-2026-hieu-luc')
    c.sources.push({ doc: 'luat-ho-tich-2014', locator: 'luat-ho-tich-2014/dieu-5', quote: null })
  }), /luat-2026-hieu-luc: .*luat-ho-tich-2014 has no checked text layer/)
  assert.throws(() => readEdited((d) => { d.documents.find((x) => x.id === 'luat-ho-tich-2026').textLayer = null }), /no checked text layer/)
})

test('textLayer may be null when nobody checked the file, with the reason in the note', () => {
  const portal = (d) => d.documents.find((x) => x.id === 'cong-dvc-cu-2000635')
  assert.doesNotThrow(() => readEdited((d) => { portal(d).textLayer = null }))
  assert.throws(() => readEdited((d) => { portal(d).textLayer = null; portal(d).note = '' }), /textLayer is unknown needs a note/)
})

test('a source or a verify point naming an unknown document is refused', () => {
  assert.throws(() => readEdited((d) => { d.claims[0].sources[0].doc = 'khong-co' }), /unknown document 'khong-co'/)
  assert.throws(() => readEdited((d) => { d.verify[0].sources.push('khong-co') }), /unknown document 'khong-co'/)
})

test('a claim needs at least one source and a conflicts array', () => {
  assert.throws(() => readEdited((d) => { d.claims[0].sources = [] }), /sources/)
  assert.throws(() => readEdited((d) => { delete d.claims[0].conflicts }), /conflicts/)
})

test('sha256 is 64 hex digits or null, and retrievedAt is a date', () => {
  assert.throws(() => readEdited((d) => { d.documents[0].sha256 = 'abc' }), /sha256/)
  assert.doesNotThrow(() => readEdited((d) => { d.documents[0].sha256 = null }))
  assert.throws(() => readEdited((d) => { d.documents[0].retrievedAt = '2026-13-01' }), /retrievedAt/)
  assert.throws(() => readEdited((d) => { d.documents[0].textLayer = 'yes' }), /textLayer/)
})

test('a claim with conflicts cannot match the original text', () => {
  assert.throws(() => readEdited((d) => {
    claim(d, d.claims.find((c) => c.conflicts.length).id).check = 'khop-van-ban-goc'
  }), /conflicts/)
})

test('only the three check levels exist; nothing is ever marked as reviewed', () => {
  assert.throws(() => readEdited((d) => { d.claims[0].check = 'da-tham-dinh' }), /unknown check 'da-tham-dinh'/)
})

test('a missing required field of 2.000635 is refused', () => {
  assert.throws(() => readEdited((d) => {
    d.claims = d.claims.filter((c) => !(c.subject === '2.000635' && c.field === 'legalBasis'))
  }), /2\.000635 has no legalBasis claim/)
})

test('ids are unique across documents, claims and verify points', () => {
  assert.throws(() => readEdited((d) => { d.documents.push({ ...d.documents[0] }) }), /duplicate/)
  assert.throws(() => readEdited((d) => { d.claims.push({ ...d.claims[0] }) }), /duplicate/)
  assert.throws(() => readEdited((d) => { d.verify.push({ ...d.verify[0] }) }), /duplicate/)
})

test('the internal process claim cannot drift from hcm-3424.json', () => {
  assert.throws(() => readEdited((d) => {
    const c = d.claims.find((x) => x.field === 'internalProcess')
    c.value = c.value.replace('Cấp xã: 7 bước', 'Cấp xã: 6 bước')
  }), /internalProcess/)
})

test('the remaining shape rules each refuse a broken copy', () => {
  const cases = [
    [(d) => { d.documents[0].url = 'http://example.org' }, /https/],
    [(d) => { d.documents[0].number = '' }, /number/],
    [(d) => { d.documents[0].sha256 = null; d.documents[0].note = '' }, /without sha256 needs a note/],
    [(d) => { d.claims.find((c) => c.check === 'chua-doi-chieu-duoc').note = ' ' }, /needs a note/],
    [(d) => { d.claims[0].sources[0].quote = '' }, /quote/],
    [(d) => { d.claims.find((c) => c.conflicts.length).conflicts[0].doc = 'khong-co' }, /unknown document 'khong-co'/],
    [(d) => { d.claims.find((c) => c.field === 'internalProcess').subject = '9.999999' }, /qtnb has no process 9\.999999/],
    [(d) => { d.verify[0].sources = [] }, /sources/],
    [(d) => { d.verify[0].question = '' }, /question/],
  ]
  for (const [edit, message] of cases) assert.throws(() => readEdited(edit), message)
})

test('the legal basis claim names every article the 2.000635 service cites', () => {
  const service = readData().nationalOnly.find((s) => s.identifier === '2.000635')
  const c = real().claims.find((x) => x.subject === '2.000635' && x.field === 'legalBasis')
  for (const id of service.legislation) assert.ok(c.value.includes(id), `legalBasis does not name ${id}`)
})

test('every verify point has a heading of its own in docs/du-lieu-can-xac-minh.md', { skip: !existsSync(DOCS) && 'docs/ is outside the Docker build context' }, () => {
  const guide = readFileSync(GUIDE, 'utf8')
  for (const v of real().verify) {
    assert.match(guide, new RegExp(`^#{2,4} \`${v.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\``, 'm'), `no heading for ${v.id}`)
  }
})

const appDeps = (extra = {}) => ({
  logger: false,
  verifyUser: async () => { throw new HttpError(401, 'Chưa đăng nhập') },
  bffToken: async () => 's',
  gw: async () => [],
  ...extra,
})

test('GET /public/evidence needs no login and sends the register, the crosswalk, the processes and the provinces', async (t) => {
  const app = await buildApp(appDeps({ now: () => new Date('2026-11-10T03:00:00Z') }))
  t.after(() => app.close())
  const res = await app.inject({ method: 'GET', url: '/public/evidence' })
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.deepEqual(Object.keys(body).sort(), ['crosswalk', 'evidence', 'generatedAt', 'provinces', 'qtnb'])
  assert.deepEqual(Object.keys(body.evidence).sort(), ['claims', 'documents', 'verify'])
  assert.equal(body.generatedAt, '2026-11-10T03:00:00.000Z')
  assert.equal(body.crosswalk.from, 'luat-ho-tich-2014')
  assert.equal(body.provinces.code, '2.000635')
  assert.equal(body.qtnb.source.number, '3424/QĐ-UBND')
  const c1 = body.qtnb.processes.find((p) => p.code === '2.000635')
  assert.equal(c1.stt, 'C.1')
  assert.equal(c1.name, 'Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh')
  const ward = c1.branches.find((b) => b.name === 'Cấp xã')
  assert.equal(ward.steps.length, 7)
  assert.equal(ward.steps[6].time, 'Theo Giấy hẹn')
  assert.equal(ward.totalHours, 8)
  // The long «Ghi chú» cells stay in the data file; the page shows the steps, not the remarks.
  assert.ok(body.qtnb.processes.every((p) => p.branches.every((b) => b.steps.every((s) => !('remark' in s)))))
})

test('the app does not start with a broken evidence register', async () => {
  const dir = withRegister((d) => { d.claims[0].check = 'da-tham-dinh' })
  try {
    await assert.rejects(buildApp(appDeps({ evidenceDir: dir })), /unknown check 'da-tham-dinh'/)
  } finally {
    rmSync(dir, { recursive: true })
  }
})
