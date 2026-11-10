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
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readData } from './seed.js'
import { todayVN, inForce } from './lawTime.js'

const DATA = fileURLToPath(new URL('../data/', import.meta.url))
const data = readData()
const law = data.laws.find((l) => l.slug === 'luat-ho-tich-2026')
const article = (n) => law.articles.find((a) => a.number === n)

test('Luật Hộ tịch 03/2026/QH16 is loaded in full and waits for 01/3/2027', () => {
  assert.ok(law, 'luat-ho-tich-2026 is missing from app/data/laws')
  assert.equal(law.number, '03/2026/QH16')
  assert.equal(law.effectiveFrom, '2027-03-01')
  assert.match(law.sourceUrl, /^https:\/\//)
  assert.equal(law.articles.length, 30)
  law.articles.forEach((a, i) => {
    assert.equal(a.number, i + 1)
    assert.ok(a.title.trim(), `Điều ${a.number} has no title`)
    assert.ok(a.text.trim(), `Điều ${a.number} has no text`)
  })
})

test('the articles keep the official wording the procedures will rely on', () => {
  assert.match(article(3).text, /trong 24 giờ kể từ thời điểm nhận đủ hồ sơ hợp lệ/)
  assert.match(article(8).text, /không phụ thuộc vào nơi cư trú của cá nhân/)
  assert.match(article(29).text, /Luật Hộ tịch số 60\/2014\/QH13/)
})

test('no procedure cites an article of a law that is not in force yet', () => {
  const effective = new Map(data.laws.map((l) => [l.slug, l.effectiveFrom]))
  const today = todayVN()
  const fromDir = (dir) => {
    const path = join(DATA, dir)
    // The national copy exists only where the national source is loaded.
    if (!existsSync(path)) return []
    return readdirSync(path).filter((f) => f.endsWith('.jsonld')).map((f) => JSON.parse(readFileSync(join(path, f), 'utf8')))
  }
  const services = [...data.services, ...fromDir('snapshots/services'), ...fromDir('national/services')]
  assert.ok(services.length > 0)
  for (const s of services) {
    for (const id of s.legislation ?? []) {
      const slug = id.split('/')[0]
      assert.ok(inForce(effective.get(slug), today), `${s.identifier} cites ${id}, in force from ${effective.get(slug)}`)
    }
  }
})

test('the fee rules for certified copies of civil registry extracts are loaded', () => {
  const tt281 = data.laws.find((l) => l.slug === 'tt-281-2016-btc')
  const tt85 = data.laws.find((l) => l.slug === 'tt-85-2019-btc')
  assert.ok(tt281, 'tt-281-2016-btc is missing from app/data/laws')
  assert.ok(tt85, 'tt-85-2019-btc is missing from app/data/laws')
  const today = todayVN()
  for (const l of [tt281, tt85]) {
    assert.equal(l.issuer, 'Bộ Tài chính')
    assert.match(l.sourceUrl, /^https:\/\/congbao\.chinhphu\.vn\//)
    assert.ok(inForce(l.effectiveFrom, today), `${l.slug} is not in force yet`)
  }
  // The table cell is wrapped after the slash in the Công báo PDF, so the space is the source's own.
  assert.match(tt281.articles.find((a) => a.number === 4).text, /8\.000 đồng\/bản sao trích lục\/ sự kiện hộ tịch đã đăng ký/)
  assert.match(tt85.articles.find((a) => a.number === 5).text, /không bao gồm việc cấp bản sao trích lục hộ tịch/)
})
