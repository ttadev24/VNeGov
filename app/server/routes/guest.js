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
import { randomBytes } from 'node:crypto'
import { HttpError } from '../forms.js'
import { guestUsername, GUEST_TTL_MS } from '../guests.js'

const BUSY = 'Hệ thống đang đông, vui lòng thử lại sau ít phút'

// app.guestAdmin is read on each call: the secret is loaded from OpenBao after the server starts listening.
export default async function guestRoutes(app, { guestLimits: limits }) {
  app.get('/public/guest', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store')
    return { available: Boolean(app.guestAdmin) }
  })

  app.post('/public/guest', { config: { rateLimit: { max: limits.perIpHour, timeWindow: '1 hour' } } }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    const admin = app.guestAdmin
    if (!admin) throw new HttpError(503, 'Chưa bật tài khoản khách')
    if ((await admin.count()) >= limits.maxActive) throw new HttpError(503, BUSY)
    const username = guestUsername()
    const password = randomBytes(24).toString('base64url') // never leaves the BFF
    const expiresAt = new Date(Date.now() + GUEST_TTL_MS).toISOString()
    const id = await admin.create({ username, password, expiresAt })
    try {
      return { ...(await admin.signIn(username, password)), expiresAt }
    } catch (e) {
      // A user nobody can sign in as would only count against the limit until the sweep.
      await admin.remove(id).catch((err) => req.log.error({ err }, 'could not remove a guest that failed to sign in'))
      req.log.error({ err: e, detail: e.detail }, 'guest sign-in failed')
      throw new HttpError(502, 'Không tạo được phiên khách, vui lòng thử lại')
    }
  })
}
