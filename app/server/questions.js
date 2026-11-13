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
import { HttpError } from './forms.js'
import { newCode } from './codes.js'
import { startProcess } from './workflow.js'

const enc = encodeURIComponent
const DAY_MS = 86_400_000
const ATTEMPTS = 3
const MIN_QUESTION = 5
const MAX_QUESTION = 1000
const MAX_FACTS = 20
export const APPROVER_LABEL = 'Lãnh đạo Sở Tư pháp'
export const PROCESS_KEY = 'vong-tra-loi'
const NOT_ACCEPTING = 'Hệ thống chưa nhận được câu hỏi, bạn thử gửi lại sau ít phút'

// Calendar days, not working days: the promise to the citizen is in days on the calendar.
export function dueDays(env = process.env) {
  const n = Number(env.ANSWER_DUE_DAYS)
  return Number.isFinite(n) && n > 0 ? n : 2
}

const isDuplicate = (err) => /-> 409 /.test(err?.detail ?? '')
const scalar = (v) => ['string', 'number', 'boolean'].includes(typeof v) && (typeof v !== 'string' || v.length <= 200)

// Only the four known keys survive: whatever else the page sent, and any value read from a paper, is dropped.
export function cleanContext(context) {
  const c = context && typeof context === 'object' && !Array.isArray(context) ? context : {}
  const out = {}
  if (typeof c.serviceCode === 'string' && /^[\w.-]{1,40}$/.test(c.serviceCode)) out.serviceCode = c.serviceCode
  if (typeof c.wardCode === 'string' && /^\d{5}$/.test(c.wardCode)) out.wardCode = c.wardCode
  if (c.facts && typeof c.facts === 'object' && !Array.isArray(c.facts)) {
    const facts = Object.entries(c.facts).filter(([k, v]) => /^[\w-]{1,40}$/.test(k) && scalar(v)).slice(0, MAX_FACTS)
    if (facts.length) out.facts = Object.fromEntries(facts)
  }
  if (typeof c.reason === 'string' && c.reason.trim()) out.reason = c.reason.trim().slice(0, 300)
  return out
}

export async function submitQuestion({ gw, token, question, context, now = () => new Date(), log, env = process.env }) {
  const text = typeof question === 'string' ? question.trim() : ''
  if (text.length < MIN_QUESTION || text.length > MAX_QUESTION) throw new HttpError(400, `Câu hỏi cần từ ${MIN_QUESTION} đến ${MAX_QUESTION} ký tự`)
  const row = { question: text, context: cleanContext(context), status: 'moi', due_at: new Date(now().getTime() + dueDays(env) * DAY_MS).toISOString() }
  let made
  for (let attempt = 1; !made; attempt++) {
    const code = newCode('HD', [4, 4])
    try {
      const [created] = await gw(token, '/data/questions', { method: 'POST', body: { code, ...row } })
      made = { ...created, code }
    } catch (err) {
      if (!isDuplicate(err) || attempt === ATTEMPTS) throw err
    }
  }
  // Without a running process nobody would ever see the question, so the row goes and the citizen is asked to try again.
  let instanceId = null
  try {
    instanceId = (await startProcess({ gw, token, key: PROCESS_KEY, businessKey: made.id, variables: { code: made.code, serviceCode: row.context.serviceCode } })).id
    await gw(token, `/data/questions?id=eq.${enc(made.id)}`, { method: 'PATCH', body: { process_instance_id: instanceId } })
  } catch (err) {
    log?.error({ err, detail: err.detail }, 'question not started in Flowable')
    // A process that started but could not be linked to its row would wait for a question nobody can see.
    if (instanceId) await gw(token, `/workflow/runtime/process-instances/${enc(instanceId)}`, { method: 'DELETE' }).catch((e) => log?.error({ err: e, detail: e.detail }, 'could not remove the process that was not linked'))
    await gw(token, `/data/questions?id=eq.${enc(made.id)}`, { method: 'DELETE' }).catch((e) => log?.error({ err: e, detail: e.detail }, 'could not remove the question that did not start'))
    throw new HttpError(503, NOT_ACCEPTING)
  }
  return { code: made.code }
}

// The four steps the citizen sees; a question the department drafts again stays on the second.
const STAGE = { moi: 1, 'dang-soan': 1, 'cho-dan': 1, 'cho-duyet': 2, 'da-tra-loi': 3 }

const answerOf = (row) => {
  const draft = row.draft ?? {}
  return {
    text: String(draft.text ?? ''),
    citations: Array.isArray(draft.citations) ? draft.citations.map((c) => ({ id: c.id, uri: c.uri, label: c.label })) : [],
    ...(row.context?.serviceCode ? { serviceCode: row.context.serviceCode } : {}),
    approvedAt: row.answered_at,
    knowledgeId: row.knowledge_id ?? null,
    approverLabel: APPROVER_LABEL,
  }
}

const VIEW_COLUMNS = 'id,code,question,context,status,due_at,created_at,answered_at,draft,knowledge_id,merged_into'

// What the citizen may see. No column that names a person is selected, so none can leak: drafted_by stays in the database.
export async function publicView({ gw, token, code }) {
  const [row] = await gw(token, `/data/questions?code=eq.${enc(code)}&select=${VIEW_COLUMNS}`)
  if (!row) return null
  // A question merged into another is answered by that one's answer.
  let shown = row
  if (row.status === 'da-gop') {
    const [target] = row.merged_into ? await gw(token, `/data/questions?id=eq.${enc(row.merged_into)}&select=${VIEW_COLUMNS}`) : []
    shown = target ?? { ...row, status: 'dang-soan' }
  }
  const messages = await gw(token, `/data/question_messages?question_id=eq.${enc(row.id)}&select=sender,body,at&order=at.asc,id.asc`)
  const stage = STAGE[shown.status] ?? 1
  return {
    code: row.code,
    question: row.question,
    status: shown.status,
    dueAt: shown.due_at,
    steps: [
      { key: 'da-gui', done: true, at: row.created_at },
      { key: 'soan', done: stage >= 2 },
      { key: 'duyet', done: stage >= 3 },
      { key: 'da-tra-loi', done: stage >= 3, ...(stage >= 3 && shown.answered_at ? { at: shown.answered_at } : {}) },
    ],
    messages: messages.map((m) => ({ from: m.sender, text: m.body, at: m.at })),
    ...(shown.status === 'da-tra-loi' && shown.draft ? { answer: answerOf(shown) } : {}),
  }
}

// The time the question spent waiting for the citizen is not the department's time, so the due date moves by it.
export async function citizenReply({ gw, token, code, text, now = () => new Date(), log }) {
  const body = typeof text === 'string' ? text.trim() : ''
  if (!body || body.length > 1000) throw new HttpError(400, 'Câu trả lời cần từ 1 đến 1000 ký tự')
  const [row] = await gw(token, `/data/questions?code=eq.${enc(code)}&select=id,status,due_at`)
  if (!row) throw new HttpError(404, 'Không tìm thấy câu hỏi với mã này')
  if (row.status !== 'cho-dan') throw new HttpError(409, 'Sở chưa cần bạn trả lời thêm')
  const [asked] = await gw(token, `/data/question_messages?question_id=eq.${enc(row.id)}&sender=eq.so&select=at&order=at.desc,id.desc&limit=1`)
  const at = now()
  const waited = asked ? Math.max(0, at.getTime() - new Date(asked.at).getTime()) : 0
  // The message goes in first, so the status never moves without it; if the status cannot move, the message is taken back.
  const [saved] = await gw(token, '/data/question_messages', { method: 'POST', body: { question_id: row.id, sender: 'dan', body, at: at.toISOString() } })
  const undo = () => gw(token, `/data/question_messages?id=eq.${enc(saved.id)}`, { method: 'DELETE' })
  let changed
  try {
    // The status in the filter makes a second reply that arrives at the same moment change nothing.
    changed = await gw(token, `/data/questions?id=eq.${enc(row.id)}&status=eq.cho-dan`, {
      method: 'PATCH', prefer: 'return=representation', body: { status: 'dang-soan', due_at: new Date(new Date(row.due_at).getTime() + waited).toISOString() },
    })
  } catch (err) {
    await undo().catch((e) => log?.error({ err: e, detail: e.detail }, 'could not take back the reply'))
    throw err
  }
  if (!changed.length) {
    await undo().catch((e) => log?.error({ err: e, detail: e.detail }, 'could not take back the reply'))
    throw new HttpError(409, 'Sở chưa cần bạn trả lời thêm')
  }
}
