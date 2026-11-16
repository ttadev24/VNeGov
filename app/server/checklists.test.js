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
import { createChecklist, loadChecklist, purgeChecklists, updateChecklist } from './checklists.js'
import { DOC_TYPES, FORM_CODES, paperCatalog } from './paperCatalog.js'
import { HttpError } from './forms.js'

const read = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'))
const jsonld = read('services/1.004873.jsonld')
const divorced = { 'tinh-trang-truoc': 'ly-hon', 'cap-lai': 'khong', 'uy-quyen': 'tu-nop' }
const catalog = paperCatalog(DOC_TYPES, [jsonld], FORM_CODES)
const DAY = 86_400_000
const NAME = 'Nguyễn Văn An'
const ID_NUMBER = '079123456789'
// Two papers naming nearly the same person: the checks raise one warning, and they carry the values the sheet must never keep.
const readings = () => [
  { source: 'anh-1', docType: 'can-cuoc', fields: [{ id: 'holderName', value: NAME, checked: true }, { id: 'id_number', value: ID_NUMBER, checked: true }] },
  { source: 'anh-2', docType: 'giay-khai-sinh', fields: [{ id: 'holderName', value: `${NAME}h`, checked: true }] },
]
const base = { svc: 't', serviceCode: '1.004873', facts: {}, confirmed: [], catalog }

// An in-memory stand-in for the platform gateway, with the few tables the module touches.
function fakeGw({ rules = read('rules/1.004873.json'), duplicates = 0 } = {}) {
  const db = { checklists: [], calls: [], rules, duplicates }
  const gw = async (_svc, path, { method = 'GET', body } = {}) => {
    db.calls.push({ method, path, body })
    if (path.startsWith('/data/services')) return [{ jsonld }]
    if (path.startsWith('/data/service_rules')) return db.rules ? [{ body: db.rules }] : []
    if (path.startsWith('/data/areas')) return [{ name: 'Phường Test' }]
    if (path.startsWith('/data/checklists') && method === 'POST') {
      if (db.duplicates > 0) {
        db.duplicates--
        throw Object.assign(new Error('x'), { detail: `POST ${path} -> 409 duplicate key` })
      }
      const at = new Date().toISOString()
      db.checklists.push({ ticked: [], issues: [], updated_at: at, ...body, created_at: at })
      return [body]
    }
    if (path.startsWith('/data/checklists') && method === 'PATCH') {
      const code = decodeURIComponent(path.match(/code=eq\.([^&]+)/)[1])
      for (const row of db.checklists.filter((r) => r.code === code)) Object.assign(row, body)
      return null
    }
    if (path.startsWith('/data/checklists') && method === 'DELETE') {
      const cutoff = decodeURIComponent(path.split('updated_at=lt.')[1])
      db.checklists = db.checklists.filter((r) => (r.updated_at ?? r.created_at) >= cutoff)
      return null
    }
    if (path.startsWith('/data/checklists')) {
      const code = decodeURIComponent(path.match(/code=eq\.([^&]+)/)[1])
      return db.checklists.filter((r) => r.code === code)
    }
    throw new Error(`unexpected ${method} ${path}`)
  }
  return { gw, db }
}

test('the sheet names the field ids of its declaration form, never a value, so the page can tell a prefilled form from a blank one', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, svc: 't', serviceCode: '1.004873', facts: {}, confirmed: [] })
  // data/forms/1.004873.json: the rows of the official layout, without the agency row (@provider) that is not a citizen value.
  assert.deepEqual(made.checklist.formFields, ['holderName', 'holderBirthDate', 'id_number', 'purpose', 'purpose_detail'])
  const opened = await loadChecklist({ gw, svc: 't', code: made.code })
  assert.deepEqual(opened.checklist.formFields, made.checklist.formFields)
  assert.ok(!('formFields' in db.checklists[0]), 'the stored row does not carry them')
})

test('a confirmed paper the procedure does not ask for is still on the sheet, under its own list, never dropped', async () => {
  const { gw } = fakeGw()
  const confirmed = [{ docType: 'quyet-dinh-ly-hon', source: 'anh-1' }, { docType: 'can-cuoc', source: 'anh-2' }]
  // Without the "ly-hon" answer rule ly-hon does not add the divorce decision, so no row of 1.004873 takes it.
  const made = await createChecklist({ gw, svc: 't', serviceCode: '1.004873', facts: {}, confirmed })
  assert.deepEqual(made.checklist.extraPapers, [{ docType: 'quyet-dinh-ly-hon', name: 'Bản án/Quyết định ly hôn', source: 'anh-1' }])
  assert.equal(made.checklist.items.find((i) => i.docType === 'can-cuoc').status, 'have')
  const opened = await loadChecklist({ gw, svc: 't', code: made.code })
  assert.deepEqual(opened.checklist.extraPapers, made.checklist.extraPapers, 'the code and the QR reopen the same list')
  // With the answer the decision has its row, so nothing is left over.
  const divorcedSheet = await createChecklist({ gw, svc: 't', serviceCode: '1.004873', facts: divorced, confirmed })
  assert.deepEqual(divorcedSheet.checklist.extraPapers, [])
})

test('a confirmed paper of no catalogue type is listed as "Giấy tờ khác", and the stored row keeps no title', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, svc: 't', serviceCode: '1.004873', facts: {}, confirmed: [{ docType: 'giay-to-khac', source: 'anh-1' }, { docType: 'giay-to-khac', source: 'anh-2', name: 'Bằng tốt nghiệp' }] })
  assert.deepEqual(made.checklist.extraPapers, [{ docType: 'giay-to-khac', name: 'Giấy tờ khác', source: 'anh-1' }])
  assert.doesNotMatch(JSON.stringify(db.checklists), /Bằng tốt nghiệp/)
})

test('two generic papers from two photos are both on the sheet, each with its source', async () => {
  const { gw, db } = fakeGw()
  const confirmed = [{ docType: 'giay-to-khac', source: 'anh-1' }, { docType: 'giay-to-khac', source: 'anh-2' }]
  const made = await createChecklist({ gw, svc: 't', serviceCode: '1.004873', facts: {}, confirmed })
  assert.deepEqual(made.checklist.extraPapers, [{ docType: 'giay-to-khac', name: 'Giấy tờ khác', source: 'anh-1' }, { docType: 'giay-to-khac', name: 'Giấy tờ khác', source: 'anh-2' }])
  assert.deepEqual(db.checklists[0].confirmed, confirmed, 'the row holds the two types and sources, nothing more')
})

test('a form layout that cannot be read leaves the sheet working, with a blank form and a warning', async () => {
  const { gw } = fakeGw()
  const warned = []
  const log = { warn: (obj, msg) => warned.push({ obj, msg }) }
  const layoutOf = async () => { throw new SyntaxError('Unexpected token in data/forms/1.004873.json') }
  const made = await createChecklist({ gw, svc: 't', serviceCode: '1.004873', facts: {}, confirmed: [], layoutOf, log })
  assert.deepEqual(made.checklist.formFields, [])
  assert.ok(made.checklist.items.length > 0)
  assert.equal(warned.length, 1)
  assert.equal(warned[0].obj.code, '1.004873')
  const opened = await loadChecklist({ gw, svc: 't', code: made.code, layoutOf, log })
  assert.deepEqual(opened.checklist.formFields, [])
  assert.equal(warned.length, 2)
})

test('stored row has no personal values', async () => {
  const { gw, db } = fakeGw()
  const confirmed = [
    { docType: 'quyet-dinh-ly-hon', source: 'anh-1', holderName: 'Nguyen Van A' },
    { docType: 'quyet-dinh-ly-hon', source: 'anh-1', number: '123456' },
    { docType: 'cccd', source: 'My Name' },
    { docType: 'quyet-dinh-ly-hon', source: 'tai-xuong' },
  ]
  const made = await createChecklist({ gw, svc: 't', serviceCode: '1.004873', facts: divorced, confirmed })
  assert.match(made.code, /^PCB-[0-9A-Z]{4}-[0-9A-Z]{2}$/)
  const [row] = db.checklists
  assert.deepEqual(row.confirmed, [{ docType: 'quyet-dinh-ly-hon', source: 'tai-xuong' }])
  assert.ok(!JSON.stringify(row).includes('Nguyen'))
  assert.ok(!JSON.stringify(row).includes('123456'))
})

test('the sheet carries the procedure\'s own portal link, https dichvucong.gov.vn only', async () => {
  const { gw } = fakeGw()
  const made = await createChecklist({ gw, svc: 't', serviceCode: '1.004873', facts: {}, confirmed: [] })
  assert.equal(made.checklist.portalUrl, jsonld['dcterms:source'])
  assert.match(made.checklist.portalUrl, /^https:\/\/[\w.]*dichvucong\.gov\.vn\//)
  const opened = await loadChecklist({ gw, svc: 't', code: made.code })
  assert.equal(opened.checklist.portalUrl, made.checklist.portalUrl)
})

test('unknown fact keys are dropped', async () => {
  const { gw, db } = fakeGw()
  await createChecklist({ gw, svc: 't', serviceCode: '1.004873', facts: { ...divorced, 'so-cccd': 'nguyen-van-a' }, confirmed: [] })
  assert.deepEqual(db.checklists[0].facts, divorced)
})

test('values outside the fact options are dropped', async () => {
  const { gw, db } = fakeGw()
  await createChecklist({ gw, svc: 't', serviceCode: '1.004873', facts: { 'tinh-trang-truoc': '012345678901', 'cap-lai': true, 'uy-quyen': 'tu-nop' }, confirmed: [] })
  assert.deepEqual(db.checklists[0].facts, { 'uy-quyen': 'tu-nop' })
})

test('a procedure without a rule set stores no facts', async () => {
  const { gw, db } = fakeGw({ rules: null })
  await createChecklist({ gw, svc: 't', serviceCode: '1.004873', facts: divorced, confirmed: [] })
  assert.deepEqual(db.checklists[0].facts, {})
})

test('a duplicate code is retried up to 3 times', async () => {
  const ok = fakeGw({ duplicates: 2 })
  await createChecklist({ gw: ok.gw, svc: 't', serviceCode: '1.004873', facts: divorced, confirmed: [] })
  assert.equal(ok.db.checklists.length, 1)
  const bad = fakeGw({ duplicates: 3 })
  await assert.rejects(createChecklist({ gw: bad.gw, svc: 't', serviceCode: '1.004873', facts: divorced, confirmed: [] }))
})

test('reload recomputes from current rules', async () => {
  const { gw, db } = fakeGw()
  const { code } = await createChecklist({ gw, svc: 't', serviceCode: '1.004873', facts: divorced, confirmed: [] })
  const before = await loadChecklist({ gw, svc: 't', code })
  assert.ok(before.checklist.items.some((i) => i.key === 'thong-tin-ly-hon'))
  db.rules = { ...db.rules, rules: [] }
  const after = await loadChecklist({ gw, svc: 't', code })
  assert.ok(!after.checklist.items.some((i) => i.key === 'thong-tin-ly-hon'))
})

test('unknown code loads as null', async () => {
  const { gw } = fakeGw()
  assert.equal(await loadChecklist({ gw, svc: 't', code: 'PCB-0000-00' }), null)
})

test('purge deletes rows older than ttl', async () => {
  const { gw, db } = fakeGw()
  const day = DAY
  const now = new Date('2026-12-01T00:00:00Z')
  db.checklists.push(
    { code: 'PCB-OLD0-00', service_code: 'x', updated_at: new Date(now - 31 * day).toISOString() },
    { code: 'PCB-NEW0-00', service_code: 'x', updated_at: new Date(now - 29 * day).toISOString() },
  )
  await purgeChecklists({ gw, svc: 't', ttlDays: 30, now: () => now })
  assert.deepEqual(db.checklists.map((r) => r.code), ['PCB-NEW0-00'])
})

const reopen = (gw, code, extra = {}) => loadChecklist({ gw, ...base, code, ...extra })

test('a sheet row title falls back to the name of its paper type through the real path', async () => {
  const { gw } = fakeGw()
  const made = await createChecklist({ gw, ...base })
  // The procedure gives this entry no short name of its own, so its type's name stands in.
  const row = made.checklist.items.find((i) => i.key === 'xac-nhan-cu-tru')
  assert.equal(row.title, DOC_TYPES.find((t) => t.code === 'xac-nhan-cu-tru').name)
  assert.equal(row.canPhoto, true)
  assert.equal(made.checklist.items.find((i) => i.key === 'can-cuoc').title, jsonld.documentsRequired.find((d) => d.key === 'can-cuoc')['x:shortName'])
})

test('updating a sheet keeps its code', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, ...base })
  const updated = await updateChecklist({ gw, ...base, code: made.code, confirmed: [{ docType: 'can-cuoc', source: 'anh-1' }] })
  assert.equal(updated.code, made.code)
  assert.equal(db.checklists.length, 1)
  assert.equal(updated.checklist.items.find((i) => i.key === 'can-cuoc').status, 'have')
})

test('an update keeps every generic paper, one for each photo, and replaces only the one of the same photo', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, svc: 't', serviceCode: '1.004873', facts: {}, confirmed: [{ docType: 'giay-to-khac', source: 'anh-1' }] })
  await updateChecklist({ gw, svc: 't', code: made.code, confirmed: [{ docType: 'giay-to-khac', source: 'anh-2' }, { docType: 'giay-to-khac', source: 'anh-3' }] })
  assert.deepEqual(db.checklists[0].confirmed.map((c) => c.source), ['anh-1', 'anh-2', 'anh-3'])
  const again = await updateChecklist({ gw, svc: 't', code: made.code, confirmed: [{ docType: 'giay-to-khac', source: 'anh-2' }] })
  assert.deepEqual(again.checklist.extraPapers.map((p) => p.source), ['anh-1', 'anh-2', 'anh-3'])
})

test('an empty update loses nothing', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, ...base, confirmed: [{ docType: 'can-cuoc', source: 'anh-1' }], papers: readings() })
  await updateChecklist({ gw, ...base, code: made.code, tick: ['xac-nhan-cu-tru'] })
  const before = structuredClone(db.checklists[0])
  assert.equal(before.issues.length, 1)
  const again = await updateChecklist({ gw, svc: 't', code: made.code })
  const [row] = db.checklists
  assert.deepEqual(row.confirmed, before.confirmed)
  assert.deepEqual(row.ticked, ['xac-nhan-cu-tru'])
  assert.deepEqual(row.issues, before.issues)
  assert.deepEqual(row.facts, before.facts)
  assert.equal(again.checklist.items.find((i) => i.key === 'can-cuoc').status, 'have')
  assert.equal(again.checklist.items.find((i) => i.key === 'xac-nhan-cu-tru').source, 'tu-danh-dau')
})

test('what is sent merges with what is stored: answers by key, papers by type, ward when given', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, ...base, wardCode: '26740', facts: { 'uy-quyen': 'tu-nop' }, confirmed: [{ docType: 'can-cuoc', source: 'anh-1' }] })
  await updateChecklist({ gw, ...base, code: made.code, facts: { 'tinh-trang-truoc': 'ly-hon', ngoai: 'x' } })
  assert.deepEqual(db.checklists[0].facts, { 'uy-quyen': 'tu-nop', 'tinh-trang-truoc': 'ly-hon' })
  assert.equal(db.checklists[0].ward_code, '26740')
  await updateChecklist({ gw, ...base, code: made.code, wardCode: '26741' })
  assert.equal(db.checklists[0].ward_code, '26741')
})

test('a confirmed paper sent again replaces the stored one of the same type', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, ...base, confirmed: [{ docType: 'can-cuoc', source: 'anh-1' }, { docType: 'xac-nhan-cu-tru', source: 'anh-2' }] })
  const updated = await updateChecklist({ gw, ...base, code: made.code, confirmed: [{ docType: 'can-cuoc', source: 'anh-3' }] })
  assert.deepEqual(db.checklists[0].confirmed, [{ docType: 'can-cuoc', source: 'anh-3' }, { docType: 'xac-nhan-cu-tru', source: 'anh-2' }])
  assert.equal(updated.checklist.items.find((i) => i.key === 'can-cuoc').source, 'anh-3')
})

test('confirmed papers cannot grow past the cap through repeated updates', async () => {
  const { gw, db } = fakeGw()
  const types = (from) => Array.from({ length: 40 }, (_, i) => ({ docType: `giay-${from + i}`, source: 'anh-1' }))
  const made = await createChecklist({ gw, ...base, confirmed: types(0) })
  await assert.rejects(updateChecklist({ gw, ...base, code: made.code, confirmed: types(40) }), (err) => err.status === 400 && err.message === 'Danh sách giấy tờ đã có không hợp lệ')
  assert.equal(db.checklists[0].confirmed.length, 40)
  const again = await updateChecklist({ gw, ...base, code: made.code, confirmed: [{ docType: 'giay-0', source: 'anh-2' }] })
  assert.ok(again, 'replacing a stored type does not grow the list')
})

test('ticking a paper the sheet does not have is refused', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, ...base })
  for (const args of [{ tick: ['khong-co'] }, { untick: ['khong-co'] }]) {
    await assert.rejects(updateChecklist({ gw, ...base, code: made.code, ...args }), (err) => err instanceof HttpError && err.status === 400 && err.message === 'Giấy tờ không thuộc phiếu này')
  }
  assert.deepEqual(db.checklists[0].ticked, [])
})

test('ticking and unticking a paper moves it between have and missing', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, ...base })
  const ticked = await updateChecklist({ gw, ...base, code: made.code, tick: ['can-cuoc'] })
  assert.equal(ticked.checklist.items.find((i) => i.key === 'can-cuoc').source, 'tu-danh-dau')
  assert.deepEqual(db.checklists[0].ticked, ['can-cuoc'])
  const back = await updateChecklist({ gw, ...base, code: made.code, untick: ['can-cuoc'] })
  assert.equal(back.checklist.items.find((i) => i.key === 'can-cuoc').status, 'missing')
  assert.deepEqual(db.checklists[0].ticked, [])
})

test('a stored tick for a paper the procedure no longer asks for is ignored, then dropped on the next write', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, ...base })
  db.checklists[0].ticked = ['cu']
  const opened = await reopen(gw, made.code)
  assert.ok(!opened.checklist.items.some((i) => i.status === 'have'))
  await updateChecklist({ gw, ...base, code: made.code, tick: ['can-cuoc'] })
  assert.deepEqual(db.checklists[0].ticked, ['can-cuoc'])
})

test('a row written before the new columns still opens and updates', async () => {
  const { gw, db } = fakeGw()
  db.checklists.push({ code: 'PCB-OLD1-00', service_code: '1.004873', ward_code: null, facts: {}, confirmed: [] })
  const opened = await reopen(gw, 'PCB-OLD1-00')
  assert.deepEqual(opened.checklist.issues, [])
  assert.equal(opened.expiresAt, null)
  const updated = await updateChecklist({ gw, ...base, code: 'PCB-OLD1-00', tick: ['can-cuoc'] })
  assert.equal(updated.checklist.items.find((i) => i.key === 'can-cuoc').status, 'have')
  assert.deepEqual(db.checklists[0].issues, [])
})

test('an update for a code that does not exist gives null', async () => {
  const { gw } = fakeGw()
  assert.equal(await updateChecklist({ gw, ...base, code: 'PCB-0000-00' }), null)
})

test('values sent for the checks are never stored', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, ...base, papers: readings() })
  await updateChecklist({ gw, ...base, code: made.code, papers: readings() })
  const written = db.calls.filter((c) => c.method !== 'GET')
  for (const text of [JSON.stringify(db.checklists), JSON.stringify(written)]) {
    assert.ok(!text.includes(NAME), 'the name stays out')
    assert.ok(!text.includes(ID_NUMBER), 'the ID number stays out')
  }
  assert.deepEqual(db.checklists[0].issues, [{ kind: 'mismatch', fieldId: 'holderName', papers: ['can-cuoc', 'giay-khai-sinh'], seen: false }])
  assert.deepEqual(made.checklist.issues.map((i) => i.seen), [false])
  assert.ok(!JSON.stringify(made.checklist.issues).includes('can-cuoc'), 'the sheet shows sentences, not raw types')
})

test('papers sent again keep what the person already saw, and a paper not sent keeps its warning', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, ...base, papers: readings() })
  await updateChecklist({ gw, ...base, code: made.code, seen: true })
  assert.equal(db.checklists[0].issues[0].seen, true)
  await updateChecklist({ gw, ...base, code: made.code, papers: readings() })
  assert.equal(db.checklists[0].issues[0].seen, true, 'the same warning found again is still seen')
  const fixed = readings()
  fixed[1].fields[0].value = NAME
  await updateChecklist({ gw, ...base, code: made.code, papers: [fixed[0]] })
  assert.equal(db.checklists[0].issues.length, 1, 'giay-khai-sinh was not sent, so its warning stays')
  await updateChecklist({ gw, ...base, code: made.code, papers: fixed })
  assert.deepEqual(db.checklists[0].issues, [], 'both papers sent and they agree now')
})

test('marking the warnings seen moves the next step on', async () => {
  const { gw } = fakeGw()
  const made = await createChecklist({ gw, ...base, confirmed: [{ docType: 'can-cuoc', source: 'anh-1' }], papers: readings() })
  assert.equal(made.checklist.next.step, 'review')
  const after = await updateChecklist({ gw, ...base, code: made.code, seen: true })
  assert.notEqual(after.checklist.next.step, 'review')
  assert.deepEqual(after.checklist.issues.map((i) => i.seen), [true])
})

test('the sheet tells when it expires', async () => {
  const { gw, db } = fakeGw()
  const now = new Date('2026-12-01T00:00:00Z')
  const made = await createChecklist({ gw, ...base, ttlDays: 30, now: () => now })
  assert.equal(made.expiresAt, '2026-12-31T00:00:00.000Z')
  const updated = await updateChecklist({ gw, ...base, code: made.code, ttlDays: 10, now: () => new Date(now.getTime() + 5 * DAY) })
  assert.equal(db.checklists[0].updated_at, '2026-12-06T00:00:00.000Z')
  assert.equal(updated.expiresAt, '2026-12-16T00:00:00.000Z')
  assert.equal((await reopen(gw, made.code, { ttlDays: 10 })).expiresAt, '2026-12-16T00:00:00.000Z')
})

test('the update is one PATCH carrying the last-update time', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, ...base })
  await updateChecklist({ gw, ...base, code: made.code, tick: ['can-cuoc'] })
  const patches = db.calls.filter((c) => c.method === 'PATCH')
  assert.equal(patches.length, 1)
  assert.equal(patches[0].path, `/data/checklists?code=eq.${made.code}`)
  assert.match(patches[0].body.updated_at, /^\d{4}-\d\d-\d\dT/)
})

test('purge removes sheets by their last update', async () => {
  const { gw, db } = fakeGw()
  const now = new Date('2026-12-01T00:00:00Z')
  db.checklists.push({ code: 'PCB-KEPT-00', service_code: 'x', created_at: new Date(now - 40 * DAY).toISOString(), updated_at: new Date(now - DAY).toISOString() })
  await purgeChecklists({ gw, svc: 't', ttlDays: 30, now: () => now })
  assert.deepEqual(db.checklists.map((r) => r.code), ['PCB-KEPT-00'])
  assert.ok(db.calls.some((c) => c.method === 'DELETE' && c.path.includes('updated_at=lt.')))
})

test('the spoken summary names the next step and says where to file unless that is the step', async () => {
  const { gw } = fakeGw()
  const made = await createChecklist({ gw, ...base })
  const { next, place } = made.checklist
  assert.equal(next.step, 'paper')
  const title = made.checklist.items.find((i) => i.key === 'can-cuoc').title
  assert.ok(made.checklist.summary.includes(title), 'it names papers by their title')
  assert.ok(made.checklist.summary.endsWith(` Việc tiếp theo: ${next.text}. Nộp tại ${place}.`))
  const done = await updateChecklist({ gw, ...base, code: made.code, confirmed: [{ docType: 'can-cuoc', source: 'anh-1' }, { docType: 'to-khai', source: 'tai-xuong' }] })
  assert.equal(done.checklist.next.step, 'submit')
  assert.ok(done.checklist.summary.startsWith('Đã đủ 2 giấy bắt buộc. Việc tiếp theo: Bạn đã đủ giấy.'))
  assert.ok(!done.checklist.summary.includes('..'))
  assert.equal(done.checklist.summary.match(/Nộp tại/g)?.length ?? 0, 0, 'the submit step already says where')
})
