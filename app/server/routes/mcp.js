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
import { HttpError } from '../forms.js'
import { ldOnly } from '../roles.js'
import { mcpOn } from '../status.js'

const CLIENT = 'vnegov-mcp'
const CONNECTOR_CLIENT = 'mcp-claude'
const NOT_ENABLED = 'MCP chưa bật'
const NO_ADMIN = 'Chưa cấu hình quản lý quyền MCP'
const TOOLS = new Set(['tra_phuong', 'tim_thu_tuc', 'xem_thu_tuc', 'tra_dieu_luat', 'hoi_tro_ly', 'xem_dieu_hanh', 'xem_hang_viec', 'xem_cho_duyet', 'xem_thu_tuc_day_du', 'soan_thu_tuc', 'gui_duyet_thu_tuc', 'other'])
const CONTROL = /\p{Cc}/u
const ID = /^[\w-]{1,64}$/

const bad = (what) => new HttpError(400, `Nhật ký MCP: ${what} không hợp lệ`)
const short = (value, what, max) => {
  if (typeof value !== 'string' || !value || value.length > max || CONTROL.test(value)) throw bad(what)
  return value
}
const intIn = (value, what, min, max) => {
  if (!Number.isInteger(value) || value < min || value > max) throw bad(what)
  return value
}

// The body comes from the Internet-facing BFF, so its types are checked here, not trusted: only these fields reach the table,
// and none of them holds a question, an answer or tool parameters (design D14).
export function validateEvent(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw bad('thân yêu cầu')
  if (typeof body.ok !== 'boolean') throw bad('kết quả (ok)')
  if (typeof body.tool !== 'string' || !TOOLS.has(body.tool)) throw bad('công cụ')
  const event = { kind: 'call', tool: body.tool, ok: body.ok }
  if (body.username !== undefined) event.username = short(body.username, 'tài khoản', 100)
  if (body.status !== undefined) event.status = intIn(body.status, 'mã trạng thái', 100, 599)
  if (body.ms !== undefined) event.ms = intIn(body.ms, 'thời gian', 0, 3_600_000)
  if (body.client !== undefined) event.client = short(body.client, 'ứng dụng', 64)
  return event
}

/**
 * Staff screens of the MCP plug-in (/api/mcp/*, Sở or Bộ) and the two routes the MCP service itself calls (/internal/mcp/*).
 * Every BFF path is reachable from the Internet through Traefik, so the internal routes check a client-credentials token of
 * vnegov-mcp; they never read the client address (X-Forwarded-For), and the per-account limits live in the MCP service.
 * app.mcpAdmin is read on each call: the secret is loaded from OpenBao after the server starts listening.
 */
export default async function mcpRoutes(app, { mcpEvents, verifyClient, answerQuestion, mcpGate, status, mcpEnabled = () => mcpOn() }) {
  const needEnabled = () => { if (!mcpEnabled()) throw new HttpError(409, NOT_ENABLED) }
  const admin = () => {
    if (!app.mcpAdmin) throw new HttpError(503, NO_ADMIN)
    return app.mcpAdmin
  }
  // The change is already made in Keycloak when this runs, so a lost log line is reported, not turned into a failed request.
  const note = async (req, event) => {
    try {
      await mcpEvents.record({ ...event, actor: req.user.username })
    } catch (err) {
      req.log.error({ err, detail: err.detail }, 'could not write the MCP event')
    }
  }
  const validId = (id) => { if (!ID.test(id)) throw new HttpError(404, 'Không tìm thấy tài khoản MCP') }

  app.get('/api/mcp/status', { preHandler: ldOnly }, async (_req, reply) => {
    reply.header('Cache-Control', 'no-store')
    const enabled = mcpEnabled()
    const state = enabled ? (await status.readOne('mcp')).state : 'off'
    return { enabled, running: state === 'up' ? true : state === 'down' ? false : null, publicUrl: process.env.MCP_PUBLIC_URL || null, clientId: CONNECTOR_CLIENT }
  })

  app.get('/api/mcp/access', { preHandler: ldOnly }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    if (!mcpEnabled()) return { items: [] }
    const counted = async () => {
      try {
        return await mcpEvents.counts24h()
      } catch (err) {
        req.log.warn({ err, detail: err.detail }, 'could not count MCP calls; the list shows none')
        return {}
      }
    }
    const [accounts, counts] = await Promise.all([admin().list(), counted()])
    // Fields are listed one by one: whatever the admin returns, a password never reaches a list.
    return {
      items: accounts.map((a) => ({
        id: a.id, username: a.username, name: a.name, email: a.email, unit: a.unit, enabled: a.enabled, granted: a.granted, level: a.level,
        calls24h: counts[a.username]?.calls ?? 0,
        lastCallAt: counts[a.username]?.lastAt ?? null,
      })),
    }
  })

  app.post('/api/mcp/access', { preHandler: ldOnly, bodyLimit: 2048 }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    needEnabled()
    const made = await admin().create(req.body)
    await note(req, { kind: 'create', username: made.username })
    reply.code(201)
    return { id: made.id, username: made.username, tempPassword: made.tempPassword }
  })

  for (const action of ['grant', 'revoke']) {
    app.post(`/api/mcp/access/:id/${action}`, { preHandler: ldOnly }, async (req, reply) => {
      reply.header('Cache-Control', 'no-store')
      needEnabled()
      validId(req.params.id)
      const item = await admin()[action](req.params.id)
      await note(req, { kind: action, username: item.username })
      return item
    })
  }

  app.post('/api/mcp/access/:id/level', { preHandler: ldOnly, bodyLimit: 256 }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    needEnabled()
    validId(req.params.id)
    const item = await admin().setLevel(req.params.id, req.body?.level)
    await note(req, { kind: 'level', username: item.username })
    return item
  })

  app.get('/api/mcp/events', { preHandler: ldOnly }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    return { items: await mcpEvents.recent(req.query?.limit) }
  })

  const service = { preHandler: async (req) => { await verifyClient(req.headers.authorization, CLIENT) } }

  app.post('/internal/mcp/events', { ...service, bodyLimit: 2048 }, async (req, reply) => {
    await mcpEvents.record(validateEvent(req.body))
    return reply.code(204).send()
  })

  // The same answer as /public/ask, without the signed sentences, behind the MCP's own gate so it holds at most its share of LLM slots.
  app.post('/internal/mcp/ask', { ...service, bodyLimit: 8192 }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    return mcpGate(() => answerQuestion(req, { speech: false }))
  })
}
