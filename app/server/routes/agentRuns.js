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
import { createHash } from 'node:crypto'
import { PassThrough } from 'node:stream'
import { HttpError, isRecord } from '../forms.js'
import { CODE, JURISDICTIONS } from '../designer.js'
import { todayVN } from '../lawTime.js'
import { KIND_ORDER } from '../bundles.js'
import { staffAny, cvOnly } from '../roles.js'
import { getAgent, getSkill, listAgents } from '../agent/registry.js'
import { replayAndFollow } from '../agent/runStore.js'
import * as script from '../agent/script.js'
import { lookupService } from './designer.js'
import { checkPrompt } from './workflow.js'
import { MAX_DOC_BYTES, DOCX, MAGIC, DOC_KIND, fileName } from './readings.js'

const enc = encodeURIComponent
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SEQ = /^\d{1,15}$/
const AGENT = 'dung-thu-tuc'
const LABELS = new Set(['to-khai', 'quy-trinh', 'quyet-dinh'])
const MAX_FILES = 5
const NAME_MAX = 300
const STEP_MAX = 64
const BODY_LIMIT = 16384
const PING_MS = 15_000
const RETENTION_DAYS = 90
const ENDED = new Set(['xong', 'loi', 'huy'])
// A stream has nothing more to send once the run stopped or waits for the officer; it ends on these events as they come.
const QUIET = new Set(['xong', 'loi', 'huy', 'cho'])
const LAST = new Set(['run.done', 'run.error', 'run.cancel', 'ask'])
const RUN_COLUMNS = 'id,service_code,created_by,status,ended_at'
const BUSY = 'Đang có một lượt chạy cho thủ tục này'
const IN_REVIEW = 'Thủ tục có phần đang chờ duyệt'
const NOT_FOUND = 'Không tìm thấy lượt chạy'
const UNKNOWN_CODE = 'Mã này chưa có trong danh mục quốc gia. Bạn nhập tên thủ tục và nơi nộp rồi chạy lại.'
const rate = (max) => ({ max, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username })
// A database error can quote what it refused, so a log line keeps only the kind of an error.
const errorOf = (err) => ({ errName: err?.name, status: err?.status })
const sha256 = (body) => createHash('sha256').update(body).digest('hex')
const seqFrom = (value) => (SEQ.test(String(value ?? '')) ? Number(value) : 0)
const frame = (event) => `id: ${event.seq}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`

/** AGENT_RUN_RETENTION_DAYS as a whole number of days from 1, else 90: a wrong value must never delete every run. */
export function retentionDays(env, log) {
  const raw = env.AGENT_RUN_RETENTION_DAYS
  if (raw === undefined) return RETENTION_DAYS
  if (/^\d+$/.test(raw) && Number(raw) >= 1 && Number.isSafeInteger(Number(raw))) return Number(raw)
  log.warn({ value: raw }, `AGENT_RUN_RETENTION_DAYS is not a whole number of days from 1, keeping runs ${RETENTION_DAYS} days`)
  return RETENTION_DAYS
}

/** Deletes the runs older than `days` that no submitted bundle holds; resolves the number deleted. */
export const pruneRuns = ({ gw, token, days }) => gw(token, '/data/rpc/prune_agent_runs', { method: 'POST', body: { p_days: days } })

export default async function agentRunRoutes(app, {
  gw, bffToken, putFile, snapshots, now, readerChat, sketchChat, localChat, providerInfo, agentRuns, agentRunner = script, agentTools, agentPingMs = PING_MS,
}) {
  // Registered here, as readings does, so the citizen upload route never takes Word files.
  app.addContentTypeParser(DOCX, { parseAs: 'buffer', bodyLimit: MAX_DOC_BYTES }, (_req, body, done) => done(null, body))

  const { store, files } = agentRuns
  // shortcut: in memory, so a second BFF process would allow a second run; move to the database if the BFF is ever scaled out.
  // The (officer, procedure) pairs between the check for an active run and the write that makes one.
  const reserved = new Set()
  // The runs this process is running, by id: cancel aborts them, and a second answer or retry of one is refused.
  const controllers = new Map()

  app.get('/api/agents', { preHandler: staffAny }, async () => listAgents())

  app.get('/api/agents/skills/:name', { preHandler: staffAny }, async (req) => {
    const skill = getSkill(req.params.name)
    if (!skill) throw new HttpError(404, 'Không tìm thấy kỹ năng')
    return { name: skill.name, body: skill.body, sha256: skill.sha256 }
  })

  const checkCode = (code) => { if (!CODE.test(code)) throw new HttpError(404, 'Không tìm thấy thủ tục') }
  // A run lost with the last process is ended at the start; until then a new run or a steer could be taken for lost.
  const checkReady = () => { if (!agentRuns.ready) throw new HttpError(503, 'Hệ thống đang khởi động, bạn thử lại sau ít phút') }

  const reserve = (user, code) => {
    const key = `${user}\n${code}`
    if (reserved.has(key)) throw new HttpError(409, BUSY)
    reserved.add(key)
    return key
  }

  async function refuseBusy(token, user, code, except) {
    const others = except ? `&id=neq.${enc(except)}` : ''
    const active = await gw(token, `/data/agent_runs?service_code=eq.${enc(code)}&created_by=eq.${enc(user)}&status=in.(chay,cho)${others}&select=id&limit=1`)
    if (active.length) throw new HttpError(409, BUSY)
  }

  async function refuseInReview(token, code) {
    const waiting = await gw(token, `/data/drafts?ref=eq.${enc(code)}&status=eq.cho-duyet&kind=in.(${KIND_ORDER.join(',')})&select=id&limit=1`)
    if (waiting.length) throw new HttpError(409, IN_REVIEW)
  }

  // Without a snapshot or a row, the lookup step can make the procedure only from the name and place typed.
  async function refuseUnknown(token, code) {
    if (!(await lookupService({ gw, token, snapshots, code, asOf: todayVN(now?.()) }))) throw new HttpError(400, UNKNOWN_CODE)
  }

  async function findRun(id) {
    if (!UUID.test(id)) throw new HttpError(404, NOT_FOUND)
    const [run] = await gw(await bffToken(), `/data/agent_runs?id=eq.${enc(id)}&select=${RUN_COLUMNS}`)
    if (!run) throw new HttpError(404, NOT_FOUND)
    return run
  }

  async function ownRun(req) {
    const run = await findRun(req.params.id)
    if (run.created_by !== req.user.username) throw new HttpError(403, 'Chỉ người chạy lượt này mới làm được việc này')
    checkReady()
    return run
  }

  /** Moves the run from the status it was seen in to `status` in one write; false when it had moved on meanwhile. */
  async function claim(run, status, endedAt = ENDED.has(status) ? new Date().toISOString() : null) {
    const rows = await gw(await bffToken(), `/data/agent_runs?id=eq.${enc(run.id)}&status=eq.${enc(run.status)}`, {
      method: 'PATCH', prefer: 'return=representation', body: { status, ended_at: endedAt },
    })
    return Array.isArray(rows) && rows.length === 1
  }

  const runArgs = (user, code, signal, run) => ({
    store, files, run, agent: getAgent(AGENT), log: app.log, ...(agentTools && { tools: agentTools }),
    ctx: { gw, bffToken, putFile, snapshots, now, user, code, signal, files, chat: { reader: readerChat, sketch: sketchChat, local: localChat } },
  })

  /** Lets go of the run's controller once the runner settles; the runner writes its own failures, so a rejection is only logged. */
  const follow = (runId, controller, work) => work
    .catch((err) => app.log.error({ runId, ...errorOf(err) }, 'agent run failed'))
    .finally(() => { if (controllers.get(runId) === controller) controllers.delete(runId) })

  app.post('/api/designer/agent/files', {
    bodyLimit: MAX_DOC_BYTES,
    preHandler: cvOnly,
    config: { rateLimit: rate(20) },
  }, async (req) => {
    const docKind = DOC_KIND[String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()]
    if (!Buffer.isBuffer(req.body) || !docKind) throw new HttpError(415, 'Chỉ nhận tệp PDF hoặc Word (.docx)')
    if (!req.body.length) throw new HttpError(400, 'Tệp rỗng')
    if (!req.body.subarray(0, MAGIC[docKind].length).equals(MAGIC[docKind])) throw new HttpError(415, 'Nội dung tệp không khớp với kiểu PDF hoặc Word đã khai')
    const label = req.headers['x-file-label']
    if (!LABELS.has(label)) throw new HttpError(400, 'Nhãn tệp phải là to-khai, quy-trinh hoặc quyet-dinh')
    const name = fileName(req.headers['x-file-name'])
    const id = files.put({ name, label, body: req.body, docKind, user: req.user.username })
    return { id, name, label }
  })

  app.post('/api/designer/services/:code/agent/runs', {
    bodyLimit: BODY_LIMIT, preHandler: cvOnly, config: { rateLimit: rate(6) },
  }, async (req, reply) => {
    const { code } = req.params
    checkCode(code)
    checkReady()
    const body = isRecord(req.body) ? req.body : {}
    const prompt = checkPrompt(body.prompt)
    if (body.name !== undefined && (typeof body.name !== 'string' || body.name.length > NAME_MAX)) throw new HttpError(400, `Tên thủ tục cần dưới ${NAME_MAX} ký tự`)
    const name = body.name?.trim()
    if (body.jurisdiction !== undefined && !JURISDICTIONS.includes(body.jurisdiction)) throw new HttpError(400, 'Nơi nộp phải là "noi-cu-tru" hoặc "bat-ky"')
    const list = body.files ?? []
    if (!Array.isArray(list) || list.length > MAX_FILES || !list.every((f) => isRecord(f) && typeof f.id === 'string')) throw new HttpError(400, `Cần từ 0 đến ${MAX_FILES} tệp`)
    const user = req.user
    const held = [...new Set(list.map((f) => f.id))].map((id) => ({ id, file: files.get(id, user.username) }))
    if (held.some((h) => !h.file)) throw new HttpError(400, 'Tệp đã hết hạn giữ, hãy thả lại tệp')

    // Taken before the first await, so two tabs asking at once cannot both pass the check below.
    const key = reserve(user.username, code)
    let run
    try {
      const token = await bffToken()
      await refuseBusy(token, user.username, code)
      await refuseInReview(token, code)
      if (!(name && JURISDICTIONS.includes(body.jurisdiction))) await refuseUnknown(token, code)
      const { model, provider } = providerInfo()
      run = await store.create({
        code, agent: AGENT, user, prompt, model, provider,
        files: held.map(({ file }) => ({ name: file.name, label: file.label, sha256: sha256(file.body) })),
      })
    } finally {
      // From here the run row, running, is what keeps a second run out.
      reserved.delete(key)
    }
    const controller = new AbortController()
    controllers.set(run.id, controller)
    const input = { code, prompt, ...(name && { name }), ...(body.jurisdiction && { jurisdiction: body.jurisdiction }), files: held.map(({ id, file }) => ({ id, label: file.label })) }
    // «Phác lại từ đầu» is only ever the officer's answer to the run's ask, so no mode is passed here.
    follow(run.id, controller, agentRunner.startRun({ ...runArgs(user, code, controller.signal, run), input }))
    return reply.code(202).send({ runId: run.id })
  })

  /**
   * Takes a run of the officer from one of the statuses `from` to running and hands it to `work`. Answers once the runner
   * has written its first event; a runner that refuses before that gets the run its status back and its error to the page.
   */
  async function steer(req, reply, run, { from, refused, oneActive, work }) {
    if (!from.includes(run.status) || controllers.has(run.id)) throw new HttpError(409, refused)
    const user = req.user
    const code = run.service_code
    const key = oneActive ? reserve(user.username, code) : null
    // Set before the claim, so a cancel that comes before the runner starts still stops it.
    const controller = new AbortController()
    controllers.set(run.id, controller)
    try {
      if (oneActive) {
        const token = await bffToken()
        await refuseBusy(token, user.username, code, run.id)
        await refuseInReview(token, code)
      }
      if (!(await claim(run, 'chay'))) throw new HttpError(409, refused)
    } catch (err) {
      controllers.delete(run.id)
      throw err
    } finally {
      if (key) reserved.delete(key)
    }
    let off
    const started = new Promise((resolve) => { off = store.subscribe(run.id, () => resolve()) })
    const outcome = agentRunner[work.name]({ ...runArgs(user, code, controller.signal, { ...run, status: 'chay' }), ...work.args }).then(() => null, (err) => err)
    const early = await Promise.race([started.then(() => null), outcome])
    off()
    if (early) {
      try {
        await gw(await bffToken(), `/data/agent_runs?id=eq.${enc(run.id)}&status=eq.chay`, { method: 'PATCH', prefer: 'return=minimal', body: { status: run.status, ended_at: run.ended_at ?? null } })
      } catch (err) {
        app.log.error({ runId: run.id, ...errorOf(err) }, 'agent run status not given back')
      } finally {
        controllers.delete(run.id)
      }
      throw early
    }
    follow(run.id, controller, outcome.then((err) => { if (err) throw err }))
    return reply.code(202).send({ ok: true })
  }

  const steerRoute = { bodyLimit: BODY_LIMIT, preHandler: cvOnly }

  app.post('/api/designer/agent/runs/:id/answer', { ...steerRoute, config: { rateLimit: rate(20) } }, async (req, reply) => {
    const run = await ownRun(req)
    const { choice } = isRecord(req.body) ? req.body : {}
    if (typeof choice !== 'string' || !choice || choice.length > STEP_MAX) throw new HttpError(400, 'Lựa chọn không hợp lệ')
    return steer(req, reply, run, { from: ['cho'], refused: 'Lượt chạy không chờ câu trả lời', work: { name: 'answerRun', args: { choice } } })
  })

  app.post('/api/designer/agent/runs/:id/retry', { ...steerRoute, config: { rateLimit: rate(6) } }, async (req, reply) => {
    const run = await ownRun(req)
    const { step } = isRecord(req.body) ? req.body : {}
    if (typeof step !== 'string' || !step || step.length > STEP_MAX) throw new HttpError(400, 'Thiếu việc cần thử lại')
    return steer(req, reply, run, { from: ['xong', 'loi'], refused: 'Chỉ thử lại được khi lượt chạy đã dừng', oneActive: true, work: { name: 'retryStep', args: { step } } })
  })

  app.post('/api/designer/agent/runs/:id/messages', { ...steerRoute, config: { rateLimit: rate(6) } }, async (req, reply) => {
    const run = await ownRun(req)
    const prompt = checkPrompt((isRecord(req.body) ? req.body : {}).prompt)
    return steer(req, reply, run, { from: ['xong', 'loi'], refused: 'Lượt chạy chưa xong', oneActive: true, work: { name: 'reviseRun', args: { prompt } } })
  })

  app.post('/api/designer/agent/runs/:id/cancel', { ...steerRoute, config: { rateLimit: rate(20) } }, async (req, reply) => {
    const run = await ownRun(req)
    const abort = () => {
      const live = controllers.get(run.id)
      // The runner writes run.cancel itself once its step has stopped.
      live?.abort()
      return Boolean(live)
    }
    if (abort()) return reply.code(202).send({ ok: true })
    // A waiting run has no runner to stop, nor has one left running by a process that is gone: the route ends it.
    if (!['cho', 'chay'].includes(run.status) || !(await claim(run, 'huy'))) {
      // An answer or a retry may have taken the run meanwhile; then it is that runner to stop.
      if (abort()) return reply.code(202).send({ ok: true })
      throw new HttpError(409, 'Lượt chạy đã dừng')
    }
    await store.append(run.id, 'run.cancel', {})
    return reply.code(202).send({ ok: true })
  })

  app.get('/api/designer/services/:code/agent/runs', { preHandler: staffAny, config: { rateLimit: rate(60) } }, async (req) => {
    checkCode(req.params.code)
    return store.list(req.params.code, req.query.limit)
  })

  app.get('/api/designer/agent/runs/:id/events', { preHandler: staffAny, config: { rateLimit: rate(60) } }, async (req, reply) => {
    const run = await findRun(req.params.id)
    const after = seqFrom(req.headers['last-event-id'] ?? req.query.after)
    const out = new PassThrough()
    let stop = null
    let closed = false
    let live = false
    let last = null
    const finish = () => {
      if (closed) return
      closed = true
      clearInterval(ping)
      stop?.()
      out.end()
    }
    const write = (text) => {
      if (closed || out.destroyed || out.writableEnded) throw new Error('agent run stream closed')
      out.write(text)
    }
    // A failed write ends the response here: the store only stops calling a follower whose send throws.
    const send = (event) => {
      try {
        write(frame(event))
      } catch (err) {
        finish()
        throw err
      }
      last = event.type
      if (live && LAST.has(last)) finish()
    }
    const ping = setInterval(() => {
      try {
        write(': ping\n\n')
      } catch {
        finish()
      }
    }, agentPingMs).unref()
    reply.raw.on('close', finish)
    reply.header('Cache-Control', 'no-store').header('X-Accel-Buffering', 'no').type('text/event-stream').send(out)
    replayAndFollow(store, run.id, after, send).then(async (stopFollowing) => {
      stop = stopFollowing
      live = true
      if (closed) return stopFollowing()
      // The last event sent closes the stream too: a run's status is written only after its last event.
      if (LAST.has(last)) return finish()
      const [now] = await gw(await bffToken(), `/data/agent_runs?id=eq.${enc(run.id)}&select=status`)
      if (!now || QUIET.has(now.status)) finish()
    }).catch((err) => {
      // A reader who left mid-replay makes the next send throw: that is the end of the stream, not a fault.
      if (!closed) req.log.error({ runId: run.id, ...errorOf(err) }, 'agent run stream failed')
      finish()
    })
    return reply
  })
}
