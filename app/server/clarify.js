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
import { findTask, completeTask, activeTaskKey } from './workflow.js'
import { cleanFacts } from './checklists.js'
import { claim, moveAndComplete, ruleSetFor, withoutBody } from './questions.js'
import { publicUrlOf, sendOnce } from './questionMail.js'

const enc = encodeURIComponent
const MAX_MESSAGE = 1000
const MAX_LABEL = 80
// Every message goes to the model each time an officer asks the AI to draft or suggest, so one question takes this many at most.
// The answer to an open question of the Sở (cho-dan) is taken past it: each such wait is started by an officer, so they stay few.
export const MAX_CITIZEN_MESSAGES = 30
const MIN_REASON = 10
const MAX_REASON = 500
const DEFAULT_CLOCK = { remindAfter: 'P2D', waitLimit: 'P7D' }
const UNIT_MS = { D: 86_400_000, H: 3_600_000, M: 60_000, S: 1000 }
const DURATION = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/

// Statuses in which the citizen may write; in cho-dan the message is the answer the department waits for.
const WRITABLE = ['moi', 'lam-ro', 'cho-dan', 'dang-soan']
const NO_MESSAGES = 'Câu hỏi này không còn nhận tin'
const ENOUGH_MESSAGES = `Câu hỏi đã nhận đủ ${MAX_CITIZEN_MESSAGES} tin của bạn, Sở sẽ đọc những tin bạn đã gửi`
const NOT_IN_STAGE = 'Câu hỏi chưa ở chặng Làm rõ'
const NOT_DRAFTING = 'Câu hỏi chưa ở bước soạn'
const CLOSE_ONLY_EXPIRED = 'Chỉ đóng được khi người dân đã hết hạn trả lời'
const BUSY = 'Câu hỏi đã được xử lý ở bước khác, hãy tải lại'
const NO_STEP = 'Quy trình của câu hỏi chưa ở bước này'
const BAD_CHOICE = 'Lựa chọn không hợp lệ, hãy tải lại trang'
const BAD_OPTIONS = `Cần từ 2 đến 4 lựa chọn, mỗi lựa chọn từ 1 đến ${MAX_LABEL} ký tự, không trùng nhau`
const ONE_OF = 'Hãy gõ câu trả lời hoặc bấm một lựa chọn, không gửi cả hai'
// Every column a transition reads or puts back: the rollback of moveAndComplete writes back what the row had.
const ROW_COLUMNS = 'id,code,status,context,due_at,process_instance_id,merged_into,waiting_since,wait_no,wait_expired,citizen_wrote_at'

/** Milliseconds of an ISO 8601 duration made of days, hours, minutes and seconds (P2D, PT5M, P1DT2H); null for any other form. */
export function durationMs(iso) {
  const m = typeof iso === 'string' ? DURATION.exec(iso) : null
  if (!m || iso === 'P' || iso.endsWith('T')) return null
  const [, d, h, min, s] = m
  return (Number(d ?? 0) * UNIT_MS.D) + (Number(h ?? 0) * UNIT_MS.H) + (Number(min ?? 0) * UNIT_MS.M) + (Number(s ?? 0) * UNIT_MS.S)
}

// Flowable reads these durations for its two timers; a value it could not read would leave a wait with no end, so it is replaced.
export function clarifyClock(env = process.env) {
  const valid = (v) => durationMs(v) > 0
  return {
    remindAfter: valid(env.CLARIFY_REMIND_AFTER) ? env.CLARIFY_REMIND_AFTER : DEFAULT_CLOCK.remindAfter,
    waitLimit: valid(env.CLARIFY_WAIT_LIMIT) ? env.CLARIFY_WAIT_LIMIT : DEFAULT_CLOCK.waitLimit,
  }
}

// The department's clock stops while it waits, so leaving the wait moves the due time by the whole wait. A row with no start of
// the wait (asked before this stage existed) moves by nothing.
const shiftedDue = (row, at) => {
  const waited = row.waiting_since ? Math.max(0, at.getTime() - new Date(row.waiting_since).getTime()) : 0
  return new Date(new Date(row.due_at).getTime() + waited).toISOString()
}

const putBack = (gw, token, row, before, log) => gw(token, `/data/questions?id=eq.${enc(row.id)}`, { method: 'PATCH', body: before })
  .catch((e) => log?.error({ err: withoutBody(e), detail: e.detail }, 'could not put the question back'))

/**
 * Completes the cho-nguoi-dan step. Its interrupting timer may already have ended the wait in Flowable before the sweep saw it:
 * the process then waits at lam-ro, which is where the completion would have taken it, so that counts as done.
 */
async function finishWaitStep({ gw, token, row }) {
  const pid = row.process_instance_id
  const find = () => (pid ? findTask({ gw, token, processInstanceId: pid, taskKey: 'cho-nguoi-dan' }) : null)
  const task = await find()
  if (!task) {
    if (pid && await activeTaskKey({ gw, token, processInstanceId: pid }) === 'lam-ro') return
    throw new HttpError(409, NO_STEP)
  }
  try {
    await completeTask({ gw, token, id: task.id, variables: {} })
  } catch (err) {
    // A completion that went through but whose answer was lost leaves no task behind.
    if (await find().then((t) => !t, () => false)) return
    throw err
  }
}

/**
 * Moves a waiting question back to lam-ro and its process with it. The filter on wait_no makes a request that read an earlier wait
 * change nothing (false). If the Flowable step fails the row gets its wait back and the error is thrown.
 */
async function leaveWait({ gw, token, row, at, patch = {}, log }) {
  const body = { status: 'lam-ro', due_at: shiftedDue(row, at), waiting_since: null, ...patch }
  const before = { ...Object.fromEntries(Object.keys(body).map((k) => [k, row[k] ?? null])), status: 'cho-dan' }
  const changed = await gw(token, `/data/questions?id=eq.${enc(row.id)}&status=eq.cho-dan&wait_no=eq.${row.wait_no ?? 0}`, { method: 'PATCH', prefer: 'return=representation', body })
  if (!changed.length) return false
  try {
    await finishWaitStep({ gw, token, row })
  } catch (err) {
    await putBack(gw, token, row, before, log)
    throw err
  }
  return true
}

/** Takes the question into the Làm rõ stage from the classify step ('moi') or from drafting ('dang-soan'). */
export async function enterClarify({ gw, token, row, username, from, log }) {
  if (from === 'moi') {
    if (row.status !== 'moi') throw new HttpError(409, 'Câu hỏi đã được phân loại')
    // Whoever chose to clarify holds the question, as choosing to draft does.
    await moveAndComplete({ gw, token, row, from, patch: { status: 'lam-ro', drafted_by: username }, taskKey: 'phan-loai', variables: { action: 'clarify' }, log })
  } else if (from === 'dang-soan') {
    if (row.status !== 'dang-soan') throw new HttpError(409, NOT_DRAFTING)
    await moveAndComplete({ gw, token, row, from, patch: { status: 'lam-ro' }, taskKey: 'soan', variables: { next: 'clarify' }, log })
  } else {
    throw new Error(`cannot clarify from ${from}`)
  }
  return { status: 'lam-ro' }
}

// Options of a rule question come from its fact, so the value the citizen picks is one the rule set knows. Other options get
// values made here: the page only names them.
function optionsFor({ options, factId, ruleSet }) {
  if (factId !== undefined && factId !== null) {
    const fact = typeof factId === 'string' ? (ruleSet?.facts ?? []).find((f) => f.id === factId) : null
    if (!fact) throw new HttpError(400, 'Thủ tục không có dữ kiện này')
    return { options: (fact.options ?? []).map((o) => ({ value: o.value, label: o.label })), factId: fact.id }
  }
  if (options === undefined || options === null) return { options: [], factId: null }
  if (!Array.isArray(options)) throw new HttpError(400, BAD_OPTIONS)
  const labels = options.map((o) => (typeof o === 'string' ? o.trim() : ''))
  const valid = labels.length === 0 || (labels.length >= 2 && labels.length <= 4 && labels.every((l) => l && l.length <= MAX_LABEL) && new Set(labels).size === labels.length)
  if (!valid) throw new HttpError(400, BAD_OPTIONS)
  return { options: labels.map((label, i) => ({ value: String(i + 1), label })), factId: null }
}

/**
 * Sends a message from the department. From lam-ro it starts a wait: the lam-ro step is completed with the two clock durations
 * and fresh marks, as Flowable keeps the variables of the previous wait. During a wait it only adds the message, so the
 * citizen's clock does not start again. The first message of a wait is mailed to the citizen; later ones in the same wait are not.
 */
export async function askCitizen({ gw, token, row, text, options, factId, ruleSet, env = process.env, now = () => new Date(), log, mailer, budget }) {
  const body = typeof text === 'string' ? text.trim() : ''
  if (!body || body.length > MAX_MESSAGE) throw new HttpError(400, `Câu hỏi thêm cần từ 1 đến ${MAX_MESSAGE} ký tự`)
  if (row.status !== 'lam-ro' && row.status !== 'cho-dan') throw new HttpError(409, NOT_IN_STAGE)
  const chosen = optionsFor({ options, factId, ruleSet })
  const at = now()
  // The message goes in first, so the status never moves without it; if the status cannot move, the message is taken back.
  const [saved] = await gw(token, '/data/question_messages', { method: 'POST', body: {
    question_id: row.id, sender: 'so', body, at: at.toISOString(), options: chosen.options.length ? chosen.options : null, fact_id: chosen.factId,
  } })
  const undo = () => gw(token, `/data/question_messages?id=eq.${enc(saved.id)}`, { method: 'DELETE' })
    .catch((e) => log?.error({ err: withoutBody(e), detail: e.detail }, 'could not take back the message'))
  const waitNo = row.wait_no ?? 0
  const startsWait = row.status === 'lam-ro'
  try {
    if (startsWait) {
      await moveAndComplete({
        gw, token, row, from: 'lam-ro', log, extra: `&wait_no=eq.${waitNo}`,
        patch: { status: 'cho-dan', waiting_since: at.toISOString(), wait_no: waitNo + 1, wait_expired: false },
        taskKey: 'lam-ro', variables: { outcome: 'ask', ...clarifyClock(env), remindDue: false, waitExpired: false },
      })
    } else {
      // The wait may have ended between the read and now; then this message would sit in lam-ro as if the citizen had been asked.
      await claim(gw, token, row, 'cho-dan', { status: 'cho-dan' }, `&wait_no=eq.${row.wait_no ?? 0}`)
    }
  } catch (err) {
    await undo()
    throw err
  }
  if (startsWait) {
    const ask = { text: body, options: chosen.options.map((o) => o.label) }
    // Not awaited, as on submit: the officer's request does not wait on the mail server. sendOnce never rejects.
    void sendOnce({ gw, token, row: { ...row, wait_no: waitNo + 1 }, kind: 'hoi-them', wait: waitNo + 1, mailer, budget, publicUrl: publicUrlOf(env), extra: { ask }, env, log })
  }
  return { status: 'cho-dan' }
}

const readRow = async (gw, token, code) => (await gw(token, `/data/questions?code=eq.${enc(code)}&select=${ROW_COLUMNS}`))[0]

// The value of a chosen option becomes a fact only when the department's message was a rule question; it replaces what the
// citizen said before for that fact.
async function contextWithFact({ gw, token, row, factId, value, log }) {
  if (!factId) return null
  const ruleSet = await ruleSetFor(gw, token, row.context?.serviceCode, log)
  const kept = cleanFacts({ [factId]: value }, ruleSet)
  if (!Object.keys(kept).length) return null
  const context = row.context ?? {}
  return { ...context, facts: { ...(context.facts ?? {}), ...kept } }
}

/**
 * A message from the citizen. In cho-dan it is the answer: the wait ends and the officer reads it in lam-ro. In moi, lam-ro and
 * dang-soan it is kept and the queue marks it; any message removes the expired mark. A choice must be an option of the
 * department's latest message, whose label becomes the message.
 */
export async function citizenMessage({ gw, token, code, text, choice, now = () => new Date(), log }) {
  const typed = text !== undefined && text !== null
  const picked = choice !== undefined && choice !== null
  if (typed === picked) throw new HttpError(400, ONE_OF)
  const typedBody = typed && typeof text === 'string' ? text.trim() : ''
  if (typed && (!typedBody || typedBody.length > MAX_MESSAGE)) throw new HttpError(400, `Câu trả lời cần từ 1 đến ${MAX_MESSAGE} ký tự`)
  let row = await readRow(gw, token, code)
  if (!row) throw new HttpError(404, 'Không tìm thấy câu hỏi với mã này')
  if (!WRITABLE.includes(row.status)) throw new HttpError(409, NO_MESSAGES)
  if (row.status !== 'cho-dan') {
    const said = await gw(token, `/data/question_messages?question_id=eq.${enc(row.id)}&sender=eq.dan&select=id&limit=${MAX_CITIZEN_MESSAGES}`)
    if (said.length >= MAX_CITIZEN_MESSAGES) throw new HttpError(409, ENOUGH_MESSAGES)
  }
  let body = typedBody
  let fact = null
  if (picked) {
    const [latest] = await gw(token, `/data/question_messages?question_id=eq.${enc(row.id)}&sender=eq.so&select=id,options,fact_id&order=at.desc,id.desc&limit=1`)
    const option = typeof choice === 'string' ? (latest?.options ?? []).find((o) => o.value === choice) : null
    if (!option) throw new HttpError(400, BAD_CHOICE)
    body = option.label
    fact = { factId: latest.fact_id, value: option.value }
  }
  const at = now()
  const [saved] = await gw(token, '/data/question_messages', { method: 'POST', body: { question_id: row.id, sender: 'dan', body, at: at.toISOString(), ...(fact ? { choice: fact.value } : {}) } })
  const undo = () => gw(token, `/data/question_messages?id=eq.${enc(saved.id)}`, { method: 'DELETE' })
    .catch((e) => log?.error({ err: withoutBody(e), detail: e.detail }, 'could not take back the reply'))
  try {
    // A wait that ended between the read and the write (the citizen's other tab, the sweep, the officer) is read once more:
    // the message then lands in the status the question has now.
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) row = await readRow(gw, token, code)
      if (!row || !WRITABLE.includes(row.status)) break
      const context = fact ? await contextWithFact({ gw, token, row, ...fact, log }) : null
      const withFact = context ? { context } : {}
      if (row.status === 'cho-dan') {
        if (await leaveWait({ gw, token, row, at, patch: { wait_expired: false, citizen_wrote_at: at.toISOString(), ...withFact }, log })) return
        continue
      }
      const changed = await gw(token, `/data/questions?id=eq.${enc(row.id)}&status=eq.${enc(row.status)}`, {
        method: 'PATCH', prefer: 'return=representation', body: { citizen_wrote_at: at.toISOString(), wait_expired: false, ...withFact },
      })
      if (changed.length) return
    }
  } catch (err) {
    await undo()
    throw err
  }
  await undo()
  throw new HttpError(409, row && WRITABLE.includes(row.status) ? BUSY : NO_MESSAGES)
}

/**
 * "Đã rõ, soạn trả lời": the officer stops clarifying and drafts with what is known, also in the middle of a wait. Whoever
 * presses it takes a question with no saved draft, as choosing to draft does, so the AI draft is theirs. A saved draft keeps
 * its drafter until someone saves again: taking it over would let the one who wrote the text approve it.
 */
export async function markClear({ gw, token, row, username, now = () => new Date(), log }) {
  if (row.status !== 'lam-ro' && row.status !== 'cho-dan') throw new HttpError(409, NOT_IN_STAGE)
  let current = row
  if (row.status === 'cho-dan') {
    const at = now()
    if (!await leaveWait({ gw, token, row, at, log })) throw new HttpError(409, BUSY)
    // Row and process now agree on lam-ro; if the next move fails the question stays there, consistent, for the officer to retry.
    current = { ...row, status: 'lam-ro', due_at: shiftedDue(row, at), waiting_since: null }
  }
  const patch = { status: 'dang-soan', wait_expired: false, ...(row.draft ? {} : { drafted_by: username }) }
  await moveAndComplete({ gw, token, row: current, from: 'lam-ro', patch, taskKey: 'lam-ro', variables: { outcome: 'clear' }, log })
  return { status: 'dang-soan' }
}

/** Closes a question whose citizen did not answer in time. The filter on wait_expired lets a late reply, which removes the mark, win. */
export async function closeQuestion({ gw, token, row, reason, now = () => new Date(), log }) {
  const text = typeof reason === 'string' ? reason.trim() : ''
  if (text.length < MIN_REASON || text.length > MAX_REASON) throw new HttpError(400, `Lý do đóng cần từ ${MIN_REASON} đến ${MAX_REASON} ký tự`)
  if (row.status !== 'lam-ro' || !row.wait_expired) throw new HttpError(409, CLOSE_ONLY_EXPIRED)
  await moveAndComplete({
    gw, token, row, from: 'lam-ro', extra: '&wait_expired=is.true', busy: CLOSE_ONLY_EXPIRED, log,
    patch: { status: 'da-dong', closed_reason: text, closed_at: now().toISOString() }, taskKey: 'lam-ro', variables: { outcome: 'close' },
  })
  return { status: 'da-dong' }
}

/**
 * The sweep found the wait ended by its timer: Flowable is already at lam-ro, so only the row moves. A reply that got there first
 * leaves nothing to do (false).
 */
export async function expireWait({ gw, token, row, now = () => new Date() }) {
  const changed = await gw(token, `/data/questions?id=eq.${enc(row.id)}&status=eq.cho-dan&wait_no=eq.${row.wait_no ?? 0}`, {
    method: 'PATCH', prefer: 'return=representation', body: { status: 'lam-ro', wait_expired: true, due_at: shiftedDue(row, now()), waiting_since: null },
  })
  return changed.length > 0
}
