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
import { readFileSync, readdirSync } from 'node:fs'
import { HttpError } from '../forms.js'
import { localChat as agentLocalChat, visionChat as agentVisionChat, paperProvider as agentPaperProvider } from '../agent.js'
import { PAPER_TYPES, readPages } from '../ocr.js'
import { readPaper } from '../paperReader.js'
import { paperCatalog } from '../paperCatalog.js'
import { readWithVision } from '../paperVision.js'

const docTypes = JSON.parse(readFileSync(new URL('../../data/doc-types.json', import.meta.url), 'utf8'))
// The procedures whose declaration form this system prints, so a photo of one can be read field by field.
const formCodes = readdirSync(new URL('../../data/forms/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -'.json'.length))
const SERVICE_CODE = /^[\w.-]{1,40}$/

export const NOT_PAPER = 'Ảnh này không phải giấy tờ, nên tôi không đọc thông tin gì trên ảnh.'
export const UNREADABLE = 'Tôi chưa đọc được chữ trên giấy này. Bạn chụp lại thẳng, đủ sáng, không loá rồi gửi lại nhé.'
export const UNKNOWN = 'Tôi chưa nhận ra đây là giấy tờ nào. Bạn chụp lại rõ hơn hoặc chọn tệp khác nhé.'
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

// The line ids and the vision model's say-so stay on the server: the browser only learns whether a field was found on a line.
const publicField = ({ lineId, ...field }) => field
const hasText = (pages) => pages.some((p) => p.lines.length)

/**
 * With PAPER_PROVIDER=anthropic the photo goes to a vision model whose answer is checked against the OCR lines (ADR 0031);
 * when that gives nothing, or the provider is local, the text is read with the local model, from the pages already read.
 */
export default async function paperRoutes(app, { gw, bffToken, localChat = agentLocalChat, visionChat = agentVisionChat, paperProvider = agentPaperProvider, catalog, fetch }) {
  // The forms depend on the published procedures, so they are read per request and only when the vision model will see them.
  async function visionCatalog() {
    try {
      const rows = await catalog.publishedServices(await bffToken())
      return paperCatalog(docTypes, rows.map((r) => r.jsonld), formCodes)
    } catch (err) {
      app.log.warn({ err, detail: err.detail }, 'paper forms not offered to the vision model')
      return docTypes
    }
  }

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
    req.log.info({ docType: reading.docType, fields: fields?.length ?? 0, checked: fields?.filter((f) => f.checked).length ?? 0, provider, ms: Math.round(performance.now() - started) }, 'paper read')
    const shown = pages.map(({ width, height, preview }) => ({ width, height, ...(preview && { preview }) }))
    if (reading.kind !== 'paper') return { kind: reading.kind, message: messageFor(reading), pages: shown, provider }
    return { kind: 'paper', docType: reading.docType, name: reading.name, ...(reading.summary && { summary: reading.summary }), fields, pages: shown, provider }
  }
}

function messageFor(reading) {
  if (reading.kind === 'unreadable') return UNREADABLE
  return reading.unknown ? UNKNOWN : NOT_PAPER
}
