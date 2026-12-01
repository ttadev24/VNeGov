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
import { MAX_QUESTION } from './askParam.js'

// A little after the server's own 7 seconds, so the server answers first and the page rarely has to give up on its own.
export const DRAFT_WAIT_MS = 9000

const MAX_TURNS = 6 // the assistant's MAX_HISTORY: the Sở reads the same stretch of talk the assistant did
const MAX_PAPERS = 10

const procedureOf = (m) => (m.role === 'bot' ? m.result?.serviceCode ?? m.reply?.serviceCode ?? null : null)

const paperCodes = (m) => (m.kind === 'papers' && Array.isArray(m.items)
  ? m.items.filter((i) => i?.state === 'paper' && typeof i.reading?.docType === 'string').map((i) => i.reading.docType)
  : [])

/**
 * The citizen's own words (and the kinds of paper they showed) that belong to the question being sent to the Sở:
 * what they said since the procedure changed, since an earlier question was sent, up to 6 turns. `at` is the id of
 * the last message the question covers (an older card), `marks` the ids of the last message on the page at each send.
 * Never reads a name or value off a paper: only its code leaves this function.
 */
export function officerWindow(messages, { at, question, marks = [] }) {
  const range = at === undefined ? messages : messages.filter((m) => m.id <= at)
  const current = [...range].reverse().map(procedureOf).find(Boolean)
  const turns = []
  const papers = []
  let newest = true // the question is not an earlier turn: only the newest citizen turn can be it
  const own = String(question ?? '').trim()
  for (let i = range.length - 1; i >= 0 && turns.length < MAX_TURNS; i--) {
    const m = range[i]
    if (marks.includes(m.id)) break
    const procedure = procedureOf(m)
    if (procedure && procedure !== current) break
    papers.push(...paperCodes(m))
    if (m.role === 'user' && !m.choice && typeof m.text === 'string' && m.text.trim()) {
      const text = m.text.trim()
      // A tapped suggestion is model-written text (it may carry a paper's title or a name): the citizen did not type it.
      if (!m.suggested && !(newest && text === own)) turns.push(text.slice(0, MAX_QUESTION))
      newest = false
    }
  }
  return { turns: turns.reverse(), papers: [...new Set(papers.reverse())].slice(0, MAX_PAPERS) }
}

/**
 * The line under the question box: what the summary did, or '' when there was nothing to summarise. `count` counts the last
 * question too, so 1 means a draft from papers alone: no earlier turn to name or to send along.
 */
export function draftNote({ summarized, failed, count }) {
  const earlier = count > 1
  if (summarized) return earlier ? `Tóm tắt từ ${count} câu bạn đã hỏi. Hãy đọc và sửa nếu chưa đúng.` : 'Tóm tắt từ câu hỏi và giấy tờ bạn đã gửi. Hãy đọc và sửa nếu chưa đúng.'
  if (failed) return earlier ? 'Chưa tóm tắt được. Ô đang là câu cuối của bạn; các câu trước vẫn gửi kèm bên dưới.' : 'Chưa tóm tắt được. Ô đang là câu cuối của bạn.'
  return ''
}

/**
 * `context.history` for POST /public/questions; none when there is nothing to hand the Sở besides the question. A summarised
 * question keeps its flag even when the citizen removed every turn, so the officer still learns the AI wrote it.
 */
export function historyOf({ turns, papers, summarized }) {
  if (!turns.length && !papers.length && summarized !== true) return undefined
  return { turns, papers, ...(summarized === true && { summarized: true }) }
}

const NO_PHOTOS = 'Ảnh giấy tờ không gửi cho Sở.'

/** What the dialog says about the papers: the photos stay here, the Sở only learns the kinds (catalogue names). */
export const papersLine = (names) => (names?.length ? `${NO_PHOTOS} Sở chỉ biết bạn có: ${names.join(', ')}.` : NO_PHOTOS)
