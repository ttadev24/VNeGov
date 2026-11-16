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
import { procedureCandidates } from './paperChecks.js'
import { inSentence } from './paperCatalog.js'

// Questions about the papers in the chat that the corpus cannot answer, so the server answers them from the paper and the
// catalogue. Read on the NFC text with letter lookarounds: \b treats a Vietnamese letter as a word boundary.
const VALIDITY = /hiệu lực|hết hạn|còn hạn|hạn (sử dụng|dùng)|có giá trị (đến|tới)|còn (dùng|sử dụng) được/iu
const PROCEDURE = /(dùng|làm|nộp) (được )?(cho |vào )?(thủ tục|việc) (gì|nào)|(dùng|để) (để )?làm gì|dùng (vào|cho) việc gì|cần cho thủ tục nào/iu
const REFERS = /(?<!\p{L})(giấy (này|đó|tờ (này|của tôi|tôi))|(bằng|thẻ|sổ) này|của tôi)(?!\p{L})/iu
// A word that names some paper: a short question with one may be about a paper not in the chat, so it is not taken as about them.
const PAPER_WORD = /(?<!\p{L})(giấy|thẻ|sổ|bằng|hộ chiếu|căn cước|cccd|cmnd|chứng minh|hộ khẩu|khai sinh|chứng chỉ|học bạ|văn bản|tờ khai|trích lục|quyết định|bản án|visa|thị thực|bhyt|bảo hiểm)(?!\p{L})/iu
const SHORT_QUESTION = 8
const NAME_MIN = 4

const nfc = (text) => text.normalize('NFC')
const lower = (text) => nfc(text).toLocaleLowerCase('vi')

export const asksValidity = (question) => VALIDITY.test(nfc(question))
export const asksProcedure = (question) => PROCEDURE.test(nfc(question))
export const refersToPapers = (question) => REFERS.test(nfc(question))

/**
 * Whether a question is about the papers riding along (papers: [{ name }]). Papers now come with every question of the page, so
 * "Giấy xác nhận tình trạng hôn nhân có hiệu lực bao lâu?" must stay a question for retrieval: only one that points at the
 * papers ("giấy này", "của tôi"), names one of them, or is short and names no paper at all ("còn hạn không?") is theirs.
 */
export function aboutPapers(question, papers) {
  if (!papers.length) return false
  if (refersToPapers(question)) return true
  const q = lower(question)
  if (papers.some((p) => lower(p.name).split('/').some((part) => part.trim().length >= NAME_MIN && q.includes(part.trim())))) return true
  return q.trim().split(/\s+/).length <= SHORT_QUESTION && !PAPER_WORD.test(q)
}

const NONE_LEAD = 'Bạn cho biết nơi đang yêu cầu giấy này để tôi tìm thủ tục phù hợp.'

/**
 * The server's answer to "what is this paper for": per paper ({ name, docType }), the published procedures (JSON-LD) that ask for
 * it, from procedureCandidates. Returns { text, codes }, codes being every procedure named, so a single one can be the answer's.
 */
export function procedureAnswer(papers, services) {
  const codes = []
  let none = false
  const lines = papers.map((p) => {
    const found = procedureCandidates([p], services)
    if (!found.length) {
      none = true
      return `Chưa thủ tục nào đang có trên hệ thống yêu cầu ${p.name}.`
    }
    for (const f of found) if (!codes.includes(f.code)) codes.push(f.code)
    return `Trong các thủ tục đang có, ${p.name} được yêu cầu khi làm: ${found.map((f) => inSentence(f.name)).join('; ')}.`
  })
  return { text: [...lines, ...(none ? [NONE_LEAD] : [])].join(' '), codes }
}
