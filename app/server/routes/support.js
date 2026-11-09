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
import { HttpError } from '../forms.js'
import { TRACK_CODE, newTrackCode, cleanPhone, cleanConversation, publicStatus } from '../support.js'

const enc = encodeURIComponent

// Support requests (CONTEXT.md "Yêu cầu hỗ trợ"). The rows are the BFF's own: only app_service reaches the table.
export default async function supportRoutes(app, { gw, bffToken, verifyUser, supportLimits: limits }) {
  // Sending needs no sign-in; a valid token only names the sender, a missing or bad one is an anonymous sender.
  async function senderOf(req) {
    if (!req.headers.authorization) return null
    try {
      return await verifyUser(req.headers.authorization)
    } catch {
      return null
    }
  }
  const wardName = async (svc, code) => (code ? (await gw(svc, `/data/areas?code=eq.${enc(code)}&select=code,name`))[0]?.name ?? null : null)

  app.post('/public/support', { bodyLimit: 8192, config: { rateLimit: { max: limits.perIpHour, timeWindow: '1 hour' } } }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    const { conversation, phone, wardCode, requestId } = req.body ?? {}
    const number = cleanPhone(phone)
    if (number === undefined) throw new HttpError(400, 'Số điện thoại không hợp lệ')
    const svc = await bffToken()
    const ward = wardCode === undefined || wardCode === null || wardCode === '' ? null : wardCode
    if (ward !== null && (typeof ward !== 'string' || !/^\d{5}$/.test(ward) || !(await wardName(svc, ward)))) throw new HttpError(400, 'Mã phường/xã không hợp lệ')
    const user = await senderOf(req)
    let linked = null
    if (requestId !== undefined && requestId !== null) {
      // Ownership is read with the sender's own token: the data layer shows a citizen only their own cases.
      const found = user && Number.isSafeInteger(requestId) && requestId > 0 && (await gw(user.token, `/data/requests?id=eq.${requestId}&select=id`))
      if (!found?.length) throw new HttpError(400, 'Hồ sơ không hợp lệ')
      linked = requestId
    }
    const trackCode = newTrackCode()
    await gw(svc, '/data/support_requests', {
      method: 'POST',
      body: { track_code: trackCode, owner: user?.username ?? null, ward_code: ward, conversation: cleanConversation(conversation), phone: number, request_id: linked },
    })
    return { trackCode }
  })

  // Whoever holds the code sees the status; there is no way to list codes or to read the conversation or the number.
  app.get('/public/support/:trackCode', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    if (!TRACK_CODE.test(req.params.trackCode)) throw new HttpError(404, 'Không tìm thấy yêu cầu hỗ trợ')
    const svc = await bffToken()
    const row = (await gw(svc, `/data/support_requests?track_code=eq.${enc(req.params.trackCode)}&select=status,ward_code,created_at,accepted_at,done_at`))[0]
    if (!row) throw new HttpError(404, 'Không tìm thấy yêu cầu hỗ trợ')
    return { ...publicStatus(row), wardName: await wardName(svc, row.ward_code) }
  })
}
