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
import { safeIds } from '../../drafts.js'
import { isFact, serviceRow, storeSuggestions, storedRules } from '../../routes/rules.js'
import { suggestRules } from '../../ruleSuggest.js'
import { refuseInReview } from './errors.js'

const MAX_ARTICLES = 3

const guard = async (ctx) => {
  const token = await ctx.bffToken()
  await refuseInReview(ctx, token)
  return token
}

// The questions the officer is working with: those of the open rule draft, else of the rules in force, as the page sends them.
async function factsOf(ctx, token) {
  const [open] = await ctx.gw(token, `/data/drafts?kind=eq.quy-tac&ref=eq.${encodeURIComponent(ctx.code)}&status=neq.da-duyet&select=body&order=updated_at.desc&limit=1`)
  const facts = (open?.body ?? await storedRules(ctx.gw, token, ctx.code))?.facts
  return Array.isArray(facts) ? facts.filter(isFact) : []
}

async function suggest({ articles }, ctx) {
  const first = await guard(ctx)
  const { jsonld: service } = await serviceRow(ctx.gw, first, ctx.code)
  const facts = await factsOf(ctx, first)
  // The local model, as the suggest route uses; the signal of the run lets a cancel leave its queue.
  const chat = (messages, offered, options) => ctx.chat.local(messages, offered, { ...options, signal: ctx.signal })
  const byArticle = {}
  for (const id of safeIds(articles).slice(0, MAX_ARTICLES)) {
    ctx.signal?.throwIfAborted()
    const [article] = await ctx.gw(await ctx.bffToken(), `/data/law_articles?id=eq.${encodeURIComponent(id)}&select=id,text`)
    if (!article) continue
    ctx.progress(`Đang đề xuất quy tắc từ ${id}`)
    let rules
    try {
      rules = await suggestRules({ chat, article, facts, service })
    } catch (err) {
      // suggestRules reports every failure of the model as unreachable, a cancelled call included.
      ctx.signal?.throwIfAborted()
      throw err
    }
    ctx.signal?.throwIfAborted()
    await storeSuggestions({ gw: ctx.gw, token: await guard(ctx), code: ctx.code, user: ctx.user, article: id, rules })
    byArticle[id] = rules
  }
  const read = Object.keys(byArticle)
  const count = Object.values(byArticle).flat().length
  return { summary: `Đề xuất ${count} quy tắc từ ${read.length} Điều luật.`, data: { byArticle }, sources: read.map((article) => ({ article })) }
}

export const tools = [
  {
    name: 'de_xuat_quy_tac', title: 'Đề xuất quy tắc', access: 'suggest', usesModel: true,
    input: { type: 'object', properties: { articles: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 3 } }, required: ['articles'], additionalProperties: false },
    run: suggest,
  },
]
