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
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseTime, readProvinces, readQtnb } from './qtnb.js'

const SOURCE = new URL('../data/qtnb/hcm-3424.json', import.meta.url).pathname
const PROVINCES = new URL('../data/qtnb/2.000635-cac-tinh.json', import.meta.url).pathname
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

// Writes a changed copy of the provinces file to a scratch directory, so a test can break one thing at a time.
const readProvincesEdited = (edit) => {
  const dir = mkdtempSync(join(tmpdir(), 'qtnb-prov-'))
  try {
    const data = JSON.parse(readFileSync(PROVINCES, 'utf8'))
    edit(data)
    const path = join(dir, 'x.json')
    writeFileSync(path, JSON.stringify(data))
    return readProvinces(path)
  } finally {
    rmSync(dir, { recursive: true })
  }
}
const province = (data, id) => data.provinces.find((p) => p.id === id)
const withSteps = (data) => data.provinces.filter((p) => p.status === 'co-van-ban')
const hoursOf = (p) => p.steps.map((s) => s.hours)

test('readProvinces lists seven provinces for 2.000635, Đồng Nai last', () => {
  const data = readProvinces()
  assert.equal(data.code, '2.000635')
  assert.deepEqual(
    data.provinces.map((p) => p.id),
    ['tp-hcm', 'ha-noi', 'cao-bang', 'lang-son', 'an-giang', 'hue', 'dong-nai'],
  )
  assert.equal(withSteps(data).length, 6)
})

test('TP.HCM is the ward branch of C.1 in readQtnb, step for step', () => {
  const ward = readQtnb()
    .processes.find((p) => p.code === '2.000635')
    .branches.find((b) => b.name === 'Cấp xã')
  const hcm = province(readProvinces(), 'tp-hcm')
  assert.deepEqual(hcm.steps, ward.steps)
  assert.equal(hcm.totalHours, ward.totalHours)
  assert.equal(hcm.totalHours, 8)
  assert.equal(hcm.computed, ward.computed)
  assert.equal(hcm.afterRestructure, true)
  assert.equal(hcm.document.number, '3424/QĐ-UBND')
  assert.equal(hcm.document.sha256, readQtnb().source.sha256)
  assert.equal(hcm.document.retrievedAt, readQtnb().source.retrievedAt)
})

test('only Huế and Lạng Sơn predate 01/7/2025; the rows say so', () => {
  const data = readProvinces()
  assert.equal(province(data, 'hue').afterRestructure, false)
  assert.equal(province(data, 'hue').document.number, '1367/QĐ-UBND')
  assert.equal(province(data, 'lang-son').afterRestructure, false)
  assert.equal(province(data, 'lang-son').document.date, '2025-06-29')
  for (const id of ['tp-hcm', 'ha-noi', 'cao-bang', 'an-giang']) assert.equal(province(data, id).afterRestructure, true, id)
})

test('Đồng Nai is a row without a document, saying why', () => {
  const dn = province(readProvinces(), 'dong-nai')
  assert.equal(dn.status, 'khong-tim-thay')
  assert.ok(dn.note.trim())
  assert.equal(dn.document, null)
  assert.equal(dn.afterRestructure, null)
  assert.equal('steps' in dn, false)
  assert.equal(dn.totalHours, null)
  assert.equal(dn.computed, false)
  for (const n of ['2151/QĐ-UBND', '390/QĐ-UBND', '1232', '1292']) assert.ok(dn.note.includes(n), n)
})

test('every province with a document names it, with a valid sha256 or a null explained in the note', () => {
  for (const p of withSteps(readProvinces())) {
    const d = p.document
    for (const key of ['number', 'issuer', 'url']) assert.ok(d[key].trim(), `${p.id}: ${key}`)
    assert.match(d.url, /^https:\/\//, p.id)
    assert.match(d.date, /^\d{4}-\d{2}-\d{2}$/, p.id)
    assert.match(d.retrievedAt, /^\d{4}-\d{2}-\d{2}$/, p.id)
    if (d.sha256 === null) assert.ok(p.note.trim(), `${p.id}: a null sha256 needs a note`)
    else assert.match(d.sha256, /^[0-9a-f]{64}$/, p.id)
    assert.equal(p.afterRestructure, d.date >= '2025-07-01', p.id)
  }
})

test('the step tables hold the number of steps and hours the documents print', () => {
  const data = readProvinces()
  assert.deepEqual(hoursOf(province(data, 'tp-hcm')), [1, 0.5, 4, 0.5, 1, 1, null])
  assert.deepEqual(hoursOf(province(data, 'cao-bang')), [2, 4, 1, 1, null])
  assert.deepEqual(hoursOf(province(data, 'lang-son')), [1, 1, 2, 1, 1, 1, 1, null])
  assert.deepEqual(hoursOf(province(data, 'an-giang')), [1, 5, 1, 1, null])
  assert.deepEqual(hoursOf(province(data, 'hue')), [1, 4, 2, 0.5, 0.5, null])
  assert.deepEqual(hoursOf(province(data, 'ha-noi')), [null, null, null, null, null])
  assert.deepEqual(
    province(data, 'ha-noi').steps.map((s) => s.no),
    ['B1', 'B2', 'B3', 'B4', 'B5'],
  )
})

test('a total in hours is the sum of the steps; a province whose time cells are bounds has no total', () => {
  for (const p of withSteps(readProvinces())) {
    if (p.totalHours === null) {
      assert.equal(p.computed, false, p.id)
      assert.ok(p.steps.every((s) => s.hours === null), `${p.id}: a bound is not a number`)
      continue
    }
    const sum = p.steps.reduce((n, s) => n + (s.hours ?? 0), 0)
    assert.ok(near(sum, p.totalHours), `${p.id}: ${sum} is not ${p.totalHours}`)
  }
  assert.equal(province(readProvinces(), 'ha-noi').totalHours, null)
})

test('a total is marked computed only when the document does not print it, and the note quotes what it prints', () => {
  const data = readProvinces()
  assert.equal(province(data, 'tp-hcm').computed, true)
  const quoted = {
    hue: '«08 giờ làm việc»',
    'cao-bang': '«(08 giờ làm việc) 01 ngày làm việc»',
    'lang-son': '«Tổng thời gian thực hiện TTHC: 08 giờ làm việc»',
    'an-giang': '«Thời gian thực hiện: 01 ngày làm việc - 08 giờ. (cấp xã)»',
  }
  for (const [id, text] of Object.entries(quoted)) {
    const p = province(data, id)
    assert.equal(p.totalHours, 8, id)
    assert.equal(p.computed, false, id)
    assert.ok(p.note.includes(text), `${id}: note does not quote ${text}`)
  }
})

test('Hà Nội: no total, the note gives the document wording and the sum of the bounds as ours', () => {
  const p = province(readProvinces(), 'ha-noi')
  for (const no of ['B1', 'B2', 'B3', 'B4', 'B5']) assert.ok(p.note.includes(no), no)
  assert.match(p.note, /Tổng thời gian giải quyết từ B1 đến B5 hoàn thành trước 16 giờ 30 phút trong ngày tiếp nhận hồ sơ/)
  assert.match(p.note, /tối đa 8 giờ do ta cộng/)
  assert.equal(p.steps[1].time, 'Không quá 02 giờ làm việc')
  assert.match(p.steps[1].content, /^Công chức Bộ phận Một kiểm tra/)
})

test('a step without a time is named in the note of its province', () => {
  for (const p of withSteps(readProvinces())) {
    for (const s of p.steps.filter((x) => x.hours === null && x.days === null)) {
      assert.ok(p.note.includes(s.no), `${p.id}: note does not name ${s.no}`)
    }
  }
})

test('An Giang is a secondary source: a notice of a commune, with its own number and date', () => {
  const ag = province(readProvinces(), 'an-giang')
  assert.equal(ag.status, 'co-van-ban')
  assert.ok(ag.note.startsWith('Bản thứ cấp'))
  assert.equal(ag.document.number, '21/TB-TTHCC')
  assert.equal(ag.document.date, '2026-08-17')
  assert.equal(ag.steps[4].time, '')
})

test('readProvinces rejects a document without a valid sha256, retrievedAt or date', () => {
  assert.throws(() => readProvincesEdited((d) => (province(d, 'hue').document.sha256 = 'abc')), /hue.*sha256/)
  assert.throws(() => readProvincesEdited((d) => delete province(d, 'hue').document.retrievedAt), /hue.*retrievedAt/)
  assert.throws(() => readProvincesEdited((d) => (province(d, 'hue').document.date = '2025-02-30')), /hue.*date/)
})

test('readProvinces rejects a total that is not the sum, or a province that says it is computed without one', () => {
  assert.throws(() => readProvincesEdited((d) => (province(d, 'cao-bang').totalHours = 7)), /cao-bang.*sum/)
  assert.throws(() => readProvincesEdited((d) => (province(d, 'ha-noi').computed = true)), /ha-noi.*computed/)
})

test('readProvinces rejects a step that disagrees with its time cell, or an untimed step the note does not name', () => {
  assert.throws(() => readProvincesEdited((d) => (province(d, 'lang-son').steps[2].hours = 3)), /lang-son.*hours/)
  assert.throws(() => readProvincesEdited((d) => (province(d, 'lang-son').note = 'Một nhóm 05 TTHC.')), /lang-son.*note/)
})

test('a step is named in the note by its whole label, not by a range or a longer label', () => {
  const note = (id, text) => (d) => (province(d, id).note = text)
  assert.throws(() => readProvincesEdited(note('lang-son', 'Tổng từ B1 đến B8.')), /lang-son.*note/)
  assert.throws(() => readProvincesEdited(note('lang-son', 'B1 đến B8 cộng lại 8 giờ.')), /lang-son.*note/)
  assert.throws(() => readProvincesEdited(note('lang-son', 'B80 không tính.')), /lang-son.*note/)
  assert.doesNotThrow(() => readProvincesEdited(note('lang-son', 'B1 đến B7 cộng lại 8 giờ. B8: không tính.')))
})

test('readProvinces rejects a missing-document row that holds steps or a document, and an unknown status', () => {
  assert.throws(() => readProvincesEdited((d) => (province(d, 'dong-nai').steps = [])), /dong-nai.*steps/)
  assert.throws(() => readProvincesEdited((d) => (province(d, 'dong-nai').note = ' ')), /dong-nai.*note/)
  assert.throws(() => readProvincesEdited((d) => (province(d, 'dong-nai').status = 'co-the')), /dong-nai.*status/)
  assert.throws(() => readProvincesEdited((d) => (province(d, 'hue').steps = [])), /hue.*steps/)
})

test('readProvinces rejects a duplicate id, a wrong code, a missing file and an empty list', () => {
  assert.throws(() => readProvincesEdited((d) => (province(d, 'hue').id = 'tp-hcm')), /duplicate/)
  assert.throws(() => readProvincesEdited((d) => (d.code = 'hộ tịch')), /code/)
  assert.throws(() => readProvincesEdited((d) => (d.provinces = [])), /provinces/)
  assert.throws(() => readProvinces('/nonexistent/provinces.json'), /cannot be read/)
})
