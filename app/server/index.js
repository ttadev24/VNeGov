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
// BFF for the approvals app (Tier 2). Users talk to /data with their own token (row-level security);
// workflow calls use the platform service token, so every access check on tasks happens here.
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import rateLimit from '@fastify/rate-limit'
import { HttpError, toVariables, describe } from './forms.js'
import * as platform from './platform.js'
import { canStart } from './catalog.js'
import * as agent from './agent.js'
import { startWorker } from './workers.js'
import { issueHandler } from './issuing.js'
import { aiNotesHandler } from './notes.js'
import { seed } from './seed.js'
import { publish, CODE, JURISDICTIONS } from './designer.js'
import { ask } from './assistant.js'
import { buildAreaIndex } from './areas.js'
import { retrieve, syncChunks } from './rag.js'
import { HCM_CODE, areaLd, legacyAreaLd, serviceLd, articleLd, graphLd, provinceLd } from './ld.js'

const ROOT = new URL('..', import.meta.url).pathname
const MAX_UPLOAD = 10 * 1024 * 1024
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const FILE_NAME = /^[\p{L}\p{N}_-][\p{L}\p{N}._-]{0,99}$/u
const UPLOAD_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'text/plain'])
const enc = encodeURIComponent

export async function buildApp(deps = {}) {
const { verifyUser, bffToken, gw, putFile, getFile } = { ...platform, ...deps }
const { draftForm, chat } = { ...agent, ...deps }
const retrieveChunks = deps.retrieve ?? retrieve
const sync = deps.sync ?? syncChunks
const app = Fastify({ logger: deps.logger ?? true })
const aiLimit = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }

// global: false, so only routes that opt in with config.rateLimit are limited.
await app.register(rateLimit, { global: false })

app.addContentTypeParser([...UPLOAD_TYPES], { parseAs: 'buffer', bodyLimit: MAX_UPLOAD }, (_req, body, done) => done(null, body))

app.setErrorHandler((err, req, reply) => {
  const status = err.status ?? err.statusCode ?? 500
  if (status >= 500) req.log.error({ err, detail: err.detail }, 'request failed')
  // HttpError messages are written for users; anything else may leak internals.
  const ours = err instanceof HttpError || status < 500
  reply.code(status).send({ message: ours ? err.message : 'Lỗi hệ thống, vui lòng thử lại', ...(ours && err.errors ? { errors: err.errors } : {}) })
})

// The matched route decides, not the raw URL: '/%61pi/me' is routed to '/api/me'. The raw prefix
// still counts so unknown /api/ paths answer 401 rather than reaching the static files.
app.addHook('preHandler', async (req) => {
  if (req.routeOptions.url?.startsWith('/api/') || req.url.startsWith('/api/')) req.user = await verifyUser(req.headers.authorization)
})

const startForm = async (svc, processId) =>
  (await gw(svc, `/workflow/form/form-data?processDefinitionId=${enc(processId)}`)).formProperties
const taskForm = async (svc, taskId) => (await gw(svc, `/workflow/form/form-data?taskId=${enc(taskId)}`)).formProperties

// A citizen handles only the supplement task assigned to them; an officer only review tasks of a request filed to
// their own ward. The ward is the process variable set by the BFF at filing, never api.requests.ward_code (user-writable).
const isOfficerOf = (user, wardCode) => user.roles.includes('officer') && !!user.wardCode && wardCode === user.wardCode
const processVars = async (svc, pid) =>
  Object.fromEntries((await gw(svc, `/workflow/runtime/process-instances/${enc(pid)}/variables`)).map((x) => [x.name, x.value]))

async function allowedTask(svc, user, taskId) {
  const task = await gw(svc, `/workflow/runtime/tasks/${enc(taskId)}`)
  if (task.taskDefinitionKey === 'supplement' && task.assignee === user.username) return task
  if (task.taskDefinitionKey === 'review' && isOfficerOf(user, (await processVars(svc, task.processInstanceId)).wardCode)) {
    const links = await gw(svc, `/workflow/runtime/tasks/${enc(taskId)}/identitylinks`)
    if (links.some((l) => l.type === 'candidate' && user.roles.includes(l.group))) return task
  }
  throw new HttpError(403, 'Bạn không có quyền xử lý việc này')
}

// Returns the definition when the user may start it; hidden processes answer 403 on every route.
async function startableDefinition(svc, user, processId) {
  const [def, links] = await Promise.all([
    gw(svc, `/workflow/repository/process-definitions/${enc(String(processId))}`),
    gw(svc, `/workflow/repository/process-definitions/${enc(String(processId))}/identitylinks`),
  ])
  if (!canStart(links, user.roles)) throw new HttpError(403, 'Bạn không được khởi tạo quy trình này')
  return def
}

app.get('/api/me', async (req) => ({ username: req.user.username, roles: req.user.roles, wardCode: req.user.wardCode }))

// Citizens read the published `jsonld` of a service, never its `draft`.
const SERVICE_COLUMNS = 'code,name,jsonld,jurisdiction,process_key'
const publishedServices = (token, filter = '') => gw(token, `/data/services?select=${SERVICE_COLUMNS}&status=eq.xuat-ban${filter}&order=code`)
const serviceSummary = (r) => ({
  code: r.code, name: r.name, jurisdiction: r.jurisdiction, documentsRequired: r.jsonld.documentsRequired ?? [],
  price: r.jsonld.offers?.price ?? null, processingTime: r.jsonld.processingTime ?? null, processKey: r.process_key,
})
const latestDefinition = async (svc, key) => {
  const { data } = await gw(svc, `/workflow/repository/process-definitions?key=${enc(key)}&latest=true&suspended=false`)
  if (!data[0]) throw new HttpError(404, 'Thủ tục chưa được triển khai')
  return data[0]
}
async function publishedService(token, code) {
  const [row] = typeof code === 'string' && /^[0-9A-Za-z.-]{1,40}$/.test(code) ? await publishedServices(token, `&code=eq.${enc(code)}`) : []
  if (!row?.process_key) throw new HttpError(404, 'Không tìm thấy thủ tục')
  return row
}

app.get('/api/services', async (req) => {
  const svc = await bffToken()
  // shortcut: two workflow calls per service for its start form; fine for a handful of services, cache by definition id when the catalogue grows.
  return Promise.all((await publishedServices(req.user.token)).map(async (r) =>
    ({ ...serviceSummary(r), form: await startForm(svc, (await latestDefinition(svc, r.process_key)).id),
      // Flowable has no file type (a file field is a string), so the page learns which fields take an upload from the service.
      fileFields: (r.jsonld['x:fields'] ?? []).filter((f) => f.type === 'file').map((f) => f.id) })))
})

app.get('/public/services', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (_req, reply) => {
  reply.header('Cache-Control', 'no-store')
  return (await publishedServices(await bffToken())).map(serviceSummary)
})

// Ward picker for the filing form. shortcut: cached for the process lifetime; areas change only with a seed at start-up.
let areaList = null
app.get('/public/areas', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async () => {
  if (areaList) return areaList
  const rows = (await gw(await bffToken(), '/data/areas?select=code,name')).map(({ code, name }) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }))
  if (rows.length) areaList = rows
  return rows
})

app.post('/api/requests/draft', aiLimit, async (req) => {
  const { serviceCode, conversation } = req.body ?? {}
  if (typeof conversation !== 'string' || !conversation.trim() || conversation.length > 2000) throw new HttpError(400, 'Hãy mô tả yêu cầu (tối đa 2000 ký tự)')
  const svc = await bffToken()
  const service = await publishedService(req.user.token, serviceCode)
  const def = await startableDefinition(svc, req.user, (await latestDefinition(svc, service.process_key)).id)
  return { values: await draftForm(service.name, await startForm(svc, def.id), conversation) }
})

app.post('/api/requests', async (req) => {
  const { serviceCode, wardCode, values } = req.body ?? {}
  const svc = await bffToken()
  const service = await publishedService(req.user.token, serviceCode)
  const known = typeof wardCode === 'string' && /^\d{5}$/.test(wardCode) ? await gw(svc, `/data/areas?select=code&code=eq.${wardCode}`) : []
  if (!known.length) throw new HttpError(400, 'Phường/xã không hợp lệ')
  const def = await startableDefinition(svc, req.user, (await latestDefinition(svc, service.process_key)).id)
  const variables = [
    ...toVariables(await startForm(svc, def.id), values),
    { name: 'wardCode', type: 'string', value: wardCode },
    { name: 'serviceCode', type: 'string', value: service.code },
    { name: 'initiator', type: 'string', value: req.user.username },
  ]
  const pi = await gw(svc, '/workflow/runtime/process-instances', { method: 'POST', body: { processDefinitionId: def.id, variables } })
  try {
    const [row] = await gw(req.user.token, '/data/requests', {
      method: 'POST',
      body: { process_instance_id: pi.id, process_key: service.process_key, service_code: service.code, ward_code: wardCode, title: service.name },
    })
    return { id: row.id, processInstanceId: row.process_instance_id }
  } catch (e) {
    // Without its row nobody could see the process, so undo it.
    await gw(svc, `/workflow/runtime/process-instances/${enc(pi.id)}`, { method: 'DELETE' }).catch((err) => req.log.error(err))
    throw e
  }
})

app.get('/api/requests', async (req) => {
  const rows = await gw(req.user.token, '/data/requests?order=created_at.desc&limit=50')
  const svc = await bffToken()
  // shortcut: 2-3 workflow calls per row; fine for a citizen's few requests, use one Flowable query when lists grow.
  return Promise.all(rows.map(async (r) => {
    const pid = enc(r.process_instance_id)
    const [hist, vars] = await Promise.all([
      gw(svc, `/workflow/history/historic-process-instances/${pid}`),
      gw(svc, `/workflow/history/historic-variable-instances?processInstanceId=${pid}&size=100`),
    ])
    const v = Object.fromEntries(vars.data.map((x) => [x.variable.name, x.variable.value]))
    // Users can write process_instance_id through /data, so the row only counts for the process's initiator.
    if (v.initiator !== req.user.username) return null
    let status
    if (hist.endTime) status = v.decision === 'duyet' ? 'da-duyet' : 'tu-choi'
    else {
      const open = (await gw(svc, `/workflow/runtime/tasks?processInstanceId=${pid}`)).data
      status = open.some((t) => t.taskDefinitionKey === 'supplement') ? 'can-bo-sung' : 'dang-xu-ly'
    }
    return { ...r, status, comment: v.comment || null }
  })).then((list) => list.filter(Boolean))
})

app.get('/api/tasks', async (req) => {
  const svc = await bffToken()
  const query = (body) => gw(svc, '/workflow/query/tasks', { method: 'POST', body: { ...body, includeProcessVariables: true, size: 100 } })
  const { username, wardCode } = req.user
  const officer = isOfficerOf(req.user, wardCode)
  const [mine, ward] = await Promise.all([
    query({ assignee: username, taskDefinitionKey: 'supplement' }),
    officer ? query({ candidateGroup: 'officer', taskDefinitionKey: 'review',
      processInstanceVariables: [{ name: 'wardCode', value: wardCode, operation: 'equals', type: 'string' }] }) : { data: [] },
  ])
  // The same rule as allowedTask, applied again to what Flowable returned.
  return [...new Map([...mine.data, ...ward.data].map((t) => [t.id, t])).values()].flatMap((t) => {
    const v = Object.fromEntries((t.variables ?? []).map((x) => [x.name, x.value]))
    const visible = t.taskDefinitionKey === 'supplement' ? t.assignee === username : t.taskDefinitionKey === 'review' && isOfficerOf(req.user, v.wardCode)
    return visible ? [{ id: t.id, name: t.name, taskDefinitionKey: t.taskDefinitionKey, createTime: t.createTime, title: v.title,
      processInstanceId: t.processInstanceId, initiator: v.initiator, wardCode: v.wardCode, serviceCode: v.serviceCode }] : []
  })
})

const parseNotes = (json) => { try { return JSON.parse(json) } catch { return [] } }

app.get('/api/tasks/:id', async (req) => {
  const svc = await bffToken()
  const task = await allowedTask(svc, req.user, req.params.id)
  const [form, vars, pi] = await Promise.all([
    taskForm(svc, task.id),
    gw(svc, `/workflow/runtime/process-instances/${enc(task.processInstanceId)}/variables`),
    gw(svc, `/workflow/runtime/process-instances/${enc(task.processInstanceId)}`),
  ])
  // Flowable returns date variables as ISO datetimes; people and forms want the day.
  const plain = vars.map((x) => (x.type === 'date' && x.value ? { ...x, value: String(x.value).slice(0, 10) } : x))
  const v = Object.fromEntries(plain.map((x) => [x.name, x.value]))
  const review = task.taskDefinitionKey === 'review'
  return {
    id: task.id,
    taskDefinitionKey: task.taskDefinitionKey,
    name: task.name,
    process: pi.processDefinitionName,
    initiator: v.initiator,
    wardCode: v.wardCode,
    serviceCode: v.serviceCode,
    form: form.map((p) => ({ ...p, value: p.value ?? v[p.id] ?? '' })),
    details: describe(await startForm(svc, pi.processDefinitionId), plain),
    // Officer-only: the citizen's supplement task gets neither.
    issueError: (review && v.issueError) || null,
    lastComment: v.comment || null,
    aiNotes: review && v.aiNotes ? parseNotes(v.aiNotes) : [],
  }
})

const NEEDS_REASON = ['tra-lai', 'tu-choi']
async function completeTask(svc, user, task, values = {}) {
  const review = task.taskDefinitionKey === 'review'
  if (review && NEEDS_REASON.includes(values.decision) && (typeof values.comment !== 'string' || !values.comment.trim())) throw new HttpError(400, 'Cần ghi lý do')
  const props = await taskForm(svc, task.id)
  const given = toVariables(props, values)
  // An approval without a comment clears the reason of an earlier return.
  const comment = review && !given.some((x) => x.name === 'comment') ? [{ name: 'comment', type: 'string', value: '' }] : []
  const variables = [...given, ...comment, { name: `${task.taskDefinitionKey}_by`, type: 'string', value: user.username }]
  await gw(svc, `/workflow/runtime/tasks/${enc(task.id)}`, { method: 'POST', body: { action: 'complete', variables } })
}

app.post('/api/tasks/:id', async (req) => {
  const svc = await bffToken()
  // Body: { values } (any task) or { decision, comment } (review).
  const body = req.body ?? {}
  await completeTask(svc, req.user, await allowedTask(svc, req.user, req.params.id), body.values ?? body)
  return { ok: true }
})

// Questions the assistant could not answer. Not ward-scoped: any officer may take them.
const officerOnly = { preHandler: async (req) => { if (!req.user.roles.includes('officer')) throw new HttpError(403, 'Chỉ cán bộ được xem câu hỏi chuyển đến') } }
app.get('/api/referred-questions', officerOnly, async () =>
  gw(await bffToken(), '/data/referred_questions?select=id,question,asked_at,answered&order=answered.asc,asked_at.desc&limit=100'))
app.post('/api/referred-questions/:id/answered', officerOnly, async (req) => {
  const found = /^\d{1,15}$/.test(req.params.id) ? await gw(await bffToken(), `/data/referred_questions?id=eq.${req.params.id}&select=id`,
    { method: 'PATCH', body: { answered: true }, prefer: 'return=representation' }) : []
  if (!found?.length) throw new HttpError(404, 'Không tìm thấy câu hỏi')
  return { ok: true }
})

// Issued documents. Users read the list through the document_list view (filer: own, officer: own ward);
// writes go through the ledger RPCs.
app.get('/api/documents', async (req) => gw(req.user.token, '/data/document_list?order=issued_at.desc'))

// Public: no login. verify_document returns only the abbreviated holder name.
app.get('/public/verify/:id', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
  reply.header('Cache-Control', 'no-store')
  if (!UUID.test(req.params.id)) return { status: 'khong-ton-tai' }
  return gw(await bffToken(), '/data/rpc/verify_document', { method: 'POST', body: { p: { id: req.params.id } } })
})

// Public assistant. Ward lookup data and law names are loaded once, after the platform has them.
const OUTSIDE_NAMES = readFileSync(join(ROOT, 'data/areas-vn-names.csv'), 'utf8').trim().split('\n').slice(1)
  .map((line) => { const [name, province] = line.split(','); return { name, province } })
let knowledge = null
// shortcut: cached for the process lifetime; areas and laws change only with a seed at start-up. Reload when the designer edits them.
async function loadKnowledge(svc) {
  if (knowledge) return knowledge
  const [areas, legacy, laws] = await Promise.all([
    gw(svc, '/data/areas?select=code,name'),
    gw(svc, '/data/legacy_areas?select=code,name,district,province,new_code,is_default'),
    gw(svc, '/data/laws?select=slug,number,title'),
  ])
  const loaded = { index: buildAreaIndex(legacy, areas, OUTSIDE_NAMES), laws: new Map(laws.map((l) => [l.slug, l])) }
  if (areas.length && laws.length) knowledge = loaded
  return loaded
}

const validTurn = (t) => ['user', 'assistant'].includes(t?.role) && typeof t.content === 'string' && t.content.length <= 500
app.post('/public/ask', { bodyLimit: 2048, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
  const { question, history = [], wardCode } = req.body ?? {}
  if (typeof question !== 'string' || !question.trim() || question.length > 500) throw new HttpError(400, 'Hãy nhập câu hỏi (tối đa 500 ký tự)')
  if (!Array.isArray(history) || history.length > 6 || !history.every(validTurn)) throw new HttpError(400, 'Lịch sử hội thoại không hợp lệ')
  if (wardCode !== undefined && (typeof wardCode !== 'string' || !/^\d{5}$/.test(wardCode))) throw new HttpError(400, 'Mã phường/xã không hợp lệ')
  const svc = await bffToken()
  const { index, laws } = await loadKnowledge(svc)
  return ask({ question: question.trim(), history, wardCode }, {
    index,
    laws,
    chat,
    retrieve: (query) => retrieveChunks(svc, query, 6, gw),
    refer: (q) => gw(svc, '/data/referred_questions', { method: 'POST', body: { question: q } }),
  })
})

app.get('/v/:id', (_req, reply) => reply.sendFile('verify.html'))

async function visibleDocument(user, id) {
  const [doc] = UUID.test(id) ? await gw(user.token, `/data/document_list?id=eq.${id}`) : []
  if (!doc) throw new HttpError(404, 'Không tìm thấy giấy')
  return doc
}

app.get('/api/documents/:id/pdf', async (req, reply) => {
  const doc = await visibleDocument(req.user, req.params.id)
  const res = await getFile(`documents/${doc.id}.pdf`)
  reply.header('Content-Type', 'application/pdf')
  return reply.send(Buffer.from(await res.arrayBuffer()))
})

app.post('/api/documents/:id/revoke', async (req) => {
  if (!req.user.roles.includes('officer')) throw new HttpError(403, 'Chỉ cán bộ được thu hồi giấy')
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : ''
  if (!reason || reason.length > 500) throw new HttpError(400, 'Hãy nhập lý do thu hồi (tối đa 500 ký tự)')
  const doc = await visibleDocument(req.user, req.params.id)
  if (doc.status === 'da-thu-hoi') throw new HttpError(409, 'Giấy này đã bị thu hồi')
  try {
    await gw(await bffToken(), '/data/rpc/revoke_document', { method: 'POST', body: { p: { id: doc.id, reason, actor: req.user.username } } })
  } catch (e) {
    // Another officer revoked it between the check above and the call.
    if (String(e.detail ?? '').includes('đã bị thu hồi')) throw new HttpError(409, 'Giấy này đã bị thu hồi')
    throw e
  }
  return { ok: true }
})

app.post('/api/files', async (req) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, 'Chỉ nhận PDF, PNG, JPEG hoặc TXT, tối đa 10 MB')
  let name = String(req.headers['x-file-name'] ?? 'tep')
  try { name = decodeURIComponent(name) } catch { /* keep the raw header; it is sanitised below */ }
  name = name.replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(0, 100)
  if (!FILE_NAME.test(name)) name = `_${name}`.slice(0, 100) // never a leading dot, so no name is "." or ".."
  const key = `${randomUUID()}/${name}`
  await putFile(key, req.body, req.headers['content-type'])
  return { key }
})

// shortcut: anyone signed in who knows the random key can download; check the owning request when files get sensitive.
app.get('/api/files/:id/:name', async (req, reply) => {
  // Only keys made by the upload above: a UUID and a name with no leading dot. That rules out ".", ".." and decoded
  // "/", so a request cannot reach the bucket listing or documents/ (issued PDFs go through /api/documents/:id/pdf).
  if (!UUID.test(req.params.id) || !FILE_NAME.test(req.params.name)) throw new HttpError(404, 'Không tìm thấy tệp')
  const res = await getFile(`${enc(req.params.id)}/${enc(req.params.name)}`)
  reply.header('Content-Type', res.headers.get('content-type') ?? 'application/octet-stream')
  reply.header('X-Content-Type-Options', 'nosniff')
  reply.header('Content-Disposition', 'attachment')
  return reply.send(Buffer.from(await res.arrayBuffer()))
})

// Linked data: /id/... answers JSON-LD to machines and the SPA page to browsers. Public, read-only.
const ID_PARAM = { code: /^[0-9A-Za-z.-]{1,20}$/, lawSlug: /^[a-z0-9-]{1,80}$/, article: /^(dieu-\d{1,4}|phu-luc(-[a-z0-9]{1,10})?)$/ }
const idLimit = { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }
const wantsLd = (req) => req.query.format === 'jsonld' || String(req.headers.accept ?? '').includes('application/ld+json')
const rows = async (path) => gw(await bffToken(), `/data/${path}`)
// A knowledge table that is not there yet (404) is the same as having no rows; other failures still surface.
const optionalRows = (path) => rows(path).catch((e) => { if (e.status === 404) return []; throw e })

const ID_LOADERS = {
  '/id/area/:code': async ({ code }) => {
    if (code === HCM_CODE) return provinceLd()
    const [area] = await rows(`areas?code=eq.${code}`)
    return area && areaLd(area, await rows(`legacy_areas?new_code=eq.${code}`))
  },
  '/id/legacy-area/:code': async ({ code }) => {
    const found = await rows(`legacy_areas?code=eq.${code}`)
    return found.length ? legacyAreaLd(found[0], found.map((r) => ({ code: r.new_code }))) : null
  },
  '/id/service/:code': async ({ code }) => {
    const [service] = await optionalRows(`services?code=eq.${code}&status=eq.xuat-ban`)
    return service && serviceLd(service)
  },
  '/id/law/:lawSlug/:article': async ({ lawSlug, article }) => {
    const [found] = await optionalRows(`law_articles?id=eq.${lawSlug}/${article}`)
    const [law] = found ? await optionalRows(`laws?slug=eq.${lawSlug}`) : []
    return law && articleLd(found, law)
  },
}
const sendLd = (reply, node) => reply.type('application/ld+json').send(JSON.stringify(node))

for (const [path, load] of Object.entries(ID_LOADERS)) {
  app.get(path, idLimit, async (req, reply) => {
    reply.header('Vary', 'Accept')
    if (!wantsLd(req)) return reply.sendFile('index.html')
    const node = Object.entries(req.params).every(([k, v]) => ID_PARAM[k].test(v)) ? await load(req.params) : null
    if (!node) throw new HttpError(404, 'Không tìm thấy')
    return sendLd(reply, node)
  })
}

app.get('/id/graph.jsonld', idLimit, async (_req, reply) => {
  const [areas, legacy, services, articles, laws] = await Promise.all([
    rows('areas'), rows('legacy_areas'), optionalRows('services?status=eq.xuat-ban'), optionalRows('law_articles'), optionalRows('laws'),
  ])
  return sendLd(reply, graphLd({ areas, legacy, services, articles, laws }))
})

// Procedure designer. Rows are read and written with the service token; this role check is the access rule.
const designerOnly = { preHandler: async (req) => { if (!req.user.roles.includes('designer')) throw new HttpError(403, 'Chỉ người thiết kế thủ tục được dùng chức năng này') } }

app.get('/api/designer/services', designerOnly, async () =>
  gw(await bffToken(), '/data/services?select=code,name,status,process_key,updated_by,updated_at,jsonld,draft&order=code'))

// Legislation picker: articles in force whose law number, article or title contain every word of q (all of them without q).
app.get('/api/designer/articles', designerOnly, async (req) => {
  const svc = await bffToken()
  const [articles, laws] = await Promise.all([gw(svc, '/data/law_articles?select=id,law_slug,number,title,replaced_by&order=id'), gw(svc, '/data/laws?select=slug,number')])
  const lawNumber = new Map(laws.map((l) => [l.slug, l.number]))
  const words = String(req.query.q ?? '').slice(0, 100).toLocaleLowerCase('vi').split(/\s+/).filter(Boolean)
  return articles.filter((a) => !a.replaced_by && lawNumber.has(a.law_slug)).map((a) => ({
    id: a.id, law: lawNumber.get(a.law_slug), article: a.number == null ? 'Phụ lục' : `Điều ${a.number}`, title: a.title,
  })).filter((a) => words.every((w) => `${a.law} ${a.article} ${a.title}`.toLocaleLowerCase('vi').includes(w))).slice(0, 30)
})

// Saves a draft into `draft`; a published version stays live in `jsonld` until the draft is published.
// A code never seen before gets a row with status 'nhap'. ?new=1 refuses an existing code. Full validation happens at publish.
app.put('/api/designer/services/:code', designerOnly, async (req) => {
  const s = req.body
  const { code } = req.params
  const svc = await bffToken()
  const errors = []
  if (!CODE.test(code) || s?.identifier !== code) errors.push('Mã thủ tục không hợp lệ hoặc không khớp đường dẫn')
  if (typeof s?.name !== 'string' || !s.name.trim()) errors.push('Thiếu tên thủ tục')
  if (!JURISDICTIONS.includes(s?.['x:jurisdiction'])) errors.push('Nơi nộp phải là "noi-cu-tru" hoặc "bat-ky"')
  const exists = !errors.length && (await gw(svc, `/data/services?select=code&code=eq.${enc(code)}`)).length > 0
  if (exists && req.query.new) errors.push(`Mã thủ tục ${code} đã tồn tại`)
  if (errors.length) throw Object.assign(new HttpError(400, 'Bản nháp chưa hợp lệ'), { errors })
  const edit = { draft: s, updated_by: req.user.username, updated_at: new Date().toISOString() }
  if (exists) await gw(svc, `/data/services?code=eq.${enc(code)}`, { method: 'PATCH', body: edit })
  // shortcut: two designers creating the same new code at once — the second insert fails (502); fine for one designer.
  else await gw(svc, '/data/services', { method: 'POST', body: [{ code, name: s.name, jsonld: s, jurisdiction: s['x:jurisdiction'], status: 'nhap', ...edit }] })
  return { code, saved: true }
})

app.post('/api/designer/services/:code/publish', designerOnly, async (req) => {
  const svc = await bffToken()
  const [row] = CODE.test(req.params.code) ? await gw(svc, `/data/services?code=eq.${enc(req.params.code)}&select=jsonld,draft`) : []
  if (!row) throw new HttpError(404, 'Không tìm thấy thủ tục')
  return publish(svc, row.draft ?? row.jsonld, req.user.username, { gw, sync })
})

app.register(fastifyStatic, { root: join(ROOT, 'dist') })
return app
}

async function waitForPlatform(app) {
  for (let attempt = 1; ; attempt++) {
    try {
      await platform.ensureBucket()
      app.log.info(await seed({ gw: platform.gw, svc: await platform.bffToken() }), 'knowledge base seeded')
      return
    } catch (e) {
      if (attempt >= 60) throw e
      app.log.warn({ err: e.message, detail: e.detail }, 'platform not ready, retrying')
      await new Promise((r) => setTimeout(r, 5000))
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = await buildApp()
  await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 8000) })
  await waitForPlatform(app)
  startWorker('issue-document', issueHandler(app.log), app.log)
  startWorker('ai-notes', aiNotesHandler(app.log), app.log)
}
