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
import { formatDay } from './asOf.js'
import { durationText } from './helpers.js'

// What the portal at / shows, derived only from public answers (D14, D38). Every function is pure: the page fetches,
// these decide. A value the page could not read arrives as null and leaves its line or figure out, never a 0.

const isText = (v) => typeof v === 'string' && v !== ''

/** The packages of /packages/catalog.jsonld, each with the name of who signed it; a dataset without code or date in force is skipped. */
export function catalogPackages(json) {
  const list = json?.['dcat:dataset']
  if (!Array.isArray(list)) return []
  const catalogPublisher = isText(json['dcterms:publisher']) ? json['dcterms:publisher'] : null
  return list
    .filter((d) => isText(d?.['dcterms:identifier']) && isText(d['x:effectiveFrom']))
    .map((d) => ({
      code: d['dcterms:identifier'],
      name: d['dcterms:title'] ?? d['dcterms:identifier'],
      version: d['dcat:version'] ?? null,
      effectiveFrom: d['x:effectiveFrom'],
      sha256: d['x:sha256'] ?? null,
      publisherId: d['x:publisherId'] ?? null,
      // An outside signer is named on its dataset; every other package is signed by the catalogue's own publisher.
      publisherName: d['x:publisherName'] ?? catalogPublisher,
      legislation: Array.isArray(d['x:legislation']) ? d['x:legislation'] : [],
    }))
}

/** The n packages in force on `day` with the latest date in force (the catalogue has no signing time, D26). */
export function newestPackages(pkgs, day, n = 1) {
  return pkgs
    .filter((p) => p.effectiveFrom <= day)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom) || a.code.localeCompare(b.code))
    .slice(0, n)
}

/** The three newest packages of the Xưởng tile, and the sentence when there is none; null when the catalogue was not read. */
export function workshopList(pkgs, day) {
  if (!Array.isArray(pkgs)) return null
  const rows = newestPackages(pkgs, day, 3)
  const empty = rows.length ? null
    : pkgs.length ? 'Chưa có gói nào có hiệu lực vào ngày đang xem.'
    : 'Chưa có gói nào trong danh mục. Mở Xưởng để xuất bản gói đầu tiên.'
  return { rows, empty }
}

// 'nd-23-2015/dieu-5' -> 'Điều 5 (nd-23-2015)'; an id of another shape is shown as it is.
function articleLabel(cite) {
  const id = typeof cite === 'string' ? cite : cite?.id
  if (!isText(id)) return null
  const m = /^(.+)\/dieu-(\d+[a-z]?)$/.exec(id)
  return m ? `Điều ${m[2]} (${m[1]})` : id
}

const STATIONS = [['nguon', 'Nguồn quốc gia'], ['xuong', 'Xưởng của Sở'], ['ky-so', 'Ký số'], ['kho', 'Kho thủ tục'], ['xa-phuong', 'Xã, phường cài được']]

/** The five stations of the journey strip; with no package they carry no detail and no seal (DESIGN.md, Journey strip). */
export function journeyStations(pkg, { publisher, services, wardCount }) {
  const lines = { nguon: [], xuong: [], 'ky-so': [], kho: [], 'xa-phuong': [] }
  if (pkg) {
    const article = articleLabel(pkg.legislation[0])
    const time = Array.isArray(services) ? services.find((s) => s?.code === pkg.code)?.processingTime : null
    lines.nguon = [pkg.name, article && `Căn cứ ${article}`]
    lines.xuong = [publisher, isText(time) && durationText(time)]
    lines['ky-so'] = [isText(publisher) && `Ký bởi ${publisher}`, isText(pkg.sha256) && `sha256 ${pkg.sha256.slice(0, 12)}…`]
    lines.kho = [`Hiệu lực từ ${formatDay(pkg.effectiveFrom)}`]
    lines['xa-phuong'] = [Number.isInteger(wardCount) && wardCount > 0 && `${wardCount} xã, phường`]
  }
  return STATIONS.map(([id, name]) => ({ id, name, lines: lines[id].filter(isText), seal: Boolean(pkg) && id === 'ky-so' }))
}

/** The figures of the app tiles: a key is present only when its source was read (D39). */
export function appFigures({ services, packages, evidence }) {
  const out = {}
  if (Array.isArray(services)) out.procedures = services.length
  if (Array.isArray(packages)) out.packages = packages.length
  if (Array.isArray(evidence?.evidence?.documents)) out.sources = evidence.evidence.documents.length
  return out
}

/** The warning note of the Cập nhật luật tile for a Sở or Bộ account (D40): law updates in force only after `day`. */
export function lawNote(rows, day) {
  if (!Array.isArray(rows)) return null
  const later = rows.map((r) => r?.effective_from).filter((d) => isText(d) && d > day).sort()
  if (!later.length) return null
  return `${later.length} bản cập nhật luật có hiệu lực sau ngày đang xem, sớm nhất từ ${formatDay(later[0])}.`
}

/** /public/status for the portal: null when unreadable; federation unread (null) is not federation off (empty). */
export function statusView(status) {
  if (!Array.isArray(status?.services)) return null
  const sources = status.sources
  return {
    services: status.services,
    sources: Array.isArray(sources) ? (sources.length ? { kind: 'rows', rows: sources } : { kind: 'none' }) : { kind: 'unread' },
  }
}

/** When a federated catalogue was last read, as "HH:mm dd/mm" in Vietnam time. */
export function readTime(iso) {
  const t = new Date(iso ?? NaN)
  if (Number.isNaN(t.getTime())) return 'chưa đọc lần nào'
  const part = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', hourCycle: 'h23' })
    .formatToParts(t).map((p) => [p.type, p.value]))
  return `${part.hour}:${part.minute} ${part.day}/${part.month}`
}

export const JOURNEY_KEY = 'vnegov.journeyPlayed'

/** The journey strip plays once per browser session (D42); blocked storage means it plays, and never throws. */
export function journeyPlayed(storage = globalThis.sessionStorage) {
  try {
    return storage?.getItem(JOURNEY_KEY) === '1'
  } catch {
    return false
  }
}

export function markJourneyPlayed(storage = globalThis.sessionStorage) {
  try {
    storage?.setItem(JOURNEY_KEY, '1')
  } catch { /* it plays again next time */ }
}
