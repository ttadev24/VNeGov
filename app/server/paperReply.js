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
import { norm } from './paperReader.js'
import { inSentence } from './paperCatalog.js'
import { fieldIssues, crossCheck, oldPlaces, procedureCandidates, sourceLabel } from './paperChecks.js'
import { expiredIssues, printsExpiry } from './paperValidity.js'
import { asksValidity, fold } from './paperQuestions.js'

const TOOL_NAME = 'paper_reply'
const MAX_SUGGESTIONS = 4
const MIN_SUGGESTIONS = 2
const SUGGESTION_MAX = 80
const LEAD_MAX = 300
// Money, a deadline or a law number is the model stating what only the grounded path may state. Unicode-aware, since an
// ASCII \b after "đ" lets "50.000đ." through; a date such as 14/03/1985 has no unit after its digits and passes.
const STATES_LAW_OR_FEE = /\d[\d.,]*\s*(đồng|đ|VNĐ|VND|nghìn|ngàn|triệu)(?!\p{L})|Điều\s+\d+|khoản\s+\d+|\d+\s*(ngày|tháng|năm)(\s+làm\s+việc)?(?!\p{L})/iu
// A date copied from the paper ("cấp ngày 20 tháng 09 năm 2019") is no deadline, yet its "20 tháng" reads as one: dates are taken
// out before the test. A duration ("6 tháng", "30 ngày") has no year after it, so it is still caught.
const DATES = /(?<!\p{L})((ngày\s+)?\d{1,2}\s+)?(tháng\s+\d{1,2},?\s+)?năm\s+\d{4}(?!\p{N})|(?<!\p{L})tháng\s+\d{1,2}\/\d{4}(?!\p{N})|\d{1,2}[/.-]\d{1,2}[/.-]\d{4}/giu
const statesLawOrFee = (text) => STATES_LAW_OR_FEE.test(text.normalize('NFC').replace(DATES, ' '))
// The same rule as the page's asksSomething (web/lib/paperTurn.js): the page then asks the message as a question of its own.
// A question mark, a question word, or a "không" ending the message with any particle after it. "bản sao", "sao y" (a certified
// copy) and "có gì … thì" (a condition) ask nothing, and a "không" inside the sentence is a negation ("tôi không có bản chính").
const ASKS = /\?|(?<!\p{L})(gì|nào|sao|đâu|bao nhiêu|bao giờ|mấy|có phải|được không)(?!\p{L})|(?<!\p{L})(không|chưa|ko|k|hông|hok|hem|chứ)(\s+(á|ạ|à|vậy|nhỉ|nhé|hả|hở|ha|chứ|thế))*[\s.!]*$/iu
// The same, for text typed without marks: only words that fold into no common other word ("dau" is also "đầu", "may" "máy").
const ASKS_FOLDED = /(^|[^a-z0-9])(gi|nao|bao nhieu|bao gio|co phai|duoc khong|lam sao|tai sao|vi sao|o dau)([^a-z0-9]|$)|(^|[^a-z0-9])(khong|chua|ko|k|hong|hok|hem)(\s+(a|vay|nhi|nhe|ha|ho|the))*[\s.!]*$/
const NOT_ASKING = /(?<!\p{L})(bản sao|sao y)(?!\p{L})|(?<!\p{L})có gì(?=.*(?<!\p{L})thì(?!\p{L}))/giu
const NOT_ASKING_FOLDED = /(^|[^a-z0-9])(ban sao|sao y)(?=[^a-z0-9]|$)|(^|[^a-z0-9])co gi(?=.*[^a-z0-9]thi([^a-z0-9]|$))/g
const asksSomething = (text) => {
  const said = String(text ?? '').normalize('NFC').trim()
  return ASKS.test(said.replace(NOT_ASKING, ' ')) || ASKS_FOLDED.test(fold(said).replace(NOT_ASKING_FOLDED, ' '))
}
// The same rule as the page's asksWhatItIs (web/lib/paperTurn.js): words that only ask what the paper is are answered by this reply,
// and the page asks no question after it.
const WHAT_IT_IS = /^(cho (toi|em|minh|chau) hoi )?((day|nay|(cai|giay|giay to|to|anh|tam|ban|van ban) (nay|day|do|kia)) )?(la )?((cai|giay|giay to|loai giay|loai giay to|to|van ban|ban) )?gi( (day|vay|the|a|ha|nhi|ne|nhe|vay a|day a|the a))*$/
const asksWhatItIs = (text) => WHAT_IT_IS.test(fold(String(text ?? '').normalize('NFC')).replace(/[?!.,…]+/g, ' ').replace(/\s+/g, ' ').trim())
const NOTHING_READ = 'Tôi chưa đọc được thông tin trên giấy. Bạn chụp lại rõ hơn nhé.'

export const REPLY_TOOL = (serviceCodes) => ({
  type: 'function',
  function: {
    name: TOOL_NAME,
    description: 'Viết lời dẫn ngắn cho kết quả đọc giấy tờ, chọn thủ tục trong danh sách nếu hợp, và gợi ý câu hỏi tiếp theo',
    parameters: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        // An empty enum is not a valid schema: with no candidate there is nothing to choose.
        ...(serviceCodes.length ? { serviceCode: { type: 'string', enum: serviceCodes } } : {}),
        suggestions: { type: 'array', maxItems: MAX_SUGGESTIONS, items: { type: 'string', maxLength: SUGGESTION_MAX } },
      },
      required: ['text'],
    },
  },
})

// The model's sentences keep their end punctuation, which norm() would strip.
const tidy = (text) => text.normalize('NFC').replace(/\s+/g, ' ').trim()
const hasFields = (reading) => (reading.fields ?? []).some((f) => norm(f.value ?? ''))

/** The lead the server can stand behind when the model gives none, or one it may not give. */
export function defaultLead({ readings, issues, mismatches }) {
  const n = readings.filter(hasFields).length
  if (!n) return NOTHING_READ
  const m = issues.length + mismatches.length
  return m ? `Tôi đã đọc ${n} giấy và thấy ${m} chỗ cần xem lại.` : `Tôi đã đọc ${n} giấy. Bạn muốn làm gì tiếp với ${n > 1 ? 'các giấy' : 'giấy'} này?`
}

const typeOf = (catalog, code) => catalog.find((t) => t.code === code)

function cleanSuggestions(list) {
  const kept = (Array.isArray(list) ? list : [])
    .filter((s) => typeof s === 'string')
    .map(tidy)
    .filter((s) => s && s.length <= SUGGESTION_MAX && !statesLawOrFee(s))
  return [...new Set(kept)].slice(0, MAX_SUGGESTIONS)
}

// Questions the citizen may ask next, from what was read and found; each one goes to /public/ask like a typed question.
function defaultSuggestions({ read, catalog, warned, places, service }) {
  const out = []
  for (const r of read) {
    const type = typeOf(catalog, r.docType)
    if (type?.form) out.push('Sửa lại tờ khai này thế nào?')
    // A printed title can be long and is the citizen's own paper: the question stays general.
    else if (type?.generic) out.push('Giấy này dùng làm được thủ tục gì?')
    else if (type) out.push(`${type.name.split('/')[0]} này dùng làm được thủ tục gì?`)
  }
  if (warned) out.push('Giấy tờ ghi sai hoặc lệch nhau thì phải làm sao?')
  if (places.length) out.push('Phường mới của tôi nộp hồ sơ ở đâu?')
  if (service) out.push(`Làm thủ tục ${inSentence(service.name)} cần những giấy gì?`)
  if (!read.length) out.push('Chụp giấy tờ thế nào để đọc được rõ?')
  out.push('Tôi cần chuẩn bị những giấy gì?')
  return cleanSuggestions(out)
}

// The questions about a paper the server answers itself (/public/ask): whether it still holds, when it prints its expiry or the
// citizen asked, and what it is for. A form has neither.
function serverSuggestions(read, catalog, message) {
  const asked = asksValidity(message)
  return cleanSuggestions(read.flatMap((r) => {
    const type = typeOf(catalog, r.docType)
    if (!type || type.form) return []
    const name = type.generic ? 'Giấy' : type.name.split('/')[0]
    return [...(asked || printsExpiry(r) ? [`${name} này còn hạn không?`] : []), `${name} này dùng làm được thủ tục gì?`]
  }))
}

function prompt({ message, readings, catalog, checks, options }) {
  const listed = options.length ? options.map((o) => `- ${o.code}: ${o.name}`).join('\n') : '(không có)'
  const papers = readings.map((r) => {
    const type = typeOf(catalog, r.docType)
    // A generic paper is named by its printed title and labels; a catalogue paper only ever by the catalogue's.
    const labels = new Map((type?.fields ?? []).map((f) => [f.id, f.label]))
    const label = (f) => (type?.generic ? f.label : labels.get(f.id)) ?? f.id
    const fields = (r.fields ?? []).filter((f) => norm(f.value ?? '')).map((f) => `${label(f)}: ${norm(f.value)}${f.checked === false ? ' (AI đọc)' : ''}`)
    return `- ${sourceLabel(r.source)}, ${(type?.generic && r.name) || type?.name || r.docType}: ${fields.length ? fields.join('; ') : 'chưa đọc được trường nào'}`
  })
  return [
    {
      role: 'system',
      content:
        'Bạn là trợ lý thủ tục hành chính. Người dân vừa gửi ảnh giấy tờ; máy chủ đã đọc và kiểm các giấy, kết quả nằm trong tin nhắn của người dân. ' +
        'Hãy gọi công cụ paper_reply. ' +
        // Only a flag reaches the system prompt, never the message: a question in it is answered by the server right after this reply.
        (asksWhatItIs(message)
          ? 'Lời nhắn hỏi đây là giấy gì; không có câu trả lời nào khác sau, nên text là một hoặc hai câu ngắn nói mỗi giấy là giấy gì và tóm tắt điều đọc được. '
          : asksSomething(message)
            ? 'Lời nhắn có một câu hỏi; máy chủ sẽ trả lời câu hỏi đó ngay sau, nên text là một hoặc hai câu ngắn chỉ tóm tắt các giấy đã đọc, không trả lời câu hỏi. '
            : 'text là một hoặc hai câu ngắn dẫn vào kết quả: có lời nhắn thì làm theo lời nhắn, không có thì tóm tắt các giấy đã đọc và hỏi người dân muốn làm gì tiếp. ') +
        'Không nêu lệ phí, số tiền, thời hạn hay điều luật nào; không chép lại số giấy tờ; chỉ nói về kết quả kiểm đã có, không tự kết luận giấy đã đầy đủ hay hợp lệ. ' +
        'serviceCode chỉ chọn một mã trong danh sách thủ tục dưới đây khi lời nhắn hoặc loại giấy hợp với thủ tục đó; không hợp thì bỏ trống. ' +
        `suggestions là 2 đến 4 câu hỏi ngắn người dân có thể hỏi tiếp, viết như chính người dân hỏi, xưng "tôi" (ví dụ «Tôi cần thêm giấy gì?»), không hỏi ngược người dân (không viết «Bạn có muốn…»), mỗi câu dưới ${SUGGESTION_MAX} ký tự, không chứa số tiền, thời hạn hay điều luật.\n` +
        `Các thủ tục có thể chọn:\n${listed}`,
    },
    // Values ride in the user turn, the only kind chat() redacts before Claude sees it.
    {
      role: 'user',
      content: `Lời nhắn của người dân: ${message || '(không có)'}\nGiấy đã đọc:\n${papers.join('\n')}\nKết quả kiểm:\n${checks.length ? checks.map((c) => `- ${c}`).join('\n') : '- Không thấy chỗ nào cần xem lại.'}`,
    },
  ]
}

/**
 * The answer to a turn of paper photos (spec 6.4, "đường riêng"): the blocks come from the server checks, the model only
 * writes the lead, may choose one of the candidate procedures and offers suggestions. Never grounded: nothing here cites a
 * law, so the lead may not state one. readings are this turn's SessionReadings and earlier the papers confirmed before it, which
 * only the checks across papers see; catalog is paperCatalog()'s; services are JSON-LD;
 * index is the area lookup, or null when it cannot be loaded. serviceCode is the procedure the citizen came from, if any.
 * now is the clock a printed expiry is read against. note, when given, gets { lead: 'model' | 'default', dropped? } for the log line,
 * dropped being why the model's lead was not used: 'empty', 'warned', 'long' or 'law-or-fee'.
 */
export async function replyToPapers({ message = '', readings, earlier = [], serviceCode, services, catalog, index, chat, log, now = new Date(), note = {} }) {
  // A paper with nothing read has no cell known to be empty: checking it would call every required cell missing.
  const read = readings.filter(hasFields)
  const issues = [...read.flatMap((r) => fieldIssues(r, catalog)), ...expiredIssues(read, catalog, now)]
  // Each of this turn's papers against every other paper of the session; two papers from before were checked on their own turn.
  const turn = new Set(read.map((r) => r.source))
  const mismatches = crossCheck([...read, ...earlier.filter(hasFields)]).filter((m) => turn.has(m.a.source) || turn.has(m.b.source))
  const places = index ? oldPlaces(read, index) : []
  const given = services.find((s) => s.identifier === serviceCode)
  const candidates = procedureCandidates(read, services)
  const options = given && !candidates.some((c) => c.code === given.identifier) ? [{ code: given.identifier, name: given.name }, ...candidates] : candidates
  const lead = defaultLead({ readings, issues, mismatches })
  const warned = issues.length + mismatches.length > 0

  let text = lead
  note.lead = 'default'
  let code = given?.identifier
  let suggestions = []
  // Nothing read means nothing for the model to lead into, and the one true sentence is the server's.
  if (read.length) {
    try {
      const checks = [...issues, ...mismatches].map((x) => x.text).concat(places.map((p) => `Địa danh cũ: ${p.old}, nay thuộc ${p.now}.`))
      const answer = toolArgs(await chat(prompt({ message, readings, catalog, checks, options }), [REPLY_TOOL(options.map((o) => o.code))]), TOOL_NAME)
      const said = typeof answer.text === 'string' ? tidy(answer.text) : ''
      // With a warning found, only the server's count may lead: a model sentence could still call the papers complete.
      const dropped = !said ? 'empty' : warned ? 'warned' : said.length > LEAD_MAX ? 'long' : statesLawOrFee(said) ? 'law-or-fee' : null
      if (dropped) note.dropped = dropped
      else {
        text = said
        note.lead = 'model'
      }
      if (options.some((o) => o.code === answer.serviceCode)) code = answer.serviceCode
      suggestions = cleanSuggestions(answer.suggestions)
    } catch (err) {
      // Only the class: a JSON parse error quotes the model's text, which can repeat a value from the paper.
      log?.warn({ error: err?.constructor?.name ?? 'Error' }, 'paper reply written without the model')
    }
  }
  suggestions = [...new Set([...serverSuggestions(read, catalog, message), ...suggestions])].slice(0, MAX_SUGGESTIONS)
  if (suggestions.length < MIN_SUGGESTIONS) {
    const service = services.find((s) => s.identifier === code)
    const defaults = defaultSuggestions({ read, catalog, warned, places, service })
    suggestions = [...new Set([...suggestions, ...defaults])].slice(0, MAX_SUGGESTIONS)
  }

  const blocks = []
  const found = [...issues, ...mismatches]
  if (found.length) blocks.push({ type: 'paper-issues', items: found })
  for (const p of places) blocks.push({ type: 'place', old: p.old, now: p.now })
  blocks.push({ type: 'actions', items: [...(code ? [{ kind: 'checklist' }] : []), { kind: 'upload' }] })
  return { text, ...(code && { serviceCode: code }), blocks, suggestions }
}
