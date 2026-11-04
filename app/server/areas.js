// SPDX-License-Identifier: Apache-2.0
// Finds Vietnamese ward mentions in free text and maps them to the 2025 administrative units.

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

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const hasWord = (text, phrase) => new RegExp(`(^| )${escapeRegex(phrase)}( |$)`).test(text)

/**
 * legacyRows: {code,name,district,province,new_code,is_default}[]; areaRows: {code,name}[] (new units).
 * Index shape: byKind: Map<kind, { entries: Map<key, {news: area[], olds: Map<oldCode, group>}>, keys: string[] }>,
 * districts: normalised names of every old district.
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
  const districts = [...new Set(legacyRows.map((r) => normalise(r.district)))]
  return { byKind, districts }
}

const ambiguous = (groups) =>
  ({ kind: 'ambiguous', name: groups[0].old.name, districts: [...new Set(groups.map((g) => g.old.district))].sort() })
const legacyOrAmbiguous = (groups) => (groups.length === 1 ? { kind: 'legacy', ...groups[0] } : ambiguous(groups))

// Never guesses between a new unit and an old unit of the same name: returns every reading that fits the text.
function resolve(e, segment, index) {
  const groups = [...e.olds.values()]
  const news = e.news.map((area) => ({ kind: 'new', area }))
  const named = index.districts.filter((d) => hasWord(segment, d))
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

export function findAreas(text, index) {
  const norm = normalise(text)
  const found = []
  const re = new RegExp(`\\b(${KINDS}) `, 'g')
  const next = new RegExp(`\\b(${KINDS}) `)
  let m
  while ((m = re.exec(norm))) {
    const idx = index.byKind.get(m[1])
    const rest = norm.slice(re.lastIndex)
    const key = idx?.keys.find((k) => rest === k || rest.startsWith(`${k} `))
    if (!key) continue
    re.lastIndex += key.length
    // The district is looked for between this name and the next place.
    const after = norm.slice(re.lastIndex)
    const stop = after.search(next)
    const segment = stop < 0 ? after : after.slice(0, stop)
    for (const match of resolve(idx.entries.get(key), segment, index)) {
      if (!found.some((f) => JSON.stringify(f) === JSON.stringify(match))) found.push(match)
    }
  }
  return found
}
