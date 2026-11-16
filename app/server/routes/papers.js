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
import { HttpError } from '../forms.js'
import { chat as agentChat, localChat as agentLocalChat, visionChat as agentVisionChat, paperProvider as agentPaperProvider } from '../agent.js'
import { PAPER_TYPES, readPages } from '../ocr.js'
import { readPaper } from '../paperReader.js'
import { DOC_TYPES as docTypes, FORM_CODES as formCodes, GENERIC, paperCatalog } from '../paperCatalog.js'
import { readWithVision } from '../paperVision.js'
import { replyToPapers } from '../paperReply.js'

const SERVICE_CODE = /^[\w.-]{1,40}$/
const REPLY_SERVICE_CODE = /^\d\.\d{6}$/
const MAX_MESSAGE = 500
const MAX_READINGS = 10
const MAX_VALUE = 200
const MAX_FIELDS = 20
// The caps paperVision.js puts on a generic paper's title and labels.
const MAX_NAME = 120
const MAX_LABEL = 80
const SOURCE = /^[\w-]{1,20}$/
const FIELD_ID = /^[\w.-]{1,64}$/

export const NOT_PAPER = 'Ảnh này không phải giấy tờ, nên tôi không đọc thông tin gì trên ảnh.'
export const UNREADABLE = 'Tôi chưa đọc được chữ trên giấy này. Bạn chụp lại thẳng, đủ sáng, không loá rồi gửi lại nhé.'
export const UNKNOWN = 'Tôi chưa nhận ra đây là giấy tờ nào. Bạn chụp lại rõ hơn hoặc chọn tệp khác nhé.'
const CHECKS_DOWN = 'Chưa kiểm được giấy tờ lúc này, bạn hãy thử lại sau'
// The sentence readPaper throws when the text model picks no type from the catalogue.
const UNRECOGNIZED = 'Chưa nhận ra loại giấy tờ này'

const maxPages = () => Math.max(1, Number(process.env.PAPER_MAX_PAGES) || 2)
const tooLong = (limit) => new HttpError(413, `Giấy tờ dài quá ${limit} trang, hãy chọn tệp ngắn hơn`)

// A body past the limit or of a type with no parser is refused by Fastify before the handler runs; give those the same Vietnamese words.
function refusal(err, _req, reply) {
  if (err.code === 'FST_ERR_CTP_BODY_TOO_LARGE') err = new HttpError(413, 'Tệp quá lớn, hãy chụp lại nhỏ hơn hoặc chọn tệp dưới 10 MB')
  else if (err.code === 'FST_ERR_CTP_INVALID_MEDIA_TYPE') err = new HttpError(415, 'Chỉ đọc được ảnh JPEG, PNG, WebP hoặc tệp PDF')
  reply.send(err)
}

// The reply's body is readings, not a file, so past the limit it asks for fewer papers rather than a smaller photo.
function replyRefusal(err, _req, reply) {
  if (err.code === 'FST_ERR_CTP_BODY_TOO_LARGE') err = new HttpError(413, 'Nội dung gửi lên quá lớn, hãy gửi ít giấy tờ hơn trong một lượt')
  reply.send(err)
}

// The line ids and the vision model's say-so stay on the server: the browser only learns whether a field was found on a line.
const publicField = ({ lineId, ...field }) => field
const hasText = (pages) => pages.some((p) => p.lines.length)

/**
 * With PAPER_PROVIDER=anthropic the photo goes to a vision model whose answer is checked against the OCR lines (ADR 0031);
 * when that gives nothing, or the provider is local, the text is read with the local model, from the pages already read.
 */
export default async function paperRoutes(app, { gw, bffToken, chat = agentChat, localChat = agentLocalChat, visionChat = agentVisionChat, paperProvider = agentPaperProvider, catalog, areaIndex, fetch }) {
  // The forms depend on the published procedures, so they are read per request and only when a reader or the reply needs them.
  // Unreadable, a photo is still read, only without the forms.
  const readServices = async () => (await catalog.publishedServices(await bffToken())).map((r) => r.jsonld)
  async function publishedServices() {
    try {
      return await readServices()
    } catch (err) {
      app.log.warn({ err, detail: err.detail }, 'published procedures unreadable; papers are handled without their forms')
      return []
    }
  }
  // The reply cannot go without them: the forms' required cells and the procedures to offer both come from there.
  async function replyServices() {
    try {
      return await readServices()
    } catch (err) {
      app.log.warn({ err, detail: err.detail }, 'published procedures unreadable; the paper reply is refused')
      throw new HttpError(503, CHECKS_DOWN)
    }
  }
  const visionCatalog = async () => paperCatalog(docTypes, await publishedServices(), formCodes)

  // Without the ward lookup the reply still goes out, only without old-place labels.
  async function places(log) {
    try {
      return (await areaIndex?.()) ?? null
    } catch (err) {
      log.warn({ err, detail: err.detail }, 'ward lookup unreadable; the paper reply has no place labels')
      return null
    }
  }

  // The readings of this turn come back from the browser: types and fields, never a photo. Nothing of them is stored.
  app.post('/public/papers/reply', { bodyLimit: 65536, errorHandler: replyRefusal, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const started = performance.now()
    const { message = '', readings, earlier = [], serviceCode } = req.body ?? {}
    if (typeof message !== 'string' || message.length > MAX_MESSAGE) throw new HttpError(400, `Lời nhắn tối đa ${MAX_MESSAGE} ký tự`)
    if (!Array.isArray(readings) || !readings.length || readings.length > MAX_READINGS) throw new HttpError(400, `Cần từ 1 đến ${MAX_READINGS} giấy đã đọc`)
    if (!Array.isArray(earlier) || readings.length + earlier.length > MAX_READINGS) throw new HttpError(400, `Cần từ 1 đến ${MAX_READINGS} giấy đã đọc`)
    if (!readings.every(validReading) || !earlier.every(validReading)) throw new HttpError(400, 'Giấy đã đọc không hợp lệ')
    if (serviceCode !== undefined && (typeof serviceCode !== 'string' || !REPLY_SERVICE_CODE.test(serviceCode))) throw new HttpError(400, 'Mã thủ tục không hợp lệ')
    const services = await replyServices()
    const papers = paperCatalog(docTypes, services, formCodes)
    if (!readings.every((r) => papers.some((t) => t.code === r.docType))) throw new HttpError(400, 'Loại giấy tờ không hợp lệ')
    const clean = ({ source, docType, name, fields }) => (docType === GENERIC.code
      ? { source, docType, name: tidy(name), fields: fields.map(({ id, label, value, checked }) => ({ id, label: tidy(label), value, checked: checked !== false })) }
      : { source, docType, fields: fields.map(({ id, value, checked }) => ({ id, value, checked: checked !== false })) })
    // The papers confirmed before come from the tab: one whose type is gone (a withdrawn form) is left out, and this turn's copy of a source wins.
    const turn = new Set(readings.map((r) => r.source))
    const before = earlier.filter((r) => papers.some((t) => t.code === r.docType) && !turn.has(r.source) && turn.add(r.source)).map(clean)
    const reply = await replyToPapers({ message: message.trim(), readings: readings.map(clean), earlier: before, serviceCode, services, catalog: papers, index: await places(req.log), chat, log: req.log })
    const warnings = reply.blocks.find((b) => b.type === 'paper-issues')?.items.length ?? 0
    req.log.info({ papers: readings.length, earlier: before.length, warnings, ms: Math.round(performance.now() - started) }, 'paper reply')
    return reply
  })

  app.post('/public/papers/read', { bodyLimit: Math.max(1, Number(process.env.PAPER_MAX_BYTES) || 10 * 1024 * 1024), errorHandler: refusal, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const started = performance.now()
    const type = (req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
    if (!PAPER_TYPES.includes(type) || !Buffer.isBuffer(req.body)) throw new HttpError(415, 'Chỉ đọc được ảnh JPEG, PNG, WebP hoặc tệp PDF')
    if (!req.body.length) throw new HttpError(400, 'Chưa có tệp để đọc')
    const { thuTuc, anh, loai } = req.query
    // A citizen may read a paper before choosing a procedure; a code that is given must still be a valid one.
    if (thuTuc !== undefined && (typeof thuTuc !== 'string' || !SERVICE_CODE.test(thuTuc))) throw new HttpError(400, 'Mã thủ tục không hợp lệ')
    if (anh !== undefined && !/^[1-9]\d?$/.test(anh)) throw new HttpError(400, 'Số thứ tự ảnh không hợp lệ')
    const known = new Set(docTypes.map((t) => t.code))
    const expected = typeof loai === 'string' ? loai.split(',').filter((c) => known.has(c)) : []

    const limit = maxPages()
    const cloud = paperProvider() === 'anthropic'
    // One page more than allowed: the service stops at maxPages, so only this tells a longer file from one that just fits.
    // A blank page is always let through: a vision model can still read handwriting or say it is not a paper, and the local path answers `unreadable` itself.
    const { pages } = await readPages(req.body, type, { maxPages: limit + 1, fetch, allowBlank: true })
    if (pages.length > limit) throw tooLong(limit)

    let reading = null
    let provider = 'local'
    if (cloud) {
      reading = await readWithVision({ buf: req.body, type, pages, docTypes: await visionCatalog(), chat: visionChat })
      if (reading) provider = 'anthropic'
    }
    // Only one OCR call per request: the local reader works on the pages already read.
    if (!reading) reading = await readLocally({ pages, expected: expected.length ? expected : null, localChat })
    return answer(req, started, { reading, pages, provider, thuTuc })
  })

  async function readLocally({ pages, expected, localChat }) {
    if (!hasText(pages)) return { kind: 'unreadable' }
    try {
      const paper = await readPaper({ pages, docTypes, expected, chat: localChat })
      return { kind: 'paper', docType: paper.docType, name: paper.name, fields: paper.fields.map((f) => ({ ...f, checked: true })) }
    } catch (err) {
      if (err instanceof HttpError && err.status === 422 && err.message === UNRECOGNIZED) return { kind: 'not-paper', unknown: true }
      throw err
    }
  }

  async function answer(req, started, { reading, pages, provider, thuTuc }) {
    const svc = await bffToken()
    try {
      // Counts that a paper was read, nothing of what it said.
      await gw(svc, '/data/usage_events', { method: 'POST', body: { kind: 'doc-giay', service_code: thuTuc ?? null, ward_code: null } })
    } catch (err) {
      req.log.warn({ err, detail: err.detail }, 'usage event not recorded')
    }
    const fields = reading.fields?.map(publicField)
    // The kind and whether the type was unknown, never the title or a label: a generic paper's can name a person.
    req.log.info({ kind: reading.kind, ...(reading.unknown && { unknown: true }), docType: reading.docType, fields: fields?.length ?? 0, checked: fields?.filter((f) => f.checked).length ?? 0, provider, ms: Math.round(performance.now() - started) }, 'paper read')
    const shown = pages.map(({ width, height, preview }) => ({ width, height, ...(preview && { preview }) }))
    if (reading.kind !== 'paper') return { kind: reading.kind, message: messageFor(reading), pages: shown, provider }
    return { kind: 'paper', docType: reading.docType, name: reading.name, ...(reading.summary && { summary: reading.summary }), fields, pages: shown, provider }
  }
}

function messageFor(reading) {
  if (reading.kind === 'unreadable') return UNREADABLE
  return reading.unknown ? UNKNOWN : NOT_PAPER
}

// Whitespace collapsed, so a title or label from the browser cannot pass for a line of its own in the model's user message.
const tidy = (text) => text.replace(/\s+/g, ' ').trim()
const printed = (text, max) => typeof text === 'string' && tidy(text) !== '' && text.length <= max

function validReading(r) {
  if (!r || typeof r !== 'object' || typeof r.docType !== 'string' || typeof r.source !== 'string' || !SOURCE.test(r.source)) return false
  if (!Array.isArray(r.fields) || r.fields.length > MAX_FIELDS) return false
  // A generic paper means nothing without its title and labels, which the reader gave it.
  const generic = r.docType === GENERIC.code
  if (generic && !printed(r.name, MAX_NAME)) return false
  return r.fields.every((f) => f && typeof f.id === 'string' && FIELD_ID.test(f.id) && typeof f.value === 'string' && f.value.length <= MAX_VALUE && (f.checked === undefined || typeof f.checked === 'boolean')
    && (!generic || printed(f.label, MAX_LABEL)))
}
