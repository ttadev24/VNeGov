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
import { SOURCES, SUMMARY_HREF, claimSourceOf, documentsFor, movedAnchor, sourceById, sourceHref, tabOf, tabsOf, verifyFor } from './sources.js'

const evidence = JSON.parse(readFileSync(new URL('../../data/evidence/evidence.json', import.meta.url), 'utf8'))

test('the four sources of the catalogue, each with an id the detail view opens', () => {
  assert.deepEqual(SOURCES.map((s) => s.id), ['dia-gioi', 'van-ban', 'thu-tuc', 'quy-trinh'])
  for (const s of SOURCES) {
    assert.equal(sourceById(s.id), s)
    for (const key of ['title', 'text', 'scope', 'kind', 'format', 'licence', 'about', 'note']) assert.ok(s[key], `${s.id}: ${key}`)
    assert.ok(s.chip.label && s.chip.tone, `${s.id}: chip`)
    assert.ok(s.site.href.startsWith('/'), `${s.id}: site link`)
  }
})

test('an unknown or missing id opens no source', () => {
  assert.equal(sourceById('khong-co'), null)
  assert.equal(sourceById(null), null)
})

test('every document of the evidence belongs to exactly one source', () => {
  const docs = evidence.documents
  assert.ok(docs.length > 0)
  for (const d of docs) {
    const owners = SOURCES.filter((s) => documentsFor(s.id, [d]).length === 1).map((s) => s.id)
    assert.equal(owners.length, 1, `${d.id} belongs to ${owners.join(', ') || 'no source'}`)
  }
})

test('the ward data has no documents of the evidence; the legal documents keep their order', () => {
  assert.deepEqual(documentsFor('dia-gioi', evidence.documents), [])
  const laws = documentsFor('van-ban', evidence.documents)
  assert.ok(laws.length > 0)
  assert.deepEqual(laws.map((d) => d.id), evidence.documents.filter((d) => laws.includes(d)).map((d) => d.id))
  assert.deepEqual(documentsFor('khong-co', evidence.documents), [])
})

test('a source page opens on Tổng quan, and only on the tabs its source has', () => {
  assert.deepEqual(tabsOf('dia-gioi'), ['tong-quan'])
  assert.deepEqual(tabsOf('van-ban'), ['tong-quan', 'bang-chung', 'doi-chieu', 'can-xac-minh'])
  assert.deepEqual(tabsOf('thu-tuc'), ['tong-quan', 'bang-chung', 'can-xac-minh'])
  assert.deepEqual(tabsOf('quy-trinh'), ['tong-quan', 'quy-trinh', 'can-xac-minh'])
  assert.equal(tabOf('van-ban', 'doi-chieu'), 'doi-chieu')
  for (const [id, tab] of [['thu-tuc', 'doi-chieu'], ['dia-gioi', 'bang-chung'], ['van-ban', null], ['van-ban', 'khong-co']]) assert.equal(tabOf(id, tab), 'tong-quan')
  assert.equal(sourceHref('van-ban'), '/nguon?id=van-ban')
  assert.equal(sourceHref('van-ban', 'tong-quan'), '/nguon?id=van-ban')
  assert.equal(sourceHref('quy-trinh', 'quy-trinh'), '/nguon?id=quy-trinh&tab=quy-trinh')
})

test('every figure at the top of /nguon leads to a tab its source has', () => {
  assert.deepEqual(Object.keys(SUMMARY_HREF), ['bang-chung', 'doi-chieu', 'quy-trinh', 'can-xac-minh'])
  for (const [part, href] of Object.entries(SUMMARY_HREF)) {
    const q = new URLSearchParams(href.split('?')[1])
    assert.equal(tabOf(q.get('id'), q.get('tab')), part, href)
  }
})

test('the claims split between procedures and legal documents, each claim in one source', () => {
  assert.equal(claimSourceOf('2.000635'), 'thu-tuc')
  for (const subject of ['luat-ho-tich-2026', 'tt-281-2016-btc']) assert.equal(claimSourceOf(subject), 'van-ban')
  const subjects = [...new Set(evidence.claims.map((c) => c.subject))]
  const count = (id) => evidence.claims.filter((c) => claimSourceOf(c.subject) === id).length
  assert.equal(count('thu-tuc') + count('van-ban'), evidence.claims.length, subjects.join(', '))
  assert.ok(count('thu-tuc') > 0 && count('van-ban') > 0)
})

test('a source tab holds every open point, those citing its documents first', () => {
  const items = [{ id: 'a', docs: ['luat-ho-tich-2014'] }, { id: 'b', docs: ['hcm-qd-3424'] }, { id: 'c', docs: ['cong-dvc-cu-2000635', 'tt-85-2019-btc'] }]
  const ids = (list) => list.map((v) => v.id)
  assert.deepEqual(ids(verifyFor('van-ban', items).mine), ['a', 'c'])
  assert.deepEqual(ids(verifyFor('van-ban', items).rest), ['b'])
  assert.deepEqual(ids(verifyFor('quy-trinh', items).mine), ['b'])
  assert.deepEqual(ids(verifyFor('dia-gioi', items).mine), [])
  for (const s of SOURCES) {
    const { mine, rest } = verifyFor(s.id, evidence.verify.map((v) => ({ ...v, docs: v.sources })))
    assert.equal(mine.length + rest.length, evidence.verify.length, s.id)
  }
})

test('an old anchor of /nguon is sent on to the tab that now holds it', () => {
  assert.equal(movedAnchor('#bang-chung'), '/nguon?id=van-ban&tab=bang-chung')
  assert.equal(movedAnchor('#bang-chung-2-000635'), '/nguon?id=thu-tuc&tab=bang-chung#bang-chung-2-000635')
  assert.equal(movedAnchor('bang-chung-luat-ho-tich-2026'), '/nguon?id=van-ban&tab=bang-chung#bang-chung-luat-ho-tich-2026')
  assert.equal(movedAnchor('#doi-chieu'), '/nguon?id=van-ban&tab=doi-chieu')
  assert.equal(movedAnchor('#quy-trinh-hcm'), '/nguon?id=quy-trinh&tab=quy-trinh#quy-trinh-hcm')
  assert.equal(movedAnchor('#can-xac-minh'), '/nguon?id=van-ban&tab=can-xac-minh')
  for (const other of ['', '#', '#main', '#bang-chungx', null]) assert.equal(movedAnchor(other), null)
})
