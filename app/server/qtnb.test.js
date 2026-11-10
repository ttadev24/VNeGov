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
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseTime, readQtnb } from './qtnb.js'

const SOURCE = new URL('../data/qtnb/hcm-3424.json', import.meta.url).pathname
const DEMO = ['2.000635', '1.001193', '1.000894', '1.004873', '2.000815']
const near = (a, b) => Math.abs(a - b) < 1e-9

// Writes a changed copy of the real file to a scratch directory, so a test can break one thing at a time.
const readEdited = (edit) => {
  const dir = mkdtempSync(join(tmpdir(), 'qtnb-'))
  try {
    const data = JSON.parse(readFileSync(SOURCE, 'utf8'))
    edit(data)
    const path = join(dir, 'x.json')
    writeFileSync(path, JSON.stringify(data))
    return readQtnb(path)
  } finally {
    rmSync(dir, { recursive: true })
  }
}
const byCode = (data, code) => data.processes.find((p) => p.code === code)
const allBranches = (data) => data.processes.flatMap((p) => p.branches.map((b) => ({ p, b })))

test('parseTime reads hours and days, with a decimal comma or point', () => {
  assert.deepEqual(parseTime('0,5 giờ làm việc'), { hours: 0.5, days: null })
  assert.deepEqual(parseTime('0.5 giờ làm việc'), { hours: 0.5, days: null })
  assert.deepEqual(parseTime('04 giờ làm việc'), { hours: 4, days: null })
  assert.deepEqual(parseTime('01 giờ'), { hours: 1, days: null })
  assert.deepEqual(parseTime('0,25 ngày làm việc'), { hours: null, days: 0.25 })
  assert.deepEqual(parseTime('1,5 giờ làm việc'), { hours: 1.5, days: null })
})

test('parseTime leaves both null for an appointment, an empty cell, or no number', () => {
  assert.deepEqual(parseTime('Theo Giấy hẹn'), { hours: null, days: null })
  assert.deepEqual(parseTime('Theo giấy hẹn'), { hours: null, days: null })
  assert.deepEqual(parseTime(''), { hours: null, days: null })
  assert.deepEqual(parseTime('Ngay trong ngày'), { hours: null, days: null })
})

test('parseTime takes the first value and ignores a later verification deadline', () => {
  assert.deepEqual(parseTime('01 ngày làm việc (trường hợp phải xác minh thì thời hạn giải quyết không quá 21 ngày)'), {
    hours: null,
    days: 1,
  })
})

test('parseTime reads only one plain number and one unit; ranges, alternatives and compound times are not guessed', () => {
  const none = { hours: null, days: null }
  assert.deepEqual(parseTime('02 giờ làm việc'), { hours: 2, days: null })
  assert.deepEqual(parseTime('1-2 giờ'), none)
  assert.deepEqual(parseTime('1–2 giờ'), none)
  assert.deepEqual(parseTime('từ 01 đến 02 giờ'), none)
  assert.deepEqual(parseTime('01 giờ hoặc 02 ngày'), none)
  assert.deepEqual(parseTime('1 giờ 30 phút'), none)
  assert.deepEqual(parseTime('không quá 2 giờ'), none)
  assert.deepEqual(parseTime('tối đa 2 giờ'), none)
  assert.deepEqual(parseTime('khoảng 2 giờ'), none)
  assert.deepEqual(parseTime('1/8 ngày làm việc (tương đương 01 giờ làm việc)'), none)
  assert.deepEqual(parseTime('- Giám hộ cử: 0.25 ngày làm việc\n- Giám hộ đương nhiên: 0.125 ngày làm việc'), none)
})

test('parseTime still reads a plain number followed by a clause in brackets, or after «Giờ hành chính»', () => {
  assert.deepEqual(parseTime('Giờ hành chính (02 giờ làm việc)'), { hours: 2, days: null })
  assert.deepEqual(parseTime('25 ngày'), { hours: null, days: 25 })
  assert.deepEqual(parseTime(' 01 giờ  làm việc '), { hours: 1, days: null })
  assert.deepEqual(parseTime('04 giờ làm việc (trường hợp cần xác minh thì không quá 2,5 ngày làm việc)'), {
    hours: 4,
    days: null,
  })
})

test('parseTime composes decomposed Vietnamese before matching', () => {
  assert.deepEqual(parseTime('04 giờ làm việc'.normalize('NFD')), { hours: 4, days: null })
})

test('the real file loads and names the source', () => {
  const data = readQtnb()
  assert.equal(data.source.number, '3424/QĐ-UBND')
  assert.equal(data.source.date, '2025-12-25')
  assert.equal(data.source.file, 'QmPvnDkEFU2ii8u-3424.rar')
  assert.equal(data.source.sha256, 'b145e4a96817c78f6583ce9d0bdeea625d224be078b3eb426219d69349790fdc')
})

test('it holds the 53 ward-level processes and the 2 shared ones', () => {
  const { processes } = readQtnb()
  assert.equal(processes.filter((p) => p.stt.startsWith('B.')).length, 53)
  assert.equal(processes.filter((p) => p.stt.startsWith('C.')).length, 2)
  assert.equal(processes.length, 55)
  assert.equal(new Set(processes.map((p) => p.stt)).size, 55)
  assert.equal(new Set(processes.map((p) => p.file)).size, 55)
})

test('the five demo procedures are present', () => {
  const data = readQtnb()
  for (const code of DEMO) assert.ok(byCode(data, code), `missing ${code}`)
})

test('2.000635: the ward branch has 7 steps and 8 hours, computed; the Sở Tư pháp branch is there too', () => {
  const p = byCode(readQtnb(), '2.000635')
  assert.equal(p.name, 'Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh')
  assert.equal(p.branches.length, 2)
  const ward = p.branches.find((b) => /xã/.test(b.name))
  assert.equal(ward.steps.length, 7)
  assert.equal(ward.totalHours, 8)
  assert.equal(ward.totalDays, null)
  assert.equal(ward.computed, true)
  assert.deepEqual(
    ward.steps.map((s) => s.hours),
    [1, 0.5, 4, 0.5, 1, 1, null],
  )
  assert.equal(ward.steps[3].no, 'Bước 4')
  assert.match(ward.steps[3].role, /cấp xã$/)
  const so = p.branches.find((b) => /Sở Tư pháp/.test(b.name))
  assert.ok(so, 'no Sở Tư pháp branch')
  assert.deepEqual(
    so.steps.map((s) => s.no),
    ['Bước 1', 'Bước 2', 'Bước 3', 'Bước 4', 'Bước 6', 'Bước 7'],
  )
  assert.equal(so.steps[3].hours, 1.5)
  assert.equal(so.totalHours, 8)
  assert.equal(so.computed, true)
})

test('1.001193 and 1.000894 share the 8-hour ward timetable', () => {
  const data = readQtnb()
  for (const code of ['1.001193', '1.000894']) {
    const p = byCode(data, code)
    assert.equal(p.branches.length, 1)
    assert.equal(p.branches[0].name, null)
    assert.equal(p.branches[0].steps.length, 7)
    assert.equal(p.branches[0].totalHours, 8)
  }
})

test('1.004873 is timed in days and adds up to 3', () => {
  const b = byCode(readQtnb(), '1.004873').branches[0]
  assert.equal(b.totalHours, null)
  assert.equal(b.totalDays, 3)
  assert.equal(b.computed, true)
  assert.deepEqual(
    b.steps.map((s) => s.days),
    [0.5, 0.25, 1, 0.25, 0.5, 0.5, null],
  )
  assert.match(b.note, /21 ngày/)
})

test('2.000815 has three branches, each of 8 hours', () => {
  const p = byCode(readQtnb(), '2.000815')
  assert.equal(p.branches.length, 3)
  assert.deepEqual(
    p.branches.map((b) => b.steps.length),
    [7, 6, 5],
  )
  for (const b of p.branches) {
    assert.match(b.name, /^Trường hợp \d/)
    assert.equal(b.totalHours, 8)
  }
  assert.equal(p.branches[1].name, 'Trường hợp 2: Ủy quyền cho công chức giữ chức vụ lãnh đạo, quản lý')
})

test('a branch that adds a step timed «ngày» without «làm việc» says so in its note', () => {
  const b = byCode(readQtnb(), '2.001263').branches[0]
  assert.equal(b.totalDays, 35)
  assert.match(b.note, /Bước 4.*25 ngày.*làm việc/)
})

test('every step carries what parseTime reads from its own time cell', () => {
  for (const { p, b } of allBranches(readQtnb())) {
    for (const s of b.steps) {
      assert.deepEqual({ hours: s.hours, days: s.days }, parseTime(s.time), `${p.stt} ${b.name} ${s.no}`)
    }
  }
})

test('a total is the sum of the steps, and a step without a time is named in the note', () => {
  for (const { p, b } of allBranches(readQtnb())) {
    const where = `${p.stt} ${b.name}`
    const hours = b.steps.filter((s) => s.hours !== null)
    const days = b.steps.filter((s) => s.days !== null)
    if (b.totalHours !== null) assert.ok(near(b.totalHours, hours.reduce((n, s) => n + s.hours, 0)), where)
    if (b.totalDays !== null) assert.ok(near(b.totalDays, days.reduce((n, s) => n + s.days, 0)), where)
    assert.equal(b.computed, b.totalHours !== null || b.totalDays !== null, where)
    for (const s of b.steps.filter((x) => x.hours === null && x.days === null)) {
      assert.ok(b.note.includes(s.no), `${where}: note does not name ${s.no}`)
    }
  }
})

test('a branch that mixes hours and days, or holds a step that cannot be read, has no total', () => {
  for (const { p, b } of allBranches(readQtnb())) {
    const timed = b.steps.filter((s) => s.hours !== null || s.days !== null)
    const pure = timed.every((s) => s.hours !== null) || timed.every((s) => s.days !== null)
    if (!pure) assert.equal(b.computed, false, `${p.stt} ${b.name}`)
  }
})

test('every process has a name, a form, a deadline and a plausible code', () => {
  for (const p of readQtnb().processes) {
    assert.ok(p.name.trim(), p.stt)
    assert.ok(p.form.trim(), p.stt)
    assert.ok(p.deadline.trim(), p.stt)
    assert.equal(typeof p.fee, 'string', p.stt)
    assert.ok(p.code === null || /^\d\.\d{6}$/.test(p.code), `${p.stt}: ${p.code}`)
    assert.ok(p.branches.length >= 1, p.stt)
  }
})

test('readQtnb rejects a source without a valid sha256', () => {
  assert.throws(() => readEdited((d) => delete d.source.sha256), /sha256/)
  assert.throws(() => readEdited((d) => (d.source.sha256 = 'abc')), /sha256/)
  assert.throws(() => readEdited((d) => (d.source.sha256 = 'g'.repeat(64))), /sha256/)
})

test('readQtnb rejects a retrievedAt that is not a date', () => {
  assert.throws(() => readEdited((d) => delete d.source.retrievedAt), /retrievedAt/)
  assert.throws(() => readEdited((d) => (d.source.retrievedAt = 'hôm qua')), /retrievedAt/)
  assert.throws(() => readEdited((d) => (d.source.retrievedAt = '2026-02-30')), /retrievedAt/)
})

test('readQtnb rejects a total that is not the sum of the steps', () => {
  assert.throws(() => readEdited((d) => (byCode(d, '2.000635').branches[0].totalHours = 7)), /2\.000635/)
})

test('readQtnb rejects a step whose hours disagree with its time cell', () => {
  assert.throws(() => readEdited((d) => (byCode(d, '2.000635').branches[0].steps[2].hours = 3)), /hours/)
})

test('readQtnb rejects a missing file and a file that is not an object', () => {
  assert.throws(() => readQtnb('/nonexistent/qtnb.json'), /cannot be read/)
  assert.throws(() => readEdited((d) => (d.processes = [])), /processes/)
})
