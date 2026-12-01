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
import { readForm } from '../../routes/readings.js'
import { ToolError, refuseInReview } from './errors.js'

async function read({ fileId }, ctx) {
  const guard = async () => refuseInReview(ctx, await ctx.bffToken())
  await guard()
  const file = ctx.files.get(fileId, ctx.user.username)
  if (!file) throw new ToolError('file-expired')
  ctx.progress(`Đang đọc tệp «${file.name}»`)
  // An item is sent again when a later one changes it, so the count is of the keys.
  const seen = new Set()
  const r = await readForm({
    gw: ctx.gw, token: ctx.bffToken, putFile: ctx.putFile, chat: ctx.chat.reader, config: readerConfig(), code: ctx.code, user: ctx.user,
    name: file.name, body: file.body, docKind: file.docKind, signal: ctx.signal,
    onItem: ({ key }) => {
      if (seen.has(key)) return
      seen.add(key)
      ctx.progress(`Đã đọc ${seen.size} ô`)
    },
    onReset: () => {
      seen.clear()
      ctx.progress('AI đọc lại tệp từ đầu')
    },
    // The model takes a while, and the procedure may have been sent for approval meanwhile.
    beforeStore: guard,
  })
  return {
    summary: `Đã đọc ${r.items.length} ô cần điền trong tệp «${file.name}».`,
    data: { readingId: r.id, count: r.items.length, items: r.items },
    sources: [{ sha256: r.sha256 }],
  }
}

export const tools = [
  {
    name: 'doc_to_khai', title: 'Đọc mẫu tờ khai', access: 'suggest', usesModel: true,
    input: { type: 'object', properties: { fileId: { type: 'string' } }, required: ['fileId'], additionalProperties: false },
    run: read,
  },
]
