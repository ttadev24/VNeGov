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
import { HttpError, isRecord } from '../forms.js'
import { CODE } from '../designer.js'
import { staffAny } from '../roles.js'
import { TRIAL_SAMPLES } from '../trialJobs.js'
import { startTrial, choose, cancel, readTrial, latestTrial, trialSources } from '../trialRun.js'
import { contentHash } from '../knowledge.js'
import { fileName } from './readings.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
// Dropped papers: the citizen upload types without plain text, which no paper is.
const FILE_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
const MAX_FILE_IDS = 5
const rate = (max) => ({ max, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username })

const checkCode = (code) => { if (!CODE.test(code)) throw new HttpError(404, 'Không tìm thấy thủ tục') }
const checkId = (id) => { if (!UUID.test(id)) throw new HttpError(404, 'Không tìm thấy lượt chạy thử') }

export default async function trialRoutes(app, { gw, bffToken, trialFiles: files, chat, localChat, visionChat, now }) {
  // The chat functions only: runAiStep and the sample reader are the orchestrator's defaults.
  const jobs = { chat, localChat, visionChat }
  const run = (extra) => ({ gw, files, jobs, now, log: app.log, ...extra })

  app.get('/api/designer/trial-samples', { preHandler: staffAny }, async () => TRIAL_SAMPLES.map(({ id, name, papers, facts }) => ({ id, name, papers, facts: facts ?? {} })))

  app.post('/api/designer/trial-files', { preHandler: staffAny, config: { rateLimit: rate(10) } }, async (req) => {
    const type = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
    if (!Buffer.isBuffer(req.body) || !FILE_TYPES.has(type)) throw new HttpError(415, 'Chỉ nhận tệp PDF hoặc ảnh (PNG, JPEG, WebP)')
    if (!req.body.length) throw new HttpError(400, 'Tệp rỗng')
    return { id: files.put(req.user.username, { name: fileName(req.headers['x-file-name']), type, buf: req.body }) }
  })

  app.post('/api/designer/services/:code/trials', { preHandler: staffAny, config: { rateLimit: rate(10) } }, async (req, reply) => {
    checkCode(req.params.code)
    const body = isRecord(req.body) ? req.body : {}
    const { sample, fileIds } = body
    if (fileIds !== undefined && (!Array.isArray(fileIds) || fileIds.length > MAX_FILE_IDS || !fileIds.every((f) => typeof f === 'string'))) {
      throw new HttpError(400, 'Tệp không còn, thả lại')
    }
    const { id } = await startTrial(run({ token: await bffToken(), code: req.params.code, user: req.user, sample, fileIds, facts: body.facts }))
    return reply.code(202).send({ id })
  })

  // What a run of this procedure would play now: the step draws its chart and facts from it, the workshop asks for `latest` by its hash.
  app.get('/api/designer/services/:code/trials/source', { preHandler: staffAny }, async (req, reply) => {
    checkCode(req.params.code)
    const { luong, ruleSet } = await trialSources({ gw, token: await bffToken(), code: req.params.code })
    if (!luong) return reply.code(204).send()
    return { luong, luongHash: contentHash(luong), facts: Array.isArray(ruleSet?.facts) ? ruleSet.facts : [] }
  })

  // Before `/trials/:id`, so `latest` is never read as a run id.
  app.get('/api/designer/services/:code/trials/latest', { preHandler: staffAny }, async (req, reply) => {
    checkCode(req.params.code)
    const latest = await latestTrial({ gw, token: await bffToken(), code: req.params.code, luongHash: req.query.hash })
    return latest ?? reply.code(204).send()
  })

  app.get('/api/designer/trials/:id', { preHandler: staffAny }, async (req) => {
    checkId(req.params.id)
    return readTrial({ gw, token: await bffToken(), id: req.params.id, files, now })
  })

  app.post('/api/designer/trials/:id/choose', { preHandler: staffAny }, async (req) => {
    checkId(req.params.id)
    const branch = isRecord(req.body) ? req.body.branch : undefined
    if (typeof branch !== 'string' || !branch) throw new HttpError(400, 'Nhánh không có ở bước này')
    return (await choose(run({ token: await bffToken(), id: req.params.id, user: req.user, branch }))).state
  })

  app.delete('/api/designer/trials/:id', { preHandler: staffAny }, async (req, reply) => {
    checkId(req.params.id)
    await cancel({ gw, token: await bffToken(), id: req.params.id, user: req.user, files, now })
    return reply.code(204).send()
  })
}
