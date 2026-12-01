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

import { sourceIdOf } from './rag.js'

// Each sample asks something every published procedure states (documents, time, place, fee), so the answer has a basis.
const TEMPLATES = [(name) => `${name} cần giấy tờ gì?`, (name) => `${name} mất bao lâu?`, (name) => `${name} nộp ở đâu?`,
  (name) => `${name} tốn bao nhiêu tiền?`]

/** catalog: published procedures {code, name}[] -> up to four questions about the shortest-named ones, each with its procedure. */
export function sampleQuestions(catalog) {
  return catalog.filter((s) => typeof s?.code === 'string' && typeof s.name === 'string' && s.name.trim())
    .sort((a, b) => a.name.length - b.name.length || a.code.localeCompare(b.code))
    .slice(0, TEMPLATES.length)
    .map((s, i) => ({ question: TEMPLATES[i](s.name.trim()), source: `service:${s.code}` }))
}

const MAX_SUGGESTIONS = 4
// Without diacritics or punctuation, so "dang ky khai sinh" is the same question as "Đăng ký khai sinh?".
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const ITEM_TITLE = /^Hỏi đáp (\S+)\. (.+)/
const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1)

// A procedure chunk is asked about by its published name (a later part or a dated text may lack the header); a knowledge
// item by the title its first part opens with, as a question when it is not one already.
function retrievedQuestion(chunk, names, i) {
  const id = sourceIdOf(chunk.source_id)
  if (chunk.source_kind === 'service') {
    const name = names.get(id)
    return name ? { question: TEMPLATES[i % TEMPLATES.length](name), source: `service:${id}` } : null
  }
  if (chunk.source_kind !== 'hoi-dap' || chunk.source_id !== id) return null
  const title = ITEM_TITLE.exec(chunk.text ?? '')?.[2]?.trim()
  if (!title) return null
  return { question: title.endsWith('?') ? title : `Cho tôi biết ${lowerFirst(title)}?`, source: id }
}

/**
 * retrieved: the chunks found for the question; catalog: published procedures {code, name}[] -> two to four questions
 * the assistant has a published basis for, each with its source ('service:<code>' or the knowledge item id): the
 * procedures and knowledge items retrieved, topped up with the sample questions when fewer than two, never the question
 * just asked. Fewer only when not even the samples give two (the procedure list could not be read).
 */
export function suggestFrom(retrieved, catalog, question) {
  const names = new Map(catalog.filter((s) => typeof s?.code === 'string' && typeof s.name === 'string' && s.name.trim())
    .map((s) => [s.code, s.name.trim()]))
  const out = []
  const seen = new Set([fold(question)])
  const add = (s) => {
    if (!s || out.length >= MAX_SUGGESTIONS || seen.has(fold(s.question)) || out.some((o) => o.source === s.source)) return
    seen.add(fold(s.question))
    out.push(s)
  }
  for (const chunk of retrieved) add(retrievedQuestion(chunk, names, out.length))
  if (out.length < 2) for (const s of sampleQuestions(catalog)) add(s)
  return out
}

// The words of the spec a procedure name starts with ("Cấp …", "Đăng ký …", "Thủ tục …") and "Chứng thực …"; "Xin …" only
// before a paper or one of those words, so "Xin việc" or "Xin visa" is a circumstance.
const PROCEDURE_START = /^(?:cấp|đăng ký|chứng thực|thủ tục|xin (?:giấy|cấp|đăng ký|chứng thực|thủ tục|xác nhận))(?: |$)/u
// With its diacritics: "Cặp song sinh" is no "Cấp".
const startsLikeProcedure = (option) => PROCEDURE_START.test(option.normalize('NFC').toLowerCase())
// The paper itself, without how it is asked for: "Xin giấy xác nhận …", "Cấp Giấy xác nhận …" and "Xác nhận …" are one paper.
const paper = (name) => fold(name).replace(/^(?:(?:xin|lam|thu tuc|cap) )*(?:giay )?/, '')

/**
 * The model's options without the procedures it made up: an option that reads like a procedure name is kept only when it
 * is a published one, by the whole paper, the start of it (a long name shortened) or the name with a qualifier after it
 * ("Đăng ký khai sinh cho con"); a circumstance such as "Đã ly hôn" is kept.
 */
export function dropInventedOptions(options, catalog) {
  const names = catalog.filter((s) => typeof s?.name === 'string').map((s) => paper(s.name)).filter(Boolean)
  return options.filter((option) => {
    if (!startsLikeProcedure(option)) return true
    const asked = paper(option)
    return Boolean(asked) && names.some((n) => n === asked || n.startsWith(`${asked} `) || asked.startsWith(`${n} `))
  })
}
