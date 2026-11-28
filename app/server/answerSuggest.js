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
import { toolArgs } from './agent.js'
import { isNote, validateRuleSet } from './rules.js'
import { isRecord } from './forms.js'
import { cleanProposal } from './ruleSuggest.js'
import { serviceRow, storedRules, storeSuggestions, DOC_TYPES } from './routes/rules.js'

const enc = encodeURIComponent
const MAX_RULES = 3
// The same cap as the officer's own suggestion: the small model sometimes runs on inside the call.
const MAX_TOKENS = 1024
const VALUE = /^[a-z0-9-]{2,40}$/

export const ANSWER_TOOL = {
  type: 'function',
  function: {
    name: 'de_xuat_tu_cau_tra_loi',
    description: 'Từ câu trả lời của Sở, đề xuất một lựa chọn hoàn cảnh mới cho một câu hỏi đã có (nếu câu trả lời nói về hoàn cảnh chưa có lựa chọn) và từ 1 đến 3 quy tắc "nếu, thì" lấy từ điều luật đã cho.',
    parameters: {
      type: 'object',
      properties: {
        option: {
          type: 'object',
          description: 'Lựa chọn mới của một câu hỏi đã liệt kê; bỏ qua nếu mọi hoàn cảnh đã có lựa chọn',
          properties: {
            fact: { type: 'string', description: 'Mã câu hỏi đã liệt kê' },
            value: { type: 'string', description: 'Mã lựa chọn: chữ thường không dấu, số và dấu gạch ngang, 2 đến 40 ký tự' },
            label: { type: 'string', description: 'Tên lựa chọn người dân đọc, 2 đến 80 ký tự' },
          },
          required: ['fact', 'value', 'label'],
        },
        rules: {
          type: 'array',
          maxItems: MAX_RULES,
          items: {
            type: 'object',
            properties: {
              when: { type: 'object', description: '{"any":[{"fact":"mã câu hỏi","in":["giá trị"]}]} hoặc "all" thay cho "any"; có thể dùng lựa chọn mới' },
              then: { type: 'array', description: 'Mỗi phần tử: {"op":"add-doc","doc":{"key","name","docType","required":true}}, {"op":"require-doc","key"}, {"op":"remove-doc","key"} hoặc {"op":"note","text"}' },
              article: { type: 'string', description: 'Mã điều luật đã cho mà đoạn trích lấy từ đó' },
              quote: { type: 'string', description: 'Đoạn trích NGUYÊN VĂN từ điều luật đó, ít nhất 20 ký tự' },
            },
            required: ['when', 'then', 'article', 'quote'],
          },
        },
      },
      required: ['rules'],
    },
  },
}

export const PROMPT_ANSWER = 'Bạn giúp chuyên viên Sở soạn quy tắc chuẩn bị hồ sơ từ một câu trả lời đã được duyệt cho người dân. Chỉ đề xuất điều mà điều luật nói rõ. Đoạn trích phải chép nguyên văn từ điều luật. Chỉ dùng mã câu hỏi và mã giấy tờ đã liệt kê, trừ giấy tờ mới thêm bằng add-doc. Nếu câu trả lời nói về một hoàn cảnh chưa có lựa chọn, đề xuất lựa chọn mới cho đúng câu hỏi đã liệt kê. Giấy tờ không có loại nào trong danh mục khớp thì bỏ trống docType. Gọi công cụ de_xuat_tu_cau_tra_loi.'

const NONE = () => ({ option: null, rules: [] })

// Whether a cleaned rule has a condition that is met by this option.
export const usesOption = (rule, option) => [...(rule.when?.any ?? []), ...(rule.when?.all ?? [])].some((c) => c.fact === option.fact && c.in.includes(option.value))

function cleanOption(raw, facts) {
  if (!isRecord(raw)) return null
  const { fact, value } = raw
  const label = typeof raw.label === 'string' ? raw.label.trim() : ''
  if (typeof fact !== 'string' || typeof value !== 'string' || !VALUE.test(value) || label.length < 2 || label.length > 80) return null
  const question = facts.find((f) => f.id === fact)
  if (!question || question.options.some((o) => o.value === value)) return null
  return { fact, value, label }
}

/**
 * Asks the model for rules, and for one new option of a situation question, from an approved answer. Fails closed like
 * suggestRules: a rule that is malformed or fails the checks of submission is dropped, and the option stays only while a
 * rule that uses it does. A model that cannot be reached or answers badly gives nothing; this never throws. The option
 * carries no `from`: the caller sets it.
 */
export async function suggestFromAnswer({ chat, question, answer, articles, ruleSet, service, docTypes }) {
  try {
    const facts = ruleSet?.facts ?? []
    const known = facts.map((f) => `- ${f.id}: ${f.question} (${f.options.map((o) => o.value).join(', ')})`).join('\n') || '(chưa có câu hỏi nào)'
    const docs = (service?.documentsRequired ?? []).filter((d) => !isNote(d)).map((d) => `- ${d.key}: ${d.name}`).join('\n') || '(chưa có giấy tờ nào)'
    const laws = articles.map((a) => `Điều luật ${a.id}:\n${a.text}`).join('\n\n')
    const messages = [
      { role: 'system', content: PROMPT_ANSWER },
      { role: 'user', content: `Thủ tục: ${service?.name ?? ''}\n\nCâu hỏi của người dân:\n${question}\n\nCâu trả lời của Sở:\n${answer}\n\nCâu hỏi hoàn cảnh (mã: nội dung (các giá trị)):\n${known}\n\nGiấy tờ hiện có (mã: tên):\n${docs}\n\n${laws}` },
    ]
    const message = await chat(messages, [ANSWER_TOOL], { maxTokens: MAX_TOKENS })
    const args = toolArgs(message, 'de_xuat_tu_cau_tra_loi')
    if (!Array.isArray(args.rules)) return NONE()
    const sent = isRecord(args.option) ? { fact: args.option.fact, value: args.option.value } : null
    const option = cleanOption(args.option, facts)
    const candidateFacts = option ? facts.map((f) => (f.id === option.fact ? { ...f, options: [...f.options, { value: option.value, label: option.label }] } : f)) : facts
    const byId = Object.fromEntries(articles.map((a) => [a.id, a]))
    const kept = []
    for (const raw of args.rules.slice(0, MAX_RULES)) {
      const article = isRecord(raw) ? byId[raw.article] : null
      const rule = article ? cleanProposal(raw, article) : null
      // An option the model sent that was refused takes the rules that lean on it along.
      if (!rule || (sent && !option && usesOption(rule, sent))) continue
      const candidate = { ...ruleSet, facts: candidateFacts, rules: [{ id: 'de-xuat', ...rule }] }
      try {
        if (validateRuleSet(candidate, { service, docTypes, articles: Object.fromEntries(articles.map((a) => [a.id, { text: a.text }])) }).length === 0) kept.push(rule)
      } catch (err) {
        if (!(err instanceof TypeError)) throw err
      }
    }
    return { option: option && kept.some((r) => usesOption(r, option)) ? option : null, rules: kept }
  } catch {
    return NONE()
  }
}

const articleIdOf = (citation) => (typeof citation?.id === 'string' && citation.id.startsWith('article:') ? citation.id.slice('article:'.length) : null)

/**
 * After the first approval of an answer to a pre-check question, proposes rules and a new option for the officer who wrote
 * the answer. The question marks whether anything was found. Returns that, false for a question that is not from a
 * pre-check. The caller runs it without waiting: a failure here never undoes the approval.
 */
export async function afterAnswer({ gw, token, row, localChat, log }) {
  const serviceCode = row.context?.serviceCode
  const precheck = row.context?.precheck
  if (!precheck || !serviceCode || !row.drafted_by) return false
  const ids = [...new Set((row.draft?.citations ?? []).map(articleIdOf).filter((id) => id && /^[\w./-]+$/.test(id)))]
  const [found, ruleSet, service] = await Promise.all([
    ids.length ? gw(token, `/data/law_articles?id=in.${enc(`(${ids.join(',')})`)}&select=id,text`) : [],
    storedRules(gw, token, serviceCode),
    serviceRow(gw, token, serviceCode),
  ])
  const lines = [...Object.values(precheck.others ?? {}), ...(precheck.papers ?? [])]
  const { option, rules } = await suggestFromAnswer({
    chat: localChat, question: [row.question, ...lines].join('\n'), answer: row.draft?.text ?? '', articles: found, ruleSet, service: service.jsonld, docTypes: DOC_TYPES,
  })
  const user = { username: row.drafted_by }
  for (const article of new Set(rules.map((r) => r.basis.article))) {
    const mine = rules.filter((r) => r.basis.article === article)
    const used = option && mine.some((r) => usesOption(r, option)) ? { ...option, from: row.id } : null
    await storeSuggestions({ gw, token, code: serviceCode, user, article, rules: mine, source: row.code, option: used })
  }
  await gw(token, `/data/questions?id=eq.${enc(row.id)}`, { method: 'PATCH', prefer: 'return=minimal', body: { rule_suggested: rules.length > 0 } })
  log?.info({ code: row.code, rules: rules.length, option: Boolean(option) }, 'rules suggested from an approved answer')
  return rules.length > 0
}
