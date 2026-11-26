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
import { describe, toolArgs } from './agent.js'
import { HttpError, isRecord } from './forms.js'
import { OTHER, cleanForm } from './precheck.js'
import { HIDDEN } from './redact.js'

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
async function ask({ chat, tool, prompt, heading, lines, said, key, log }) {
  const content = `${heading}:\n${lines.join('\n')}\n\nLời người dân (mỗi dòng một câu):\n${said.map((s) => `- ${s}`).join('\n')}`
  // An error message can quote the request or the answer, so only its kind and status are logged.
  const failed = (error) => {
    log?.warn({ tool: tool.function.name, error }, 'pre-check model call gave nothing usable')
    return null
  }
  try {
    const message = await chat([{ role: 'system', content: prompt }, { role: 'user', content }], [tool], { maxTokens: MAX_TOKENS })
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
function fillParts({ value, quote }, field) {
  if (typeof value !== 'string' || hidden(value)) return null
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
