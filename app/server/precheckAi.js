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
import { describe, toolArgs } from './agent.js'
import { HttpError, isRecord } from './forms.js'
import { OTHER, cleanForm, questionsOf } from './precheck.js'
import { HIDDEN, redact } from './redact.js'

// The cap of ruleSuggest.js: a small model that never closes its tool call must not hold the model for a minute.
const MAX_TOKENS = 1024
const MAX_OTHER = 200
const MIN_QUOTE = 4

const plain = (text) => text.normalize('NFC').replace(/\s+/g, ' ').trim()
// The model may have read a redacted copy of the words: what carries the mark is not something the citizen said.
const hidden = (value) => typeof value === 'string' && plain(value).includes(HIDDEN)

/** Whether the quote is word for word inside one sentence the citizen said; only Unicode form and spacing may differ. */
export function saidVerbatim(quote, said) {
  if (typeof quote !== 'string') return false
  const words = plain(quote)
  return [...words].length >= MIN_QUOTE && said.some((line) => plain(line).includes(words))
}

export const GUESS_TOOL = {
  type: 'function',
  function: {
    name: 'doan_hoan_canh',
    description: 'Đoán câu trả lời cho các câu hỏi hoàn cảnh từ lời người dân. Câu nào không chắc thì bỏ qua.',
    parameters: {
      type: 'object',
      properties: {
        guesses: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              fact: { type: 'string', description: 'Mã câu hỏi' },
              value: { type: 'string', description: `Một giá trị của câu hỏi đó, hoặc "${OTHER}"` },
              other: { type: 'string', description: `Chỉ khi value là "${OTHER}": một câu mô tả trường hợp, tối đa ${MAX_OTHER} ký tự` },
              quote: { type: 'string', description: 'Đoạn chép NGUYÊN VĂN từ một câu của người dân' },
            },
            required: ['fact', 'value', 'quote'],
          },
        },
      },
      required: ['guesses'],
    },
  },
}

export const FILL_TOOL = {
  type: 'function',
  function: {
    name: 'dien_to_khai',
    description: 'Điền các ô tờ khai mà lời người dân có nói tới. Ô nào không chắc thì bỏ qua.',
    parameters: {
      type: 'object',
      properties: {
        values: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              field: { type: 'string', description: 'Mã ô' },
              value: { type: 'string', description: 'Giá trị của ô; ô ngày theo dạng dd/mm/yyyy; ô lựa chọn chép đúng một lựa chọn' },
              quote: { type: 'string', description: 'Đoạn chép NGUYÊN VĂN từ một câu của người dân' },
            },
            required: ['field', 'value', 'quote'],
          },
        },
      },
      required: ['values'],
    },
  },
}

export const PROMPT_GUESS = `Bạn đoán hoàn cảnh của người dân để họ xác nhận lại. Chỉ dùng mã câu hỏi và giá trị có trong danh sách. Mỗi lần đoán phải chép nguyên văn một đoạn từ một câu của người dân, không ghép hai câu, không chép đoạn có "${HIDDEN}". Không chắc thì không đoán. Nếu người dân nói một chi tiết mà các lựa chọn không nói tới, chọn "${OTHER}" và viết một câu mô tả vào "other". Gọi công cụ doan_hoan_canh.`

export const PROMPT_FILL = `Bạn điền tờ khai từ lời người dân để họ xác nhận lại. Chỉ dùng mã ô có trong danh sách; ô lựa chọn chỉ được chọn trong các lựa chọn đã liệt kê; ô ngày theo dạng dd/mm/yyyy. Mỗi giá trị phải kèm một đoạn chép nguyên văn từ một câu của người dân, không ghép hai câu. Giá trị ô chữ (text) phải chép đúng các từ có trong đoạn trích của nó. Không dùng "${HIDDEN}". Không chắc thì không điền. Gọi công cụ dien_to_khai.`

// The citizen's words travel in the user message, the part chat() redacts before a model outside this machine reads it.
// Null stands for every way the call can fail: the step then goes on without a suggestion.
// With emptyIfNoCall, a reply that arrived with no tool call at all means the model found nothing to list.
async function ask({ chat, tool, prompt, heading, lines, said, key, log, emptyIfNoCall = false }) {
  const content = `${heading}:\n${lines.join('\n')}${said.length ? `\n\nLời người dân (mỗi dòng một câu):\n${said.map((s) => `- ${s}`).join('\n')}` : ''}`
  // An error message can quote the request or the answer, so only its kind and status are logged.
  const failed = (error) => {
    log?.warn({ tool: tool.function.name, error }, 'pre-check model call gave nothing usable')
    return null
  }
  try {
    const message = await chat([{ role: 'system', content: prompt }, { role: 'user', content }], [tool], { maxTokens: MAX_TOKENS })
    if (emptyIfNoCall && !message?.tool_calls?.length) return []
    const list = toolArgs(message, tool.function.name)[key]
    return Array.isArray(list) ? list : failed('no list')
  } catch (err) {
    return failed(describe(err))
  }
}

// One entry for each asked question or cell, the first that passes, rebuilt from the keys it may have.
function keep(list, { idKey, targets, said, partsOf }) {
  const known = new Map(targets.map((t) => [t.id, t]))
  const kept = new Map()
  for (const raw of list) {
    if (!isRecord(raw)) continue
    const target = known.get(raw[idKey])
    if (!target || kept.has(target.id) || hidden(raw.quote) || !saidVerbatim(raw.quote, said)) continue
    const parts = partsOf(raw, target)
    if (parts) kept.set(target.id, { [idKey]: target.id, ...parts, quote: plain(raw.quote) })
  }
  return [...kept.values()]
}

function guessParts({ value, other }, question) {
  if (value !== OTHER) return question.options.some((o) => o.value === value) ? { value } : null
  if (typeof other !== 'string' || hidden(other)) return null
  const text = plain(other).slice(0, MAX_OTHER).trim()
  return text ? { value, other: text } : null
}

const folded = (text) => plain(text).toLowerCase()

// A text must be written in its own quote, or a real quote could carry an invented name or number. A date or a choice is
// held by its format or its options instead. Then the check a saved cell passes, so a filled value is one saving accepts.
// Words a person calls themself or another by: "Tôi ở phường…" gives no name.
const PRONOUNS = new Set(['tôi', 'mình', 'em', 'anh', 'chị', 'con', 'cháu', 'bác', 'cô', 'chú', 'ông', 'bà', 'cậu', 'dì', 'ba', 'mẹ', 'bố', 'tui', 'tao'])
const isNameCell = (field) => /Name$/.test(field.id) || /họ.*tên/iu.test(field.label ?? '')

/** A person's full name has at least two words, none of them alone a pronoun. */
export function plausibleName(value) {
  const words = String(value).normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean)
  return words.length >= 2 && !words.every((w) => PRONOUNS.has(w))
}

function fillParts({ value, quote }, field) {
  if (typeof value !== 'string' || hidden(value)) return null
  if (isNameCell(field) && !plausibleName(value)) return null
  if (field.type === 'text' && !folded(quote).includes(folded(value))) return null
  try {
    const kept = cleanForm({ [field.id]: plain(value) }, [field])[field.id]
    return kept ? { value: kept } : null
  } catch (err) {
    if (err instanceof HttpError) return null
    throw err
  }
}

const sentences = (said) => said.map(plain).filter(Boolean)

/** Guesses the answers to the questions from what the citizen said, for the citizen to confirm. Never throws for a model: down says it gave nothing usable. */
export async function guessFacts({ chat, questions, said, log }) {
  const spoken = sentences(said)
  if (!spoken.length || !questions.length) return { guesses: [], down: false }
  const lines = questions.map((q) => `- ${q.id}: ${q.question} (${q.options.map((o) => `${o.value} = ${o.label}`).join('; ')})`)
  const list = await ask({ chat, tool: GUESS_TOOL, prompt: PROMPT_GUESS, heading: 'Câu hỏi (mã: nội dung (giá trị = nghĩa))', lines, said: spoken, key: 'guesses', log })
  if (!list) return { guesses: [], down: true }
  return { guesses: keep(list, { idKey: 'fact', targets: questions, said: spoken, partsOf: guessParts }), down: false }
}

/** Reads declaration cells out of what the citizen said, for the citizen to confirm. Never throws for a model: down says it gave nothing usable. */
export async function fillForm({ chat, fields, said, log }) {
  const spoken = sentences(said)
  if (!spoken.length || !fields.length) return { values: [], down: false }
  const lines = fields.map((f) => `- ${f.id}: ${f.label} (${f.type}${f.options ? `: ${f.options.join('; ')}` : ''})`)
  const list = await ask({ chat, tool: FILL_TOOL, prompt: PROMPT_FILL, heading: 'Ô tờ khai (mã: nhãn (kiểu: lựa chọn))', lines, said: spoken, key: 'values', log })
  if (!list) return { values: [], down: true }
  return { values: keep(list, { idKey: 'field', targets: fields, said: spoken, partsOf: fillParts }), down: false }
}

const MIN_NAME = 2
const MAX_NAME = 60
// A name is hidden only where it stands alone: "An" is not hidden inside "Anh".
const WORD = /[\p{L}\p{N}]/u

export const NAME_TOOL = {
  type: 'function',
  function: {
    name: 'che_ten_nguoi',
    description: 'Liệt kê tên người có trong văn bản, chép đúng từng ký tự như trong văn bản.',
    parameters: {
      type: 'object',
      properties: { names: { type: 'array', items: { type: 'string', description: 'Một tên người, chép NGUYÊN VĂN' } } },
      required: ['names'],
    },
  },
}

export const PROMPT_NAMES = `Bạn tìm tên người (họ tên đầy đủ, tên riêng, tên nước ngoài) trong văn bản của người dân để che đi. Chép mỗi tên NGUYÊN VĂN, đúng từng ký tự và dấu như trong văn bản. Không liệt kê địa danh, tên cơ quan, tên thủ tục hay "${HIDDEN}". Không có tên người thì trả danh sách rỗng. Gọi công cụ che_ten_nguoi.`

// Every place a name stands, the longer names first, so a short name inside a long one never splits it, a part
// already hidden is never touched and a name inside a longer word is left. A model counts character positions badly, so only its strings are used.
function placesOf(text, names) {
  const taken = [...text.matchAll(new RegExp(HIDDEN.replace(/[[\]]/g, '\\$&'), 'g'))].map((m) => [m.index, m.index + HIDDEN.length])
  const spans = []
  const free = (a, b) => taken.every(([x, y]) => b <= x || a >= y)
  for (const name of names) {
    for (let at = text.indexOf(name); at !== -1; at = text.indexOf(name, at + 1)) {
      if (!free(at, at + name.length) || WORD.test(text[at - 1] ?? '') || WORD.test(text[at + name.length] ?? '')) continue
      taken.push([at, at + name.length])
      spans.push({ start: at, length: name.length })
    }
  }
  return spans.sort((a, b) => a.start - b.start)
}

/** Hides every name of a person in the text with the mark; spans say where each stood in the ORIGINAL text. Numbers and addresses are hidden too, before the model sees the text. Never throws: down says the text kept its names. */
export async function maskNames({ chat, text, log }) {
  const original = String(text ?? '')
  const safe = redact(original)
  if (!safe.trim()) return { text: safe, spans: [], down: false }
  const list = await ask({ chat, tool: NAME_TOOL, prompt: PROMPT_NAMES, heading: 'Văn bản', lines: [safe], said: [], key: 'names', log, emptyIfNoCall: true })
  if (!list) return { text: safe, spans: [], down: true }
  const names = [...new Set(list.filter((n) => typeof n === 'string').map((n) => n.trim()).filter((n) => [...n].length >= MIN_NAME && [...n].length <= MAX_NAME && original.includes(n)))]
    .sort((a, b) => b.length - a.length)
  const spans = placesOf(original, names)
  let out = ''
  let from = 0
  for (const { start, length } of spans) {
    out += original.slice(from, start) + HIDDEN
    from = start + length
  }
  // A name holds no digits or address, so hiding those after the names gives the same text as before.
  return { text: redact(out + original.slice(from)), spans, down: false }
}

/** What the department will see: the questions and answers as the rules word them, and the citizen's own words with numbers and names hidden. */
export async function officePreview({ chat, ruleSet, facts = {}, others = {}, unknownPapers = [], log }) {
  const lines = []
  const typed = []
  for (const q of questionsOf(ruleSet, facts, others)) {
    if (q.other) typed.push({ kind: 'other', id: q.id, label: q.question, text: q.other })
    else if (q.answer) lines.push({ kind: 'fact', id: q.id, label: q.question, text: q.options.find((o) => o.value === q.answer)?.label ?? q.answer })
  }
  for (const { source, name } of unknownPapers) typed.push({ kind: 'paper', id: source, label: 'Giấy chưa biết loại', text: name })
  const masked = await Promise.all(typed.map(({ text }) => maskNames({ chat, text, log })))
  return { lines: [...lines, ...typed.map((line, i) => ({ ...line, text: masked[i].text }))], named: masked.every((m) => !m.down) }
}
