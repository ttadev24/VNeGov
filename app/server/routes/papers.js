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
import { readFileSync } from 'node:fs'
import { HttpError } from '../forms.js'
import { localChat as agentLocalChat } from '../agent.js'
import { PAPER_TYPES, readPages } from '../ocr.js'
import { readPaper } from '../paperReader.js'

const docTypes = JSON.parse(readFileSync(new URL('../../data/doc-types.json', import.meta.url), 'utf8'))
const SERVICE_CODE = /^[\w.-]{1,40}$/

const maxPages = () => Math.max(1, Number(process.env.PAPER_MAX_PAGES) || 2)
const tooLong = (limit) => new HttpError(413, `Giấy tờ dài quá ${limit} trang, hãy chọn tệp ngắn hơn`)

// A body past the limit or of a type with no parser is refused by Fastify before the handler runs; give those the same Vietnamese words.
function refusal(err, _req, reply) {
  if (err.code === 'FST_ERR_CTP_BODY_TOO_LARGE') err = new HttpError(413, 'Tệp quá lớn, hãy chụp lại nhỏ hơn hoặc chọn tệp dưới 10 MB')
  else if (err.code === 'FST_ERR_CTP_INVALID_MEDIA_TYPE') err = new HttpError(415, 'Chỉ đọc được ảnh JPEG, PNG, WebP hoặc tệp PDF')
  reply.send(err)
}

// Papers are read with the local model only: what a citizen's paper says never leaves this machine.
export default async function paperRoutes(app, { gw, bffToken, localChat = agentLocalChat, fetch }) {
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
    // One page more than allowed: the service stops at maxPages, so only this tells a longer file from one that just fits.
    const { pages } = await readPages(req.body, type, { maxPages: limit + 1, fetch })
    if (pages.length > limit) throw tooLong(limit)
    const paper = await readPaper({ pages, docTypes, expected: expected.length ? expected : null, chat: localChat })

    const svc = await bffToken()
    try {
      // Counts that a paper was read, nothing of what it said.
      await gw(svc, '/data/usage_events', { method: 'POST', body: { kind: 'doc-giay', service_code: thuTuc ?? null, ward_code: null } })
    } catch (err) {
      req.log.warn({ err, detail: err.detail }, 'usage event not recorded')
    }
    req.log.info({ docType: paper.docType, fields: paper.fields.length, ms: Math.round(performance.now() - started) }, 'paper read')
    return { docType: paper.docType, name: paper.name, fields: paper.fields, pages: pages.map(({ width, height, preview }) => ({ width, height, ...(preview && { preview }) })) }
  })
}
