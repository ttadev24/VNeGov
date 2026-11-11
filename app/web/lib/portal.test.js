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
import { JOURNEY_KEY, appFigures, lawNote, readTime, workshopList, catalogPackages, journeyPlayed, journeyStations, markJourneyPlayed, newestPackages, statusView } from './portal.js'

// One dataset as app/server/ld.js writes it into /packages/catalog.jsonld.
const dataset = (code, effectiveFrom, extra = {}) => ({
  '@type': 'dcat:Dataset', 'dcterms:identifier': code, 'dcterms:title': `Thủ tục ${code}`, 'dcat:version': '1.0.0',
  'x:publisherId': 'hcm', 'x:effectiveFrom': effectiveFrom, 'x:sha256': 'ab12cd34ef56ab12cd34ef56', 'x:legislation': ['nd-23-2015/dieu-5'], ...extra,
})
const pkgs = catalogPackages({ 'dcterms:publisher': 'Sở Tư pháp TP.HCM', 'dcat:dataset': [dataset('2.000815', '2026-07-01'), dataset('1.000894', '2026-09-01'), dataset('1.001193', '2027-01-01')] })

test('the catalogue becomes packages, and anything unreadable becomes none', () => {
  assert.deepEqual(pkgs[0], { code: '2.000815', name: 'Thủ tục 2.000815', version: '1.0.0', effectiveFrom: '2026-07-01', sha256: 'ab12cd34ef56ab12cd34ef56', publisherId: 'hcm', publisherName: 'Sở Tư pháp TP.HCM', legislation: ['nd-23-2015/dieu-5'] })
  assert.deepEqual(catalogPackages({ 'dcat:dataset': [] }), [])
  assert.deepEqual(catalogPackages(null), [])
  assert.equal(catalogPackages({ 'dcterms:publisher': 'Sở A', 'dcat:dataset': [dataset('x', '2026-01-01', { 'x:publisherName': 'Ngoài B' })] })[0].publisherName, 'Ngoài B')
  assert.deepEqual(catalogPackages({ 'dcat:dataset': [{ 'dcterms:identifier': 'x' }, null] }), [])
})

test('the newest package is the latest in force on the day viewed, never a future one', () => {
  assert.deepEqual(newestPackages(pkgs, '2026-11-10').map((p) => p.code), ['1.000894'])
  assert.deepEqual(newestPackages(pkgs, '2026-11-10', 3).map((p) => p.code), ['1.000894', '2.000815'])
  assert.deepEqual(newestPackages(pkgs, '2027-01-01').map((p) => p.code), ['1.001193'])
  assert.deepEqual(newestPackages(pkgs, '2026-01-01'), [])
})

test('with no package the journey tells the story without details or seal', () => {
  const s = journeyStations(null, { publisher: null, services: null, wardCount: null })
  assert.deepEqual(s.map((x) => x.id), ['nguon', 'xuong', 'ky-so', 'kho', 'xa-phuong'])
  assert.deepEqual(s.map((x) => x.name), ['Nguồn quốc gia', 'Xưởng của Sở', 'Ký số', 'Kho thủ tục', 'Xã, phường cài được'])
  assert.ok(s.every((x) => x.lines.length === 0 && !x.seal))
})

test('a real package fills every station from public data only', () => {
  const pkg = pkgs[1]
  const services = [{ code: '1.000894', processingTime: 'P3D' }]
  const s = Object.fromEntries(journeyStations(pkg, { publisher: 'Sở Tư pháp TP.HCM', services, wardCount: 168 }).map((x) => [x.id, x]))
  assert.deepEqual(s.nguon.lines, ['Thủ tục 1.000894', 'Căn cứ Điều 5 (nd-23-2015)'])
  assert.deepEqual(s.xuong.lines, ['Sở Tư pháp TP.HCM', '3 ngày làm việc'])
  assert.deepEqual(s['ky-so'].lines, ['Ký bởi Sở Tư pháp TP.HCM', 'sha256 ab12cd34ef56…'])
  assert.equal(s['ky-so'].seal, true)
  assert.deepEqual(s.kho.lines, ['Hiệu lực từ 01/09/2026'])
  assert.deepEqual(s['xa-phuong'].lines, ['168 xã, phường'])
})

test('a line whose data is missing is left out, never empty', () => {
  const s = Object.fromEntries(journeyStations({ ...pkgs[1], legislation: [] }, { publisher: null, services: [], wardCount: 0 }).map((x) => [x.id, x]))
  assert.deepEqual(s.nguon.lines, ['Thủ tục 1.000894'])
  assert.deepEqual(s.xuong.lines, [])
  assert.deepEqual(s['ky-so'].lines, ['sha256 ab12cd34ef56…'])
  assert.deepEqual(s['xa-phuong'].lines, [])
})

test('a figure that cannot be read is absent, a real zero stays', () => {
  assert.deepEqual(appFigures({ services: null, packages: null, evidence: null }), {})
  assert.deepEqual(appFigures({ services: [], packages: [], evidence: { evidence: { documents: [{}, {}] } } }), { procedures: 0, packages: 0, sources: 2 })
  assert.deepEqual(appFigures({ services: [{}], packages: null, evidence: { evidence: {} } }), { procedures: 1 })
})

test('federation that cannot be read differs from federation not enabled', () => {
  assert.equal(statusView(null), null)
  assert.equal(statusView({ services: 'x' }), null)
  assert.equal(statusView({ services: [], sources: null }).sources.kind, 'unread')
  assert.equal(statusView({ services: [], sources: [] }).sources.kind, 'none')
  const rows = [{ name: 'Đồng Nai', publisherId: 'dong-nai', state: 'up', lastReadAt: null, signed: true }]
  assert.deepEqual(statusView({ services: [{ id: 'database', name: 'Cơ sở dữ liệu', state: 'up' }], sources: rows }),
    { services: [{ id: 'database', name: 'Cơ sở dữ liệu', state: 'up' }], sources: { kind: 'rows', rows } })
})

test('the journey plays once per session, and blocked storage never throws', () => {
  const data = {}
  const store = { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v } }
  assert.equal(journeyPlayed(store), false)
  markJourneyPlayed(store)
  assert.equal(journeyPlayed(store), true)
  assert.equal(data[JOURNEY_KEY], '1')
  const broken = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.equal(journeyPlayed(broken), false)
  assert.doesNotThrow(() => markJourneyPlayed(broken))
})

test('the law note names the nearest law update that takes effect after the day viewed, and nothing else', () => {
  const rows = [
    { to_law: 'luat-ho-tich-2026', effective_from: '2027-01-01' },
    { to_law: 'nd-120-2026', effective_from: '2026-12-01' },
    { to_law: 'luat-cu', effective_from: '2026-01-01' },
  ]
  assert.equal(lawNote(rows, '2026-11-10'), '2 bản cập nhật luật có hiệu lực sau ngày đang xem, sớm nhất từ 01/12/2026.')
  assert.equal(lawNote(rows, '2026-12-15'), '1 bản cập nhật luật có hiệu lực sau ngày đang xem, sớm nhất từ 01/01/2027.')
  assert.equal(lawNote(rows, '2027-02-01'), null)
  assert.equal(lawNote(null, '2026-11-10'), null)
  assert.equal(lawNote([{ to_law: 'x' }], '2026-11-10'), null)
})

test('a catalogue read time is shown in Vietnam time, and a missing one says so', () => {
  assert.equal(readTime('2026-11-10T13:05:00.000Z'), '20:05 10/11')
  assert.equal(readTime('2026-11-10T17:30:00.000Z'), '00:30 11/11')
  assert.equal(readTime(null), 'chưa đọc lần nào')
  assert.equal(readTime('khong-phai-ngay'), 'chưa đọc lần nào')
})

test('the workshop tile never calls a catalogue empty when its packages only start later', () => {
  assert.equal(workshopList(null, '2026-11-10'), null)
  assert.deepEqual(workshopList([], '2026-11-10'), { rows: [], empty: 'Chưa có gói nào trong danh mục. Mở Xưởng để xuất bản gói đầu tiên.' })
  assert.deepEqual(workshopList(pkgs, '2026-01-01'), { rows: [], empty: 'Chưa có gói nào có hiệu lực vào ngày đang xem.' })
  assert.deepEqual(workshopList(pkgs, '2026-11-10').rows.map((p) => p.code), ['1.000894', '2.000815'])
  assert.equal(workshopList(pkgs, '2026-11-10').empty, null)
})
