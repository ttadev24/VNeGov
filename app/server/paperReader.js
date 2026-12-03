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
import { HttpError } from './forms.js'
import { toolArgs } from './agent.js'

const LINE_TEXT_MAX = 200
const VALUE_MAX = 200

/** NFC, one space between words, no punctuation at either end. Vietnamese diacritics stay: "Bình" is not "Binh". */
export const norm = (text) =>
  String(text).normalize('NFC').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').trim()

// A letter, a mark or a digit continues a word, so does / or - between two of them, and . or , between two digits: "12" is no
// word of "0123456789", nor "125/2024" of "125/2024/QĐST-HNGĐ", nor "000" of "1.000.000", nor "Hà" of "Hàng"; "Bến Nghé" is one
// of "P.Bến Nghé". Unicode classes, since an ASCII \b ends a word at every Vietnamese letter.
const WORD = '[\\p{L}\\p{M}\\p{N}]'
const DIGIT = /^\p{N}$/u
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Whether the line holds the value as whole words, after norm() on both: what lets a value be checked and get the line's box. */
export function onLine(line, value) {
  const wanted = norm(value)
  if (wanted === '') return false
  const before = `(?<!${WORD}|${WORD}[/-]${DIGIT.test(wanted.at(0)) ? '|\\p{N}[.,]' : ''})`
  const after = `(?!${WORD}|[/-]${WORD}${DIGIT.test(wanted.at(-1)) ? '|[.,]\\p{N}' : ''})`
  return new RegExp(before + escape(wanted) + after, 'u').test(norm(line))
}

// A label is the words before the first colon: letters and spaces only, so the colon of a time ("08:30") never starts one.
const LABEL = /^\s*[\p{L}\p{M}][\p{L}\p{M} ]{0,39}:\s*/u

/** The value without a label the model copied with it ("Họ và tên: AN" -> "AN"), when what follows is on the line; else the value as given. */
export function withoutLabel(value, line) {
  const rest = value.replace(LABEL, '')
  return rest !== value && norm(rest) && onLine(line, rest) ? rest : value
}

/** Gives each line an id the model can cite: p<page>-l<n>, both counted from 1. */
export const numberLines = (pages) =>
  pages.flatMap((page, p) => page.lines.map((line, i) => ({ id: `p${p + 1}-l${i + 1}`, page: p + 1, n: i + 1, text: line.text, box: line.box })))

export const PAPER_TOOL = (docTypes, lineIds) => ({
  type: 'function',
  function: {
    name: 'doc_fields',
    description: 'Ghi loại giấy tờ và, với mỗi trường, số hiệu dòng chứa giá trị đó cùng giá trị chép đúng từ dòng',
    parameters: {
      type: 'object',
      properties: {
        docType: { type: 'string', enum: docTypes.map((t) => t.code) },
        fields: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string', enum: [...new Set(docTypes.flatMap((t) => t.fields.map((f) => f.id)))] },
              line: { type: 'string', enum: lineIds },
              value: { type: 'string' },
            },
            required: ['id', 'line', 'value'],
          },
        },
      },
      required: ['docType', 'fields'],
    },
  },
})

function messages(lines, docTypes, expected) {
  const catalog = docTypes.map((t) => `- ${t.code} (${t.name}): ${t.fields.map((f) => `${f.id} = ${f.label}`).join('; ')}`).join('\n')
  const hint = expected?.length ? `\nGiấy tờ đang cần thường là một trong: ${expected.join(', ')}.` : ''
  const text = lines.map((l) => `${l.id}: ${l.text.slice(0, LINE_TEXT_MAX)}`).join('\n')
  return [
    {
      role: 'system',
      content:
        'Bạn đọc kết quả nhận dạng chữ của một giấy tờ. Chọn loại giấy tờ, rồi với mỗi trường của loại đó, nêu số hiệu dòng chứa giá trị và chép giá trị đúng từng ký tự như trên dòng. ' +
        `Bỏ qua trường không có trên giấy. Không suy đoán, không sửa chính tả, không thêm chữ.\nCác loại giấy tờ:\n${catalog}${hint}`,
    },
    { role: 'user', content: text },
  ]
}

/**
 * Asks the model which line holds each field, then keeps only fields whose value is really on that line.
 * chat(messages, tools, options) -> message (agent.js). Nothing is stored; `dropped` counts what the model said that the page did not back.
 */
export async function readPaper({ pages, docTypes, expected = null, chat }) {
  const lines = numberLines(pages)
  const byId = new Map(lines.map((l) => [l.id, l]))
  let message
  try {
    message = await chat(messages(lines, docTypes, expected), [PAPER_TOOL(docTypes, lines.map((l) => l.id))], { temperature: 0 })
  } catch (err) {
    if (err instanceof HttpError) throw err // the queue is full: keep its message
    // The error handler logs detail. Only an HTTP status or the error class goes there: a message may quote the model's answer.
    const status = /^LLM HTTP \d{3}$/.test(err?.message ?? '') ? err.message : err?.name ?? 'Error'
    throw Object.assign(new HttpError(503, 'Trợ lý AI đang không khả dụng'), { detail: status })
  }
  let result
  try {
    result = toolArgs(message, 'doc_fields')
  } catch {
    throw new HttpError(422, 'Trợ lý AI trả lời chưa hợp lệ, hãy thử lại')
  }
  const type = docTypes.find((t) => t.code === result.docType)
  if (!type) throw new HttpError(422, 'Chưa nhận ra loại giấy tờ này')

  const claimed = Array.isArray(result.fields) ? result.fields : []
  const labels = new Map(type.fields.map((f) => [f.id, f.label]))
  const kept = new Map()
  for (const item of claimed) {
    const line = byId.get(item?.line)
    const value = typeof item?.value === 'string' ? (line ? withoutLabel(item.value.trim(), line.text) : item.value.trim()) : ''
    const wanted = norm(value)
    if (!labels.has(item?.id) || kept.has(item.id) || !line || !wanted || value.length > VALUE_MAX || !onLine(line.text, value)) continue
    kept.set(item.id, { id: item.id, label: labels.get(item.id), value, lineId: line.id, page: line.page, box: line.box })
  }
  return { docType: type.code, name: type.name, fields: [...kept.values()], dropped: claimed.length - kept.size }
}
