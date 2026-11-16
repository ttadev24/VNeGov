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
import { cvOnly } from '../roles.js'
import { loadQuestion } from '../questions.js'
import { enterClarify, markClear, closeQuestion } from '../clarify.js'

export default async function clarifyRoutes(app, { gw, bffToken, now = () => new Date() }) {
  app.post('/api/questions/:id/clarify', { preHandler: cvOnly }, async (req) => {
    const svc = await bffToken()
    const row = await loadQuestion(gw, svc, req.params.id)
    return enterClarify({ gw, token: svc, row, username: req.user.username, from: 'dang-soan', log: req.log })
  })

  app.post('/api/questions/:id/clear', { preHandler: cvOnly }, async (req) => {
    const svc = await bffToken()
    const row = await loadQuestion(gw, svc, req.params.id)
    return markClear({ gw, token: svc, row, now, log: req.log })
  })

  app.post('/api/questions/:id/close', { preHandler: cvOnly, bodyLimit: 4096 }, async (req) => {
    const svc = await bffToken()
    const row = await loadQuestion(gw, svc, req.params.id)
    return closeQuestion({ gw, token: svc, row, reason: req.body?.reason, now, log: req.log })
  })
}
