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
import { join } from 'node:path'
import { X509Certificate } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import rateLimit from '@fastify/rate-limit'
import websocket from '@fastify/websocket'
import { GENERIC_ERROR, HttpError } from './forms.js'
import * as platform from './platform.js'
import { createCatalog } from './catalog.js'
import * as agent from './agent.js'
import { startPackageTicker, startWorker, startGuestSweeper } from './workers.js'
import { createGuestAdmin, guestLimits, sweepGuests } from './guests.js'
import guestRoutes from './routes/guest.js'
import supportRoutes from './routes/support.js'
import { supportLimits, sweepSupport } from './support.js'
import { issueHandler, issueSteps } from './issuing.js'
import { createDocumentSigner } from './docSigning.js'
import { aiNotesHandler } from './notes.js'
import { seed } from './seed.js'
import { retrieve, syncChunks } from './rag.js'
import { promoteDueVersions, backgroundSync } from './versions.js'
import { storeBlank } from './toKhai.js'
import publicRoutes, { createAnswerer } from './routes/public.js'
import mcpRoutes from './routes/mcp.js'
import checklistRoutes from './routes/checklists.js'
import formRoutes from './routes/forms.js'
import { purgeChecklists } from './checklists.js'
import { createMcpAdmin } from './mcpAccess.js'
import { createMcpEvents } from './mcpEvents.js'
import voiceRoutes from './routes/voice.js'
import { asr } from './voice.js'
import { tts } from './tts.js'
import { spokenSentences } from './speech.js'
import { REFERRAL } from './assistant.js'
import { BUSY_MESSAGE, mcpGate } from './llmQueue.js'
import { createSigner } from './speechToken.js'
import requestRoutes from './routes/requests.js'
import taskRoutes from './routes/tasks.js'
import documentRoutes from './routes/documents.js'
import idRoutes from './routes/id.js'
import designerRoutes from './routes/designer.js'
import packageRoutes from './routes/packages.js'
import readingRoutes from './routes/readings.js'
import lawUpdateRoutes from './routes/lawUpdates.js'
import dashboardRoutes from './routes/dashboard.js'
import pkiRoutes from './routes/pki.js'
import { vaultFromEnv } from './vault.js'
import { loadSecrets } from './secrets.js'
import { createCrlChecker, rootOf } from './crl.js'
import { ensurePki, renewPublisher } from './pki.js'
import { LIMITS } from './package.js'
import { createSources } from './sources.js'
import { createStatus, defaultProbes, offFromEnv } from './status.js'
import { createPackageStore } from './packageStore.js'
import { SNAPSHOT_DIR, readSnapshots } from './snapshots.js'
import { loadEvidence } from './evidence.js'
import { readerChat, readerConfig } from './readerLlm.js'

const ROOT = new URL('..', import.meta.url).pathname
const MAX_UPLOAD = 10 * 1024 * 1024
const UPLOAD_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'text/plain'])

// A speech token holds the words of a sentence, so its URL stays out of the access log.
export const logRequest = (req) => ({
  method: req.method,
  url: req.url.replace(/^(\/public\/speech\/).*/, '$1…'),
  host: req.host,
  remoteAddress: req.ip,
  remotePort: req.socket?.remotePort,
})

export async function buildApp(deps = {}) {
  const { verifyUser, verifyClient, bffToken, gw, putFile, getFile } = { ...platform, ...deps }
  const { draftForm, chat } = { ...agent, ...deps }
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

  app.addContentTypeParser('application/gzip', { parseAs: 'buffer', bodyLimit: LIMITS.archive }, (_req, body, done) => done(null, body))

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

  app.get('/api/me', async (req) => ({ username: req.user.username, roles: req.user.roles, wardCode: req.user.wardCode }))

  const sync = deps.sync ?? syncChunks
  const sources = createSources({ gw, bffToken, fetch: deps.fetch, pki: deps.pki ?? (() => app.pki) })
  const crl = deps.crl ?? createCrlChecker()
  app.decorate('crl', crl)
  const store = deps.store ?? createPackageStore({ gw, bffToken, putFile, getFile, sync, sources, log: app.log, pki: () => app.pki, crl, snapshots: deps.snapshots ?? readSnapshots(SNAPSHOT_DIR, app.log) })
  // Start-up and the package ticker reach these through the app, so they and the routes share one instance.
  app.decorate('packageStore', store)
  app.decorate('packageSources', sources)
  app.decorate('pki', null) // set by waitForPlatform once the certificate tree exists
  app.decorate('guestAdmin', deps.guestAdmin ?? null) // set by waitForPlatform when kv/app has the guest client secret
  app.decorate('mcpAdmin', deps.mcpAdmin ?? null) // the same secret: the vnegov-guest client manages the MCP accounts too
  // Read and checked here, before listen: a data file of /nguon that does not hold together stops the start, it is not retried.
  const status = deps.status ?? createStatus({ probes: defaultProbes({ gw, bffToken, asr: deps.asr ?? asr, tts: deps.tts ?? tts }), sources, off: offFromEnv() })
  const evidence = loadEvidence({ dir: deps.evidenceDir, now: (deps.now ?? (() => new Date()))() })
  const signer = deps.signer ?? createSigner()
  const retrieveChunks = deps.retrieve ?? retrieve
  const answerQuestion = createAnswerer({ gw, bffToken, chat, retrieve: retrieveChunks, signer, log: app.log, now: deps.now })
  const ctx = { evidence, guestLimits: deps.guestLimits ?? guestLimits(), supportLimits: deps.supportLimits ?? supportLimits(), verifyUser, gw, bffToken, putFile, getFile, draftForm, chat, retrieve: retrieveChunks, asr: deps.asr ?? asr, tts: deps.tts ?? tts, signer, sync, catalog: createCatalog(gw), sources, store, crl, pki: deps.pki ?? (() => app.pki), now: deps.now, crosswalk: deps.crosswalk, latestUpdates: deps.latestUpdates, lawUpdateJobs: deps.lawUpdateJobs, lawUpdateCaps: deps.lawUpdateCaps, nationalSourceUrl: deps.nationalSourceUrl, fetch: deps.fetch, readerChat: deps.readerChat ?? readerChat, readerConfig: deps.readerConfig ?? readerConfig(), status, answerQuestion, verifyClient, mcpGate: deps.mcpGate ?? mcpGate, mcpEvents: deps.mcpEvents ?? createMcpEvents({ gw, bffToken }), mcpEnabled: deps.mcpEnabled }
  app.register(publicRoutes, ctx)
  app.register(checklistRoutes, ctx)
  app.register(formRoutes, ctx)
  app.register(guestRoutes, ctx)
  app.register(mcpRoutes, ctx)
  app.register(supportRoutes, ctx)
  app.register(voiceRoutes, ctx)
  app.register(requestRoutes, ctx)
  app.register(taskRoutes, ctx)
  app.register(documentRoutes, ctx)
  app.register(idRoutes, ctx)
  app.register(designerRoutes, ctx)
  app.register(packageRoutes, ctx)
  app.register(readingRoutes, ctx)
  app.register(lawUpdateRoutes, ctx)
  app.register(dashboardRoutes, ctx)
  app.register(pkiRoutes, { fetch: deps.fetch })

  app.register(fastifyStatic, { root: join(ROOT, 'web/out') })
  // Next.js exports a page beside a folder of the same name, so the static handler alone answers these paths with 404.
  // Printed older-user QR codes point at /?cao-tuoi=1; Q&A moved to /hoi-dap, so they are sent there before any script runs.
  app.get('/', (req, reply) => {
    const query = req.raw.url.slice(1)
    return new URLSearchParams(query).has('cao-tuoi') ? reply.redirect(`/hoi-dap${query}`, 302) : reply.sendFile('index.html')
  })
  for (const page of ['hoi-dap', 'thu-tuc', 'ho-so', 'can-bo', 'thiet-ke', 'do-thi', 'kho', 'cap-nhat-luat', 'truy-cap-mcp', 'nguon']) app.get(`/${page}`, (_req, reply) => reply.sendFile(`${page}.html`))
  return app
}

async function waitForPlatform(app) {
  for (let attempt = 1; ; attempt++) {
    try {
      // The system secrets come first: nothing below can call the platform without them.
      const secrets = await loadSecrets(vaultFromEnv())
      platform.setCredentials(secrets)
      app.guestAdmin = secrets.guestClientSecret ? createGuestAdmin({ secret: secrets.guestClientSecret }) : null
      app.mcpAdmin = secrets.guestClientSecret ? createMcpAdmin({ secret: secrets.guestClientSecret }) : null
      await platform.ensureBucket()
      app.log.info(await seed({ gw: platform.gw, svc: await platform.bffToken(), putFile: platform.putFile, log: app.log }), 'knowledge base seeded')
      // An OpenBao that is still starting fails here and is retried like the rest of the platform.
      app.pki = await ensurePki(vaultFromEnv(), process.env)
      const ca = new X509Certificate(app.pki.provinceCa.certPem)
      app.log.info({ subject: ca.subject.replaceAll('\n', ', '), serial: ca.serialNumber }, 'certificate tree ready')
      await app.packageStore.ensureTrust()
      // Warm the cache with the root's list, so the national source going down later changes nothing (design mục 9).
      const root = rootOf(ca, app.pki.rootPems)
      if (root) await app.crl.prefetch({ ca, root }).catch((e) => app.log.warn({ err: e.message }, 'could not read the root CRL yet'))
      return
    } catch (e) {
      if (attempt >= 60) throw e
      app.log.warn({ err: e.message, detail: e.detail }, 'platform not ready, retrying')
      await new Promise((r) => setTimeout(r, 5000))
    }
  }
}

// The two sentences most often heard (no basis to answer, system busy) are made once and kept, so they cost nothing at the counter.
// Tried again every 30 seconds until both services are up and have said them.
async function warmSpeech(app) {
  const fixed = [REFERRAL, BUSY_MESSAGE].flatMap((text) => spokenSentences(text).map(({ spoken }) => spoken))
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
  startWorker('issue-document', issueHandler(app.log, issueSteps(createDocumentSigner({ vault: vaultFromEnv(), instanceId: process.env.INSTANCE_ID ?? 'hcm', pki: () => app.pki }))), app.log)
  startWorker('ai-notes', aiNotesHandler(app.log), app.log)
  warmSpeech(app)
  // The ticker checks the publisher certificate daily; a renewed one signs from then on.
  const renew = async () => {
    const { signer, publisher, renewed } = await renewPublisher(vaultFromEnv(), process.env, app.pki)
    if (renewed) {
      app.pki = { ...app.pki, signer, publisher }
      app.log.info({ notAfter: signer.notAfter }, 'publisher certificate renewed')
    }
  }
  startPackageTicker(app.packageStore, app.packageSources, app.log, { renew })
  const ttl = Number(process.env.CHECKLIST_TTL_DAYS)
  const ttlDays = Number.isFinite(ttl) && ttl > 0 ? ttl : 30
  const purge = async () => {
    try {
      await purgeChecklists({ gw: platform.gw, svc: await platform.bffToken(), ttlDays })
    } catch (err) {
      app.log.error({ err }, 'checklist purge failed')
    }
  }
  setInterval(purge, 3_600_000).unref()
  const promote = async () => {
    try {
      await promoteDueVersions({ gw: platform.gw, svc: await platform.bffToken(), sync: backgroundSync(app.log), log: app.log, afterPublish: platform.putFile && ((published) => storeBlank({ service: published, putFile: platform.putFile }).catch((err) => app.log.warn({ err, code: published.identifier }, 'blank form not stored'))) })
    } catch (err) {
      app.log.error({ err }, 'promoting due procedure versions failed')
    }
  }
  promote()
  setInterval(promote, 3_600_000).unref()
  startGuestSweeper(() => sweepSupport({ gw: platform.gw, bffToken: platform.bffToken }), app.log, { label: 'support sweep failed' })
  if (app.guestAdmin) startGuestSweeper(() => sweepGuests({ admin: app.guestAdmin, gw: platform.gw, bffToken: platform.bffToken, deleteFile: platform.deleteFile, log: app.log }), app.log)
}
