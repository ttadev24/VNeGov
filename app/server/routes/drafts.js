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
import { HttpError, isCalendarDate } from '../forms.js'
import { cvOnly, ldOnly, staffAny } from '../roles.js'
import { CODE } from '../designer.js'
import { checkBundle, submitBundle, resetDraft, approveBundle, returnBundle } from '../bundles.js'
import { createDraft, updateDraft, submitDraft, approveDraft, returnDraft, loadDraft, listDrafts, STATUSES } from '../drafts.js'

// A rule set or a procedure with its fields is far larger than a question's answer.
const BODY_LIMIT = 262144

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const codeOf = (req) => {
  if (!CODE.test(req.params.code)) throw new HttpError(400, 'Mã thủ tục không hợp lệ')
  return req.params.code
}
const bundleOf = (req) => {
  if (!UUID.test(req.params.id)) throw new HttpError(400, 'Mã gói không hợp lệ')
  return req.params.id
}
// A part of a bundle moves with its bundle: approve and return go through /api/bundles/:id/*.
const notBundled = (row) => {
  if (row.bundle) throw new HttpError(409, 'Bản thảo thuộc một gói, hãy duyệt hoặc trả cả gói.')
  return row
}
const dateOf = (v) => {
  if (v != null && !isCalendarDate(v)) throw new HttpError(400, 'Ngày hiệu lực không hợp lệ')
  return v ?? undefined
}

export default async function draftRoutes(app, { gw, bffToken, sync, putFile, recheck, now = () => new Date() }) {
  app.post('/api/drafts', { preHandler: cvOnly, bodyLimit: BODY_LIMIT }, async (req) => {
    const { kind, ref, body, effectiveFrom } = req.body ?? {}
    return createDraft({ gw, token: await bffToken(), kind, ref, body, effectiveFrom, user: req.user, now: now() })
  })

  app.put('/api/drafts/:id', { preHandler: cvOnly, bodyLimit: BODY_LIMIT }, async (req) => {
    const svc = await bffToken()
    const row = await loadDraft(gw, svc, req.params.id)
    return updateDraft({ gw, token: svc, row, body: req.body?.body, effectiveFrom: req.body?.effectiveFrom, user: req.user, now: now() })
  })

  app.post('/api/drafts/:id/submit', { preHandler: cvOnly }, async (req) => {
    const svc = await bffToken()
    const row = notBundled(await loadDraft(gw, svc, req.params.id))
    return submitDraft({ gw, token: svc, row, user: req.user, now: now(), log: req.log })
  })

  app.post('/api/drafts/:id/approve', { preHandler: ldOnly }, async (req) => {
    const svc = await bffToken()
    const row = notBundled(await loadDraft(gw, svc, req.params.id))
    return approveDraft({ gw, token: svc, row, user: req.user, now: now(), sync, putFile, log: req.log, onRulesLive: recheck })
  })

  app.post('/api/drafts/:id/return', { preHandler: ldOnly, bodyLimit: 4096 }, async (req) => {
    const svc = await bffToken()
    const row = notBundled(await loadDraft(gw, svc, req.params.id))
    return returnDraft({ gw, token: svc, row, reason: req.body?.reason, part: req.body?.part ?? null, log: req.log })
  })

  app.get('/api/drafts', { preHandler: staffAny }, async (req) => {
    const { status } = req.query ?? {}
    if (status !== undefined && !STATUSES.includes(status)) throw new HttpError(400, 'Trạng thái không hợp lệ')
    return listDrafts({ gw, token: await bffToken(), status })
  })

  app.get('/api/designer/services/:code/check', { preHandler: staffAny }, async (req) => {
    const code = codeOf(req)
    return checkBundle({ gw, token: await bffToken(), code, now: now(), effectiveFrom: dateOf(req.query?.effectiveFrom), user: req.user })
  })

  app.post('/api/designer/services/:code/submit', { preHandler: cvOnly }, async (req) => {
    const code = codeOf(req)
    const effectiveFrom = req.body?.effectiveFrom ?? null
    dateOf(effectiveFrom)
    return submitBundle({ gw, token: await bffToken(), code, effectiveFrom, user: req.user, now: now(), log: req.log })
  })

  app.post('/api/designer/services/:code/reset', { preHandler: cvOnly }, async (req, reply) => {
    await resetDraft({ gw, token: await bffToken(), code: codeOf(req) })
    return reply.code(204).send()
  })

  app.post('/api/bundles/:id/approve', { preHandler: ldOnly }, async (req) => {
    const bundle = bundleOf(req)
    return approveBundle({ gw, token: await bffToken(), bundle, user: req.user, now: now(), sync, putFile, log: req.log, onRulesLive: recheck })
  })

  app.post('/api/bundles/:id/return', { preHandler: ldOnly, bodyLimit: 4096 }, async (req) => {
    const bundle = bundleOf(req)
    return returnBundle({ gw, token: await bffToken(), bundle, reason: req.body?.reason, part: req.body?.part ?? null, log: req.log })
  })
}
