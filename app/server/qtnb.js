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
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const DIR = new URL('../data/qtnb/', import.meta.url).pathname
const FILE = join(DIR, 'hcm-3424.json')
const PROVINCES_FILE = join(DIR, '2.000635-cac-tinh.json')
const RESTRUCTURE = '2025-07-01'
const STATUSES = new Set(['co-van-ban', 'khong-tim-thay'])

// The same grammar as scripts/build-qtnb.py, which writes hours and days into the file. A cell is a number only when it
// is one number and one unit, optionally followed by «làm việc» and a clause in brackets (the verification deadline),
// or the same inside «Giờ hành chính (...)». A range, an alternative, a compound time, a bound («không quá»), a
// fraction or a list is not guessed at.
const PLAIN = /^([0-9]+(?:[.,][0-9]+)?)\s*(giờ|ngày)(?:\s+làm\s+việc)?(?:\s*\([^()\n]*\))?$/iu
const OFFICE_HOURS = /^giờ\s+hành\s+chính\s*\(\s*([^()\n]*?)\s*\)$/iu
const SHA256 = /^[0-9a-f]{64}$/
const CODE = /^\d\.\d{6}$/
const EPSILON = 1e-9

/**
 * Reads the working time of one step from its «Thời gian xử lý» cell: one number followed by giờ or ngày.
 * Anything else (an appointment, an empty cell, a range, an alternative, a compound time, a bound, a fraction, a
 * list) gives nulls, so that no total is built on a guess.
 * @param {string} s
 * @returns {{ hours: number|null, days: number|null }}
 */
export function parseTime(s) {
  const text = s.normalize('NFC').trim()
  const m = PLAIN.exec(OFFICE_HOURS.exec(text)?.[1] ?? text)
  if (!m) return { hours: null, days: null }
  const value = Number(m[1].replace(',', '.'))
  return m[2].toLowerCase() === 'giờ' ? { hours: value, days: null } : { hours: null, days: value }
}

const isDate = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s)
}
const isText = (s) => typeof s === 'string' && s.trim() !== ''
const isNumberOrNull = (n) => n === null || (typeof n === 'number' && Number.isFinite(n) && n >= 0)

function sourceError(source) {
  if (source === null || typeof source !== 'object') return 'source is missing'
  for (const key of ['number', 'issuer', 'url', 'file']) {
    if (!isText(source[key])) return `source.${key} must be a non-empty string`
  }
  if (!isDate(source.date)) return 'source.date must be a date (YYYY-MM-DD)'
  if (typeof source.sha256 !== 'string' || !SHA256.test(source.sha256)) return 'source.sha256 must be 64 lowercase hex digits'
  if (!isDate(source.retrievedAt)) return 'source.retrievedAt must be a date (YYYY-MM-DD)'
  return null
}

function stepError(step) {
  if (step === null || typeof step !== 'object') return 'a step must be an object'
  for (const key of ['no', 'content', 'role', 'time', 'remark']) {
    if (typeof step[key] !== 'string') return `${key} of a step must be a string`
  }
  if (!isNumberOrNull(step.hours) || !isNumberOrNull(step.days)) return `${step.no}: hours and days must be a number or null`
  const read = parseTime(step.time)
  if (step.hours !== read.hours) return `${step.no}: hours ${step.hours} is not what parseTime reads from «${step.time}»`
  if (step.days !== read.days) return `${step.no}: days ${step.days} is not what parseTime reads from «${step.time}»`
  return null
}

// A total is either the sum of the steps timed in one unit, or absent and explained in the note.
function totalError(branch) {
  const { steps, totalHours, totalDays, computed, note } = branch
  if (typeof computed !== 'boolean' || typeof note !== 'string') return 'computed must be a boolean and note a string'
  if (!isNumberOrNull(totalHours) || !isNumberOrNull(totalDays)) return 'totalHours and totalDays must be a number or null'
  for (const s of steps.filter((x) => x.hours === null && x.days === null)) {
    if (!note.includes(s.no)) return `note does not say why ${s.no} is not in the total`
  }
  if (!computed) {
    if (totalHours !== null || totalDays !== null) return 'a branch that is not computed has no total'
    return note.trim() ? null : 'a branch that is not computed needs a note'
  }
  if ((totalHours === null) === (totalDays === null)) return 'a computed branch has a total in hours or in days, not both'
  const [total, key, other] = totalHours === null ? [totalDays, 'days', 'hours'] : [totalHours, 'hours', 'days']
  if (steps.some((s) => s[other] !== null)) return `total in ${key} but a step is timed in ${other}`
  const sum = steps.reduce((n, s) => n + (s[key] ?? 0), 0)
  return Math.abs(sum - total) < EPSILON ? null : `total ${key} ${total} is not the sum of the steps (${sum})`
}

function branchError(branch, several) {
  if (branch === null || typeof branch !== 'object') return 'a branch must be an object'
  if (several ? !isText(branch.name) : branch.name !== null) {
    return several ? 'each of several branches needs a name' : 'the only branch has no name'
  }
  if (!Array.isArray(branch.steps) || !branch.steps.length) return 'steps must be a non-empty array'
  for (const step of branch.steps) {
    const err = stepError(step)
    if (err) return err
  }
  return totalError(branch)
}

function processError(p) {
  if (p === null || typeof p !== 'object') return 'a process must be an object'
  if (!isText(p.stt) || !isText(p.file)) return 'stt and file must be non-empty strings'
  if (p.code !== null && !(typeof p.code === 'string' && CODE.test(p.code))) return `code '${p.code}' must be null or d.dddddd`
  for (const key of ['name', 'form', 'deadline']) if (!isText(p[key])) return `${key} must be a non-empty string`
  if (typeof p.fee !== 'string') return 'fee must be a string'
  if (!Array.isArray(p.branches) || !p.branches.length) return 'branches must be a non-empty array'
  const names = new Set(p.branches.map((b) => b?.name))
  if (names.size !== p.branches.length) return 'branch names must differ'
  for (const branch of p.branches) {
    const err = branchError(branch, p.branches.length > 1)
    if (err) return err
  }
  return null
}

/**
 * Reads and checks the internal processes of Quyết định 3424/QĐ-UBND of TP.HCM, generated by scripts/build-qtnb.py.
 * The data is shown on /nguon and drives nothing, so a file that does not add up is an error, not a warning.
 * @param {string} [path] JSON file; default is app/data/qtnb/hcm-3424.json
 */
export function readQtnb(path = FILE) {
  let data
  try {
    data = JSON.parse(readFileSync(path, 'utf8'))
  } catch (e) {
    throw new Error(`qtnb ${path} cannot be read: ${e.message}`, { cause: e })
  }
  if (data === null || typeof data !== 'object') throw new Error('qtnb: the file must hold an object')
  const source = sourceError(data.source)
  if (source) throw new Error(`qtnb: ${source}`)
  if (!Array.isArray(data.processes) || !data.processes.length) throw new Error('qtnb: processes must be a non-empty array')
  const seen = new Set()
  data.processes.forEach((p, i) => {
    const id = isText(p?.stt) ? `${p.stt}${p.code ? ` (${p.code})` : ''}` : `#${i}`
    if (seen.has(p?.stt)) throw new Error(`qtnb ${id}: duplicate stt`)
    seen.add(p?.stt)
    const err = processError(p)
    if (err) throw new Error(`qtnb ${id}: ${err}`)
  })
  return data
}

function documentError(d) {
  if (d === null || typeof d !== 'object') return 'document is missing'
  for (const key of ['number', 'issuer', 'url']) if (!isText(d[key])) return `document.${key} must be a non-empty string`
  if (!/^https:\/\//.test(d.url)) return 'document.url must be an https address'
  if (!isDate(d.date)) return 'document.date must be a date (YYYY-MM-DD)'
  if (!isDate(d.retrievedAt)) return 'document.retrievedAt must be a date (YYYY-MM-DD)'
  if (d.sha256 !== null && !(typeof d.sha256 === 'string' && SHA256.test(d.sha256))) {
    return 'document.sha256 must be 64 lowercase hex digits, or null with the reason in the note'
  }
  return null
}

// A step counts as named only by its whole label: «B1» is not named by «B10», nor by a range such as «từ B1 đến B5».
const namesStep = (note, no) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?<!từ |đến )${no.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?! đến)(?![\\p{L}\\p{N}])`, 'u').test(note)

// Unlike a branch of hcm-3424.json, a province may keep the total its document prints (computed: false) although some
// time cells are not numbers; the numbers it does hold must still add up to that total.
function provinceTotalError(p) {
  const { steps, totalHours, computed, note } = p
  if (typeof computed !== 'boolean') return 'computed must be a boolean'
  if (!isNumberOrNull(totalHours)) return 'totalHours must be a number or null'
  for (const s of steps.filter((x) => x.hours === null && x.days === null)) {
    if (!namesStep(note, s.no)) return `note does not say why ${s.no} is not in the total`
  }
  if (totalHours === null) return computed ? 'a province without a total cannot be computed' : null
  if (steps.some((s) => s.days !== null)) return 'totalHours but a step is timed in days'
  const sum = steps.reduce((n, s) => n + (s.hours ?? 0), 0)
  return Math.abs(sum - totalHours) < EPSILON ? null : `totalHours ${totalHours} is not the sum of the steps (${sum})`
}

function provinceError(p) {
  if (p === null || typeof p !== 'object') return 'a province must be an object'
  if (!isText(p.id) || !isText(p.name)) return 'id and name must be non-empty strings'
  const id = p.id
  const fail = (m) => `${id}: ${m}`
  if (!STATUSES.has(p.status)) return fail(`status '${p.status}' must be co-van-ban or khong-tim-thay`)
  if (!isText(p.note)) return fail('note must be a non-empty string')
  if (p.status === 'khong-tim-thay') {
    if ('steps' in p) return fail('a province without a document has no steps')
    const bare = p.document === null && p.afterRestructure === null && p.totalHours === null && p.computed === false
    return bare ? null : fail('a province without a document has document, afterRestructure and totalHours null, computed false')
  }
  const doc = documentError(p.document)
  if (doc) return fail(doc)
  if (typeof p.afterRestructure !== 'boolean') return fail('afterRestructure must be a boolean')
  if (p.afterRestructure !== (p.document.date >= RESTRUCTURE)) return fail(`afterRestructure disagrees with date ${p.document.date}`)
  if (!Array.isArray(p.steps) || !p.steps.length) return fail('steps must be a non-empty array')
  for (const step of p.steps) {
    const err = stepError(step)
    if (err) return fail(err)
  }
  const total = provinceTotalError(p)
  return total && fail(total)
}

/**
 * Reads and checks the comparison of the internal process of 2.000635 across provinces (one branch per province, the
 * ward-level one). A province whose document was not found is a row of its own, with no steps.
 * @param {string} [path] JSON file; default is app/data/qtnb/2.000635-cac-tinh.json
 */
export function readProvinces(path = PROVINCES_FILE) {
  let data
  try {
    data = JSON.parse(readFileSync(path, 'utf8'))
  } catch (e) {
    throw new Error(`provinces ${path} cannot be read: ${e.message}`, { cause: e })
  }
  if (data === null || typeof data !== 'object') throw new Error('provinces: the file must hold an object')
  if (!(typeof data.code === 'string' && CODE.test(data.code))) throw new Error('provinces: code must be d.dddddd')
  if (!Array.isArray(data.provinces) || !data.provinces.length) throw new Error('provinces: provinces must be a non-empty array')
  const seen = new Set()
  for (const p of data.provinces) {
    if (seen.has(p?.id)) throw new Error(`provinces ${p.id}: duplicate id`)
    seen.add(p?.id)
    const err = provinceError(p)
    if (err) throw new Error(`provinces ${err}`)
  }
  return data
}
