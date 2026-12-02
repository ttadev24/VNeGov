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
import QRCode from 'qrcode'
import { HttpError } from '../forms.js'
import { normalizeCode } from '../codes.js'
import { BAD_ADDRESS, checklistTtlDays, createChecklist, loadChecklist, updateChecklist } from '../checklists.js'
import { publicView } from '../questions.js'
import { precheckTrack } from '../precheck.js'
import { createCatalog } from '../catalog.js'
import { catalogOf } from '../paperCatalog.js'
import { validReading } from '../paperChecks.js'
import { speechFor } from '../speech.js'
import { renderPrecheckPdf } from '../precheckPdf.js'
import { createMailer, dailyMax, mailBudget, mailOn, sheetMail, validAddress } from '../mail.js'
import { publicUrlOf } from '../questionMail.js'

const NOT_FOUND = 'Không tìm thấy phiếu, có thể phiếu đã hết hạn'
const CHECKS_DOWN = 'Chưa kiểm được giấy tờ lúc này, bạn hãy thử lại sau'
const MAX_READINGS = 10
const MAX_KEYS = 40
const KEY = /^[\w.-]{1,64}$/
export const BODY_LIMIT = 65536
// The page shows these as they are, so each is a whole sentence.
const MAIL_OFF = 'Máy chủ chưa bật gửi email.'
const MAIL_NO_QUOTA = 'Hôm nay chưa gửi thư được, hãy in phiếu hoặc lưu mã.'
const MAIL_FAILED = 'Chưa gửi được thư lúc này, hãy thử lại hoặc in phiếu.'

const checklistCode = (raw) => {
  const code = normalizeCode(raw)
  if (!code?.startsWith('PCB-')) throw new HttpError(404, NOT_FOUND)
  return code
}

export const serviceCodeOf = (raw) => {
  if (typeof raw !== 'string' || !/^[\w.-]{1,40}$/.test(raw)) throw new HttpError(400, 'Mã thủ tục không hợp lệ')
  return raw
}

export const wardOf = (wardCode) => {
  if (wardCode !== undefined && (typeof wardCode !== 'string' || !/^\d{5}$/.test(wardCode))) throw new HttpError(400, 'Mã phường/xã không hợp lệ')
}

export const keysOf = (list) => {
  if (list === undefined) return []
  if (!Array.isArray(list) || list.length > MAX_KEYS || !list.every((k) => typeof k === 'string' && KEY.test(k))) throw new HttpError(400, 'Danh sách giấy tờ không hợp lệ')
  return list
}

// Readings have the shape the checks expect; the type check against the catalogue happens once that is read.
const shapedPapers = (papers) => {
  if (papers === undefined) return []
  if (!Array.isArray(papers) || papers.length > MAX_READINGS || !papers.every(validReading)) throw new HttpError(400, 'Giấy đã đọc không hợp lệ')
  return papers
}

/** The readings a page sends, checked against the document types in force, for the routes that work out a sheet. */
export function paperInput(catalog) {
  // The catalogue names the papers and fields in the warnings. A request that sends readings cannot be checked without it;
  // one that only reads or ticks still works, its warnings then name the papers by their codes.
  async function catalogFor(svc, { required, log }) {
    try {
      return catalogOf((await catalog.publishedServices(svc)).map((r) => r.jsonld))
    } catch (err) {
      log.warn({ err, detail: err.detail }, 'published procedures unreadable; paper checks use the shipped document types only')
      if (required) throw new HttpError(503, CHECKS_DOWN)
      return catalogOf([])
    }
  }

  // The values of the readings are used for this call and dropped: only the warnings, which carry none, reach the stored row.
  async function readPapers(papers, svc, log) {
    const readings = shapedPapers(papers)
    const types = await catalogFor(svc, { required: readings.length > 0, log })
    if (!readings.every((r) => types.some((t) => t.code === r.docType))) throw new HttpError(400, 'Loại giấy tờ không hợp lệ')
    return { readings, types }
  }

  return { catalogFor, readPapers }
}

export default async function checklistRoutes(app, { gw, bffToken, signer, catalog = createCatalog(gw), env = process.env, mailer, budget = mailBudget({ dailyMax: dailyMax(env) }), now, renderPdf = renderPrecheckPdf }) {
  const { catalogFor, readPapers } = paperInput(catalog)
  // The page hides every mention of e-mail unless the server can send it.
  const withMail = (sheet) => ({ ...sheet, canEmail: mailOn(env) })
  // The summary is read aloud by the large-text screen: the server signs the sentences, the browser only asks for them.
  const spoken = (sheet) => withMail(signer ? { ...sheet, speech: speechFor(sheet.checklist.summary, signer) } : sheet)
  let smtp
  const mailerOf = () => mailer ?? (smtp ??= createMailer({ env }))

  app.post('/public/checklists', { bodyLimit: BODY_LIMIT, config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req) => {
    const { serviceCode, wardCode, facts, confirmed, papers, ticked, others, form, unknownPapers, email } = req.body ?? {}
    serviceCodeOf(serviceCode)
    wardOf(wardCode)
    const ticks = keysOf(ticked)
    const svc = await bffToken()
    const { readings, types } = await readPapers(papers, svc, req.log)
    const made = await createChecklist({ gw, svc, serviceCode, wardCode, facts, confirmed, papers: readings, ticked: ticks, others, form, unknownPapers, email, env, catalog: types, ttlDays: checklistTtlDays(), now, log: req.log })
    try {
      await gw(svc, '/data/usage_events', { method: 'POST', body: { kind: 'lap-phieu', service_code: serviceCode, ward_code: wardCode ?? null } })
    } catch (err) {
      // A usage count is not worth losing the citizen's sheet over.
      req.log.warn({ err, detail: err.detail }, 'usage event not recorded')
    }
    return spoken(made)
  })

  // A file linked to a question also shows that question's track and answer, from its public view only. A question that
  // cannot be read leaves the file open with no track.
  const withQuestion = async (found, svc) => {
    const { precheck } = found
    if (!precheck?.questionCode) return found
    const view = await publicView({ gw, token: svc, code: precheck.questionCode, env }).catch(() => null)
    const answer = view?.answer ? { text: view.answer.text, citations: view.answer.citations, approvedAt: view.answer.approvedAt } : null
    return { ...found, precheck: { ...precheck, track: view ? precheckTrack({ question: view, recheckedAt: precheck.recheckedAt }) : null, answer } }
  }

  // The two-page PDF of a pre-check file; a plain checklist has none.
  const pdfOf = (code, found) => renderPdf({
    service: { name: found.precheck.name },
    fields: found.precheck.fields,
    form: found.precheck.form,
    checklist: found.checklist,
    result: found.precheck.result,
    code,
    expiresAt: found.expiresAt,
    publicUrl: publicUrlOf(env),
  })

  app.get('/public/checklists/:code', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const code = checklistCode(req.params.code)
    const svc = await bffToken()
    const found = await loadChecklist({ gw, svc, code, catalog: await catalogFor(svc, { required: false, log: req.log }), ttlDays: checklistTtlDays(), now, log: req.log })
    if (!found) throw new HttpError(404, NOT_FOUND)
    reply.header('Cache-Control', 'no-store')
    return spoken(await withQuestion(found, svc))
  })

  app.get('/public/checklists/:code/pdf', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const code = checklistCode(req.params.code)
    const svc = await bffToken()
    const found = await loadChecklist({ gw, svc, code, catalog: await catalogFor(svc, { required: false, log: req.log }), ttlDays: checklistTtlDays(), withBasis: false, log: req.log })
    if (!found?.precheck) throw new HttpError(404, NOT_FOUND)
    let pdf
    try {
      pdf = Buffer.from(await pdfOf(code, found))
    } catch (err) {
      // Only the error name is logged: a render error may quote the citizen's text.
      req.log.error({ errName: err?.name }, 'pre-check pdf not rendered')
      throw new HttpError(503, 'Chưa tạo được bản PDF, hãy thử lại sau')
    }
    reply.header('Content-Type', 'application/pdf').header('Content-Disposition', `inline; filename="ho-so-${code}.pdf"`).header('Cache-Control', 'no-store')
    return pdf
  })

  // Not a usage event: the count of sheets made counts a sheet once, however often it is updated.
  app.patch('/public/checklists/:code', { bodyLimit: BODY_LIMIT, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const code = checklistCode(req.params.code)
    const { wardCode, facts, confirmed, papers, ticked, tick, untick, seen, others, form, unknownPapers, email } = req.body ?? {}
    wardOf(wardCode)
    if (seen !== undefined && typeof seen !== 'boolean') throw new HttpError(400, 'Giá trị "đã xem" không hợp lệ')
    // ticked left out keeps the stored ticks; an empty list clears them.
    const ticks = { ticked: ticked === undefined ? undefined : keysOf(ticked), tick: keysOf(tick), untick: keysOf(untick) }
    const svc = await bffToken()
    const { readings, types } = await readPapers(papers, svc, req.log)
    const updated = await updateChecklist({ gw, svc, code, wardCode, facts, confirmed, papers: readings, ...ticks, seen, others, form, unknownPapers, email, env, catalog: types, ttlDays: checklistTtlDays(), now, log: req.log })
    if (!updated) throw new HttpError(404, NOT_FOUND)
    reply.header('Cache-Control', 'no-store')
    return spoken(updated)
  })

  // The address lives only in this handler: it goes to the mailer and is never logged, stored or put in an error.
  // Five an hour from one address: a per-minute limit would still let one address send thousands a day, past MAIL_DAILY_MAX.
  app.post('/public/checklists/:code/email', { bodyLimit: 1024, config: { rateLimit: { max: 5, timeWindow: '1 hour' } } }, async (req, reply) => {
    if (!mailOn(env)) throw new HttpError(503, MAIL_OFF)
    const to = req.body?.email
    if (!validAddress(to)) throw new HttpError(400, BAD_ADDRESS)
    const code = checklistCode(req.params.code)
    const svc = await bffToken()
    const found = await loadChecklist({ gw, svc, code, catalog: await catalogFor(svc, { required: false, log: req.log }), ttlDays: checklistTtlDays(), withBasis: false, log: req.log })
    if (!found) throw new HttpError(404, NOT_FOUND)
    const { serviceCode } = found.checklist
    const [service] = await catalog.publishedServices(svc, `&code=eq.${encodeURIComponent(serviceCode)}`)
    const message = sheetMail({ code, name: service?.name ?? serviceCode, checklist: found.checklist, expiresAt: found.expiresAt, publicUrl: publicUrlOf(env) })
    let attachments
    if (found.precheck) {
      try {
        attachments = [{ filename: `ho-so-${code}.pdf`, content: Buffer.from(await pdfOf(code, found)) }]
      } catch (err) {
        // The plain mail still goes; the log names the class only, never the text the citizen typed.
        req.log.warn({ errName: err?.name }, 'checklist pdf not rendered, mail sent without it')
      }
    }
    // Taken right before the send, so only a send can use it up (and two at once cannot both pass); a failed send gives it back.
    if (!budget.take(code)) throw new HttpError(429, MAIL_NO_QUOTA)
    try {
      await mailerOf().send({ to, ...message, ...(attachments && { attachments }) })
    } catch (err) {
      budget.release(code)
      // Not the message, which may quote the address: the class, the SMTP code and the server's reply code say what went wrong.
      req.log.warn({ sent: false, errName: err?.name, errCode: err?.code, errResponseCode: err?.responseCode }, 'checklist mail not sent')
      throw new HttpError(502, MAIL_FAILED)
    }
    req.log.info({ sent: true }, 'checklist mail sent')
    try {
      await gw(svc, '/data/usage_events', { method: 'POST', body: { kind: 'gui-phieu-email', service_code: serviceCode } })
    } catch (err) {
      req.log.warn({ err, detail: err.detail }, 'usage event not recorded')
    }
    reply.header('Cache-Control', 'no-store')
    return { sent: true }
  })

  app.get('/public/checklists/:code/qr.svg', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const code = checklistCode(req.params.code)
    // PUBLIC_URL is read per call so a deployment can change it without a rebuild.
    const svg = await QRCode.toString(`${(process.env.PUBLIC_URL || 'http://localhost:8000').replace(/\/+$/, '')}/phieu?ma=${code}`, { type: 'svg' })
    reply.header('Content-Type', 'image/svg+xml').header('Cache-Control', 'no-store')
    return svg
  })
}
