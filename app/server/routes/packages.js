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
import { createHash } from 'node:crypto'
import { PassThrough, Readable } from 'node:stream'
import { GENERIC_ERROR, HttpError, isCalendarDate } from '../forms.js'
import { CODE, designerAny, designerOnly } from '../designer.js'
import { instance } from '../instance.js'
import { parseAsOf } from '../asOf.js'
import { catalogLd, catalogModified } from '../ld.js'
import { parseRef } from '../package.js'
import { chainStatus, formatDateVN } from '../trust.js'

const enc = encodeURIComponent
const PUBLIC_LIMIT = { rateLimit: { max: 60, timeWindow: '1 minute' } }
const DOWNLOAD_LIMIT = { rateLimit: { max: 30, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } }
const CATALOG_COLUMNS = 'code,publisher_id,version,layer,name,effective_from,reviewed,based_on,legislation,sha256,manifest_sha256,chain,fetched_at,file'

const withoutCatalog = ({ catalog: _, ...row }) => row
const text = (value, what) => {
  if (typeof value !== 'string') throw new HttpError(400, `Thiếu ${what}`)
  return value
}
function refOfText(value) {
  const ref = text(value, 'mã gói')
  parseRef(ref)
  return ref
}
const refFrom = (body) => refOfText(body?.ref)
function codeFrom(value) {
  const code = text(value, 'mã thủ tục')
  if (!CODE.test(code)) throw new HttpError(400, 'Mã thủ tục không hợp lệ')
  return code
}
function dateFrom(value) {
  const date = text(value, 'ngày nâng cấp')
  if (!isCalendarDate(date)) throw new HttpError(400, 'Ngày nâng cấp phải là ngày có thật, dạng YYYY-MM-DD')
  return date
}

export default async function packageRoutes(app, { gw, bffToken, getFile, store, sources, pki }) {
  // Built once per request and sent as this exact string, so the bytes that are hashed are the bytes the client gets.
  async function catalogBytes() {
    const me = instance()
    const token = await bffToken()
    const [packages, publishers] = await Promise.all([
      gw(token, `/data/packages?select=${CATALOG_COLUMNS}&order=code,publisher_id,version`),
      gw(token, '/data/trusted_publishers?select=id,name,public_key'),
    ])
    const byId = new Map(publishers.map((p) => [p.id, p]))
    const newest = packages.reduce((max, p) => Math.max(max, new Date(p.fetched_at).getTime() || 0), 0)
    const rows = packages.map(({ fetched_at: _, ...p }) => {
      const outside = byId.get(p.publisher_id)
      return outside ? { ...p, publisher_key: outside.public_key, publisher_name: outside.name } : p
    })
    return JSON.stringify(catalogLd({ publisher: { id: me.id, name: me.publisherName }, modified: catalogModified(newest), packages: rows }))
  }

  // The mirror is the point: a package pulled from another source is served on from here under this instance's certificate.
  app.get('/packages/catalog.jsonld', { config: PUBLIC_LIMIT }, async (_req, reply) =>
    reply.type('application/ld+json').send(await catalogBytes()))

  // Signing is a call to OpenBao, so only a changed catalog or a renewed signer signs again.
  let last = { sha256: null, signer: null, signature: null }
  app.get('/packages/catalog.jsonld.sig', { config: PUBLIC_LIMIT }, async () => {
    const ready = pki?.()
    if (!ready) throw new HttpError(503, 'Kho khoá chưa sẵn sàng, chưa ký được danh mục.')
    const bytes = Buffer.from(await catalogBytes())
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    if (last.sha256 !== sha256 || last.signer !== ready.signer) last = { sha256, signer: ready.signer, signature: await ready.signer.sign(bytes) }
    return { sha256, signature: last.signature, chain: ready.signer.chainPem }
  })

  // The name is only ever a lookup value in the packages table; storage is reached by the stored key, never by this string.
  app.get('/packages/:file', { config: PUBLIC_LIMIT }, async (req, reply) => {
    const [row] = await gw(await bffToken(), `/data/packages?file=eq.${enc(req.params.file)}&select=storage_key`)
    if (!row) throw new HttpError(404, 'Không tìm thấy gói')
    const res = await getFile(row.storage_key)
    const length = res.headers.get('content-length')
    if (length) reply.header('content-length', length)
    return reply.type('application/gzip').send(Readable.fromWeb(res.body))
  })

  app.get('/api/packages', designerAny, async (req) => {
    const me = instance()
    return { instance: { id: me.id, name: me.publisherName }, packages: await store.available(req.query.q, parseAsOf(req.query.asOf)) }
  })

  app.get('/api/packages/signer', designerAny, () => {
    const ready = pki?.()
    if (!ready) throw new HttpError(503, 'Kho khoá chưa sẵn sàng, thử lại sau ít phút')
    const st = chainStatus({ chainPem: ready.signer.chainPem, publisherId: instance().id, rootPems: ready.rootPems })
    return st.ok ? { cn: st.cn, notAfter: st.notAfter, chain: st.chain } : { cn: ready.signer.cn, notAfter: ready.signer.notAfter, chain: [], reason: st.reason }
  })

  app.get('/api/packages/installed', designerAny, () => store.installed())

  // The page reads steps as they happen, so the answer is always 200; a refusal is the last line, with its reason.
  function stream(req, reply, work) {
    const out = new PassThrough()
    const line = (obj) => {
      // A client that left must not stop the install: it only stops being told.
      if (!out.destroyed && !out.writableEnded) out.write(`${JSON.stringify(obj)}\n`)
    }
    reply.type('application/x-ndjson').send(out)
    work(line)
      .then(({ ref, ms }) => line({ done: true, ref, ms }))
      .catch((err) => {
        const ours = err instanceof HttpError
        if (!ours || err.status >= 500) req.log.error({ err, detail: err.detail }, 'package install failed')
        line({ done: false, status: ours ? err.status : 500, message: ours ? err.message : GENERIC_ERROR, errors: ours ? err.errors : undefined, overwrite: Boolean(err.overwrite) })
      })
      .finally(() => out.end())
    return reply
  }

  // Install and upload never take a `kind` from the client: it is for the upgrade and rollback flows, which have their own routes.
  app.post('/api/packages/install', designerOnly, async (req, reply) => {
    const ref = refFrom(req.body)
    const overwrite = req.body.overwrite === true
    return stream(req, reply, (line) => store.install({ ref }, req.user.username, { onStep: line, overwrite }))
  })

  app.post('/api/packages/upload', designerOnly, async (req, reply) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, 'Hãy gửi tệp gói .tar.gz (application/gzip)')
    const overwrite = ['1', 'true'].includes(req.query.overwrite)
    return stream(req, reply, (line) => store.install({ upload: req.body }, req.user.username, { onStep: line, overwrite }))
  })

  app.post('/api/packages/pull', designerOnly, async (req) => store.pull(refFrom(req.body), req.user.username))

  app.get('/api/packages/updates', designerAny, () => store.updates())

  // Both may download a package from a catalogue URL and are open to the Bộ role, so each is limited per person.
  app.get('/api/packages/preview', { ...designerAny, config: DOWNLOAD_LIMIT }, async (req) => store.preview(codeFrom(req.query.code), refOfText(req.query.target)))

  app.get('/api/packages/compare', { ...designerAny, config: DOWNLOAD_LIMIT }, async (req) => store.compare(refOfText(req.query.a), refOfText(req.query.b)))

  // Limited like compare: layering a newer national package reads and checks two signed packages.
  app.get('/api/packages/versions', { ...designerAny, config: DOWNLOAD_LIMIT }, async (req) => {
    const code = codeFrom(req.query.code)
    const asOf = parseAsOf(req.query.asOf)
    const version = await store.versionAt(code, asOf)
    if (!version) throw new HttpError(404, `Thủ tục ${code} chưa có phiên bản nào vào ngày ${formatDateVN(asOf)}`)
    return version
  })

  // Like install, the kind is never taken from the client: this route always upgrades.
  app.post('/api/packages/upgrade', designerOnly, async (req) => {
    const overwrite = req.body?.overwrite ?? false
    if (typeof overwrite !== 'boolean') throw new HttpError(400, 'overwrite phải là true hoặc false')
    return store.upgrade(codeFrom(req.body?.code), refOfText(req.body.target), dateFrom(req.body.from), req.user.username, { overwrite })
  })

  // Like upgrade, the kind is never taken from the client: each route does one thing.
  app.post('/api/packages/rollback', designerOnly, async (req) => store.rollback(codeFrom(req.body?.code), req.user.username))

  app.post('/api/packages/unschedule', designerOnly, async (req) => {
    await store.unschedule(codeFrom(req.body?.code), req.user.username)
    return {}
  })

  app.post('/api/packages/remove', designerOnly, async (req) => {
    await store.remove(codeFrom(req.body?.code), req.user.username)
    return {}
  })

  app.get('/api/sources', designerAny, async () => (await sources.list()).map(withoutCatalog))

  app.post('/api/sources/preview', designerOnly, async (req) => sources.preview(text(req.body?.url, 'địa chỉ nguồn')))

  app.post('/api/sources', designerOnly, async (req) =>
    withoutCatalog(await sources.add({ url: text(req.body?.url, 'địa chỉ nguồn'), fingerprint: req.body.fingerprint }, req.user.username)))

  app.post('/api/publishers/trust', designerOnly, async (req) => sources.trustPublisher(req.body ?? {}, req.user.username))

  app.post('/api/sources/refresh', designerOnly, async () => (await sources.refresh()).map(withoutCatalog))

  app.patch('/api/sources/:id', designerOnly, async (req) => {
    await sources.setEnabled(req.params.id, req.body?.enabled)
    return { id: Number(req.params.id), enabled: req.body.enabled }
  })
}
