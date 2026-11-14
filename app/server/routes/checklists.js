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
import { createChecklist, loadChecklist } from '../checklists.js'
import { speechFor } from '../speech.js'

const NOT_FOUND = 'Không tìm thấy phiếu, có thể đã quá 30 ngày'

const checklistCode = (raw) => {
  const code = normalizeCode(raw)
  if (!code?.startsWith('PCB-')) throw new HttpError(404, NOT_FOUND)
  return code
}

export default async function checklistRoutes(app, { gw, bffToken, signer }) {
  // The summary is read aloud by the large-text screen: the server signs the sentences, the browser only asks for them.
  const spoken = (sheet) => (signer ? { ...sheet, speech: speechFor(sheet.checklist.summary, signer) } : sheet)

  app.post('/public/checklists', { bodyLimit: 4096, config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req) => {
    const { serviceCode, wardCode, facts, confirmed } = req.body ?? {}
    if (typeof serviceCode !== 'string' || !/^[\w.-]{1,40}$/.test(serviceCode)) throw new HttpError(400, 'Mã thủ tục không hợp lệ')
    if (wardCode !== undefined && (typeof wardCode !== 'string' || !/^\d{5}$/.test(wardCode))) throw new HttpError(400, 'Mã phường/xã không hợp lệ')
    const svc = await bffToken()
    const made = await createChecklist({ gw, svc, serviceCode, wardCode, facts, confirmed, log: req.log })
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
    const found = await loadChecklist({ gw, svc: await bffToken(), code, log: req.log })
    if (!found) throw new HttpError(404, NOT_FOUND)
    reply.header('Cache-Control', 'no-store')
    return spoken(found)
  })

  app.get('/public/checklists/:code/qr.svg', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const code = checklistCode(req.params.code)
    // PUBLIC_URL is read per call so a deployment can change it without a rebuild.
    const svg = await QRCode.toString(`${(process.env.PUBLIC_URL || 'http://localhost:8000').replace(/\/+$/, '')}/phieu?ma=${code}`, { type: 'svg' })
    reply.header('Content-Type', 'image/svg+xml').header('Cache-Control', 'no-store')
    return svg
  })
}
