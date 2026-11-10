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
import { HttpError, refuse } from '../forms.js'
import { designerAny, designerOnly, basicProblems, CODE, JURISDICTIONS, SO_ROLE } from '../designer.js'
import { previewCertificate } from '../issuing.js'
import { lawInForce } from '../lawTime.js'
import { parseAsOf } from '../asOf.js'
import { LOCKED_FIELDS, citationStatus, defaultFlow, hoursOf, flowErrors, flowRules } from '../layers.js'

const enc = encodeURIComponent

const FLOW_CHECK_MAX_STEPS = 50
const FLOW_CHECK_MAX_TEXT = 200
const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const PREVIEW_MAX_BODY = 4096
const tooLong = (record) => isRecord(record) && Object.values(record).some((v) => typeof v === 'string' && v.length > FLOW_CHECK_MAX_TEXT)

export default async function designerRoutes(app, { gw, bffToken, store, now = () => new Date() }) {
  // The page cannot import server code, so the flow and the deadline in hours come with each row.
  app.get('/api/designer/services', designerAny, async () => {
    const [rows, packages] = await Promise.all([
      gw(await bffToken(), '/data/services?select=code,name,status,process_key,updated_by,updated_at,jsonld,draft&order=code'),
      store.packageInfo(),
    ])
    return rows.map((r) => {
      const s = r.draft ?? r.jsonld
      return { ...r, package: packages.get(r.code) ?? null, flow: s?.['x:flow'] ?? defaultFlow(s?.processingTime), deadlineHours: hoursOf(s?.processingTime) }
    })
  })

  // Legislation picker: articles in force on ?asOf= (today without it) whose law number, article or title contain every word of q (all of them without q).
  // A law that takes effect later is not offered: a service may not cite it yet.
  app.get('/api/designer/articles', designerAny, async (req) => {
    const asOf = parseAsOf(req.query.asOf, now())
    const svc = await bffToken()
    const [articles, laws] = await Promise.all([gw(svc, '/data/law_articles?select=id,law_slug,number,title,replaced_by&order=id'), gw(svc, '/data/laws?select=slug,number,effective_from,effective_to')])
    const lawNumber = new Map(laws.filter((l) => lawInForce(l, asOf)).map((l) => [l.slug, l.number]))
    const words = String(req.query.q ?? '').slice(0, 100).toLocaleLowerCase('vi').split(/\s+/).filter(Boolean)
    return articles.filter((a) => !a.replaced_by && lawNumber.has(a.law_slug)).map((a) => ({
      id: a.id, law: lawNumber.get(a.law_slug), article: a.number == null ? 'Phụ lục' : `Điều ${a.number}`, title: a.title,
    })).filter((a) => words.every((w) => `${a.law} ${a.article} ${a.title}`.toLocaleLowerCase('vi').includes(w))).slice(0, 30)
  })

  // Fills a new draft from a procedure code: the held national package, else the bundled snapshot; needs no network.
  // A code the province already has is reported with its row, which the page opens instead (Q12).
  app.get('/api/designer/lookup/:code', {
    ...designerAny,
    config: { rateLimit: { max: 30, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } },
  }, async (req) => {
    const { code } = req.params
    if (!CODE.test(code)) throw new HttpError(400, 'Mã thủ tục không hợp lệ')
    const asOf = parseAsOf(req.query.asOf, now())
    const svc = await bffToken()
    const [national, articles, laws, [row]] = await Promise.all([
      store.lookup(code),
      gw(svc, '/data/law_articles?select=id,law_slug,number,title,replaced_by'),
      gw(svc, '/data/laws?select=slug,number,effective_from,effective_to'),
      gw(svc, `/data/services?code=eq.${enc(code)}&select=status,draft,jsonld`),
    ])
    const current = row && (row.draft ?? row.jsonld)
    if (!national && !row) {
      // The Bộ role cannot fetch packages, so it is told who can instead of being sent to the Kho.
      const next = req.user.roles.includes(SO_ROLE) ? 'Hãy nhập tay, hoặc lấy gói quốc gia về ở Kho.' : 'Hãy nhập tay để xem thử; người của Sở có thể lấy gói quốc gia về ở Kho.'
      throw new HttpError(404, `Mã ${code} không có trong gói quốc gia đã giữ hay ảnh chụp đi kèm. ${next}`)
    }
    const found = national ?? { source: 'row', locked: false, ref: null, reviewed: false, service: current }
    // A row is validated only at publish, so its legislation may hold anything; only string ids can be matched.
    const legislation = found.service?.legislation
    const ids = Array.isArray(legislation) ? legislation.filter((id) => typeof id === 'string') : []
    return {
      code, ...found, nationalFields: LOCKED_FIELDS,
      citations: citationStatus(ids, articles, laws, asOf),
      existing: Boolean(row), status: row?.status ?? null, ...(row ? { current } : {}),
    }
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
    if (errors.length) throw refuse(errors, 'Bản nháp chưa hợp lệ')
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
    return store.release(row.draft ?? row.jsonld, req.user.username)
  })

  // Stateless: validates only what the page sends, so the checklist agrees with what publishing will enforce.
  app.post('/api/designer/flow-check', {
    ...designerAny,
    bodyLimit: 32768,
    config: { rateLimit: { max: 120, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } },
  }, async (req) => {
    if (!isRecord(req.body)) throw refuse(['Thân yêu cầu phải là một đối tượng'], 'Yêu cầu không hợp lệ')
    const { flow, processingTime, xacMinh, verificationTime } = req.body
    if (Array.isArray(flow) && flow.length > FLOW_CHECK_MAX_STEPS) throw refuse([`Luồng có tối đa ${FLOW_CHECK_MAX_STEPS} bước`], 'Yêu cầu không hợp lệ')
    const longText = (v) => typeof v === 'string' && v.length > FLOW_CHECK_MAX_TEXT
    if (longText(processingTime) || longText(verificationTime) || (Array.isArray(flow) && flow.some(tooLong)) || tooLong(xacMinh)) {
      throw refuse([`Mỗi chuỗi tối đa ${FLOW_CHECK_MAX_TEXT} ký tự`], 'Yêu cầu không hợp lệ')
    }
    const steps = Array.isArray(flow) ? flow : []
    const totalHours = steps.reduce((n, s) => n + (isRecord(s) && Number.isFinite(s.so_gio) ? s.so_gio : 0), 0)
    return {
      errors: flowErrors(flow, processingTime, xacMinh, verificationTime),
      rules: flowRules(flow, processingTime, xacMinh, verificationTime),
      totalHours,
      limitHours: hoursOf(processingTime),
      branchHours: isRecord(xacMinh) && Number.isFinite(xacMinh.so_gio) ? xacMinh.so_gio : null,
      branchLimitHours: hoursOf(verificationTime),
    }
  })

  // Stateless and unsigned: renders what issue() would print for this draft, without a ledger row, a stored file or
  // OpenBao. The ward and the holder are fixed samples, never read from the body.
  app.post('/api/designer/certificate-preview', {
    ...designerAny,
    bodyLimit: PREVIEW_MAX_BODY,
    config: { rateLimit: { max: 20, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } },
  }, async (req, reply) => {
    if (!isRecord(req.body)) throw refuse(['Thân yêu cầu phải là một đối tượng'], 'Chưa dựng được giấy mẫu')
    const { name, identifier, 'x:certificateValidityMonths': months } = req.body
    // The rules validateService applies at publish.
    const errors = Object.values(basicProblems({ identifier, name, months })).filter(Boolean)
    if (errors.length) throw refuse(errors, 'Chưa dựng được giấy mẫu')
    const bytes = await previewCertificate({ name, identifier, months })
    // nosniff like /api/files in routes/documents.js; inline (not attachment) because the page opens the sample in a tab.
    return reply.header('Content-Type', 'application/pdf').header('Cache-Control', 'no-store')
      .header('X-Content-Type-Options', 'nosniff').header('Content-Disposition', 'inline; filename="giay-mau.pdf"')
      .send(Buffer.from(bytes))
  })
}
