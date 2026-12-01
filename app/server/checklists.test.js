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
import { checklistRow, checkPrecheck, createChecklist, evaluateRow, loadChecklist, purgeChecklists, updateChecklist } from './checklists.js'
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
function fakeGw({ rules = read('rules/1.004873.json'), duplicates = 0, service = jsonld, questions = [], items = [] } = {}) {
  const db = { checklists: [], calls: [], rules, duplicates, service }
  const gw = async (_svc, path, { method = 'GET', body } = {}) => {
    db.calls.push({ method, path, body })
    if (path.startsWith('/data/services')) return db.service ? [{ jsonld: db.service }] : []
    if (path.startsWith('/data/service_rules')) return db.rules ? [{ body: db.rules }] : []
    if (path.startsWith('/data/areas')) return [{ name: 'Phường Test' }]
    if (path.startsWith('/data/questions')) return questions
    if (path.startsWith('/data/knowledge_items')) return items
    if (path.startsWith('/data/approval_events') || path.startsWith('/data/service_rule_versions')) return []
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
  assert.ok(!made.checklist.issues.some((i) => i.text.includes('can-cuoc')), 'the sheet shows sentences, not raw types')
  assert.deepEqual(made.checklist.issues[0].papers, ['can-cuoc', 'giay-khai-sinh'], 'the types a warning names travel beside its sentence, so a card takes only its own')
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

const NOW = () => new Date('2026-12-01T00:00:00Z')
const SMTP = { SMTP_HOST: 'smtp.example.test', MAIL_FROM: 'no-reply@example.test' }
const ADDRESS = 'lan.nguyen@example.test'
const writesOf = (db) => db.calls.filter((c) => c.method !== 'GET')
const OTHER_CASE = { 'tinh-trang-truoc': 'Tôi ly hôn ở nước ngoài' }
const typed = { holderName: NAME, holderBirthDate: '15/3/1985' }
const expiredCard = () => [{ source: 'anh-1', docType: 'can-cuoc', fields: [{ id: 'expiresAt', value: '01/01/2025', checked: true }] }]
// A required paper no photo can confirm, as a paper the catalogue has no type for.
const withExtract = { ...jsonld, documentsRequired: [...jsonld.documentsRequired, { key: 'trich-luc', name: 'Trích lục ghi chú ly hôn', required: true }] }

test('a pre-check save keeps the confirmed form, the other case and the outcome', async () => {
  const { gw, db } = fakeGw()
  const unknownPapers = [{ source: 'anh-3', name: 'Bản án nước ngoài' }]
  const made = await createChecklist({ gw, ...base, facts: { 'cap-lai': 'khong' }, others: OTHER_CASE, form: typed, unknownPapers, now: NOW })
  const [row] = db.checklists
  assert.equal(row.form.holderName, NAME)
  assert.equal(row.form.holderBirthDate, '15/03/1985')
  assert.deepEqual(row.others, OTHER_CASE)
  assert.deepEqual(row.unknown_papers, unknownPapers)
  assert.deepEqual(row.facts, { 'cap-lai': 'khong' }, 'the stored answers never hold the other-case value')
  assert.equal(row.outcome, 'chua-du-can-cu')
  assert.equal(row.checked_at, '2026-12-01T00:00:00.000Z')
  assert.ok(!made.checklist.missingFacts.includes('tinh-trang-truoc'), 'a question answered with another case is not asked again')
  const { precheck } = made
  assert.equal(precheck.ready, true)
  assert.equal(precheck.name, jsonld.name)
  assert.equal(precheck.fields.length, jsonld['x:fields'].length)
  assert.equal(precheck.questions.find((q) => q.id === 'tinh-trang-truoc').other, OTHER_CASE['tinh-trang-truoc'])
  assert.equal(precheck.result.outcome, 'chua-du-can-cu')
  assert.deepEqual([precheck.questionCode, precheck.checkedAt, precheck.recheckedAt], [null, '2026-12-01T00:00:00.000Z', null])
  const opened = await reopen(gw, made.code)
  assert.deepEqual(opened.precheck, precheck, 'saving and opening answer the same')
})

test('values of a reading reach the row only through the form', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, ...base, papers: readings(), form: {} })
  await updateChecklist({ gw, ...base, code: made.code, papers: readings(), form: {} })
  const text = JSON.stringify([db.checklists, writesOf(db)])
  assert.ok(!text.includes(NAME))
  assert.ok(!text.includes(ID_NUMBER))
})

test('a row saved before the pre-check opens with an empty form', async () => {
  const { gw, db } = fakeGw()
  db.checklists.push({ code: 'PCB-OLD2-00', service_code: '1.004873', ward_code: null, facts: {}, confirmed: [], ticked: ['can-cuoc'], issues: [], updated_at: '2026-11-30T00:00:00.000Z' })
  const opened = await reopen(gw, 'PCB-OLD2-00')
  assert.deepEqual(opened.precheck.form, {})
  assert.deepEqual(opened.precheck.others, {})
  assert.deepEqual(opened.precheck.unknownPapers, [])
  assert.deepEqual([opened.precheck.questionCode, opened.precheck.checkedAt, opened.precheck.recheckedAt], [null, null, null])
  assert.equal(opened.checklist.items.find((i) => i.key === 'can-cuoc').source, 'tu-danh-dau')
})

test('a saved file whose procedure lost its form opens as the plain list', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, ...base, others: OTHER_CASE, form: typed, papers: expiredCard(), ticked: ['can-cuoc'], now: NOW })
  db.service = { ...jsonld, 'x:fields': [] }
  const opened = await reopen(gw, made.code)
  assert.equal(opened.precheck, null)
  assert.equal(opened.checklist.items.find((i) => i.key === 'can-cuoc').status, 'have')
  assert.ok(opened.checklist.missingFacts.includes('tinh-trang-truoc'), 'the plain list asks the question again')
  assert.deepEqual(opened.checklist.issues, [], 'an expiry warning belongs to the pre-check only')
  const stored = structuredClone(db.checklists[0])
  const updated = await updateChecklist({ gw, ...base, code: made.code, form: {}, others: {}, unknownPapers: [] })
  assert.equal(updated.precheck, null)
  assert.deepEqual([db.checklists[0].form, db.checklists[0].others, db.checklists[0].outcome], [stored.form, stored.others, stored.outcome], 'the plain list writes no pre-check column')
})

test('a stored value the declaration or the rules no longer take is left out when the file opens', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, ...base })
  Object.assign(db.checklists[0], { facts: { 'cap-lai': 'gia-tri-cu' }, form: { holderName: NAME, purpose: 'Lựa chọn cũ', gone: 'x' }, others: { 'cau-hoi-cu': 'x' } })
  const { precheck } = await reopen(gw, made.code)
  assert.deepEqual(precheck.form, { holderName: NAME })
  assert.deepEqual(precheck.others, {})
  assert.equal(precheck.questions.find((q) => q.id === 'cap-lai').answer, null)
  assert.equal(precheck.result.outcome, 'thieu')
})

test('an other case for a question the rules do not use is dropped', async () => {
  const rules = read('rules/1.004873.json')
  rules.facts.push({ id: 'khong-dung', question: 'Câu hỏi không quy tắc nào dùng', options: [{ value: 'a', label: 'A' }] })
  const { gw, db } = fakeGw({ rules })
  const args = { gw, ...base, others: { 'khong-dung': 'Một trường hợp', ngoai: 'x' } }
  const checked = await checkPrecheck(args)
  assert.deepEqual(checked.precheck.others, {})
  assert.deepEqual(checked.precheck.result.unknown, [])
  const made = await createChecklist(args)
  assert.deepEqual(db.checklists[0].others, {})
  assert.notEqual(db.checklists[0].outcome, 'chua-du-can-cu')
  await updateChecklist({ ...args, code: made.code })
  assert.deepEqual(db.checklists[0].others, {})
})

test('checking writes nothing', async () => {
  const { gw, db } = fakeGw()
  const checked = await checkPrecheck({ gw, ...base, facts: divorced, others: {}, form: typed, papers: readings(), confirmed: [{ docType: 'can-cuoc', source: 'anh-1' }], wardCode: '26740', now: NOW })
  assert.equal(writesOf(db).length, 0)
  assert.equal(checked.precheck.result.outcome, 'thieu')
  assert.deepEqual(checked.precheck.form, { holderName: NAME, holderBirthDate: '15/03/1985' })
  assert.deepEqual([checked.precheck.checkedAt, checked.precheck.questionCode], [null, null])
  assert.ok(checked.checklist.place.includes('Phường Test'))
  assert.equal(checked.checklist.issues.length, 1)
  assert.equal((await checkPrecheck({ gw, svc: 't', serviceCode: '1.004873' })).precheck.ready, true, 'an empty call is a check of an empty file')
})

const CARD = [{ docType: 'can-cuoc', source: 'anh-1' }]

test('checking a saved file keeps the warnings it stored, as saving it again would', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, ...base, confirmed: CARD, papers: expiredCard(), now: NOW })
  await updateChecklist({ gw, ...base, code: made.code, seen: true, now: NOW })
  const stored = structuredClone(db.checklists)
  db.calls.length = 0
  // A reopened file has no readings: only the code says what was found when it was saved.
  const args = { gw, ...base, confirmed: CARD, now: NOW }
  const warns = ({ precheck }) => precheck.result.missing.some((t) => t.kind === 'issue' && t.text.includes('đã hết hạn'))
  assert.ok(!warns(await checkPrecheck(args)))
  const checked = await checkPrecheck({ ...args, code: made.code })
  assert.ok(warns(checked))
  assert.ok(warns(await checkPrecheck({ ...args, code: made.code.toLowerCase().replaceAll('-', ' ') })), 'a code is read as it is typed')
  assert.equal(writesOf(db).length, 0)
  assert.deepEqual(db.checklists, stored)
  const renewed = [{ source: 'anh-2', docType: 'can-cuoc', fields: [{ id: 'expiresAt', value: '01/01/2035', checked: true }] }]
  assert.ok(!warns(await checkPrecheck({ ...args, code: made.code, papers: renewed })), 'a new photo of the paper replaces its stored warning')
  const saved = await updateChecklist({ ...args, code: made.code })
  assert.deepEqual(checked.checklist.issues, saved.checklist.issues)
  assert.deepEqual(checked.precheck.result, saved.precheck.result)
})

test('a check ignores a code that is malformed, unknown or of another procedure', async () => {
  const { gw, db } = fakeGw()
  db.checklists.push({ code: 'PCB-AAAA-BB', service_code: '1.000894', issues: [{ kind: 'expired', fieldId: 'expiresAt', papers: ['can-cuoc'] }] })
  const args = { gw, ...base, confirmed: CARD }
  const plain = await checkPrecheck(args)
  for (const code of ['PCB-AAAA-BB', 'PCB-0000-00', 'HD-4F9K-2M7Q', 'PCB-1', 'x&select=*', '', 7, null, ['PCB-AAAA-BB'], { code: 'PCB-AAAA-BB' }]) {
    assert.deepEqual(await checkPrecheck({ ...args, code }), plain, JSON.stringify(code))
  }
  const reads = db.calls.filter((c) => c.path.startsWith('/data/checklists')).map((c) => c.path.match(/code=eq\.([^&]+)/)[1])
  assert.deepEqual(reads, ['PCB-AAAA-BB', 'PCB-0000-00'], 'only a well-formed file code is looked up')
})

test('checking an unknown procedure is 404, one that is not ready has no pre-check', async () => {
  const { gw } = fakeGw({ service: null })
  await assert.rejects(checkPrecheck({ gw, ...base }), (err) => err instanceof HttpError && err.status === 404)
  const plain = await checkPrecheck({ gw: fakeGw({ rules: null }).gw, ...base, papers: expiredCard(), now: NOW })
  assert.equal(plain.precheck, null)
  assert.deepEqual(plain.checklist.issues, [])
})

test('an update without the form keeps the stored form, one with the form replaces it', async () => {
  const { gw, db } = fakeGw()
  const unknownPapers = [{ source: 'anh-3', name: 'Bản án nước ngoài' }]
  const made = await createChecklist({ gw, ...base, others: OTHER_CASE, form: typed, unknownPapers, now: NOW })
  const later = () => new Date('2026-12-02T00:00:00Z')
  const kept = await updateChecklist({ gw, ...base, code: made.code, now: later })
  assert.deepEqual([db.checklists[0].form, db.checklists[0].others, db.checklists[0].unknown_papers], [{ holderName: NAME, holderBirthDate: '15/03/1985' }, OTHER_CASE, unknownPapers])
  assert.equal(db.checklists[0].checked_at, '2026-12-02T00:00:00.000Z')
  assert.equal(kept.precheck.checkedAt, '2026-12-02T00:00:00.000Z')
  const replaced = await updateChecklist({ gw, ...base, code: made.code, form: { id_number: ID_NUMBER }, others: {}, unknownPapers: [] })
  assert.deepEqual([db.checklists[0].form, db.checklists[0].others, db.checklists[0].unknown_papers], [{ id_number: ID_NUMBER }, {}, []])
  assert.deepEqual(replaced.precheck.form, { id_number: ID_NUMBER })
  assert.equal(db.checklists[0].outcome, 'thieu')
})

test('a bad pre-check value is refused before anything is written', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, ...base })
  db.calls.length = 0
  for (const bad of [{ others: 'x' }, { others: { 'cap-lai': 'a'.repeat(201) } }, { form: { holderBirthDate: '31/02/2000' } }, { unknownPapers: [{ source: 'x', name: 'y' }] }]) {
    for (const run of [() => createChecklist({ gw, ...base, ...bad }), () => checkPrecheck({ gw, ...base, ...bad }), () => updateChecklist({ gw, ...base, code: made.code, ...bad })]) {
      await assert.rejects(run(), (err) => err instanceof HttpError && err.status === 400, JSON.stringify(bad))
    }
  }
  assert.equal(writesOf(db).length, 0)
})

test('a ticked required paper without a docType leaves "missing"', async () => {
  const { gw, db } = fakeGw({ service: withExtract })
  const lacks = ({ precheck }) => precheck.result.missing.some((t) => t.kind === 'paper' && t.key === 'trich-luc')
  assert.ok(lacks(await checkPrecheck({ gw, ...base })))
  assert.ok(!lacks(await checkPrecheck({ gw, ...base, ticked: ['trich-luc'] })))
  const made = await createChecklist({ gw, ...base, ticked: ['trich-luc', 'trich-luc'] })
  assert.ok(!lacks(made))
  assert.deepEqual(db.checklists[0].ticked, ['trich-luc'])
  assert.ok(!lacks(await reopen(gw, made.code)))
})

test('ticks sent whole replace the stored ticks, and tick and untick apply on top', async () => {
  const { gw, db } = fakeGw({ service: withExtract })
  const made = await createChecklist({ gw, ...base, ticked: ['trich-luc'] })
  await updateChecklist({ gw, ...base, code: made.code, ticked: ['can-cuoc'] })
  assert.deepEqual(db.checklists[0].ticked, ['can-cuoc'])
  await updateChecklist({ gw, ...base, code: made.code, ticked: [], tick: ['trich-luc'] })
  assert.deepEqual(db.checklists[0].ticked, ['trich-luc'])
  await updateChecklist({ gw, ...base, code: made.code })
  assert.deepEqual(db.checklists[0].ticked, ['trich-luc'])
})

test('a tick sent for a paper no longer on the sheet is dropped on check, create and update', async () => {
  const { gw, db } = fakeGw()
  // The divorce record is on the sheet only while the answer says so.
  const ticked = ['thong-tin-ly-hon', 'can-cuoc', 'khong-co']
  const stale = { ...base, facts: { ...divorced, 'tinh-trang-truoc': 'chua' }, ticked }
  const ticksOf = ({ checklist }) => checklist.items.filter((i) => i.source === 'tu-danh-dau').map((i) => i.key)
  assert.deepEqual(ticksOf(await checkPrecheck({ gw, ...stale })), ['can-cuoc'])
  const first = await createChecklist({ gw, ...stale })
  assert.deepEqual(db.checklists[0].ticked, ['can-cuoc'])
  assert.deepEqual(ticksOf(first), ['can-cuoc'])
  const second = await createChecklist({ gw, ...base, facts: divorced, ticked: ['thong-tin-ly-hon'] })
  assert.deepEqual(db.checklists[1].ticked, ['thong-tin-ly-hon'])
  const updated = await updateChecklist({ gw, ...stale, code: second.code })
  assert.deepEqual(db.checklists[1].ticked, ['can-cuoc'])
  assert.deepEqual(ticksOf(updated), ['can-cuoc'])
  for (const named of [{ tick: ['thong-tin-ly-hon'] }, { untick: ['khong-co'] }]) {
    await assert.rejects(updateChecklist({ gw, ...base, code: second.code, ...named }), (err) => err instanceof HttpError && err.status === 400 && err.message === 'Giấy tờ không thuộc phiếu này', JSON.stringify(named))
  }
})

test('an expired paper warns in the pre-check', async () => {
  const { gw, db } = fakeGw()
  const confirmed = [{ docType: 'can-cuoc', source: 'anh-1' }]
  const warns = ({ precheck }) => precheck.result.missing.some((t) => t.kind === 'issue' && t.text.includes('đã hết hạn'))
  assert.ok(warns(await checkPrecheck({ gw, ...base, confirmed, papers: expiredCard(), now: NOW })))
  const made = await createChecklist({ gw, ...base, confirmed, papers: expiredCard(), now: NOW })
  assert.ok(warns(made))
  assert.deepEqual(db.checklists[0].issues, [{ kind: 'expired', fieldId: 'expiresAt', papers: ['can-cuoc'], seen: false }])
  const seen = await updateChecklist({ gw, ...base, code: made.code, seen: true, now: NOW })
  assert.deepEqual(seen.checklist.issues.map((i) => i.seen), [true])
  assert.ok(warns(seen), 'having seen the warning does not make the paper valid')
  assert.ok(warns(await reopen(gw, made.code)))
  const renewed = [{ source: 'anh-2', docType: 'can-cuoc', fields: [{ id: 'expiresAt', value: '01/01/2035', checked: true }] }]
  assert.ok(!warns(await updateChecklist({ gw, ...base, code: made.code, papers: renewed, now: NOW })))
})

test('a bad address is refused and none is kept without SMTP', async () => {
  const { gw, db } = fakeGw()
  const refused = (err) => err instanceof HttpError && err.status === 400 && err.message === 'Địa chỉ email không hợp lệ.'
  await assert.rejects(createChecklist({ gw, ...base, email: 'lan', env: SMTP }), refused)
  const off = await createChecklist({ gw, ...base, email: ADDRESS, env: {} })
  assert.ok(!('notify_email' in db.checklists[0]))
  await assert.rejects(updateChecklist({ gw, ...base, code: off.code, email: 'lan', env: {} }), refused)
  await updateChecklist({ gw, ...base, code: off.code, email: ADDRESS, env: {} })
  assert.ok(!('notify_email' in db.checklists[0]))
  const on = await updateChecklist({ gw, ...base, code: off.code, email: ADDRESS, env: SMTP })
  assert.equal(db.checklists[0].notify_email, ADDRESS)
  await updateChecklist({ gw, ...base, code: off.code, env: SMTP })
  assert.equal(db.checklists[0].notify_email, ADDRESS)
  const made = await createChecklist({ gw, ...base, email: ADDRESS, env: SMTP })
  assert.equal(db.checklists[1].notify_email, ADDRESS)
  for (const answer of [on, made, await reopen(gw, made.code)]) assert.ok(!JSON.stringify(answer).includes(ADDRESS), 'the address is never sent back')
})

test('a stored row can be read raw and worked out again without writing', async () => {
  const { gw, db } = fakeGw()
  const made = await createChecklist({ gw, ...base, others: OTHER_CASE, email: ADDRESS, env: SMTP, now: NOW })
  db.calls.length = 0
  const row = await checklistRow({ gw, svc: 't', code: made.code })
  assert.equal(row.service_code, '1.004873')
  for (const column of ['code', 'form', 'others', 'unknown_papers', 'outcome', 'checked_at', 'rechecked_at', 'question_code', 'notify_email']) assert.ok(db.calls[0].path.includes(column), column)
  assert.equal(await checklistRow({ gw, svc: 't', code: 'PCB-0000-00' }), undefined)
  db.calls.length = 0
  const worked = await evaluateRow({ row: { ...row, question_code: 'HD-4F9K-2M7Q', rechecked_at: '2026-12-02T00:00:00.000Z' }, loaded: { service: jsonld, ruleSet: db.rules }, catalog })
  assert.equal(db.calls.length, 0)
  assert.equal(worked.precheck.result.outcome, 'chua-du-can-cu')
  assert.deepEqual([worked.precheck.questionCode, worked.precheck.recheckedAt], ['HD-4F9K-2M7Q', '2026-12-02T00:00:00.000Z'])
  assert.deepEqual(worked.checklist.items, made.checklist.items)
})

test('check, save and reopen give the same paths', async () => {
  const ruleSet = read('rules/1.004873.json')
  const from = '3f2c1b8e-0000-4000-8000-000000000001'
  ruleSet.facts[0].options.find((o) => o.value === 'ly-hon').from = from
  const questions = [{ id: from, code: 'HD-0001-AAAA', merged_into: null, knowledge_id: 'KT-0007' }]
  const items = [{ id: 'KT-0007', title: 'Ly hôn rồi cần gì?', approved_at: '2027-03-01T01:00:00Z', replaced_by: null }]
  const { gw } = fakeGw({ rules: ruleSet, questions, items })
  // A day far from the real one: every way to the sheet must count "today" from the clock it is given.
  const now = () => new Date('2027-03-01T05:00:00Z')
  const checked = await checkPrecheck({ gw, ...base, facts: divorced, now })
  assert.deepEqual(checked.precheck.paths.map((p) => p.key), ['thong-tin-ly-hon'])
  assert.deepEqual(checked.precheck.paths[0].steps.at(-1), { kind: 'knowledge', id: 'KT-0007', title: 'Ly hôn rồi cần gì?', approvedOn: '2027-03-01', today: true })
  const made = await createChecklist({ gw, ...base, facts: divorced, now })
  const opened = await loadChecklist({ gw, ...base, code: made.code, now })
  const updated = await updateChecklist({ gw, ...base, code: made.code, now })
  for (const sheet of [made, opened, updated]) assert.deepEqual(sheet.precheck.paths, checked.precheck.paths)
})
