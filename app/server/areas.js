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

const KINDS = 'phuong|xa|thi tran|dac khu'
const PREFIX = new RegExp(`^(${KINDS}) (.+)$`)

const ABBREVIATIONS = { p: 'phuong', q: 'quan', x: 'xa', tt: 'thi tran', h: 'huyen', tp: 'thanh pho' }

export function normalise(s) {
  return s.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').replaceAll('Đ', 'd').toLowerCase()
    // "P.7", "Q.3", "X.", "TT.", "H.", "TP." and the dotless "p7", "q 3"
    .replace(/\b(tt|tp|p|q|x|h)\.\s*/g, (_, a) => `${ABBREVIATIONS[a]} `)
    .replace(/\b([pq])\s?(?=\d)/g, (_, a) => `${ABBREVIATIONS[a]} `)
    .replace(/[^a-z0-9]+/g, ' ').trim()
}

// "Phường Bến Nghé" -> { kind: 'phuong', key: 'ben nghe' }
function split(name) {
  const m = PREFIX.exec(normalise(name))
  return m ? { kind: m[1], key: m[2] } : null
}

// Words that say whose or which place it is. Written with their diacritics none of them starts a ward name, but once the
// diacritics go "cũ chỉ" is "Củ Chi" and "mình thành" is "Minh Thạnh". The kind word before them names no place, so it
// goes: dropping the words instead would leave "xã thành…" to match "Xã Thanh". Text without diacritics is matched as typed.
export const PLACE_WORDS = 'cũ|mới|mình|tôi|của|này|nào|đó|ấy|kia|bạn|em'
const AFTER_KIND = new RegExp(`(?<![\\p{L}\\p{N}])(phường|xã|thị trấn|đặc khu|p\\.|x\\.|tt\\.)((?:\\s+(?:${PLACE_WORDS}))+)(?![\\p{L}\\p{N}])`, 'giu')
const OLD_OR_NEW = new Set(['cũ', 'mới'])

// A word typed without diacritics fits any spelling; one typed with them must be the name's own ("thành" is not "Thanh").
const fits = (typed, own) => typed !== undefined && (normalise(typed) === typed.toLowerCase() || typed.toLowerCase() === own.toLowerCase())

// A ward name of this kind starts the text, written as the area data writes it or without diacritics.
function nameStarts(kind, text, index) {
  const typed = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const rest = typed.map(normalise).join(' ')
  for (const idx of [index.byKind.get(kind), index.outside?.get(kind)]) {
    const key = longestKey(idx, rest)
    if (!key) continue
    const entry = idx.entries.get(key)
    const names = entry.name ? [entry.name] : [...entry.news.map((a) => a.name), ...[...entry.olds.values()].map((g) => g.old.name)]
    const n = key.split(' ').length
    if (names.some((name) => name.normalize('NFC').split(/\s+/).slice(-n).every((own, i) => fits(typed[i], own)))) return true
  }
  return false
}

// "Phường cũ Bến Nghé" and "phường mới Sài Gòn" name the ward that follows: the one word goes and the kind stays. Any other
// run of those words leaves only the words.
const withoutPlaceWords = (text, index) => text.normalize('NFC').replace(AFTER_KIND, (all, kind, run, offset, whole) =>
  (OLD_OR_NEW.has(run.trim().toLowerCase()) && nameStarts(normalise(kind), whole.slice(offset + all.length), index) ? kind : run))

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const hasWord = (text, phrase) => new RegExp(`(^| )${escapeRegex(phrase)}( |$)`).test(text)

/**
 * legacyRows: {code,name,district,province,new_code,is_default}[]; areaRows: {code,name}[] (new units);
 * outsideRows: {name,province}[], ward names outside HCMC (app/data/areas-vn-names.csv).
 * Index shape: byKind: Map<kind, { entries: Map<key, {news: area[], olds: Map<oldCode, group>}>, keys: string[] }>,
 * districts: normalised names of every old district; areas: Map<code, area>;
 * outside: Map<kind, { entries: Map<key, {name, provinces: string[]}>, keys }>; provinces: {key, name}[] outside HCMC.
 */
export function buildAreaIndex(legacyRows, areaRows, outsideRows = []) {
  const areas = new Map(areaRows.map((a) => [a.code, { code: a.code, name: a.name }]))
  const byKind = new Map()
  const entry = (kind, key) => {
    if (!byKind.has(kind)) byKind.set(kind, { entries: new Map(), keys: [] })
    const { entries } = byKind.get(kind)
    if (!entries.has(key)) entries.set(key, { news: [], olds: new Map() })
    return entries.get(key)
  }
  for (const a of areaRows) {
    const s = split(a.name)
    if (s) entry(s.kind, s.key).news.push({ code: a.code, name: a.name })
  }
  for (const r of legacyRows) {
    const s = split(r.name)
    if (!s) continue
    const olds = entry(s.kind, s.key).olds
    if (!olds.has(r.code)) {
      olds.set(r.code, { old: { code: r.code, name: r.name, district: r.district, province: r.province }, candidates: [] })
    }
    olds.get(r.code).candidates.push({ code: r.new_code, name: areas.get(r.new_code)?.name ?? r.new_code, isDefault: r.is_default })
  }
  const outside = new Map()
  for (const r of outsideRows) {
    const s = split(r.name)
    if (!s) continue
    if (!outside.has(s.kind)) outside.set(s.kind, { entries: new Map(), keys: [] })
    const { entries } = outside.get(s.kind)
    if (!entries.has(s.key)) entries.set(s.key, { name: r.name, provinces: [] })
    entries.get(s.key).provinces.push(r.province)
  }
  for (const v of [...byKind.values(), ...outside.values()]) v.keys = [...v.entries.keys()].sort((a, b) => b.length - a.length)
  const districts = [...new Set(legacyRows.map((r) => normalise(r.district)))]
  // A one-word province ("Huế") is also a person's name once diacritics go ("Huệ"), so it must be written "TP. Huế".
  const provinces = [...new Set(outsideRows.map((r) => r.province))]
    .map((name) => ({ key: normalise(name).includes(' ') ? normalise(name) : `thanh pho ${normalise(name)}`, name }))
  return { byKind, districts, areas, outside, provinces }
}

const ambiguous = (groups) =>
  ({ kind: 'ambiguous', name: groups[0].old.name, districts: [...new Set(groups.map((g) => g.old.district))].sort() })
const legacyOrAmbiguous = (groups) => (groups.length === 1 ? { kind: 'legacy', ...groups[0] } : ambiguous(groups))

// "Quận Bình Thạnh" -> "binh thanh"; numbered districts ("Quận 3") have no usable bare name.
export function bareDistrict(district) {
  const bare = normalise(district).replace(/^(quan|huyen|thanh pho|thi xa) /, '')
  return /^\d+$/.test(bare) ? null : bare
}

// Never guesses between a new unit and an old unit of the same name: returns every reading that fits the text.
function resolve(e, segment, index) {
  const groups = [...e.olds.values()]
  const news = e.news.map((area) => ({ kind: 'new', area }))
  const named = index.districts.filter((d) => hasWord(segment, d))
  // "Thủ Dầu Một" for "Thành phố Thủ Dầu Một": a bare name counts when it fits exactly one of this name's districts.
  const bare = named.length ? [] : groups.filter((g) => { const b = bareDistrict(g.old.district); return b && hasWord(segment, b) })
  if (new Set(bare.map((g) => g.old.district)).size === 1) return [legacyOrAmbiguous(bare)]
  if (!named.length) {
    const newCodes = new Set(e.news.map((a) => a.code))
    // An old unit that maps only to its same-named new unit adds nothing.
    const rest = groups.filter((g) => !(g.candidates.length === 1 && newCodes.has(g.candidates[0].code)))
    return [...news, ...(rest.length ? [legacyOrAmbiguous(rest)] : [])]
  }
  // A named district only exists for old units, so it beats a new unit of the same name.
  const inDistrict = groups.filter((g) => named.includes(normalise(g.old.district)))
  if (inDistrict.length) return [legacyOrAmbiguous(inDistrict)]
  // The named district is none of this name's districts: ask, do not ignore it.
  return [...news, ...(groups.length ? [ambiguous(groups)] : [])]
}

const HCM_MENTION = /(^| )(ho chi minh|hcm|tphcm|sai gon)( |$)/
const longestKey = (idx, rest) => idx?.keys.find((k) => rest === k || rest.startsWith(`${k} `)) ?? ''
const mentionEnd = (text, phrase) => {
  const m = new RegExp(`(^| )${escapeRegex(phrase)}(?= |$)`).exec(text)
  return m ? m.index + m[0].length : 0
}
// A province outside HCMC named in the text (normalised).
const provinceIn = (text, index) => index.provinces.find((p) => hasWord(text, p.key))?.name
// A province that directly follows a ward name ("phường X, Hà Nội", "xã Y tỉnh Cà Mau", "phường X, quận Hoàn Kiếm, TP Hà Nội");
// later mentions are other places. One district phrase may stand in between unless it is an HCMC district or names HCMC.
function provinceAfter(after, index) {
  const text = after.replace(/(^| )tp(?= )/g, '$1thanh pho')
  for (const p of index.provinces) {
    const m = new RegExp(`^ ?((?:quan|huyen|thi xa|thanh pho) (?:[a-z0-9]+ ){1,4}?)?(?:(?:tinh|thanh pho) )?${escapeRegex(p.key)}( |$)`).exec(text)
    if (m && !(m[1] && (index.districts.includes(m[1].trim()) || HCM_MENTION.test(m[1])))) return p.name
  }
  return undefined
}
// The old district of this HCMC name is written next to it, so the place is in HCMC.
const hcmDistrictNamed = (entry, segment, index) =>
  index.districts.some((d) => hasWord(segment, d)) || [...(entry?.olds.values() ?? [])].some((g) => {
    const b = bareDistrict(g.old.district)
    return b && hasWord(segment, b)
  })

function outsideMatch(entry, after, index) {
  const named = provinceAfter(after, index)
  const province = named ?? (entry.provinces.length === 1 ? entry.provinces[0] : null)
  return { kind: 'outside', name: entry.name, province }
}

/**
 * Every place named in the text: 'new' | 'legacy' | 'ambiguous' for HCMC, 'outside' for a ward known only outside HCMC
 * or followed by a province outside HCMC. A district may stand before or after its ward.
 */
export function findAreas(text, index) {
  const norm = normalise(withoutPlaceWords(text, index))
  const found = []
  const add = (match) => { if (!found.some((f) => JSON.stringify(f) === JSON.stringify(match))) found.push(match) }
  const re = new RegExp(`\\b(${KINDS}) `, 'g')
  const next = new RegExp(`\\b(${KINDS}) `)
  let prevEnd = 0
  let m
  while ((m = re.exec(norm))) {
    const idx = index.byKind.get(m[1])
    const out = index.outside?.get(m[1])
    const rest = norm.slice(re.lastIndex)
    const key = longestKey(idx, rest)
    const outKey = longestKey(out, rest)
    if (!key && !outKey) continue
    const before = norm.slice(prevEnd, m.index)
    re.lastIndex += Math.max(key.length, outKey.length)
    // The district is looked for after this name up to the next place, and before it back to the previous place.
    const after = norm.slice(re.lastIndex)
    const stop = after.search(next)
    const segment = stop < 0 ? after : after.slice(0, stop)
    // A district written after the previous ward belongs to it, not to this one.
    prevEnd = re.lastIndex + Math.max(0, ...index.districts.map((d) => mentionEnd(segment, d)))
    const hcm = key ? idx.entries.get(key) : null
    if (outKey.length > key.length || (outKey && provinceAfter(after, index) && !hcmDistrictNamed(hcm, `${before} ${segment}`, index))) {
      add(outsideMatch(out.entries.get(outKey), after, index))
      continue
    }
    for (const match of resolve(hcm, `${before} ${segment}`, index)) add(match)
  }
  // No ward named, but a province outside HCMC is, and HCMC is not.
  const province = !found.length && !HCM_MENTION.test(norm) ? provinceIn(norm, index) : null
  return province ? [{ kind: 'outside', name: null, province }] : found
}
