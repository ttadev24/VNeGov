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
import { cvOnly, ldOnly, staffAny } from '../roles.js'
import { createDraft, updateDraft, submitDraft, approveDraft, returnDraft, loadDraft, listDrafts, STATUSES } from '../drafts.js'

// A rule set or a procedure with its fields is far larger than a question's answer.
const BODY_LIMIT = 262144

export default async function draftRoutes(app, { gw, bffToken, sync, putFile, now = () => new Date() }) {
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
    const row = await loadDraft(gw, svc, req.params.id)
    return submitDraft({ gw, token: svc, row, user: req.user, now: now(), log: req.log })
  })

  app.post('/api/drafts/:id/approve', { preHandler: ldOnly }, async (req) => {
    const svc = await bffToken()
    const row = await loadDraft(gw, svc, req.params.id)
    return approveDraft({ gw, token: svc, row, user: req.user, now: now(), sync, putFile, log: req.log })
  })

  app.post('/api/drafts/:id/return', { preHandler: ldOnly, bodyLimit: 4096 }, async (req) => {
    const svc = await bffToken()
    const row = await loadDraft(gw, svc, req.params.id)
    return returnDraft({ gw, token: svc, row, reason: req.body?.reason, log: req.log })
  })

  app.get('/api/drafts', { preHandler: staffAny }, async (req) => {
    const { status } = req.query ?? {}
    if (status !== undefined && !STATUSES.includes(status)) throw new HttpError(400, 'Trạng thái không hợp lệ')
    return listDrafts({ gw, token: await bffToken(), status })
  })
}

