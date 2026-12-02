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
import { toolArgs } from './agent.js'
import { isNote, validateRuleSet } from './rules.js'
import { HttpError, isRecord } from './forms.js'

const MAX_RULES = 3
// qwen3:4b-instruct sometimes runs on inside the tool call arguments and never closes them; without a cap such a call
// holds the model until the 60 s timeout. Answers that were kept used 120 to 450 tokens.
const MAX_TOKENS = 1024
const MAX_TEXT = 1000
const text = (v) => typeof v === 'string' && v.trim().length > 0 && v.length <= MAX_TEXT


export const SUGGEST_TOOL = {
  type: 'function',
  function: {
    name: 'de_xuat_quy_tac',
    description: 'Đề xuất từ 1 đến 3 quy tắc "nếu, thì" lấy từ điều luật đã cho. Chỉ dùng các câu hỏi và giấy tờ đã liệt kê.',
    parameters: {
      type: 'object',
      properties: {
        rules: {
          type: 'array',
          maxItems: MAX_RULES,
          items: {
            type: 'object',
            properties: {
              when: { type: 'object', description: '{"any":[{"fact":"mã câu hỏi","in":["giá trị"]}]} hoặc "all" thay cho "any"' },
              then: { type: 'array', description: 'Mỗi phần tử: {"op":"add-doc","doc":{"key","name","docType","required":true}}, {"op":"require-doc","key"}, {"op":"remove-doc","key"} hoặc {"op":"note","text"}' },
              quote: { type: 'string', description: 'Đoạn trích NGUYÊN VĂN từ điều luật, ít nhất 20 ký tự, làm căn cứ cho quy tắc' },
            },
            required: ['when', 'then', 'quote'],
          },
        },
      },
      required: ['rules'],
    },
  },
}

export const PROMPT_RULES = 'Bạn giúp chuyên viên Sở soạn quy tắc chuẩn bị hồ sơ từ một điều luật. Chỉ đề xuất quy tắc mà điều luật nói rõ. Đoạn trích phải chép nguyên văn từ điều luật. Chỉ dùng mã câu hỏi và mã giấy tờ đã liệt kê, trừ giấy tờ mới thêm bằng add-doc. Gọi công cụ de_xuat_quy_tac.'

const conditions = (list) => {
  if (!Array.isArray(list) || list.length === 0) return null
  const clean = list.map((c) => (isRecord(c) && text(c.fact) && Array.isArray(c.in) && c.in.length > 0 && c.in.every(text) ? { fact: c.fact, in: [...c.in] } : null))
  return clean.every(Boolean) ? clean : null
}

function cleanOp(op) {
  if (!isRecord(op)) return null
  if (op.op === 'add-doc' && isRecord(op.doc) && text(op.doc.key) && text(op.doc.name)) {
    return { op: 'add-doc', doc: { key: op.doc.key, name: op.doc.name, ...(text(op.doc.docType) ? { docType: op.doc.docType } : {}), required: true } }
  }
  if ((op.op === 'require-doc' || op.op === 'remove-doc') && text(op.key)) return { op: op.op, key: op.key }
  if (op.op === 'note' && text(op.text)) return { op: 'note', text: op.text }
  return null
}

// Rebuilds the proposal from the parts it is allowed to have, so a stray key the model adds never reaches the editor.
export function cleanProposal(p, article) {
  if (!isRecord(p) || !isRecord(p.when) || !text(p.quote) || !Array.isArray(p.then) || p.then.length === 0) return null
  const any = p.when.any === undefined ? undefined : conditions(p.when.any)
  const all = p.when.all === undefined ? undefined : conditions(p.when.all)
  // Both groups at once is a shape the editor does not offer, and the model's reading of it is a guess.
  if (any === null || all === null || (!any && !all) || (any && all)) return null
  const then = p.then.map(cleanOp)
  if (then.some((op) => op === null)) return null
  return { when: { ...(any ? { any } : {}), ...(all ? { all } : {}) }, then, basis: { article: article.id, quote: p.quote } }
}

/**
 * Asks the model for rules from one article. Fails closed: a proposal that is malformed, names a fact or document the
 * procedure does not have, or quotes text that is not in the article is dropped, so the officer only ever sees a proposal
 * the same checks at submission would accept. A model that cannot be reached is a 502, not an empty list.
 */
export async function suggestRules({ chat, article, facts, service }) {
  const known = facts.map((f) => `- ${f.id}: ${f.question} (${f.options.map((o) => o.value).join(', ')})`).join('\n') || '(chưa có câu hỏi nào)'
  const docs = (service?.documentsRequired ?? []).filter((d) => !isNote(d)).map((d) => `- ${d.key}: ${d.name}`).join('\n') || '(chưa có giấy tờ nào)'
  const messages = [
    { role: 'system', content: PROMPT_RULES },
    { role: 'user', content: `Thủ tục: ${service?.name ?? ''}\n\nCâu hỏi (mã: nội dung (các giá trị)):\n${known}\n\nGiấy tờ hiện có (mã: tên):\n${docs}\n\nĐiều luật ${article.id}:\n${article.text}` },
  ]
  let message
  try {
    message = await chat(messages, [SUGGEST_TOOL], { maxTokens: MAX_TOKENS })
  } catch (err) {
    if (err instanceof HttpError) throw err
    throw new HttpError(502, 'Chưa nhờ được mô hình đề xuất quy tắc. Hãy thử lại sau.')
  }
  let proposed
  try {
    proposed = toolArgs(message, 'de_xuat_quy_tac').rules
  } catch {
    // The model answered but without one usable call, as when it was cut at the cap: not a model that cannot be reached.
    throw new HttpError(502, 'Mô hình trả về kết quả không đọc được. Hãy thử lại.')
  }
  if (!Array.isArray(proposed)) throw new HttpError(502, 'Mô hình trả về kết quả không đọc được. Hãy thử lại.')
  const kept = []
  for (const raw of proposed.slice(0, MAX_RULES)) {
    const rule = cleanProposal(raw, article)
    if (!rule) continue
    const candidate = { facts, rules: [{ id: 'de-xuat', ...rule }] }
    try {
      if (validateRuleSet(candidate, { service, articles: { [article.id]: { text: article.text } } }).length === 0) kept.push(rule)
    } catch (err) {
      if (!(err instanceof TypeError)) throw err
    }
  }
  return kept
}
