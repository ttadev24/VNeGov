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
import { PassThrough } from 'node:stream'
import { HttpError, isRecord } from '../forms.js'
import { CODE } from '../designer.js'
import { staffAny, cvOnly } from '../roles.js'
import { extractText } from '../docText.js'
import { ReadError, readMessage } from '../readErrors.js'
import { sketchConfig } from '../agent.js'
import { sketch, revise } from '../workflowSketch.js'
import { MAX_LANES, MAX_STEPS, structureErrors } from '../luong.js'
import { draftView } from '../drafts.js'
import { MAX_DOC_BYTES, DOCX, MAGIC, DOC_KIND, fileName } from './readings.js'

const enc = encodeURIComponent
const SHA = /^[0-9a-f]{64}$/
const MAX_FILES = 5
const PROMPT_MAX = 500
const BODY_LIMIT = 262144
const rate = (max) => ({ max, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username })

const checkCode = (code) => { if (!CODE.test(code)) throw new HttpError(404, 'Không tìm thấy thủ tục') }
export const checkPrompt = (prompt) => {
  const text = typeof prompt === 'string' ? prompt.trim() : ''
  if (!text || text.length > PROMPT_MAX) throw new HttpError(400, `Yêu cầu cần từ 1 đến ${PROMPT_MAX} ký tự`)
  return text
}
const checkHashes = (list, { min = 0 } = {}) => {
  if (!Array.isArray(list) || list.length < min || list.length > MAX_FILES || !list.every((h) => SHA.test(h))) {
    throw new HttpError(400, `Cần từ ${min} đến ${MAX_FILES} tệp nguồn hợp lệ`)
  }
  return [...new Set(list)]
}
export const charsOf = (sources) => sources.reduce((n, s) => n + s.lines.map((l) => l.text).join('\n').length, 0)

/** Keeps the lines of a source file under its hash, so a step can be shown its sentence later; a file stored once stays as it was. */
export async function storeSource({ gw, token, name, doc, user }) {
  await gw(token, '/data/workflow_sources', {
    method: 'POST',
    prefer: 'resolution=ignore-duplicates,return=minimal',
    body: { sha256: doc.sha256, name, lines: doc.lines, created_by: user.username },
  })
}

/** Rows of workflow_sources by hash, in the order asked; an unknown hash is a 400. */
export async function loadSources({ gw, token, hashes }) {
  const rows = await Promise.all(hashes.map(async (h) => (await gw(token, `/data/workflow_sources?sha256=eq.${h}&select=sha256,name,lines`))[0]))
  if (rows.some((r) => !r)) throw new HttpError(400, 'Có tệp nguồn chưa được tải lên')
  return rows
}

export default async function workflowRoutes(app, { gw, bffToken, env, sketchChat, readerConfig: config, providerInfo }) {
  // Registered here, as readings does, so the citizen upload route never takes Word files.
  app.addContentTypeParser(DOCX, { parseAs: 'buffer', bodyLimit: MAX_DOC_BYTES }, (_req, body, done) => done(null, body))

  // shortcut: in memory, so a second BFF process would allow a second sketch; move to the database if the BFF is ever scaled out.
  const sketching = new Set()

  app.post('/api/designer/services/:code/workflow/sources', {
    bodyLimit: MAX_DOC_BYTES,
    preHandler: cvOnly,
    config: { rateLimit: rate(20) },
  }, async (req) => {
    checkCode(req.params.code)
    const docKind = DOC_KIND[String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()]
    if (!Buffer.isBuffer(req.body) || !docKind) throw new HttpError(415, 'Chỉ nhận tệp PDF hoặc Word (.docx)')
    if (!req.body.length) throw new HttpError(400, 'Tệp rỗng')
    if (!req.body.subarray(0, MAGIC[docKind].length).equals(MAGIC[docKind])) throw new HttpError(415, 'Nội dung tệp không khớp với kiểu PDF hoặc Word đã khai')
    let doc
    try {
      doc = await extractText(req.body, docKind, { timeoutMs: config.extractTimeoutMs, maxPages: config.maxPages })
    } catch (err) {
      if (err instanceof ReadError) throw new HttpError(422, err.message)
      throw err
    }
    const name = fileName(req.headers['x-file-name'])
    await storeSource({ gw, token: await bffToken(), name, doc, user: req.user })
    return { sha256: doc.sha256, name, pages: doc.pages, chars: doc.chars, lines: doc.lines.length }
  })

  app.get('/api/designer/workflow/sources/:sha256', { preHandler: staffAny, config: { rateLimit: rate(60) } }, async (req) => {
    if (!SHA.test(req.params.sha256)) throw new HttpError(404, 'Không tìm thấy tệp nguồn')
    const [row] = await gw(await bffToken(), `/data/workflow_sources?sha256=eq.${req.params.sha256}&select=sha256,name,lines`)
    if (!row) throw new HttpError(404, 'Không tìm thấy tệp nguồn')
    return row
  })

  app.get('/api/designer/services/:code/workflow', { preHandler: staffAny, config: { rateLimit: rate(60) } }, async (req) => {
    const { code } = req.params
    checkCode(code)
    const svc = await bffToken()
    const [[approved], [draft]] = await Promise.all([
      gw(svc, `/data/service_workflows?service_code=eq.${enc(code)}&select=body,approved_at`),
      gw(svc, `/data/drafts?kind=eq.quy-trinh&ref=eq.${enc(code)}&status=neq.da-duyet&select=id,kind,ref,body,effective_from,status,drafted_by,approved_by,return_reason,created_at,updated_at&order=updated_at.desc&limit=1`),
    ])
    return {
      approved: approved?.body ?? null,
      approvedAt: approved?.approved_at ?? null,
      draft: draft ? draftView(draft) : null,
    }
  })

  // The provider a run is reading with: the one configured, then Ollama once the chat has fallen back (a `reset` line says which).
  const trackProvider = (chat) => {
    let provider = providerInfo().provider
    return { provider: () => provider, chat: (messages, opts) => chat(messages, { ...opts, onFallback: () => { provider = 'ollama'; opts?.onFallback?.() } }) }
  }

  // One NDJSON stream for sketch and revise: `work(line, signal)` returns the fields of the final `done` line.
  const stream = (req, reply, work) => {
    const user = req.user.username
    if (sketching.has(user)) throw new HttpError(409, 'Đang phác một quy trình')
    sketching.add(user)
    const gone = new AbortController()
    reply.raw.on('close', () => { if (!reply.raw.writableFinished) gone.abort() })
    const out = new PassThrough()
    const line = (obj) => {
      if (!gone.signal.aborted && !out.destroyed && !out.writableEnded) out.write(`${JSON.stringify(obj)}\n`)
    }
    // A sketch that overflows the model gets the sketch sentence; the form reader's own message stays as it is.
    const fail = (code, params) => line({ t: 'error', code, message: readMessage(code === 'too-long' ? 'sketch-too-long' : code, params) })
    reply.header('Cache-Control', 'no-store').header('X-Accel-Buffering', 'no').type('application/x-ndjson').send(out)
    work(line, gone.signal, fail)
      .catch((err) => {
        if (gone.signal.aborted && (err instanceof ReadError || err?.name === 'AbortError')) return
        if (err instanceof ReadError) return fail(err.code, err.params)
        // The message of an unknown error can quote the document or the model's answer, so only its kind is logged.
        req.log.error({ code: err?.code, name: err?.name }, 'workflow sketch failed')
        fail('reading-failed')
      })
      .finally(() => {
        sketching.delete(user)
        out.end()
      })
    return reply
  }

  app.post('/api/designer/services/:code/workflow/sketch', {
    bodyLimit: BODY_LIMIT, preHandler: cvOnly, config: { rateLimit: rate(6) },
  }, async (req, reply) => {
    checkCode(req.params.code)
    const body = isRecord(req.body) ? req.body : {}
    const prompt = checkPrompt(body.prompt)
    const hashes = checkHashes(body.sources, { min: 1 })
    const rows = await loadSources({ gw, token: await bffToken(), hashes })
    const sources = rows.map((r, i) => ({ id: `s${i + 1}`, name: r.name, sha256: r.sha256, lines: r.lines }))
    return stream(req, reply, async (line, signal, fail) => {
      const { maxChars } = sketchConfig(env)
      const chars = charsOf(sources)
      if (chars > maxChars) return fail('too-long', { chars, max: maxChars })
      const run = trackProvider(sketchChat)
      line({ t: 'start', provider: run.provider() })
      const r = await sketch({ prompt, sources, signal, chat: run.chat, onStep: (step) => line({ t: 'step', step }), onReset: () => line({ t: 'reset', provider: run.provider() }) })
      line({ t: 'done', luong: r.luong, errors: structureErrors(r.luong), model: r.model, provider: r.provider, seconds: r.seconds })
    })
  })

  app.post('/api/designer/services/:code/workflow/revise', {
    bodyLimit: BODY_LIMIT, preHandler: cvOnly, config: { rateLimit: rate(6) },
  }, async (req, reply) => {
    checkCode(req.params.code)
    const body = isRecord(req.body) ? req.body : {}
    const { luong } = body
    if (!isRecord(luong) || !Array.isArray(luong.steps) || !Array.isArray(luong.lanes) || !Array.isArray(luong.sources ?? [])) throw new HttpError(400, 'Quy trình không hợp lệ')
    if (luong.steps.length > MAX_STEPS || luong.lanes.length > MAX_LANES) throw new HttpError(400, `Quy trình tối đa ${MAX_STEPS} bước và ${MAX_LANES} làn`)
    const prompt = checkPrompt(body.prompt)
    const known = (luong.sources ?? []).map((s) => s?.sha256)
    const added = checkHashes(body.sources ?? []).filter((h) => !known.includes(h))
    const hashes = [...new Set([...checkHashes(known), ...added])]
    if (hashes.length > MAX_FILES) throw new HttpError(400, `Tối đa ${MAX_FILES} tệp nguồn cho một quy trình`)
    const rows = await loadSources({ gw, token: await bffToken(), hashes })
    // A source keeps the id the workflow gave it; a new one takes the next free sN.
    const taken = new Set((luong.sources ?? []).map((s) => s.id))
    let n = 0
    const sources = rows.map((r) => {
      let id = (luong.sources ?? []).find((s) => s.sha256 === r.sha256)?.id
      while (!id) { n += 1; if (!taken.has(`s${n}`)) { id = `s${n}`; taken.add(id) } }
      return { id, name: r.name, sha256: r.sha256, lines: r.lines }
    })
    return stream(req, reply, async (line, signal, fail) => {
      const { maxChars } = sketchConfig(env)
      const chars = charsOf(sources)
      if (chars > maxChars) return fail('too-long', { chars, max: maxChars })
      const run = trackProvider(sketchChat)
      line({ t: 'start', provider: run.provider() })
      const r = await revise({ luong, prompt, sources, signal, chat: run.chat })
      line({ t: 'done', luong: r.luong, errors: structureErrors(r.luong), refused: r.refused, model: r.model, provider: r.provider, seconds: r.seconds })
    })
  })
}
