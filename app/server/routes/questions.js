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
import { normalizeCode } from '../codes.js'
import { speechFor } from '../speech.js'
import { submitQuestion, publicView, citizenReply } from '../questions.js'

const NOT_FOUND = 'Không tìm thấy câu hỏi với mã này'

const questionCode = (raw) => {
  const code = normalizeCode(raw)
  if (!code?.startsWith('HD-')) throw new HttpError(404, NOT_FOUND)
  return code
}

export default async function questionRoutes(app, { gw, bffToken, signer, now }) {
  // A usage count is not worth losing the citizen's question over.
  async function countUse(req, svc, serviceCode) {
    try {
      await gw(svc, '/data/usage_events', { method: 'POST', body: { kind: 'gui-can-bo', service_code: serviceCode ?? null, ward_code: null } })
    } catch (err) {
      req.log.warn({ err, detail: err.detail }, 'usage event not recorded')
    }
  }

  app.post('/public/questions', { bodyLimit: 8192, config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req) => {
    const { question, context } = req.body ?? {}
    const svc = await bffToken()
    const made = await submitQuestion({ gw, token: svc, question, context, now, log: req.log })
    await countUse(req, svc, context?.serviceCode)
    return made
  })

  app.get('/public/questions/:code', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const view = await publicView({ gw, token: await bffToken(), code: questionCode(req.params.code) })
    if (!view) throw new HttpError(404, NOT_FOUND)
    reply.header('Cache-Control', 'no-store')
    // The server decides what may be spoken; the browser only asks for it.
    return view.answer && signer ? { ...view, answer: { ...view.answer, speech: speechFor(view.answer.text, signer) } } : view
  })

  app.post('/public/questions/:code/reply', { bodyLimit: 4096, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const code = questionCode(req.params.code)
    const svc = await bffToken()
    await citizenReply({ gw, token: svc, code, text: req.body?.text, now, log: req.log })
    reply.header('Cache-Control', 'no-store')
    return publicView({ gw, token: svc, code })
  })
}
