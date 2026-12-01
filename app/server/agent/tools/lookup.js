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
import { JURISDICTIONS } from '../../designer.js'
import { todayVN } from '../../lawTime.js'
import { lookupService, storeDraft } from '../../routes/designer.js'
import { refuseInReview } from './errors.js'

// The same draft as blank() in app/web/lib/workshop.js (web/ and server/ may not import each other): change both
// together. The Xưởng page reads every one of these keys, so a draft written here must carry them all.
const blank = () => ({
  '@type': 'GovernmentService', identifier: '', name: '', serviceType: '', provider: 'UBND cấp xã',
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'VND', description: '' },
  processingTime: 'P1D', 'x:processingTimeNote': '', documentsRequired: [{ name: '', required: true }], legislation: [],
  'x:jurisdiction': 'noi-cu-tru', 'x:fields': [], 'x:steps': [],
})

/**
 * Looks the code up and, only for a procedure that has no row yet, saves its first draft: the national values of the
 * snapshot as the page fills them, or else the name and the place the officer typed. National values are no AI
 * suggestion, so nothing marks them for review.
 */
async function lookUp({ name, jurisdiction }, ctx) {
  const token = await ctx.bffToken()
  await refuseInReview(ctx, token)
  const { code, user } = ctx
  const found = await lookupService({ gw: ctx.gw, token, snapshots: ctx.snapshots, code, asOf: todayVN(ctx.now?.()) })
  const answer = (summary, source, { legislation = [], nationalFields = [], draft } = {}) =>
    ({ summary, data: { source, legislation, nationalFields, ...(draft && { draft }) }, sources: [] })
  if (found?.existing) return answer('Thủ tục này đã có trong hệ thống, giữ nguyên nội dung đang có.', 'row', { legislation: found.citations.map((c) => c.id) })

  const typed = typeof name === 'string' ? name.trim() : ''
  if (!found && !(typed && JURISDICTIONS.includes(jurisdiction))) return answer('Mã này chưa có trong danh mục.', 'none')
  const draft = found ? { ...blank(), ...found.service, identifier: code } : { ...blank(), identifier: code, name: typed, 'x:jurisdiction': jurisdiction }
  ctx.signal?.throwIfAborted()
  await storeDraft({ gw: ctx.gw, token, code, service: draft, user, exists: false })
  if (!found) return answer('Mã này chưa có trong danh mục. Đã lưu bản nháp với tên và nơi nộp bạn nhập.', 'none', { draft })
  return answer('Mã này có trong danh mục. Đã điền thông tin chung và giấy tờ vào bản nháp.', 'snapshot', { legislation: found.citations.map((c) => c.id), nationalFields: found.nationalFields, draft })
}

export const tools = [
  {
    name: 'tra_ma_thu_tuc', title: 'Tra mã thủ tục', access: 'draft', usesModel: false,
    input: { type: 'object', properties: { name: { type: 'string' }, jurisdiction: { type: 'string', enum: JURISDICTIONS } }, additionalProperties: false },
    run: lookUp,
  },
]
