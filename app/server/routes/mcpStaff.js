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
import { HttpError, refuse } from '../forms.js'
import { OPEN } from '../questions.js'
import { listDrafts } from '../drafts.js'
import { PART_LABEL, bundleParts, submitBundle } from '../bundles.js'
import { readCrosswalk } from '../crosswalk.js'
import { todayVN } from '../lawTime.js'
import { redact } from '../redact.js'
import { dashboardStats, lawChanges, windowDays } from './dashboard.js'
import { serviceDraftErrors, storeDraft } from './designer.js'

const enc = encodeURIComponent
const CLIENT = 'vnegov-mcp'
const NO_ADMIN = 'Chưa cấu hình quản lý quyền MCP'
const READ_ONLY = 'Tài khoản này chỉ được đọc.'
// The size of a draft the Xưởng accepts (routes/drafts.js).
const BODY_LIMIT = 262144
const QUEUE_MAX = 50
const EXCERPT = 200
// Named one by one: never the tracking code (code) or the citizen's address (notify_email); of context only the procedure.
const QUEUE_COLUMNS = 'id,question,status,due_at,drafted_by,service_code:context->>serviceCode'
const SERVICE_COLUMNS = 'code,status,jsonld,draft,draft_by,updated_by'
// Who saved the draft: publishing writes the approver into updated_by, so it counts only for a row saved before draft_by existed.
const authorOf = (row) => row.draft_by ?? row.updated_by ?? null

/**
 * What the staff tools of the MCP service read and write (/internal/mcp/*), behind the same vnegov-mcp client token as
 * /internal/mcp/ask. A write names the MCP account in its body, and its level is read again at Keycloak on every call rather
 * than trusted from the MCP service, so a downgrade or a revocation holds at once. A write goes through the Xưởng's own functions.
 */
export default async function mcpStaffRoutes(app, { gw, bffToken, verifyClient, mcpEvents, now, crosswalk }) {
  const today = () => todayVN(now ? now() : new Date())
  let crosswalkCache = crosswalk
  const service = { preHandler: async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    await verifyClient(req.headers.authorization, CLIENT)
  } }
  const editor = async (req) => {
    if (!app.mcpAdmin) throw new HttpError(503, NO_ADMIN)
    const username = req.body?.username
    if ((await app.mcpAdmin.levelOf(username)) !== 'sua') throw new HttpError(403, READ_ONLY)
    return username
  }
  const serviceRow = async (svc, code) => (await gw(svc, `/data/services?code=eq.${enc(code)}&select=${SERVICE_COLUMNS}`))[0]

  app.get('/internal/mcp/dashboard', service, async (req) => {
    const days = windowDays(req.query.days)
    const svc = await bffToken()
    crosswalkCache ??= readCrosswalk()
    const [stats, changes] = await Promise.all([dashboardStats({ gw, token: svc, days }), lawChanges({ gw, token: svc, today: today(), crosswalk: crosswalkCache })])
    return { ...stats, lawChanges: changes }
  })

  // Counted over every open question; the list is the first QUEUE_MAX of the asked status, the most urgent first.
  app.get('/internal/mcp/queue', service, async (req) => {
    const { status } = req.query ?? {}
    if (status !== undefined && !OPEN.includes(status)) throw new HttpError(400, 'Trạng thái không hợp lệ')
    const svc = await bffToken()
    const open = await gw(svc, `/data/questions?status=in.${enc(`(${OPEN.join(',')})`)}&select=${QUEUE_COLUMNS}&order=due_at.asc,created_at.asc`)
    const counts = Object.fromEntries(OPEN.map((s) => [s, open.filter((r) => r.status === s).length]))
    const rows = (status ? open.filter((r) => r.status === status) : open).slice(0, QUEUE_MAX)
    const codes = [...new Set(rows.map((r) => r.service_code).filter(Boolean))]
    const names = new Map(codes.length
      ? (await gw(svc, `/data/services?code=in.${enc(`(${codes.map((c) => `"${c.replace(/["\\]/g, '')}"`).join(',')})`)}&select=code,name`)).map((s) => [s.code, s.name])
      : [])
    return {
      counts,
      items: rows.map((r) => ({
        id: r.id,
        service: r.service_code ? { code: r.service_code, name: names.get(r.service_code) ?? null } : null,
        status: r.status,
        dueAt: r.due_at,
        draftedBy: r.drafted_by ?? null,
        // The citizen may have typed an address or a phone number into the question itself.
        excerpt: redact(r.question).slice(0, EXCERPT),
      })),
    }
  })

  app.get('/internal/mcp/approvals', service, async () => {
    const svc = await bffToken()
    const [drafts, questions] = await Promise.all([listDrafts({ gw, token: svc, status: 'cho-duyet' }), gw(svc, '/data/questions?status=eq.cho-duyet&select=id')])
    return { drafts: drafts.map((d) => ({ kind: d.kind, ref: d.ref, draftedBy: d.draftedBy, bundle: d.bundle, updatedAt: d.updatedAt })), questions: questions.length }
  })

  // A procedure never published (status nhap) has nothing in force, though its row was created with jsonld equal to the draft.
  app.get('/internal/mcp/services/:code', service, async (req) => {
    const row = await serviceRow(await bffToken(), req.params.code)
    if (!row) throw new HttpError(404, 'Không tìm thấy thủ tục')
    const draft = row.draft ?? null
    return { code: row.code, status: row.status, live: row.status === 'nhap' ? null : row.jsonld ?? null, draft, draftBy: draft ? authorOf(row) : null }
  })

  // Only a procedure the province already has, and never over a draft someone else saved (design 7.10).
  app.put('/internal/mcp/services/:code', { ...service, bodyLimit: BODY_LIMIT }, async (req) => {
    const username = await editor(req)
    const { code } = req.params
    const svc = await bffToken()
    const row = await serviceRow(svc, code)
    if (!row) throw new HttpError(404, 'Chưa có thủ tục mã này. Tạo thủ tục mới ở Xưởng.')
    if (row.draft != null && authorOf(row) !== username) throw new HttpError(409, `Thủ tục đang được ${authorOf(row)} soạn ở Xưởng.`)
    const s = req.body.service
    const errors = serviceDraftErrors(code, s)
    if (errors.length) throw refuse(errors, 'Bản nháp chưa hợp lệ')
    await storeDraft({ gw, token: svc, code, service: s, user: { username }, exists: true })
    // The draft is saved when this runs, so a lost log line is reported, not turned into a failed request.
    try {
      await mcpEvents.record({ kind: 'draft', username, ref: code })
    } catch (err) {
      req.log.error({ err, detail: err.detail }, 'could not write the MCP event')
    }
    return { code, saved: true }
  })

  // submitBundle sends every open part of the procedure, so a rule set or workflow someone is drafting at the Xưởng keeps it there.
  app.post('/internal/mcp/services/:code/submit', { ...service, bodyLimit: 2048 }, async (req) => {
    const username = await editor(req)
    const { code } = req.params
    const svc = await bffToken()
    const row = await serviceRow(svc, code)
    if (!row) throw new HttpError(404, 'Không tìm thấy thủ tục')
    if (!row.draft || authorOf(row) !== username) throw new HttpError(409, 'Bản nháp này không phải của tài khoản này.')
    const other = (await bundleParts({ gw, token: svc, code })).find((p) => p.kind !== 'thu-tuc')
    if (other) throw new HttpError(409, `Thủ tục còn phần ${PART_LABEL[other.kind]} đang soạn ở Xưởng; gửi duyệt ở Xưởng.`)
    const sent = await submitBundle({ gw, token: svc, code, effectiveFrom: null, user: { username }, now: now ? now() : new Date(), log: req.log })
    // No event kind of its own (the log check allows only 'draft'): a save and a submit both show as «Bản nháp {code}».
    try {
      await mcpEvents.record({ kind: 'draft', username, ref: code })
    } catch (err) {
      req.log.error({ err, detail: err.detail }, 'could not write the MCP event')
    }
    return sent
  })
}
