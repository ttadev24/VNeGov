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
import { knowledgeLd, itemText, contentHash, flagItems, citedLawSlugs } from './knowledge.js'
import { uri } from './ld.js'

const item = {
  id: 'KT-0001',
  title: 'Làm khai sinh cần giấy tờ gì?',
  answer: 'Cần giấy chứng sinh và giấy tờ tùy thân của người đi đăng ký.',
  citations: [{ kind: 'law', id: 'luat-ho-tich-2014/dieu-16' }, { kind: 'service', id: '1.001193' }],
  service_code: '1.001193',
  drafted_by: 'chuyen.vien',
  approved_by: 'lanh.dao',
  approved_at: '2027-02-01T03:00:00Z',
  replaced_by: null,
}

test('ld is a schema.org Question with citations as /id URLs', () => {
  const ld = knowledgeLd(item)
  assert.equal(ld['@type'], 'Question')
  assert.equal(ld['@id'], uri('hoi-dap', 'KT-0001'))
  assert.equal(ld.name, item.title)
  assert.equal(ld.acceptedAnswer['@type'], 'Answer')
  assert.equal(ld.acceptedAnswer.text, item.answer)
  assert.deepEqual(ld.acceptedAnswer.citation, [uri('law', 'luat-ho-tich-2014', 'dieu-16'), uri('service', '1.001193')])
  assert.equal(ld.dateCreated, '2027-02-01T03:00:00.000Z')
  assert.equal(ld['x:approvedBy'], 'Lãnh đạo Sở Tư pháp')
  assert.equal('isReplacedBy' in ld, false)
  assert.equal(JSON.stringify(ld).includes('chuyen.vien') || JSON.stringify(ld).includes('lanh.dao"'), false, 'no staff account names')
  assert.equal(knowledgeLd({ ...item, replaced_by: 'KT-0002' }).isReplacedBy, uri('hoi-dap', 'KT-0002'))
})

test('item text starts with a header line and holds the answer', () => {
  assert.equal(itemText(item), `Hỏi đáp KT-0001. ${item.title}\n${item.answer}`)
})

test('cited law slugs are listed once, services left out', () => {
  assert.deepEqual(citedLawSlugs({ citations: [...item.citations, { kind: 'law', id: 'luat-ho-tich-2014/dieu-17' }] }), ['luat-ho-tich-2014'])
  assert.deepEqual(citedLawSlugs({ citations: [] }), [])
})

test('flags an item citing luat-ho-tich-2014 within 120 days of 2027-02-28', () => {
  const other = { ...item, id: 'KT-0002', citations: [{ kind: 'law', id: 'luat-khac/dieu-1' }] }
  const open = { ...item, id: 'KT-0003', citations: [{ kind: 'law', id: 'luat-vo-han/dieu-1' }] }
  const laws = new Map([
    ['luat-ho-tich-2014', { effective_to: '2027-04-30' }],
    ['luat-khac', { effective_to: '2027-06-27' }], // 119 days after 2027-02-28: still inside
    ['luat-vo-han', {}],
  ])
  const flags = flagItems({ items: [item, other, open], laws, today: '2027-02-28' })
  assert.deepEqual([...flags.keys()], ['KT-0001', 'KT-0002'])
  assert.deepEqual(flags.get('KT-0001'), { lawSlug: 'luat-ho-tich-2014', effectiveTo: '2027-04-30' })
  const far = flagItems({ items: [item], laws: new Map([['luat-ho-tich-2014', { effective_to: '2027-06-29' }]]), today: '2027-02-28' })
  assert.equal(far.size, 0, '121 days away is outside the default horizon')
  assert.equal(flagItems({ items: [item], laws: new Map([['luat-ho-tich-2014', { effective_to: '2027-06-29' }]]), today: '2027-02-28', horizonDays: 200 }).size, 1)
  const gone = flagItems({ items: [item], laws: new Map([['luat-ho-tich-2014', { effective_to: '2027-01-01' }]]), today: '2027-02-28' })
  assert.equal(gone.get('KT-0001').effectiveTo, '2027-01-01', 'a law that has already ended is flagged')
  assert.equal(flagItems({ items: [item], laws: new Map(), today: '2027-02-28' }).size, 0, 'an unknown law flags nothing')
})

test('content hash ignores key order', () => {
  const a = { b: 1, a: { d: [1, { y: 1, x: 2 }], c: 'é' } }
  const b = { a: { c: 'é', d: [1, { x: 2, y: 1 }] }, b: 1 }
  assert.equal(contentHash(a), contentHash(b))
  assert.match(contentHash(a), /^[0-9a-f]{64}$/)
  assert.notEqual(contentHash(a), contentHash({ ...a, b: 2 }))
  assert.notEqual(contentHash([1, 2]), contentHash([2, 1]), 'array order still counts')
})
