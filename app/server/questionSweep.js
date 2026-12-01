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
import { activeTaskKey, readVariables } from './workflow.js'
import { clarifyClock, durationMs, expireWait } from './clarify.js'
import { mainQuestion } from './questions.js'
import { publicUrlOf, sendOnce } from './questionMail.js'

const enc = encodeURIComponent
const inList = (ids) => enc(`(${ids.join(',')})`)
const DAY = 86_400_000
// The last mail is tried again for this long after the question closed; then the address goes, sent or not.
const LAST_MAIL_TRIES_MS = DAY
const CHUNK = 100
// Each select holds what its callee reads: expireWait needs due_at, waiting_since and wait_no, sendOnce needs code, notify_email,
// mails and wait_no. The address is read only to be passed to sendOnce, never returned or logged.
const WAIT_COLUMNS = 'id,code,status,due_at,waiting_since,wait_no,process_instance_id,notify_email,mails'
const LAST_MAIL_COLUMNS = 'id,code,status,merged_into,answered_at,closed_at,closed_reason,wait_no,notify_email,mails'

const positive = (value, fallback) => {
  const n = Number(value)
  return value !== '' && Number.isFinite(n) && n > 0 ? n : fallback
}
export const sweepSeconds = (env = process.env) => positive(env.QUESTION_SWEEP_SECONDS, 60)
export const messagesTtlDays = (env = process.env) => positive(env.QUESTION_MESSAGES_TTL_DAYS, 30)

const chunks = (list) => Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) => list.slice(i * CHUNK, (i + 1) * CHUNK))
// Not the error itself: a platform error may quote the row it refused, address included.
const failure = (err) => ({ errName: err?.name, status: err?.status })
const durationOr = (value, fallback) => (durationMs(value) > 0 ? value : fallback)

/** Runs `run` for one tick at a time: a tick that comes while the last one still runs is skipped. Errors are logged, never thrown. */
export function oneAtATime(run, log) {
  let running = false
  return async () => {
    if (running) return
    running = true
    try {
      await run()
    } catch (err) {
      log?.error(failure(err), 'question sweep failed')
    } finally {
      running = false
    }
  }
}

async function variablesOf({ gw, token, row, log }) {
  try {
    return await readVariables({ gw, token, processInstanceId: row.process_instance_id })
  } catch (err) {
    if (err.status !== 404) throw err
    log?.warn({ code: row.code }, 'the process of a waiting question has ended')
    return null
  }
}

/**
 * What the clocks of ADR 0033 say for one waiting question. Both actions also check the start of the wait: the row moves to cho-dan
 * before the lam-ro step completes, so for a moment Flowable is still at lam-ro with the marks of the wait before, and a timer of
 * this wait cannot have fired before its own duration has passed. A wait from before the start was kept has no such moment (the
 * start is written with the status), so it can expire; it gets no reminder, which would have no end date to give.
 */
async function checkWait({ gw, token, row, mailer, budget, env, publicUrl, now, log }) {
  if (!row.process_instance_id) return null
  const key = await activeTaskKey({ gw, token, processInstanceId: row.process_instance_id })
  if (key !== 'cho-nguoi-dan' && key !== 'lam-ro') {
    log?.warn({ code: row.code, step: key }, 'a waiting question is not waiting in its process')
    return null
  }
  const vars = await variablesOf({ gw, token, row, log })
  if (!vars) return null
  const clock = clarifyClock(env)
  const started = row.waiting_since ? Date.parse(row.waiting_since) : null
  const waited = started === null ? Infinity : now().getTime() - started
  const waitLimit = durationOr(vars.waitLimit, clock.waitLimit)
  if (key === 'lam-ro') {
    if (vars.waitExpired !== true || waited < durationMs(waitLimit)) return null
    return (await expireWait({ gw, token, row, now })) ? 'expired' : null
  }
  if (started === null || vars.remindDue !== true || waited < durationMs(durationOr(vars.remindAfter, clock.remindAfter))) return null
  const expiresAt = new Date(started + durationMs(waitLimit)).toISOString()
  const sent = await sendOnce({ gw, token, row, kind: 'nhac', wait: row.wait_no ?? 0, mailer, budget, publicUrl, extra: { expiresAt }, env, log })
  return sent ? 'reminded' : null
}

/**
 * The last mail a question owes its citizen and when the question closed, or null while it is open. A merged question follows its
 * main question: its own row says da-tra-loi once approve_answer answered both, and stays da-gop when the main one was closed.
 */
async function lastMailOf(gw, token, row) {
  if (row.status === 'da-dong') return { kind: 'dong', at: row.closed_at, reason: row.closed_reason }
  const main = row.merged_into && (row.status === 'da-gop' || !row.answered_at) ? await mainQuestion(gw, token, row) : row
  if (row.status === 'da-tra-loi' || main.status === 'da-tra-loi') return { kind: 'tra-loi', at: row.answered_at ?? main.answered_at }
  if (main.status === 'da-dong') return { kind: 'dong', at: main.closed_at, reason: main.closed_reason }
  return null
}

async function lastMail({ gw, token, row, mailer, budget, env, publicUrl, now, log }) {
  const last = await lastMailOf(gw, token, row)
  if (!last) return false
  const extra = last.kind === 'dong' ? { reason: last.reason } : {}
  const sent = await sendOnce({ gw, token, row, kind: last.kind, wait: 0, mailer, budget, publicUrl, extra, env, log })
  // A mark without a send is one whose address delete failed after the mail went: sendOnce takes the mark of a failed last mail back.
  const done = sent || (row.mails ?? []).some((m) => m?.kind === last.kind && m?.wait === 0)
  const tooLate = !last.at || now().getTime() - Date.parse(last.at) >= LAST_MAIL_TRIES_MS
  if (done || tooLate) await gw(token, `/data/questions?id=eq.${enc(row.id)}`, { method: 'PATCH', body: { notify_email: null } })
  return sent
}

/**
 * The questions closed before `cutoff`. A merged question that stays da-gop closed when its main question did; only the question it
 * was merged into is read, as the merge moves the questions merged into a merged one.
 */
async function closedBefore(gw, token, cutoff) {
  const [closed, answered, merged] = await Promise.all([
    gw(token, `/data/questions?status=eq.da-dong&closed_at=lt.${enc(cutoff)}&select=id`),
    gw(token, `/data/questions?status=eq.da-tra-loi&answered_at=lt.${enc(cutoff)}&select=id`),
    gw(token, '/data/questions?status=eq.da-gop&merged_into=not.is.null&select=id,merged_into'),
  ])
  const ended = new Set()
  for (const ids of chunks([...new Set(merged.map((r) => r.merged_into))])) {
    const mains = await gw(token, `/data/questions?id=in.${inList(ids)}&select=id,status,answered_at,closed_at`)
    for (const m of mains) {
      const at = m.status === 'da-dong' ? m.closed_at : m.status === 'da-tra-loi' ? m.answered_at : null
      if (at && Date.parse(at) < Date.parse(cutoff)) ended.add(m.id)
    }
  }
  return [...closed, ...answered, ...merged.filter((r) => ended.has(r.merged_into))].map((r) => r.id)
}

/**
 * Deletes the messages of the questions closed more than QUESTION_MESSAGES_TTL_DAYS ago; the questions, their answers and the
 * knowledge items stay. Runs from the hourly purge (spec 6.7), not from the sweep. Returns how many messages went.
 */
export async function purgeQuestionMessages({ gw, token, env = process.env, now = () => new Date() }) {
  const cutoff = new Date(now().getTime() - messagesTtlDays(env) * DAY).toISOString()
  let purged = 0
  for (const ids of chunks(await closedBefore(gw, token, cutoff))) {
    const gone = await gw(token, `/data/question_messages?question_id=in.${inList(ids)}&select=id`, { method: 'DELETE', prefer: 'return=representation' })
    purged += Array.isArray(gone) ? gone.length : 0
  }
  return purged
}

/**
 * The periodic sweep of the questions: reminders and expired waits from the clocks in Flowable, and the last mail of closed
 * questions. One question that fails is logged with its code and does not stop the others.
 */
export async function sweepQuestions({ gw, token, mailer, budget, env = process.env, publicUrl = publicUrlOf(env), now = () => new Date(), log }) {
  const result = { reminded: 0, expired: 0, finalMails: 0 }
  const each = async (rows, work) => {
    for (const row of rows) {
      try {
        await work(row)
      } catch (err) {
        log?.error({ code: row.code, ...failure(err) }, 'question sweep failed for a question')
      }
    }
  }
  const step = async (name, work) => {
    try {
      await work()
    } catch (err) {
      log?.error({ step: name, ...failure(err) }, 'question sweep step failed')
    }
  }
  const deps = { gw, token, mailer, budget, env, publicUrl, now, log }
  await step('waits', async () => {
    const rows = await gw(token, `/data/questions?status=eq.cho-dan&select=${WAIT_COLUMNS}`)
    await each(rows, async (row) => {
      const done = await checkWait({ ...deps, row })
      if (done) result[done] += 1
    })
  })
  await step('last-mail', async () => {
    const rows = await gw(token, `/data/questions?status=in.${inList(['da-tra-loi', 'da-dong', 'da-gop'])}&notify_email=not.is.null&select=${LAST_MAIL_COLUMNS}`)
    await each(rows, async (row) => {
      if (await lastMail({ ...deps, row })) result.finalMails += 1
    })
  })
  return result
}
