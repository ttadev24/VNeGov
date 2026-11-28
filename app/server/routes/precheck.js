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
import { checkPrecheck } from '../checklists.js'
import { createCatalog } from '../catalog.js'
import { resultText } from '../precheck.js'
import { speechFor } from '../speech.js'
import { BODY_LIMIT, keysOf, paperInput, serviceCodeOf, wardOf } from './checklists.js'

// The large-text screen reads the next question and the result aloud: the server signs the sentences.
function speechOf({ questions, result }, signer) {
  const next = questions.find((q) => q.answer === null)
  return { ...(next && { question: speechFor(next.question, signer) }), result: speechFor(resultText(result), signer) }
}

export default async function precheckRoutes(app, { gw, bffToken, signer, catalog = createCatalog(gw), now }) {
  const { readPapers } = paperInput(catalog)

  // A check stores nothing and counts nothing: the file stays in the citizen's tab until they save it.
  app.post('/public/precheck/:code/check', { bodyLimit: BODY_LIMIT, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const serviceCode = serviceCodeOf(req.params.code)
    // code in the body is the saved file's own code; the one in the path is the procedure's.
    const { code, wardCode, facts, others, confirmed, papers, ticked, form, unknownPapers } = req.body ?? {}
    wardOf(wardCode)
    const ticks = keysOf(ticked)
    const svc = await bffToken()
    const { readings, types } = await readPapers(papers, svc, req.log)
    const checked = await checkPrecheck({ gw, svc, serviceCode, code, wardCode, facts, others, confirmed, papers: readings, ticked: ticks, form, unknownPapers, catalog: types, now, log: req.log })
    reply.header('Cache-Control', 'no-store')
    return signer && checked.precheck ? { ...checked, speech: speechOf(checked.precheck, signer) } : checked
  })
}
