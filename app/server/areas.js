// SPDX-License-Identifier: Apache-2.0
// Finds Vietnamese ward mentions in free text and maps them to the 2025 administrative units.

const KINDS = 'phuong|xa|thi tran|dac khu'
const PREFIX = new RegExp(`^(${KINDS}) (.+)$`)

export function normalise(s) {
  return s.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').replaceAll('Đ', 'd')
    .toLowerCase().replace(/\s+/g, ' ').trim()
}

// "Phường Bến Nghé" -> { kind: 'phuong', key: 'ben nghe' }
function split(name) {
  const m = PREFIX.exec(normalise(name))
  return m ? { kind: m[1], key: m[2] } : null
}

const hasWord = (text, phrase) => new RegExp(`(^| )${phrase}( |$)`).test(text)

/**
 * legacyRows: {code,name,district,province,new_code,is_default}[]; areaRows: {code,name}[] (new units).
 * Index shape: byKind: Map<kind, { entries: Map<key, {news: area[], olds: Map<oldCode, group>}>, keys: string[] }>
 */
export function buildAreaIndex(legacyRows, areaRows) {
  const areas = new Map(areaRows.map((a) => [a.code, a]))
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
  for (const v of byKind.values()) v.keys = [...v.entries.keys()].sort((a, b) => b.length - a.length)
  return { byKind }
}

function resolve(e, text) {
  const groups = [...e.olds.values()]
  const inDistrict = groups.filter((g) => hasWord(text, normalise(g.old.district)))
  // A named district only exists for old units, so it beats a new unit of the same name.
  if (e.news.length && !inDistrict.length) return { kind: 'new', area: e.news[0] }
  const pick = inDistrict.length ? inDistrict : groups
  if (pick.length === 1) return { kind: 'legacy', ...pick[0] }
  return { kind: 'ambiguous', name: pick[0].old.name, districts: [...new Set(pick.map((g) => g.old.district))].sort() }
}

export function findAreas(text, index) {
  const norm = normalise(text)
  const found = []
  const re = new RegExp(`\\b(${KINDS}) `, 'g')
  let m
  while ((m = re.exec(norm))) {
    const idx = index.byKind.get(m[1])
    const rest = norm.slice(re.lastIndex)
    const key = idx?.keys.find((k) => rest === k || rest.startsWith(`${k} `))
    if (!key) continue
    re.lastIndex += key.length
    const match = resolve(idx.entries.get(key), norm)
    if (!found.some((f) => JSON.stringify(f) === JSON.stringify(match))) found.push(match)
  }
  return found
}
