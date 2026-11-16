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
import { visionChat, toolArgs } from './agent.js'
import { norm, numberLines, onLine } from './paperReader.js'
import { redact } from './redact.js'

const TOOL_NAME = 'paper_read'
const KINDS = ['paper', 'not-paper', 'unreadable']
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const LINE_TEXT_MAX = 200
const VALUE_MAX = 200
const JPEG_DATA_URL = /^data:image\/jpeg;base64,(.+)$/

export const VISION_TOOL = (docTypes, lineIds) => ({
  type: 'function',
  function: {
    name: TOOL_NAME,
    description: 'Ghi ảnh có phải giấy tờ không, loại giấy, một câu tóm tắt và giá trị từng trường, kèm số hiệu dòng chữ chứa giá trị nếu có',
    parameters: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: KINDS },
        docType: { type: 'string', enum: docTypes.map((t) => t.code) },
        summary: { type: 'string' },
        fields: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string', enum: [...new Set(docTypes.flatMap((t) => t.fields.map((f) => f.id)))] },
              value: { type: 'string' },
              // A blank page has no lines, and an empty enum is not a valid schema: the model then has no line to cite.
              ...(lineIds.length ? { line: { type: 'string', enum: lineIds } } : {}),
            },
            required: ['id', 'value'],
          },
        },
      },
      required: ['kind'],
    },
  },
})

function checkField(item, labels, byId) {
  const raw = typeof item?.value === 'string' ? item.value.trim() : ''
  if (!norm(raw)) return null
  const field = { id: item.id, label: labels.get(item.id) }
  // A cut value cannot be matched against its line as a whole, so it is never checked.
  if (raw.length > VALUE_MAX) return { ...field, value: raw.slice(0, VALUE_MAX), checked: false }
  const line = byId.get(item.line)
  if (!line || !onLine(line.text, raw)) return { ...field, value: raw, checked: false }
  return { ...field, value: raw, checked: true, lineId: line.id, page: line.page, box: line.box }
}

/**
 * Keeps what the model read only as far as the server can stand behind it: a value is checked, and gets the box of its
 * OCR line, only when that line holds it (paperReader.js's rule). A value with no such line stays, unchecked, as the
 * model's reading (handwriting has no OCR line). Returns null for a kind outside KINDS, so the caller reads locally.
 */
export function checkReading(result, { lines, docTypes }) {
  if (!KINDS.includes(result?.kind)) return null
  const summary = typeof result.summary === 'string' && result.summary.trim() ? { summary: redact(result.summary.trim()) } : {}
  if (result.kind !== 'paper') return { kind: result.kind, ...summary }
  const type = docTypes.find((t) => t.code === result.docType)
  // A paper the catalogue has no type for: the citizen is told it was not recognised, not that it is no paper.
  if (!type) return { kind: 'not-paper', unknown: true }

  const labels = new Map(type.fields.map((f) => [f.id, f.label]))
  const byId = new Map(lines.map((l) => [l.id, l]))
  const kept = new Map()
  for (const item of Array.isArray(result.fields) ? result.fields : []) {
    if (!labels.has(item?.id) || kept.has(item.id)) continue
    const field = checkField(item, labels, byId)
    if (field) kept.set(field.id, field)
  }
  return { kind: 'paper', docType: type.code, name: type.name, ...summary, fields: [...kept.values()] }
}

function imageBlocks(buf, type, pages) {
  const block = (media_type, data) => ({ type: 'image', source: { type: 'base64', media_type, data } })
  if (IMAGE_TYPES.includes(type)) return [block(type, buf.toString('base64'))]
  if (type === 'application/pdf') {
    return pages.map((p) => JPEG_DATA_URL.exec(p.preview ?? '')).filter(Boolean).map((m) => block('image/jpeg', m[1]))
  }
  return []
}

function messages(images, lines, docTypes) {
  const catalog = docTypes.map((t) => `- ${t.code} (${t.name}): ${t.fields.map((f) => `${f.id} = ${f.label}`).join('; ')}`).join('\n')
  const text = lines.length ? lines.map((l) => `${l.id}: ${l.text.slice(0, LINE_TEXT_MAX)}`).join('\n') : '(Không nhận dạng được dòng chữ nào.)'
  return [
    {
      role: 'system',
      content:
        'Bạn đọc ảnh một giấy tờ, kèm các dòng chữ máy đã nhận dạng trên ảnh, mỗi dòng có số hiệu. ' +
        'Ảnh không phải giấy tờ thì kind là not-paper. Là giấy tờ mà không đọc được thì kind là unreadable. ' +
        'Đọc được thì kind là paper: chọn một loại giấy trong danh mục, rồi với mỗi trường có trên giấy, chép giá trị đúng như trên giấy, kể cả chữ viết tay. ' +
        'Có dòng chữ đã nhận dạng chứa giá trị đó thì nêu số hiệu dòng trong line. Không đoán, không sửa chính tả, không thêm chữ; bỏ qua trường không có trên giấy. ' +
        `summary là một câu ngắn về giấy, không chứa số giấy tờ.\nCác loại giấy tờ:\n${catalog}`,
    },
    { role: 'user', content: [...images, { type: 'text', text }] },
  ]
}

/**
 * Reads one photo or PDF with the vision model, then checks the reading against the Tesseract lines of pages
 * (ocr.js readPages). Nothing is stored. Returns null when there is no image to send, the model is not used or fails
 * (visionChat), or its answer is not one valid paper_read call: the caller then reads the paper locally.
 */
export async function readWithVision({ buf, type, pages, docTypes, chat = visionChat }) {
  const images = imageBlocks(buf, type, pages)
  if (!images.length) return null
  const lines = numberLines(pages)
  const message = await chat(messages(images, lines, docTypes), [VISION_TOOL(docTypes, lines.map((l) => l.id))], { toolName: TOOL_NAME })
  if (!message) return null
  let result
  try {
    result = toolArgs(message, TOOL_NAME)
  } catch {
    return null // a reply without the one tool call, or arguments that are not a JSON object
  }
  return checkReading(result, { lines, docTypes })
}
