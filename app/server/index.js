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
import { pathToFileURL } from 'node:url'
import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import rateLimit from '@fastify/rate-limit'
import { GENERIC_ERROR, HttpError } from './forms.js'
import * as platform from './platform.js'
import { createCatalog } from './catalog.js'
import * as agent from './agent.js'
import { startPackageTicker, startWorker } from './workers.js'
import { issueHandler, issue, findIssued } from './issuing.js'
import { aiNotesHandler } from './notes.js'
import { seed } from './seed.js'
import { retrieve, syncChunks } from './rag.js'
import publicRoutes from './routes/public.js'
import requestRoutes from './routes/requests.js'
import taskRoutes from './routes/tasks.js'
import documentRoutes from './routes/documents.js'
import idRoutes from './routes/id.js'
import designerRoutes from './routes/designer.js'
import packageRoutes from './routes/packages.js'
import pkiRoutes from './routes/pki.js'
import { LIMITS } from './package.js'
import { createSources } from './sources.js'
import { createPackageStore } from './packageStore.js'
import { BaoError, createBao, waitForBao } from './bao.js'
import { loadAppSecrets } from './secrets.js'
import { instance } from './instance.js'
import { ensureSigner, wardSigner } from './signer.js'
import { loadRoot } from './trust.js'
import { createCrlCache } from './crl.js'
import { pkiPublic } from './pkiPublic.js'

const ROOT = new URL('..', import.meta.url).pathname
const MAX_UPLOAD = 10 * 1024 * 1024
const UPLOAD_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'text/plain'])

export async function buildApp(deps = {}) {
  const { verifyUser, bffToken, gw, putFile, getFile } = { ...platform, ...deps }
  const { draftForm, chat } = { ...agent, ...deps }
  const app = Fastify({ logger: deps.logger ?? true })

  // global: false, so only routes that opt in with config.rateLimit are limited.
  await app.register(rateLimit, { global: false })

  app.addContentTypeParser([...UPLOAD_TYPES], { parseAs: 'buffer', bodyLimit: MAX_UPLOAD }, (_req, body, done) => done(null, body))

  app.addContentTypeParser('application/gzip', { parseAs: 'buffer', bodyLimit: LIMITS.archive }, (_req, body, done) => done(null, body))

  app.setErrorHandler((err, req, reply) => {
    // A BaoError keeps OpenBao's status, but its text is OpenBao's: a 400 or 403 there is a failure upstream, not a user message.
    const status = err instanceof BaoError ? 502 : err.status ?? err.statusCode ?? 500
    if (status >= 500) req.log.error({ err, detail: err.detail }, 'request failed')
    // HttpError messages are written for users; anything else may leak internals.
    const ours = err instanceof HttpError || status < 500
    // overwrite marks a refusal the page may ask about and send again, as the install stream does.
    reply.code(status).send({ message: ours ? err.message : GENERIC_ERROR, ...(ours && err.errors ? { errors: err.errors } : {}), ...(ours && err.overwrite ? { overwrite: true } : {}) })
  })

  // The matched route decides, not the raw URL: '/%61pi/me' is routed to '/api/me'. The raw prefix
  // still counts so unknown /api/ paths answer 401 rather than reaching the static files.
  app.addHook('preHandler', async (req) => {
    if (req.routeOptions.url?.startsWith('/api/') || req.url.startsWith('/api/')) req.user = await verifyUser(req.headers.authorization)
  })

  app.get('/api/me', async (req) => ({ username: req.user.username, roles: req.user.roles, wardCode: req.user.wardCode }))

  const sync = deps.sync ?? syncChunks
  const sources = createSources({ gw, bffToken, fetch: deps.fetch })
  const store = deps.store ?? createPackageStore({ gw, bffToken, putFile, getFile, sync, sources, log: app.log, trust: deps.trust, packageSigner: deps.packageSigner })
  // Start-up and the package ticker reach these through the app, so they and the routes share one instance.
  app.decorate('packageStore', store)
  app.decorate('packageSources', sources)
  const ctx = { gw, bffToken, putFile, getFile, draftForm, chat, retrieve: deps.retrieve ?? retrieve, sync, catalog: createCatalog(gw), sources, store, trust: deps.trust, crl: deps.crl, bao: deps.bao, pki: deps.pki }
  app.register(publicRoutes, ctx)
  app.register(requestRoutes, ctx)
  app.register(taskRoutes, ctx)
  app.register(documentRoutes, ctx)
  app.register(idRoutes, ctx)
  app.register(designerRoutes, ctx)
  app.register(packageRoutes, ctx)
  app.register(pkiRoutes, ctx)

  app.register(fastifyStatic, { root: join(ROOT, 'web/out') })
  // Next.js exports a page beside a folder of the same name, so the static handler alone answers these paths with 404.
  for (const page of ['thu-tuc', 'ho-so', 'can-bo', 'thiet-ke', 'do-thi', 'kho']) app.get(`/${page}`, (_req, reply) => reply.sendFile(`${page}.html`))
  return app
}

async function waitForPlatform(app) {
  for (let attempt = 1; ; attempt++) {
    try {
      await platform.ensureBucket()
      app.log.info(await seed({ gw: platform.gw, svc: await platform.bffToken() }), 'knowledge base seeded')
      await app.packageStore.ensureSources()
      return
    } catch (e) {
      if (attempt >= 60) throw e
      app.log.warn({ err: e.message, detail: e.detail }, 'platform not ready, retrying')
      await new Promise((r) => setTimeout(r, 5000))
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // The root first: a wrong one stops the app here, before it waits for OpenBao.
  const root = loadRoot()
  const bao = createBao()
  await waitForBao(bao)
  await loadAppSecrets(bao)
  const packageSigner = await ensureSigner(bao, { role: 'goi', kvPath: 'signers/goi', commonName: instance().publisherName })
  const pki = pkiPublic(bao, { id: instance().id, mode: process.env.PKI_MODE ?? 'don' })
  const crl = createCrlCache({ gw: platform.gw, bffToken: platform.bffToken, root, pki, ownPaths: [packageSigner.path] })
  const trust = { root, revocationOf: crl.revocationOf }
  const app = await buildApp({ trust, packageSigner, crl, bao, pki })
  await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 8000) })
  await waitForPlatform(app)
  const io = { gw: platform.gw, bffToken: platform.bffToken, putFile: platform.putFile, signerFor: (ward) => wardSigner(bao, ward) }
  startWorker('issue-document', issueHandler(app.log, { findIssued, issue: (job, vars) => issue(job, vars, io) }), app.log)
  startWorker('ai-notes', aiNotesHandler(app.log), app.log)
  startPackageTicker(app.packageStore, { sources: app.packageSources, crl, bao }, app.log)
}
