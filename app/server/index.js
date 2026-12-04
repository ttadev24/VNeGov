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
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import rateLimit from '@fastify/rate-limit'
import websocket from '@fastify/websocket'
import { GENERIC_ERROR, HttpError } from './forms.js'
import * as platform from './platform.js'
import { createCatalog } from './catalog.js'
import * as agent from './agent.js'
import { seed } from './seed.js'
import { embed, retrieve, syncChunks } from './rag.js'
import { promoteDueVersions, promoteDueParts, backgroundSync } from './versions.js'
import { storeBlank } from './toKhai.js'
import publicRoutes, { createAnswerer } from './routes/public.js'
import mcpRoutes from './routes/mcp.js'
import mcpStaffRoutes from './routes/mcpStaff.js'
import checklistRoutes from './routes/checklists.js'
import precheckRoutes from './routes/precheck.js'
import questionRoutes from './routes/questions.js'
import clarifyRoutes from './routes/clarify.js'
import draftRoutes from './routes/drafts.js'
import knowledgeRoutes from './routes/knowledge.js'
import { deployInBackground } from './workflow.js'
import formRoutes from './routes/forms.js'
import { checklistTtlDays, purgeChecklists } from './checklists.js'
import { recheckChecklists } from './recheck.js'
import { catalogOf } from './paperCatalog.js'
import { oneAtATime, purgeQuestionMessages, sweepQuestions, sweepSeconds } from './questionSweep.js'
import { migrateOpenQuestions } from './questionMigrate.js'
import { createMcpAdmin } from './mcpAccess.js'
import { createMcpEvents } from './mcpEvents.js'
import voiceRoutes from './routes/voice.js'
import { asr } from './voice.js'
import { tts } from './tts.js'
import { spokenSentences } from './speech.js'
import { NO_BASIS } from './assistant.js'
import { BUSY_MESSAGE, mcpGate } from './llmQueue.js'
import { createSigner } from './speechToken.js'
import idRoutes from './routes/id.js'
import designerRoutes from './routes/designer.js'
import readingRoutes from './routes/readings.js'
import workflowRoutes from './routes/workflow.js'
import trialRoutes from './routes/trial.js'
import { sweepTrials, trialFiles } from './trialRun.js'
import ruleRoutes from './routes/rules.js'
import paperRoutes from './routes/papers.js'
import dashboardRoutes from './routes/dashboard.js'
import agentRunRoutes, { pruneRuns, retentionDays } from './routes/agentRuns.js'
import { createRunStore } from './agent/runStore.js'
import { createRunFiles } from './agent/files.js'
import { vaultFromEnv } from './vault.js'
import { loadSecrets } from './secrets.js'
import { createStatus, defaultProbes, offFromEnv } from './status.js'
import { SNAPSHOT_DIR, readSnapshots } from './snapshots.js'
import { loadEvidence } from './evidence.js'
import { readerChat, readerConfig } from './readerLlm.js'
import { createMailer, dailyMax, mailBudget } from './mail.js'

const ROOT = new URL('..', import.meta.url).pathname
// The largest raw upload: designer documents and citizens' papers (PAPER_MAX_BYTES, default 10 MiB).
const MAX_UPLOAD = Math.max(1, Number(process.env.PAPER_MAX_BYTES) || 10 * 1024 * 1024)
const UPLOAD_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain'])

// A speech token holds the words of a sentence and a PCB code opens a file's values, so neither URL stays in the access log.
export const logRequest = (req) => ({
  method: req.method,
  url: req.url.replace(/^(\/public\/speech\/).*/, '$1…').replace(/^(\/public\/checklists\/)[^/?#]+/, '$1…'),
  host: req.host,
  remoteAddress: req.ip,
  remotePort: req.socket?.remotePort,
})

export async function buildApp(deps = {}) {
  const { verifyUser, verifyClient, bffToken, gw, putFile, getFile } = { ...platform, ...deps }
  const { chat, localChat, visionChat, providerInfo, paperProvider, paperMaxFiles } = { ...agent, ...deps }
  // Behind a reverse proxy set TRUST_PROXY to its address range, else every citizen shares the proxy's IP in the rate limits.
  const app = Fastify({ logger: deps.logger ?? { serializers: { req: logRequest } }, trustProxy: process.env.TRUST_PROXY || false, routerOptions: { maxParamLength: 2100 } }) // a speech token is a path segment of up to 2000 characters
  // Tests list every route with its guards; a hook added after buildApp is too late, as awaiting the app loads every plugin.
  if (deps.onRoute) app.addHook('onRoute', deps.onRoute)

  // global: false, so only routes that opt in with config.rateLimit are limited.
  await app.register(rateLimit, { global: false })
  // Live speech frames are tiny (about 100 ms of audio), so a socket may send at most 64 KB at once.
  await app.register(websocket, { options: { maxPayload: 65_536 } })

  app.addContentTypeParser([...UPLOAD_TYPES], { parseAs: 'buffer', bodyLimit: MAX_UPLOAD }, (_req, body, done) => done(null, body))

  app.addContentTypeParser('audio/wav', { parseAs: 'buffer', bodyLimit: 1_000_000 }, (_req, body, done) => done(null, body))

  app.setErrorHandler((err, req, reply) => {
    const status = err.status ?? err.statusCode ?? 500
    if (status >= 500) req.log.error({ err, detail: err.detail }, 'request failed')
    // HttpError messages are written for users; anything else may leak internals.
    const ours = err instanceof HttpError || status < 500
    // overwrite marks a refusal the page may ask about and send again, as the install stream does.
    reply.code(status).send({ message: ours ? err.message : GENERIC_ERROR, ...(ours && err.errors ? { errors: err.errors } : {}), ...(ours && err.overwrite ? { overwrite: true } : {}), ...(ours && err.speech ? { speech: err.speech } : {}) })
  })

  // The matched route decides, not the raw URL: '/%61pi/me' is routed to '/api/me'. The raw prefix
  // still counts so unknown /api/ paths answer 401 rather than reaching the static files.
  app.addHook('preHandler', async (req) => {
    if (req.routeOptions.url?.startsWith('/api/') || req.url.startsWith('/api/')) req.user = await verifyUser(req.headers.authorization)
  })

  app.get('/api/me', async (req) => ({ username: req.user.username, name: req.user.name, roles: req.user.roles }))

  const sync = deps.sync ?? syncChunks
  const snapshots = deps.snapshots ?? readSnapshots(SNAPSHOT_DIR, app.log)
  app.decorate('mcpAdmin', deps.mcpAdmin ?? null) // the vnegov-guest client manages the MCP accounts
  // Read and checked here, before listen: a data file of /nguon that does not hold together stops the start, it is not retried.
  const status = deps.status ?? createStatus({ probes: defaultProbes({ gw, bffToken, asr: deps.asr ?? asr, tts: deps.tts ?? tts }), off: offFromEnv() })
  const evidence = loadEvidence({ dir: deps.evidenceDir, now: (deps.now ?? (() => new Date()))() })
  const signer = deps.signer ?? createSigner()
  const retrieveChunks = deps.retrieve ?? retrieve
  // Signs the assistant's answers so they can come back as history: a different key from the speech one, and tokens long enough for a whole answer.
  const turnSigner = deps.turnSigner ?? createSigner({ maxToken: 8000 })
  const answerQuestion = createAnswerer({ gw, bffToken, chat, retrieve: retrieveChunks, signer, turnSigner, log: app.log, now: deps.now })
  // One mailer and one count of the day's mails for the checklist and the question routes: MAIL_DAILY_MAX is for both together.
  const env = deps.env ?? process.env
  const mail = { env, mailer: deps.mailer ?? createMailer({ env }), budget: deps.budget ?? mailBudget({ dailyMax: dailyMax(env) }) }
  app.decorate('mail', mail) // the question sweep sends with the same mailer and the same count of the day
  // One store of the papers officers drop into a trial run, for the routes and the sweep; they never leave this process's memory.
  const trialStore = deps.trialFiles ?? trialFiles()
  app.decorate('trialFiles', trialStore)
  // The agent's runs and the files dropped for them. `ready` turns true once the runs lost with the last process are ended.
  const agentRuns = { store: deps.runStore ?? createRunStore({ gw, bffToken, log: app.log, now: deps.now }), files: deps.runFiles ?? createRunFiles(), ready: deps.agentRunsReady ?? false }
  app.decorate('agentRuns', agentRuns)
  // Files held as "Chưa đủ căn cứ" are checked again when rules go live or an answer is approved. It never throws and nobody waits for it.
  const catalogs = createCatalog(gw)
  const recheck = deps.recheck ?? (async (serviceCode, questionCode) => {
    if (!serviceCode) return
    const svc = await bffToken()
    const catalog = catalogOf((await catalogs.publishedServices(svc)).map((r) => r.jsonld))
    const done = await recheckChecklists({ gw, svc, serviceCode, questionCode, catalog, now: deps.now, ttlDays: checklistTtlDays(), mailer: mail.mailer, budget: mail.budget, env, log: app.log })
    if (done.checked) app.log.info({ serviceCode, ...done }, 'saved pre-check files checked again')
  })
  app.decorate('recheck', recheck)
  const ctx = { ...mail, recheck, trialFiles: trialStore, embed: deps.embed ?? embed, evidence, verifyUser, gw, bffToken, putFile, getFile, chat, localChat, visionChat, providerInfo, paperProvider, paperMaxFiles, retrieve: retrieveChunks, asr: deps.asr ?? asr, tts: deps.tts ?? tts, signer, sync, catalog: createCatalog(gw), snapshots, now: deps.now, crosswalk: deps.crosswalk, readCrosswalk: deps.readCrosswalk, fetch: deps.fetch, readerChat: deps.readerChat ?? readerChat, sketchChat: deps.sketchChat ?? agent.sketchChat, readerConfig: deps.readerConfig ?? readerConfig(), status, answerQuestion, areaIndex: answerQuestion.areaIndex, verifyClient, mcpGate: deps.mcpGate ?? mcpGate, mcpEvents: deps.mcpEvents ?? createMcpEvents({ gw, bffToken }), mcpEnabled: deps.mcpEnabled, agentRuns, agentRunner: deps.agentRunner, agentTools: deps.agentTools, agentPingMs: deps.agentPingMs }
  app.register(publicRoutes, ctx)
  app.register(checklistRoutes, ctx)
  app.register(precheckRoutes, ctx)
  app.register(questionRoutes, ctx)
  app.register(clarifyRoutes, ctx)
  app.register(draftRoutes, ctx)
  app.register(knowledgeRoutes, ctx)
  app.register(formRoutes, ctx)
  app.register(mcpRoutes, ctx)
  app.register(mcpStaffRoutes, ctx)
  app.register(voiceRoutes, ctx)
  app.register(idRoutes, ctx)
  app.register(designerRoutes, ctx)
  app.register(readingRoutes, ctx)
  app.register(workflowRoutes, ctx)
  app.register(trialRoutes, ctx)
  app.register(ruleRoutes, ctx)
  app.register(paperRoutes, ctx)
  app.register(dashboardRoutes, ctx)
  app.register(agentRunRoutes, ctx)

  app.register(fastifyStatic, { root: join(ROOT, 'web/out') })
  // Next.js exports a page beside a folder of the same name, so the static handler alone answers these paths with 404.
  // The large-text mode opens at Hỏi đáp: /?chu-lon=1, and the /?cao-tuoi=1 that printed QR codes still carry, are sent there with their query before any script runs.
  app.get('/', (req, reply) => {
    const query = req.raw.url.slice(1)
    const params = new URLSearchParams(query)
    return params.has('chu-lon') || params.has('cao-tuoi') ? reply.redirect(`/hoi-dap${query}`, 302) : reply.sendFile('index.html')
  })
  for (const page of ['hoi-dap', 'thu-tuc', 'doc-giay', 'phieu', 'thiet-ke', 'do-thi', 'truy-cap-mcp', 'nguon', 'theo-doi', 'so/dieu-hanh', 'so/hang-viec', 'so/duyet', 'so/tri-thuc']) app.get(`/${page}`, (_req, reply) => reply.sendFile(`${page}.html`))
  return app
}

async function waitForPlatform(app) {
  for (let attempt = 1; ; attempt++) {
    try {
      // The system secrets come first: nothing below can call the platform without them.
      const secrets = await loadSecrets(vaultFromEnv())
      platform.setCredentials(secrets)
      app.mcpAdmin = secrets.guestClientSecret ? createMcpAdmin({ secret: secrets.guestClientSecret }) : null
      await platform.ensureBucket()
      app.log.info(await seed({ gw: platform.gw, svc: await platform.bffToken(), putFile: platform.putFile, log: app.log }), 'knowledge base seeded')
      return
    } catch (e) {
      if (attempt >= 60) throw e
      app.log.warn({ err: e.message, detail: e.detail }, 'platform not ready, retrying')
      await new Promise((r) => setTimeout(r, 5000))
    }
  }
}

// Every run left running or waiting by the last process is ended as lost, once; tried again every 30 seconds until it is.
async function recoverAgentRuns(app) {
  for (;;) {
    try {
      const recovered = await app.agentRuns.store.recoverOnBoot()
      if (recovered) app.log.info({ recovered }, 'agent runs lost with the last process ended')
      app.agentRuns.ready = true
      return
    } catch (err) {
      app.log.warn({ errName: err?.name, status: err?.status }, 'agent runs not recovered yet, retrying')
    }
    await new Promise((r) => setTimeout(r, 30_000).unref())
  }
}

// The two sentences most often heard (no basis to answer, system busy) are made once and kept, so they cost nothing at the counter.
// Tried again every 30 seconds until both services are up and have said them.
async function warmSpeech(app) {
  const fixed = [NO_BASIS, BUSY_MESSAGE].flatMap((text) => spokenSentences(text).map(({ spoken }) => spoken))
  for (;;) {
    try {
      if ((await tts.available()) && (await asr.available())) {
        await tts.warm(fixed)
        app.log.info('fixed sentences ready to read aloud')
        return
      }
    } catch (e) {
      app.log.warn({ err: e.message }, 'could not prepare the fixed spoken sentences yet')
    }
    await new Promise((r) => setTimeout(r, 30_000).unref())
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = await buildApp()
  await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 8000) })
  await waitForPlatform(app)
  // Not awaited: public pages work while Flowable is down, and the deployment is tried again every 30 seconds.
  // Open questions move to the new definition only once it is deployed; done resolves on that success.
  deployInBackground({ gw: platform.gw, bffToken: platform.bffToken, log: app.log }).done.then(async () => {
    const done = await migrateOpenQuestions({ gw: platform.gw, token: await platform.bffToken(), env: app.mail.env, log: app.log })
    if (done.moved || done.skipped) app.log.info(done, 'open questions moved to the new process')
  }).catch((err) => app.log.error({ errName: err?.name, status: err?.status }, 'moving open questions failed'))
  warmSpeech(app)
  // Not awaited, as the platform may still be starting: runs are taken only once those lost with the last process are ended.
  recoverAgentRuns(app)
  const keepDays = retentionDays(process.env, app.log)
  const pruneAgentRuns = async () => {
    try {
      const pruned = await pruneRuns({ gw: platform.gw, token: await platform.bffToken(), days: keepDays })
      if (pruned) app.log.info({ pruned }, 'old agent runs removed')
    } catch (err) {
      app.log.error({ errName: err?.name, status: err?.status }, 'agent run prune failed')
    }
  }
  pruneAgentRuns()
  setInterval(pruneAgentRuns, 86_400_000).unref()
  // A file is let go once its time is up, also when no new file comes to make room.
  setInterval(() => app.agentRuns.files.sweep(), 600_000).unref()
  const sweepStaleTrials = async () => {
    const done = await sweepTrials({ gw: platform.gw, token: await platform.bffToken(), files: app.trialFiles, log: app.log })
    if (done) app.log.info({ swept: done }, 'stale trial runs ended')
  }
  const purge = async () => {
    try {
      await purgeChecklists({ gw: platform.gw, svc: await platform.bffToken(), ttlDays: checklistTtlDays() })
    } catch (err) {
      app.log.error({ err }, 'checklist purge failed')
    }
    try {
      await purgeQuestionMessages({ gw: platform.gw, token: await platform.bffToken() })
    } catch (err) {
      // Not the error itself: a platform error may quote the rows it refused.
      app.log.error({ errName: err?.name, status: err?.status }, 'question message purge failed')
    }
    try {
      await sweepStaleTrials()
    } catch (err) {
      app.log.error({ errName: err?.name, status: err?.status }, 'trial sweep failed')
    }
  }
  setInterval(purge, 3_600_000).unref()
  // A closed tab leaves an instance in Flowable and dropped papers in memory; every 10 minutes keeps that short.
  setInterval(oneAtATime(sweepStaleTrials, app.log), 600_000).unref()
  const sweep = oneAtATime(async () => {
    const done = await sweepQuestions({ gw: platform.gw, token: await platform.bffToken(), mailer: app.mail.mailer, budget: app.mail.budget, env: app.mail.env, log: app.log })
    if (Object.values(done).some(Boolean)) app.log.info(done, 'question sweep')
  }, app.log)
  setInterval(sweep, sweepSeconds() * 1000).unref()
  const promote = async () => {
    let svc
    try {
      svc = await platform.bffToken()
    } catch (err) {
      app.log.error({ err }, 'promoting due versions failed: no service token')
      return
    }
    try {
      await promoteDueVersions({ gw: platform.gw, svc, sync: backgroundSync(app.log), log: app.log, afterPublish: platform.putFile && ((published) => storeBlank({ service: published, putFile: platform.putFile }).catch((err) => app.log.warn({ err, code: published.identifier }, 'blank form not stored'))) })
    } catch (err) {
      app.log.error({ err }, 'promoting due procedure versions failed')
    }
    const due = await promoteDueParts({ gw: platform.gw, svc, log: app.log })
    for (const code of due?.rules ?? []) await app.recheck(code).catch((err) => app.log.error({ err, code }, 're-check after promoting rules failed'))
  }
  promote()
  setInterval(promote, 3_600_000).unref()
}
