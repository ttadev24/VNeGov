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
import { readerConfig } from '../../readerLlm.js'
import { readPapers } from '../../routes/readings.js'
import { ToolError, refuseInReview } from './errors.js'

const enc = encodeURIComponent

async function currentNames(ctx) {
  const [row] = await ctx.gw(await ctx.bffToken(), `/data/services?code=eq.${enc(ctx.code)}&select=jsonld,draft`)
  const docs = (row?.draft ?? row?.jsonld)?.documentsRequired
  return Array.isArray(docs) ? docs.map((d) => String(d?.name ?? '')) : []
}

async function read({ fileId }, ctx) {
  const guard = async () => refuseInReview(ctx, await ctx.bffToken())
  await guard()
  const file = ctx.files.get(fileId, ctx.user.username)
  if (!file) throw new ToolError('file-expired')
  ctx.progress(`Đang đọc tệp «${file.name}»`)
  const seen = new Set()
  const r = await readPapers({
    gw: ctx.gw, token: ctx.bffToken, putFile: ctx.putFile, chat: ctx.chat.reader, config: readerConfig(), code: ctx.code, user: ctx.user,
    name: file.name, body: file.body, docKind: file.docKind, signal: ctx.signal, documents: await currentNames(ctx),
    onItem: ({ key }) => {
      if (seen.has(key)) return
      seen.add(key)
      ctx.progress(`Đã đọc ${seen.size} giấy`)
    },
    onReset: () => {
      seen.clear()
      ctx.progress('AI đọc lại tệp từ đầu')
    },
    beforeStore: guard,
  })
  if (!r.items.length) return { skip: 'khong-co-giay-to', summary: '0 giấy', data: { count: 0 }, sources: [{ sha256: r.sha256 }] }
  return {
    summary: `${r.items.length} giấy`,
    data: { readingId: r.id, count: r.items.length },
    sources: [{ sha256: r.sha256 }],
  }
}

export const tools = [
  {
    name: 'trich_giay_to', title: 'Trích giấy tờ phải nộp', access: 'suggest', usesModel: true,
    input: { type: 'object', properties: { fileId: { type: 'string' } }, required: ['fileId'], additionalProperties: false },
    run: read,
  },
]
