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
import QRCode from 'qrcode'
import { HttpError } from '../forms.js'
import { normalizeCode } from '../codes.js'
import { checklistTtlDays, createChecklist, loadChecklist, updateChecklist } from '../checklists.js'
import { createCatalog } from '../catalog.js'
import { catalogOf } from '../paperCatalog.js'
import { validReading } from '../paperChecks.js'
import { speechFor } from '../speech.js'

const NOT_FOUND = 'Không tìm thấy phiếu, có thể phiếu đã hết hạn'
const CHECKS_DOWN = 'Chưa kiểm được giấy tờ lúc này, bạn hãy thử lại sau'
const MAX_READINGS = 10
const MAX_KEYS = 40
const KEY = /^[\w.-]{1,64}$/
const BODY_LIMIT = 65536

const checklistCode = (raw) => {
  const code = normalizeCode(raw)
  if (!code?.startsWith('PCB-')) throw new HttpError(404, NOT_FOUND)
  return code
}

const wardOf = (wardCode) => {
  if (wardCode !== undefined && (typeof wardCode !== 'string' || !/^\d{5}$/.test(wardCode))) throw new HttpError(400, 'Mã phường/xã không hợp lệ')
}

const keysOf = (list) => {
  if (list === undefined) return []
  if (!Array.isArray(list) || list.length > MAX_KEYS || !list.every((k) => typeof k === 'string' && KEY.test(k))) throw new HttpError(400, 'Danh sách giấy tờ không hợp lệ')
  return list
}

// Readings have the shape the checks expect; the type check against the catalogue happens once that is read.
const shapedPapers = (papers) => {
  if (papers === undefined) return []
  if (!Array.isArray(papers) || papers.length > MAX_READINGS || !papers.every(validReading)) throw new HttpError(400, 'Giấy đã đọc không hợp lệ')
  return papers
}

export default async function checklistRoutes(app, { gw, bffToken, signer, catalog = createCatalog(gw) }) {
  // The summary is read aloud by the large-text screen: the server signs the sentences, the browser only asks for them.
  const spoken = (sheet) => (signer ? { ...sheet, speech: speechFor(sheet.checklist.summary, signer) } : sheet)

  // The catalogue names the papers and fields in the warnings. A request that sends readings cannot be checked without it;
  // one that only reads or ticks still works, its warnings then name the papers by their codes.
  async function catalogFor(svc, { required, log }) {
    try {
      return catalogOf((await catalog.publishedServices(svc)).map((r) => r.jsonld))
    } catch (err) {
      log.warn({ err, detail: err.detail }, 'published procedures unreadable; paper checks use the shipped document types only')
      if (required) throw new HttpError(503, CHECKS_DOWN)
      return catalogOf([])
    }
  }

  // The values of the readings are used for this call and dropped: only the warnings, which carry none, reach the stored row.
  async function readPapers(papers, svc, log) {
    const readings = shapedPapers(papers)
    const types = await catalogFor(svc, { required: readings.length > 0, log })
    if (!readings.every((r) => types.some((t) => t.code === r.docType))) throw new HttpError(400, 'Loại giấy tờ không hợp lệ')
    return { readings, types }
  }

  app.post('/public/checklists', { bodyLimit: BODY_LIMIT, config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req) => {
    const { serviceCode, wardCode, facts, confirmed, papers } = req.body ?? {}
    if (typeof serviceCode !== 'string' || !/^[\w.-]{1,40}$/.test(serviceCode)) throw new HttpError(400, 'Mã thủ tục không hợp lệ')
    wardOf(wardCode)
    const svc = await bffToken()
    const { readings, types } = await readPapers(papers, svc, req.log)
    const made = await createChecklist({ gw, svc, serviceCode, wardCode, facts, confirmed, papers: readings, catalog: types, ttlDays: checklistTtlDays(), log: req.log })
    try {
      await gw(svc, '/data/usage_events', { method: 'POST', body: { kind: 'lap-phieu', service_code: serviceCode, ward_code: wardCode ?? null } })
    } catch (err) {
      // A usage count is not worth losing the citizen's sheet over.
      req.log.warn({ err, detail: err.detail }, 'usage event not recorded')
    }
    return spoken(made)
  })

  app.get('/public/checklists/:code', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const code = checklistCode(req.params.code)
    const svc = await bffToken()
    const found = await loadChecklist({ gw, svc, code, catalog: await catalogFor(svc, { required: false, log: req.log }), ttlDays: checklistTtlDays(), log: req.log })
    if (!found) throw new HttpError(404, NOT_FOUND)
    reply.header('Cache-Control', 'no-store')
    return spoken(found)
  })

  // Not a usage event: the count of sheets made counts a sheet once, however often it is updated.
  app.patch('/public/checklists/:code', { bodyLimit: BODY_LIMIT, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const code = checklistCode(req.params.code)
    const { wardCode, facts, confirmed, papers, tick, untick, seen } = req.body ?? {}
    wardOf(wardCode)
    if (seen !== undefined && typeof seen !== 'boolean') throw new HttpError(400, 'Giá trị "đã xem" không hợp lệ')
    const ticks = { tick: keysOf(tick), untick: keysOf(untick) }
    const svc = await bffToken()
    const { readings, types } = await readPapers(papers, svc, req.log)
    const updated = await updateChecklist({ gw, svc, code, wardCode, facts, confirmed, papers: readings, ...ticks, seen, catalog: types, ttlDays: checklistTtlDays(), log: req.log })
    if (!updated) throw new HttpError(404, NOT_FOUND)
    reply.header('Cache-Control', 'no-store')
    return spoken(updated)
  })

  app.get('/public/checklists/:code/qr.svg', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const code = checklistCode(req.params.code)
    // PUBLIC_URL is read per call so a deployment can change it without a rebuild.
    const svg = await QRCode.toString(`${(process.env.PUBLIC_URL || 'http://localhost:8000').replace(/\/+$/, '')}/phieu?ma=${code}`, { type: 'svg' })
    reply.header('Content-Type', 'image/svg+xml').header('Cache-Control', 'no-store')
    return svg
  })
}
