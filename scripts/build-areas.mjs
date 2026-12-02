#!/usr/bin/env node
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
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { normalise } from '../app/server/areas.js'

const SHA = '7fac8c45805aad9916b17237c54baf4502303b93'
const SRC = `https://raw.githubusercontent.com/tranngocminhhieu/vietnamadminunits/${SHA}/data/processed/convert_legacy_2025_with_location_and_default_ward.csv`
const TYPES = { 'Phường': 'phuong', 'Xã': 'xa', 'Đặc khu': 'dac-khu' }
// Usage: node scripts/build-areas.mjs [--province "<name as in the source data>"] [--out <file>]
const { values } = parseArgs({ options: { province: { type: 'string' }, out: { type: 'string' } } })
const PROVINCE = values.province ?? 'Thành phố Hồ Chí Minh'
const OUT = values.out ? resolve(values.out) : new URL('../app/data/areas-hcm.csv', import.meta.url)
// The ward-name list covers every province outside the default one, so only the default run can write it.
const isDefaultRun = values.province === undefined && values.out === undefined
const OUT_VN = new URL('../app/data/areas-vn-names.csv', import.meta.url)
const HEADER = 'old_code,old_name,old_district,old_province,new_code,new_name,new_type,is_default,new_lat,new_lon'

// RFC 4180 reader: quoted fields may hold commas and doubled quotes.
function parseCsv(text) {
  const rows = []
  let row = [], field = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++ } else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field); field = ''; rows.push(row); row = []
    } else field += c
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows
}

const code = (v) => v.replace(/\.0$/, '')
const cell = (v) => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v)

const res = await fetch(SRC)
if (!res.ok) throw new Error(`${SRC}: HTTP ${res.status}`)
const [head, ...body] = parseCsv(await res.text())
const col = Object.fromEntries(head.map((h, i) => [h, i]))
const rows = body.filter((r) => r[col.newProvince] === PROVINCE)
if (rows.length === 0) throw new Error(`no rows for province "${PROVINCE}"; use a name from the newProvince column`)
const provinceCodes = new Set(rows.map((r) => code(r[col.newProvinceCode])))
if (provinceCodes.size !== 1) throw new Error(`"${PROVINCE}" has several province codes: ${[...provinceCodes]}`)

// A legacy unit with one candidate is its own default; for divided units trust the upstream flag.
const candidates = new Map()
for (const r of rows) candidates.set(code(r[col.wardCode]), (candidates.get(code(r[col.wardCode])) ?? 0) + 1)

const out = rows.map((r) => {
  const type = TYPES[r[col.newWardType]]
  if (!type) throw new Error(`unknown ward type ${r[col.newWardType]}`)
  const old = code(r[col.wardCode])
  const isDefault = candidates.get(old) === 1 || r[col.isDefaultNewWard] === 'True'
  return [old, r[col.ward], r[col.district], r[col.province], code(r[col.newWardCode]), r[col.newWard], type,
    isDefault, r[col.newWardLat], r[col.newWardLon]].map((v) => cell(String(v))).join(',')
})
writeFileSync(OUT, [HEADER, ...out].join('\n') + '\n')
console.log(`${out.length} rows, ${new Set(rows.map((r) => r[col.newWardCode])).size} new wards -> ${OUT.pathname ?? OUT}`)
console.log(`province: ${PROVINCE}, code ${[...provinceCodes][0]}`)

if (isDefaultRun) {
  // One row per normalised name and province; the first spelling seen is kept for display.
  const names = new Map()
  for (const r of body.filter((r) => r.length > 1 && r[col.newProvince] !== PROVINCE)) {
    for (const name of [r[col.ward], r[col.newWard]]) {
      const key = `${normalise(name)}|${r[col.newProvinceShort]}`
      if (!names.has(key)) names.set(key, [name, r[col.newProvinceShort]].map(cell).join(','))
    }
  }
  const vn = [...names.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, row]) => row)
  writeFileSync(OUT_VN, ['name,province', ...vn].join('\n') + '\n')
  console.log(`${vn.length} ward names outside HCMC -> ${OUT_VN.pathname}`)
}
