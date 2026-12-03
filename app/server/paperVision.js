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
import { visionChat, toolArgs } from './agent.js'
import { norm, numberLines, onLine, withoutLabel } from './paperReader.js'
import { redact } from './redact.js'
import { GENERIC } from './paperCatalog.js'

const TOOL_NAME = 'paper_read'
const KINDS = ['paper', 'not-paper', 'unreadable']
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const LINE_TEXT_MAX = 200
const VALUE_MAX = 200
const NAME_MAX = 120
const LABEL_MAX = 80
const GENERIC_FIELDS_MAX = 15
const JPEG_DATA_URL = /^data:image\/jpeg;base64,(.+)$/

export const VISION_TOOL = (docTypes, lineIds) => ({
  type: 'function',
  function: {
    name: TOOL_NAME,
    description: 'Ghi ảnh có phải giấy tờ không, loại giấy, một câu tóm tắt và giá trị từng trường, kèm số hiệu dòng chữ chứa giá trị nếu có. ' +
      `Với ${GENERIC.code}: ghi name là tên giấy như in trên giấy, và mỗi trường ghi label như in trên giấy thay cho id`,
    parameters: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: KINDS },
        docType: { type: 'string', enum: docTypes.map((t) => t.code) },
        name: { type: 'string' },
        summary: { type: 'string' },
        fields: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string', enum: [...new Set(docTypes.flatMap((t) => t.fields.map((f) => f.id)))] },
              label: { type: 'string' },
              value: { type: 'string' },
              // A blank page has no lines, and an empty enum is not a valid schema: the model then has no line to cite.
              ...(lineIds.length ? { line: { type: 'string', enum: lineIds } } : {}),
            },
            // A catalogue field has an id, a generic one a label: checkReading drops whichever does not fit the type.
            required: ['value'],
          },
        },
      },
      required: ['kind'],
    },
  },
})

function checkField(item, field, byId) {
  const raw = typeof item?.value === 'string' ? item.value.trim() : ''
  if (!norm(raw)) return null
  // A cut value cannot be matched against its line as a whole, so it is never checked.
  if (raw.length > VALUE_MAX) return { ...field, value: raw.slice(0, VALUE_MAX), checked: false }
  const line = byId.get(item.line)
  if (!line || !onLine(line.text, raw)) return { ...field, value: raw, checked: false }
  return { ...field, value: withoutLabel(raw, line.text), checked: true, lineId: line.id, page: line.page, box: line.box }
}

/**
 * Keeps what the model read only as far as the server can stand behind it: a value is checked, and gets the box of its
 * OCR line, only when that line holds it (paperReader.js's rule). A value with no such line stays, unchecked, as the
 * model's reading (handwriting has no OCR line). A paper of the generic type keeps the model's title and labels, capped and
 * deduplicated, under ids the server gives. Returns null for a kind outside KINDS, so the caller reads locally.
 */
export function checkReading(result, { lines, docTypes }) {
  // The model sometimes leaves out `kind` while naming a paper type (seen with the wider schema): naming a catalogue type is saying
  // it is a paper. Anything less (no code, an unknown one) is no reading, so the photo is read again locally as before.
  const inferred = result?.kind === undefined && docTypes.some((t) => t.code === result?.docType)
  const kind = inferred ? 'paper' : result?.kind
  if (!KINDS.includes(kind)) return null
  const summary = typeof result.summary === 'string' && result.summary.trim() ? { summary: redact(result.summary.trim()) } : {}
  if (kind !== 'paper') return { kind, ...summary }
  const type = docTypes.find((t) => t.code === result.docType)
  // A paper the catalogue has no type for: the citizen is told it was not recognised, not that it is no paper.
  if (!type) return { kind: 'not-paper', unknown: true }

  const byId = new Map(lines.map((l) => [l.id, l]))
  const items = Array.isArray(result.fields) ? result.fields : []
  if (type.generic) {
    const name = printed(result.name, NAME_MAX)
    const fields = genericFields(items, byId, docTypes)
    // A generic paper inferred from its code alone, with no title and no field, is nothing the server can stand behind.
    if (inferred && !name && !fields.length) return null
    return { kind: 'paper', docType: type.code, name: name || type.name, ...summary, fields }
  }

  const labels = new Map(type.fields.map((f) => [f.id, f.label]))
  const kept = new Map()
  for (const item of items) {
    if (!labels.has(item?.id) || kept.has(item.id)) continue
    const field = checkField(item, { id: item.id, label: labels.get(item.id) }, byId)
    if (field) kept.set(field.id, field)
  }
  return { kind: 'paper', docType: type.code, name: type.name, ...summary, fields: [...kept.values()] }
}

// A title or label as printed: whitespace collapsed, the colon after a label dropped, cut to max, and never an ID number,
// since the page shows it and a follow-up question sends it on.
const printed = (text, max) => (typeof text === 'string' ? redact(text.normalize('NFC').replace(/\s+/g, ' ').replace(/[\s:]+$/, '').trim()).slice(0, max).trim() : '')

// The fields of a paper of no catalogue type: the model's labels, once each, and ids the server gives (f1, f2...), so nothing
// the model wrote becomes a field id. A field sent with a catalogue id and no label takes that id's catalogue label.
function genericFields(items, byId, docTypes) {
  const known = new Map()
  for (const def of docTypes.flatMap((t) => t.fields)) if (!known.has(def.id)) known.set(def.id, def.label)
  const seen = new Set()
  const fields = []
  for (const item of items) {
    if (fields.length === GENERIC_FIELDS_MAX) break
    const label = printed(item?.label, LABEL_MAX) || (known.get(item?.id) ?? '')
    const key = label.toLocaleLowerCase('vi')
    if (!label || seen.has(key)) continue
    const field = checkField(item, { id: `f${fields.length + 1}`, label }, byId)
    if (!field) continue
    seen.add(key)
    fields.push(field)
  }
  return fields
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
  const catalog = docTypes.map((t) => (t.generic
    ? `- ${t.code} (${t.name}): mọi giấy khác không thuộc loại nào ở trên; name là tên giấy như in, mỗi trường có label như in thay cho id`
    : `- ${t.code} (${t.name}): ${t.fields.map((f) => `${f.id} = ${f.label}`).join('; ')}`)).join('\n')
  const text = lines.length ? lines.map((l) => `${l.id}: ${l.text.slice(0, LINE_TEXT_MAX)}`).join('\n') : '(Không nhận dạng được dòng chữ nào.)'
  return [
    {
      role: 'system',
      content:
        'Bạn đọc ảnh một giấy tờ, kèm các dòng chữ máy đã nhận dạng trên ảnh, mỗi dòng có số hiệu. ' +
        'Mọi giấy tờ cấp hay dùng ở Việt Nam đều là giấy tờ: giấy tờ tuỳ thân, văn bằng, chứng chỉ, giấy chứng nhận, sổ, thẻ, đơn, tờ khai, ' +
        'hợp đồng, quyết định, biên lai, hoá đơn, giấy viết tay. Kind là not-paper chỉ khi ảnh không có giấy tờ nào ' +
        '(người, cảnh, đồ vật, ảnh chụp màn hình không có giấy tờ). Là giấy tờ mà không đọc được (mờ, bị cắt, quá tối) thì kind là unreadable. ' +
        'Đọc được thì kind là paper: chọn một loại giấy trong danh mục, rồi với mỗi trường có trên giấy, chép giá trị đúng như trên giấy, kể cả chữ viết tay. ' +
        `Giấy không thuộc loại nào trong danh mục thì docType là ${GENERIC.code}, name là tên giấy in trên giấy, và mỗi trường chính, tối đa ${GENERIC_FIELDS_MAX} trường, ghi label như in trên giấy. ` +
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
