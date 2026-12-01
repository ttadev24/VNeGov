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
import { HttpError } from '../forms.js'
import { staffAny, cvOnly } from '../roles.js'
import { flagItems, knowledgeLd } from '../knowledge.js'
import { loadLawMaps } from '../questions.js'
import { reviseItem } from '../drafts.js'
import { todayVN } from '../lawTime.js'

const enc = encodeURIComponent
const STATUS = ['dang-dung', 'gan-co', 'da-thay']
const COLUMNS = 'id,title,answer,citations,service_code,drafted_by,approved_by,approved_at,replaced_by'
const ITEM_ID = /^KT-\d{4,6}$/

// One state per item: a replaced item is da-thay whatever it cites; of the rest, one citing a law that has ended or ends within the horizon is gan-co.
const withStatus = (item, flagged) => {
  const flag = flagged.get(item.id)
  const status = item.replaced_by ? 'da-thay' : flag ? 'gan-co' : 'dang-dung'
  return { ...item, status, ...(status === 'gan-co' ? { flag } : {}) }
}

const listRow = (item) => ({
  id: item.id,
  title: item.title,
  serviceCode: item.service_code ?? null,
  approvedAt: item.approved_at,
  status: item.status,
  replacedBy: item.replaced_by ?? null,
  ...(item.flag ? { flag: item.flag } : {}),
})

export default async function knowledgeRoutes(app, { gw, bffToken, now = () => new Date() }) {
  async function loadItems(svc, extra = '') {
    const [items, { laws }] = await Promise.all([gw(svc, `/data/knowledge_items?select=${COLUMNS}${extra}&order=approved_at.desc`), loadLawMaps(gw, svc)])
    return { items, flagged: flagItems({ items: items.filter((i) => !i.replaced_by), laws, today: todayVN(now()) }) }
  }

  app.get('/api/knowledge', { preHandler: staffAny }, async (req) => {
    const { status } = req.query ?? {}
    if (status !== undefined && !STATUS.includes(status)) throw new HttpError(400, 'Trạng thái không hợp lệ')
    const { items, flagged } = await loadItems(await bffToken())
    return items.map((i) => withStatus(i, flagged)).filter((i) => !status || i.status === status).map(listRow)
  })

  app.get('/api/knowledge/:id', { preHandler: staffAny }, async (req) => {
    if (!ITEM_ID.test(req.params.id)) throw new HttpError(404, 'Không tìm thấy mục tri thức')
    const { items, flagged } = await loadItems(await bffToken(), `&id=eq.${enc(req.params.id)}`)
    if (!items.length) throw new HttpError(404, 'Không tìm thấy mục tri thức')
    const item = withStatus(items[0], flagged)
    return {
      ...listRow(item),
      answer: item.answer,
      citations: item.citations,
      draftedBy: item.drafted_by,
      approvedBy: item.approved_by,
      jsonld: knowledgeLd(item),
    }
  })

  app.post('/api/knowledge/:id/revise', { preHandler: cvOnly }, async (req) => {
    if (!ITEM_ID.test(req.params.id)) throw new HttpError(404, 'Không tìm thấy mục tri thức')
    return reviseItem({ gw, token: await bffToken(), id: req.params.id, user: req.user })
  })
}
