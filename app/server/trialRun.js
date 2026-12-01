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
import { randomUUID } from 'node:crypto'
import { HttpError, isRecord } from './forms.js'
import { contentHash } from './knowledge.js'
import { structureErrors } from './luong.js'
import { safeIds } from './drafts.js'
import { redact } from './redact.js'
import { toBpmn, taskKey, stepOf, BRANCH_VAR } from './toBpmn.js'
import { runAiStep, samplePapers, TRIAL_SAMPLES } from './trialJobs.js'
import { deployDefinition, startProcess, activeTaskKey, findTask, completeTask, deleteProcess } from './workflow.js'

const enc = encodeURIComponent
export const TRIAL_MAX_AGE_MINUTES = Math.max(1, Number(process.env.TRIAL_MAX_AGE_MINUTES) || 120)
const MAX_FILES = 5
// Long enough for two OCR pages and a local model reply; a job past it frees the model queue and logs ok:false.
export const TRIAL_JOB_MS = 5 * 60_000
const WORK_DAY_HOURS = 8
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const HASH = /^[0-9a-f]{64}$/
const RUN_COLUMNS = 'id,ref,luong_hash,run_by,process_instance_id,sample,own_files,status,state,result,started_at,finished_at'

const NOT_FOUND = 'Không tìm thấy lượt chạy thử'
const NOT_YOURS = 'Lượt chạy thử này của người khác'
const BUSY = 'Lượt chạy đang bận'
const ENDED = 'Lượt chạy thử đã kết thúc'
const NO_BRANCH = 'Nhánh không có ở bước này'
const FILES_GONE = 'Tệp không còn, thả lại'
const CHANGED = 'Quy trình đã đổi trong lúc chạy thử, hãy chạy lại'
const LOG = {
  start: 'Tiếp nhận hồ sơ thử',
  cancelled: 'Đã bỏ lượt chạy thử',
  failed: 'Lượt chạy dừng vì lỗi hệ thống',
  swept: 'Lượt chạy quá lâu nên đã được dọn',
  filesLost: 'Tệp đã thả không còn trên máy chủ, hãy chạy lại',
}

export const processKey = (code) => `thu-${code}`

/**
 * Files an officer dropped for a trial run, held only in this process's memory: never in the file store, the database or a log.
 * A file waits under its owner until a run takes it, then under the run until the run ends; both expire after the max age.
 */
export function trialFiles({ maxAgeMinutes = TRIAL_MAX_AGE_MINUTES, now = Date.now } = {}) {
  const pending = new Map()
  const held = new Map()
  const prune = () => {
    const oldest = Number(now()) - maxAgeMinutes * 60_000
    for (const map of [pending, held]) for (const [id, entry] of map) if (entry.at < oldest) map.delete(id)
  }
  return {
    put(user, file) {
      prune()
      if ([...pending.values()].filter((p) => p.user === user).length >= MAX_FILES) throw new HttpError(409, `Tối đa ${MAX_FILES} tệp cho một lượt`)
      const id = randomUUID()
      pending.set(id, { user, file, at: Number(now()) })
      return id
    },
    take(user, ids) {
      prune()
      const unique = [...new Set(ids)]
      const mine = unique.filter((id) => pending.get(id)?.user === user)
      const files = mine.map((id) => pending.get(id).file)
      // A refused take still frees the files it found: the page forgets every id after a start attempt.
      for (const id of mine) pending.delete(id)
      if (!unique.length || mine.length < unique.length) throw new HttpError(400, FILES_GONE)
      return files
    },
    hold(runId, files) { held.set(runId, { files, at: Number(now()) }) },
    get(runId) { prune(); return held.get(runId)?.files },
    has(runId) { prune(); return held.has(runId) },
    drop(runId) { held.delete(runId) },
  }
}

/**
 * What a trial runs on: the draft procedure, rule set and workflow when open (nhap, tra-ve), else the one waiting for
 * approval (cho-duyet), else the ones in force.
 */
export async function trialSources({ gw, token, code }) {
  const [[service], [rules], [workflow], open] = await Promise.all([
    gw(token, `/data/services?code=eq.${enc(code)}&select=jsonld,draft`),
    gw(token, `/data/service_rules?service_code=eq.${enc(code)}&select=body`),
    gw(token, `/data/service_workflows?service_code=eq.${enc(code)}&select=body`),
    gw(token, `/data/drafts?ref=eq.${enc(code)}&kind=in.(quy-tac,quy-trinh)&status=in.(nhap,tra-ve,cho-duyet)&select=kind,status,body`),
  ])
  if (!service) throw new HttpError(404, 'Không tìm thấy thủ tục')
  const draftOf = (kind) => (open.find((r) => r.kind === kind && r.status !== 'cho-duyet') ?? open.find((r) => r.kind === kind))?.body
  const procedure = service.draft ?? service.jsonld
  const ruleSet = draftOf('quy-tac') ?? rules?.body ?? null
  const luong = draftOf('quy-trinh') ?? workflow?.body ?? null
  const listed = (v) => (Array.isArray(v) ? v : [])
  const ids = safeIds([...listed(procedure?.legislation), ...listed(ruleSet?.rules).map((r) => r?.basis?.article)])
  const articles = ids.length ? await gw(token, `/data/law_articles?id=in.${enc(`(${ids.join(',')})`)}&select=id,text`) : []
  return { service: procedure, ruleSet, luong, articles }
}

function compile(code, luong) {
  const refuse = (why) => new HttpError(409, `Quy trình chưa chạy được: ${why}`)
  if (!luong) throw new HttpError(409, 'Chưa có quy trình để chạy thử')
  const errors = structureErrors(luong)
  if (errors.length) throw refuse(errors[0])
  try {
    return toBpmn(luong, { key: processKey(code) })
  } catch (err) {
    throw refuse(err.message)
  }
}

const hoursOf = (step) => {
  const h = step?.time?.hours ?? (step?.time?.days != null ? step.time.days * WORK_DAY_HOURS : 0)
  return Number.isFinite(h) ? h : 0
}
// A plain task with several edges routes on the branch variable too, so a person has to pick like at a decision.
const needsChoice = (step) => step.kind === 'gate' || step.kind === 'decision' || (step.kind === 'task' && step.next.length > 1)
const publicState = ({ busy, at, waiting, hours, log }) => ({ busy: busy === true, at: at ?? null, waiting: waiting ?? null, hours: hours ?? 0, log: log ?? [] })
const publicRun = (run) => ({ id: run.id, ref: run.ref, status: run.status, state: publicState(run.state), result: run.result ?? null, luongHash: run.luong_hash, runBy: run.run_by })
const errorOf = (err) => ({ errName: err?.name, status: err?.status })

async function loadRun(gw, token, id) {
  const [run] = UUID.test(String(id)) ? await gw(token, `/data/trial_runs?id=eq.${enc(id)}&select=${RUN_COLUMNS}`) : []
  if (!run) throw new HttpError(404, NOT_FOUND)
  return run
}

async function ownRun(gw, token, id, user) {
  const run = await loadRun(gw, token, id)
  if (run.run_by !== user?.username) throw new HttpError(403, NOT_YOURS)
  return run
}

// Only a run still going is written: a cancel or a sweep that landed meanwhile wins over the BFF still working on it.
async function writeRun(gw, token, id, patch) {
  const changed = await gw(token, `/data/trial_runs?id=eq.${enc(id)}&status=eq.dang-chay`, { method: 'PATCH', prefer: 'return=representation', body: patch })
  return changed.length > 0
}

async function removeInstance(gw, token, id) {
  if (!id) return
  try {
    await deleteProcess({ gw, token, id })
  } catch (err) {
    // An instance that reached its end event is gone from the runtime already.
    if (err.status !== 404) throw err
  }
}

/** Ends a run as bo: the instance first, so a Flowable that is down leaves the run for the next sweep rather than an orphan instance. */
async function stopRun({ gw, token, run, files, now, text, ok = false }) {
  await removeInstance(gw, token, run.process_instance_id)
  const s = run.state ?? {}
  const state = { ...s, busy: false, waiting: null, log: [...(s.log ?? []), { stepId: s.at ?? null, kind: 'stop', hours: s.hours ?? 0, text, ok }] }
  const changed = await writeRun(gw, token, run.id, { status: 'bo', state, finished_at: now().toISOString() })
  files.drop(run.id)
  return changed
}

function summary(log, service) {
  const own = log.map((e, i) => ({ ...e, own: e.hours - (i ? log[i - 1].hours : 0) }))
  const perStep = new Map()
  for (const e of own) if (e.own > 0) perStep.set(e.stepId, (perStep.get(e.stepId) ?? 0) + e.own)
  let slowest = null
  for (const [stepId, hours] of perStep) if (!slowest || hours > slowest.hours) slowest = { stepId, hours }
  const days = /^P(\d+)D$/.exec(service?.processingTime ?? '')
  const deadlineHours = days ? Number(days[1]) * WORK_DAY_HOURS : null
  const ai = log.filter((e) => e.kind === 'ai')
  return {
    hours: log.at(-1)?.hours ?? 0,
    aiSteps: ai.length,
    aiMinutes: Math.round(ai.reduce((sum, e) => sum + (e.minutes ?? 0), 0) * 10) / 10,
    slowest,
    overdueFrom: deadlineHours === null ? null : (own.find((e) => e.own > 0 && e.hours > deadlineHours)?.stepId ?? null),
    deadlineHours,
    gates: log.filter((e) => e.kind === 'gate' || e.kind === 'decision').length,
  }
}

// The end step the instance reached: the branch the last choice took, else the end the last step leads to.
function endReached(log, byId) {
  const last = log.at(-1)
  const to = last?.to ?? byId.get(last?.stepId)?.next.find((e) => byId.get(e.to)?.kind === 'end')?.to
  return byId.get(to)?.kind === 'end' ? byId.get(to) : null
}

function papersOf(run, files, jobs) {
  // Dropped papers are known in the run only by their place, never by their name.
  if (run.own_files) return (files.get(run.id) ?? []).map((f, i) => ({ ...f, name: `Tệp ${i + 1}` }))
  return jobs.samplePapers(run.sample)
}

/**
 * Moves a run on from where Flowable is: plain human steps pass at once, an AI step runs its job, and the run stops at the
 * first gate or decision, or ends. A changed workflow or lost dropped files end the run as bo.
 */
export async function advance({ gw, token, id, files, jobs = {}, now = () => new Date() }) {
  const run = await loadRun(gw, token, id)
  if (run.status !== 'dang-chay') return publicState(run.state)
  const stop = async (text) => { await stopRun({ gw, token, run, files, now, text }); return publicState((await loadRun(gw, token, id)).state) }
  if (run.own_files && !files.has(id)) return stop(LOG.filesLost)
  const { luong, service, ruleSet, articles } = await trialSources({ gw, token, code: run.ref })
  if (!luong || contentHash(luong) !== run.luong_hash) return stop(CHANGED)

  const j = { runAiStep, samplePapers, ...jobs }
  const byId = new Map(luong.steps.map((s) => [s.id, { ...s, next: s.next ?? [] }]))
  const state = { ...run.state, busy: true, log: [...(run.state.log ?? [])] }
  const pi = run.process_instance_id
  const save = (patch = {}) => writeRun(gw, token, id, { state, ...patch })

  // Without a choice no step comes twice (a cycle with no branch never reaches an end), so the walk is bounded.
  for (let i = 0; i <= byId.size; i++) {
    const key = await activeTaskKey({ gw, token, processInstanceId: pi })
    if (key === null) {
      const end = endReached(state.log, byId)
      // No end step reached: the instance was removed under the run (a cancel or a sweep writing bo next), never a finish.
      if (!end) return stop(LOG.failed)
      state.at = end.id
      state.log.push({ stepId: end.id, kind: 'end', hours: state.hours, text: end.title, ok: true })
      Object.assign(state, { busy: false, waiting: null })
      if (await save({ status: 'xong', result: summary(state.log, service), finished_at: now().toISOString() })) {
        await removeInstance(gw, token, pi)
        files.drop(id)
      }
      return publicState(state)
    }
    const step = byId.get(stepOf(key))
    if (!step) throw new Error('open task has no step in the workflow')
    state.at = step.id

    if (needsChoice(step)) {
      const role = luong.lanes?.find((l) => l.id === step.lane)?.name ?? null
      const branches = step.next.map((e) => ({ to: e.to, label: e.label ?? byId.get(e.to)?.title ?? e.to }))
      Object.assign(state, { busy: false, waiting: { stepId: step.id, kind: step.kind === 'gate' ? 'gate' : 'decision', role, branches } })
      await save()
      return publicState(state)
    }
    if (step.kind === 'ai') {
      if (!(await save())) return publicState(state)
      const began = Number(now())
      const out = await j.runAiStep(step.does, {
        papers: papersOf(run, files, j), service, ruleSet, facts: state.facts ?? {}, prior: state.prior ?? {}, articles,
        own: run.own_files === true, chat: j.chat, localChat: j.localChat, visionChat: j.visionChat,
        signal: AbortSignal.timeout(j.timeoutMs ?? TRIAL_JOB_MS),
      })
      state.prior = { ...state.prior, ...out.data }
      const minutes = Math.round((Number(now()) - began) / 6_000) / 10
      state.log.push({ stepId: step.id, kind: 'ai', hours: state.hours, text: redact(String(out.text ?? '')), ok: out.ok === true, minutes })
      if (!(await save())) return publicState(state)
    } else {
      state.hours += hoursOf(step)
      state.log.push({ stepId: step.id, kind: 'task', hours: state.hours, text: step.title, ok: true })
    }
    const task = await findTask({ gw, token, processInstanceId: pi, taskKey: key })
    if (!task) throw new Error('open task vanished')
    // Only the branch goes to Flowable: nothing read from a paper is ever a process variable.
    await completeTask({ gw, token, id: task.id, variables: step.next.length > 1 ? { [BRANCH_VAR]: step.next[0].to } : {} })
  }
  throw new Error('trial run did not stop at a gate')
}

// Runs advance in the background; a failure ends the run as bo, and the log gets the error's kind only, never its text.
function kick(args) {
  return advance(args).catch(async (err) => {
    args.log?.error(errorOf(err), 'trial run stopped')
    try {
      const run = await loadRun(args.gw, args.token, args.id)
      if (run.status === 'dang-chay') await stopRun({ ...args, run, now: args.now ?? (() => new Date()), text: LOG.failed })
    } catch (e) {
      args.log?.error(errorOf(e), 'trial run not stopped')
    }
  })
}

/**
 * Deploys the workflow being drafted as `thu-<code>`, starts it and returns at once; `done` settles when the run first
 * stops (gate, end or failure) and never rejects. `fileIds` (dropped files) or `sample` (a sample set) give the papers.
 */
export async function startTrial({ gw, token, code, user, sample, fileIds, facts, files, jobs = {}, now = () => new Date(), log }) {
  const own = Array.isArray(fileIds) && fileIds.length > 0
  // Taken before any check, so every refused start frees the officer's files instead of holding them for the max age.
  const taken = own ? files.take(user.username, fileIds) : []
  if (facts !== undefined && !isRecord(facts)) throw new HttpError(400, 'Dữ kiện không hợp lệ')
  const set = own ? null : TRIAL_SAMPLES.find((s) => s.id === sample)
  if (!own && sample == null) throw new HttpError(400, 'Chọn bộ hồ sơ mẫu hoặc thả tệp để chạy thử')
  if (!own && !set) throw new HttpError(400, 'Không có bộ hồ sơ mẫu này')
  const { luong } = await trialSources({ gw, token, code })
  const xml = compile(code, luong)

  // By definition id, not key: the key's latest version may be the XML of another run, and the walk follows this luong.
  const definitionId = await deployDefinition({ gw, token, file: { name: `${processKey(code)}.bpmn20.xml`, xml } })
  const id = randomUUID()
  const pi = await startProcess({ gw, token, definitionId, businessKey: id, variables: {} })
  const start = luong.steps.find((s) => s.kind === 'start')
  const state = {
    busy: true, at: start.id, waiting: null, hours: 0,
    log: [{ stepId: start.id, kind: 'start', hours: 0, text: LOG.start, ok: true }],
    facts: { ...(set?.facts ?? {}), ...(facts ?? {}) }, prior: {},
  }
  try {
    await gw(token, '/data/trial_runs', {
      method: 'POST',
      body: { id, ref: code, luong_hash: contentHash(luong), run_by: user.username, process_instance_id: pi.id, sample: set?.id ?? null, own_files: own, status: 'dang-chay', state, started_at: now().toISOString() },
    })
  } catch (err) {
    await removeInstance(gw, token, pi.id).catch((e) => log?.error(errorOf(e), 'trial instance not removed'))
    throw err
  }
  if (own) files.hold(id, taken)
  return { id, done: kick({ gw, token, id, files, jobs, now, log }) }
}

/**
 * Takes the branch the starter picked at the gate the run waits on, then moves on in the background like startTrial.
 * The claim only matches a run that is idle at that same gate, so a second click or a second tab gets 409.
 */
export async function choose({ gw, token, id, user, branch, files, jobs = {}, now = () => new Date(), log }) {
  const run = await ownRun(gw, token, id, user)
  if (run.status !== 'dang-chay') throw new HttpError(409, ENDED)
  const { waiting } = run.state
  if (run.state.busy || !waiting) throw new HttpError(409, BUSY)
  const picked = waiting.branches.find((b) => b.to === branch)
  if (!picked) throw new HttpError(400, NO_BRANCH)
  const { luong } = await trialSources({ gw, token, code: run.ref })
  if (!luong || contentHash(luong) !== run.luong_hash) {
    await stopRun({ gw, token, run, files, now, text: CHANGED })
    throw new HttpError(409, CHANGED)
  }

  const hours = run.state.hours + hoursOf(luong.steps.find((s) => s.id === waiting.stepId))
  const entry = { stepId: waiting.stepId, kind: waiting.kind, hours, text: `Chọn nhánh «${picked.label}»`, ok: true, to: picked.to }
  const state = { ...run.state, busy: true, waiting: null, hours, log: [...run.state.log, entry] }
  const idle = `&state->>busy=eq.false&state->waiting->>stepId=eq.${enc(waiting.stepId)}`
  const claimed = await gw(token, `/data/trial_runs?id=eq.${enc(id)}&status=eq.dang-chay${idle}`, { method: 'PATCH', prefer: 'return=representation', body: { state } })
  if (!claimed.length) throw new HttpError(409, BUSY)
  try {
    const task = await findTask({ gw, token, processInstanceId: run.process_instance_id, taskKey: taskKey(waiting.stepId) })
    if (!task) throw new HttpError(409, BUSY)
    await completeTask({ gw, token, id: task.id, variables: { [BRANCH_VAR]: picked.to } })
  } catch (err) {
    // The run goes back to waiting at the gate, so the officer can pick again.
    await writeRun(gw, token, id, { state: run.state }).catch((e) => log?.error(errorOf(e), 'trial run not put back'))
    throw err
  }
  return { state: publicState(state), done: kick({ gw, token, id, files, jobs, now, log }) }
}

export async function cancel({ gw, token, id, user, files, now = () => new Date() }) {
  const run = await ownRun(gw, token, id, user)
  if (run.status === 'dang-chay') await stopRun({ gw, token, run, files, now, text: LOG.cancelled, ok: true })
}

/** A run as the page polls it. A run with dropped files that this process no longer holds (a restart) ends as bo here. */
export async function readTrial({ gw, token, id, files, now = () => new Date() }) {
  let run = await loadRun(gw, token, id)
  if (run.status === 'dang-chay' && run.own_files && !files.has(run.id)) {
    await stopRun({ gw, token, run, files, now, text: LOG.filesLost })
    run = await loadRun(gw, token, id)
  }
  return publicRun(run)
}

/** The newest finished run of the same workflow body (matches), else the newest finished run at all; null when none. */
export async function latestTrial({ gw, token, code, luongHash }) {
  const newest = (extra) => gw(token, `/data/trial_runs?ref=eq.${enc(code)}&status=eq.xong${extra}&select=id,run_by,finished_at,result&order=finished_at.desc&limit=1`)
  const view = (r) => ({ id: r.id, runBy: r.run_by, finishedAt: r.finished_at, result: r.result })
  const [same] = HASH.test(String(luongHash ?? '')) ? await newest(`&luong_hash=eq.${luongHash}`) : []
  if (same) return { run: view(same), matches: true }
  const [last] = await newest('')
  return last ? { run: view(last), matches: false } : null
}

/** Ends the runs started more than maxAgeMinutes ago that are still going (a closed tab, a restart); returns how many. */
export async function sweepTrials({ gw, token, files, now = () => new Date(), maxAgeMinutes = TRIAL_MAX_AGE_MINUTES, log }) {
  const before = new Date(Number(now()) - maxAgeMinutes * 60_000).toISOString()
  const stale = await gw(token, `/data/trial_runs?status=eq.dang-chay&started_at=lt.${enc(before)}&select=${RUN_COLUMNS}`)
  let swept = 0
  for (const run of stale) {
    try {
      if (await stopRun({ gw, token, run, files, now, text: LOG.swept })) swept++
    } catch (err) {
      // That run stays dang-chay and the next sweep tries it again; the others are still swept now.
      log?.error(errorOf(err), 'stale trial run not swept')
    }
  }
  return swept
}
