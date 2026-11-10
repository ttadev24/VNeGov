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
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { articleId, readData } from './seed.js'
import { normalizeQuote, readCrosswalk } from './crosswalk.js'
import { readProvinces, readQtnb } from './qtnb.js'

export const EVIDENCE_DIR = new URL('../data/evidence/', import.meta.url).pathname
const FILE = 'evidence.json'
// No level says «reviewed»: nobody with legal training has checked this data yet (design D11).
export const CHECKS = ['khop-van-ban-goc', 'cac-nguon-lech-nhau', 'chua-doi-chieu-duoc']
// The procedure the demo opens with: these fields are what the evidence table must be able to answer for.
const REQUIRED = { '2.000635': ['name', 'deadline', 'fee', 'documents', 'legalBasis'] }
const SHA256 = /^[0-9a-f]{64}$/
const LAW_LOCATOR = /^([a-z0-9-]+)\/(?:dieu-(\d+)|phu-luc)$/

const isText = (s) => typeof s === 'string' && s.trim() !== ''
const isObject = (o) => o !== null && typeof o === 'object' && !Array.isArray(o)
const isDate = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s)
}
const hours = (n) => String(n).replace('.', ',')

function documentError(d) {
  for (const key of ['title', 'issuer', 'url', 'note']) if (typeof d[key] !== 'string') return `${key} must be a string`
  for (const key of ['title', 'issuer']) if (!d[key].trim()) return `${key} must not be empty`
  if (d.number !== null && !isText(d.number)) return 'number must be a non-empty string or null'
  if (!/^https:\/\//.test(d.url)) return 'url must be an https address'
  if (!isDate(d.retrievedAt)) return 'retrievedAt must be a date (YYYY-MM-DD)'
  if (d.sha256 !== null && !(typeof d.sha256 === 'string' && SHA256.test(d.sha256))) {
    return 'sha256 must be 64 lowercase hex digits, or null with the reason in the note'
  }
  if (d.sha256 === null && !d.note.trim()) return 'a document without sha256 needs a note saying why'
  if (d.textLayer !== null && typeof d.textLayer !== 'boolean') return 'textLayer must be a boolean, or null when nobody checked'
  if (d.textLayer === null && !d.note.trim()) return 'a document whose textLayer is unknown needs a note saying why'
  return null
}

// The locator decides, not the document id: a locator in the form of a stored law's article is checked against that
// article, and the source must name the document that carries the stored text, so no other document can carry an
// unchecked quote. Khoản and điểm go in the note. Only a claim about the whole law (an absence, a count) points at the
// law itself, and then it quotes nothing.
function sourceError(s, docs, laws) {
  if (!isObject(s)) return 'a source must be an object'
  if (!docs.has(s.doc)) return `unknown document '${s.doc}'`
  if (!isText(s.locator)) return 'a source needs a locator'
  if (s.quote !== null && !isText(s.quote)) return 'quote must be a non-empty string or null'
  const m = LAW_LOCATOR.exec(s.locator)
  const slug = m ? m[1] : [s.locator, s.doc].find((x) => laws.has(x))
  if (slug === undefined) return null
  const law = laws.get(slug)
  if (!law) return `locator '${s.locator}' names ${slug}, which is not a stored law`
  if (s.doc !== slug) return `locator '${s.locator}': the source must name the document ${slug}, which carries the stored text`
  if (!m) {
    if (s.locator !== slug) return `locator '${s.locator}' of ${slug} must be '${slug}', '${slug}/dieu-<n>' or '${slug}/phu-luc'`
    return s.quote === null ? null : `a quote on the whole of ${slug} cannot be checked, point at one article`
  }
  const part = m[2] ? `Điều ${m[2]}` : 'phu-luc'
  const article = law.articles.find((a) => articleId(slug, a) === s.locator)
  if (!article) return `${slug} has no ${part}`
  if (s.quote !== null && !normalizeQuote(article.text).includes(normalizeQuote(s.quote))) {
    return `quote is not a verbatim part of ${slug} ${part}`
  }
  return null
}

function claimError(c, docs, laws) {
  for (const key of ['subject', 'field', 'value']) if (!isText(c[key])) return `${key} must be a non-empty string`
  if (typeof c.note !== 'string') return 'note must be a string'
  if (!CHECKS.includes(c.check)) return `unknown check '${c.check}'`
  if (!Array.isArray(c.sources) || !c.sources.length) return 'sources must be a non-empty array'
  for (const s of c.sources) {
    const err = sourceError(s, docs, laws)
    if (err) return err
  }
  if (!Array.isArray(c.conflicts)) return 'conflicts must be an array'
  for (const x of c.conflicts) {
    if (!isObject(x) || !isText(x.value)) return 'a conflict needs a doc and a value'
    if (!docs.has(x.doc)) return `unknown document '${x.doc}'`
  }
  if (c.conflicts.length && c.check === 'khop-van-ban-goc') return 'a claim with conflicts cannot be khop-van-ban-goc'
  // A scan, or a file nobody opened in M06, cannot show that a quote matches the original.
  const blind = c.check === 'khop-van-ban-goc' && c.sources.find((s) => docs.get(s.doc).textLayer !== true)
  if (blind) return `${blind.doc} has no checked text layer, so a claim resting on it cannot be khop-van-ban-goc`
  if (c.check !== 'khop-van-ban-goc' && !c.note.trim()) return `a claim at ${c.check} needs a note saying why`
  return null
}

// The internal process is shown twice on /nguon (the claim and the process table), so the claim must state, for every
// branch, the step count and the total that hcm-3424.json holds.
function processError(c, qtnb) {
  const p = qtnb.processes.find((x) => x.code === c.subject)
  if (!p) return `qtnb has no process ${c.subject}`
  for (const b of p.branches) {
    const total = b.totalHours === null ? 'không có tổng giờ' : `${hours(b.totalHours)} giờ`
    const expected = `${b.name ?? 'Một nhánh'}: ${b.steps.length} bước, ${total}`
    if (!c.value.includes(expected)) return `internalProcess must say «${expected}» as hcm-3424.json does`
  }
  return null
}

function verifyError(v, docs) {
  for (const key of ['question', 'why']) if (!isText(v[key])) return `${key} must be a non-empty string`
  if (!Array.isArray(v.sources) || !v.sources.length) return 'sources must be a non-empty array of document ids'
  const unknown = v.sources.find((s) => !docs.has(s))
  return unknown === undefined ? null : `unknown document '${unknown}'`
}

function eachWithId(list, kind, seen, check) {
  if (!Array.isArray(list) || !list.length) throw new Error(`evidence: ${kind} must be a non-empty array`)
  list.forEach((item, i) => {
    if (!isObject(item)) throw new Error(`evidence ${kind} #${i}: must be an object`)
    const id = isText(item.id) ? item.id : `#${i}`
    if (!isText(item.id)) throw new Error(`evidence ${kind} ${id}: needs an id`)
    if (seen.has(id)) throw new Error(`evidence ${kind} ${id}: duplicate id`)
    seen.add(id)
    const err = check(item)
    if (err) throw new Error(`evidence ${kind} ${id}: ${err}`)
  })
}

/**
 * Reads and checks the evidence register: the documents read, the claims made from them with the level each was
 * checked to, and the points only a person with legal training can settle. A quote on a stored law article that
 * drifts from the article text is an error, not a warning.
 * @param {{ dir?: string, laws: object[], qtnb: object }} input laws as in app/data/laws, qtnb as readQtnb returns
 */
export function readEvidence({ dir = EVIDENCE_DIR, laws, qtnb }) {
  let data
  try {
    data = JSON.parse(readFileSync(join(dir, FILE), 'utf8'))
  } catch (e) {
    throw new Error(`evidence ${FILE} cannot be read: ${e.message}`, { cause: e })
  }
  if (!isObject(data)) throw new Error('evidence: the file must hold an object')
  const bySlug = new Map(laws.map((l) => [l.slug, l]))
  const seen = new Set()
  eachWithId(data.documents, 'document', seen, documentError)
  const docs = new Map(data.documents.map((d) => [d.id, d]))
  eachWithId(data.claims, 'claim', seen, (c) => claimError(c, docs, bySlug) ?? (c.field === 'internalProcess' ? processError(c, qtnb) : null))
  for (const [subject, fields] of Object.entries(REQUIRED)) {
    for (const field of fields) {
      if (!data.claims.some((c) => c.subject === subject && c.field === field)) throw new Error(`evidence: ${subject} has no ${field} claim`)
    }
  }
  eachWithId(data.verify, 'verify', seen, (v) => verifyError(v, docs))
  return { documents: data.documents, claims: data.claims, verify: data.verify }
}

// The page shows the steps; the «Ghi chú» cells stay in the data file, which keeps the answer under half its size.
const processView = ({ stt, code, name, form, deadline, fee, branches }) => ({
  stt, code, name, form, deadline, fee,
  branches: branches.map(({ steps, ...branch }) => ({ ...branch, steps: steps.map(({ remark, ...step }) => step) })),
})

/**
 * Loads and checks every file /nguon shows, once at start-up: a file that does not hold together stops the app.
 * @param {{ dir?: string, now?: Date }} [options] dir of evidence.json; now is when the answer was built
 */
export function loadEvidence({ dir = EVIDENCE_DIR, now = new Date() } = {}) {
  const { laws } = readData()
  const qtnb = readQtnb()
  return {
    evidence: readEvidence({ dir, laws, qtnb }),
    crosswalk: readCrosswalk(undefined, laws),
    qtnb: { source: qtnb.source, processes: qtnb.processes.map(processView) },
    provinces: readProvinces(),
    generatedAt: now.toISOString(),
  }
}
