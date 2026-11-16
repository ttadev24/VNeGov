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
import { createChecklist, loadChecklist, purgeChecklists } from './checklists.js'

const read = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'))
const jsonld = read('services/1.004873.jsonld')
const divorced = { 'tinh-trang-truoc': 'ly-hon', 'cap-lai': 'khong', 'uy-quyen': 'tu-nop' }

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
      db.checklists.push({ ...body, created_at: new Date().toISOString() })
      return [body]
    }
    if (path.startsWith('/data/checklists') && method === 'DELETE') {
      const cutoff = decodeURIComponent(path.split('created_at=lt.')[1])
      db.checklists = db.checklists.filter((r) => r.created_at >= cutoff)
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
  const day = 86_400_000
  const now = new Date('2026-12-01T00:00:00Z')
  db.checklists.push(
    { code: 'PCB-OLD0-00', service_code: 'x', created_at: new Date(now - 31 * day).toISOString() },
    { code: 'PCB-NEW0-00', service_code: 'x', created_at: new Date(now - 29 * day).toISOString() },
  )
  await purgeChecklists({ gw, svc: 't', ttlDays: 30, now: () => now })
  assert.deepEqual(db.checklists.map((r) => r.code), ['PCB-NEW0-00'])
})
