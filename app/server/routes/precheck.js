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
import { checkPrecheck, cleanFacts, loadProcedure } from '../checklists.js'
import { createCatalog } from '../catalog.js'
import { HttpError } from '../forms.js'
import { cleanOthers, cleanUnknownPapers, precheckFields, precheckReady, questionsOf, resultText } from '../precheck.js'
import { fillForm, guessFacts, officePreview } from '../precheckAi.js'
import { speechFor } from '../speech.js'
import { pathText } from '../basisPath.js'
import { BODY_LIMIT, keysOf, paperInput, serviceCodeOf, wardOf } from './checklists.js'

// As many sentences, as long, as the page keeps of a session.
const MAX_SAID = 20
const MAX_SENTENCE = 500

function saidOf(said) {
  if (!Array.isArray(said) || said.length > MAX_SAID || !said.every((s) => typeof s === 'string' && s.length <= MAX_SENTENCE)) {
    throw new HttpError(400, 'Lời kể không hợp lệ')
  }
  return said
}

// A path is an extra: one that cannot be made ready for reading stays silent, and the check goes out all the same.
function spokenPaths(paths, signer, log) {
  return Object.fromEntries(paths.flatMap(({ key, steps }) => {
    try {
      return [[key, speechFor(pathText(steps), signer)]]
    } catch (err) {
      log.error({ err, key }, 'basis path not made ready for reading aloud')
      return []
    }
  }))
}

// The large-text screen reads the next question, the result and the path of a paper aloud: the server signs the sentences.
function speechOf({ questions, result, paths = [] }, signer, log) {
  const next = questions.find((q) => q.answer === null)
  return { ...(next && { question: speechFor(next.question, signer) }), result: speechFor(resultText(result), signer), paths: spokenPaths(paths, signer, log) }
}

export default async function precheckRoutes(app, { gw, bffToken, chat, signer, catalog = createCatalog(gw), now }) {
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
    return signer && checked.precheck ? { ...checked, speech: speechOf(checked.precheck, signer, req.log) } : checked
  })

  // A guess or a filled cell is only a suggestion the citizen confirms: nothing is stored, and a model that is down is no error.
  const suggestion = (name, answer) => app.post(`/public/precheck/:code/${name}`, { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const serviceCode = serviceCodeOf(req.params.code)
    const said = saidOf(req.body?.said)
    const { service, ruleSet } = await loadProcedure({ gw, svc: await bffToken(), serviceCode })
    if (!precheckReady(service, ruleSet)) throw new HttpError(404, 'Thủ tục này chưa kiểm trước hồ sơ được')
    reply.header('Cache-Control', 'no-store')
    return answer({ service, ruleSet, said, log: req.log })
  })
  suggestion('guess', ({ ruleSet, said, log }) => guessFacts({ chat, questions: questionsOf(ruleSet), said, log }))
  suggestion('fill', ({ service, said, log }) => fillForm({ chat, fields: precheckFields(service), said, log }))

  // What the department would see of the file, with names hidden. Nothing is read from a form value and nothing is stored.
  app.post('/public/precheck/:code/preview', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const serviceCode = serviceCodeOf(req.params.code)
    const { facts, others, unknownPapers } = req.body ?? {}
    const { service, ruleSet } = await loadProcedure({ gw, svc: await bffToken(), serviceCode })
    if (!precheckReady(service, ruleSet)) throw new HttpError(404, 'Thủ tục này chưa kiểm trước hồ sơ được')
    const clean = {
      facts: cleanFacts(facts ?? {}, ruleSet),
      others: cleanOthers(others ?? {}, { facts: questionsOf(ruleSet) }),
      unknownPapers: cleanUnknownPapers(unknownPapers ?? []),
    }
    reply.header('Cache-Control', 'no-store')
    return officePreview({ chat, ruleSet, ...clean, log: req.log })
  })
}
