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
import { createHash } from 'node:crypto'
import { providerInfo } from '../agent.js'
import { HttpError } from '../forms.js'
import { ReadError } from '../readErrors.js'
import { storedRules } from '../routes/rules.js'
import { checkPrompt } from '../routes/workflow.js'
import { getTool } from './registry.js'
import { say, sayFix } from './say.js'
import { ToolError } from './tools/errors.js'
import { findWorkflow } from './tools/structure.js'

const enc = encodeURIComponent
const MAX_RULE_ARTICLES = 3
const GENERIC = 'Có lỗi ngoài dự kiến khi làm việc này.'
const RETRY = 'Bấm «Thử lại» để làm lại việc này.'
const ENDED = new Set(['xong', 'loi'])
const LABELS = {
  'to-khai': 'to-khai', 'Mẫu tờ khai': 'to-khai',
  'quy-trinh': 'quy-trinh', 'Quy trình nội bộ': 'quy-trinh',
  'quyet-dinh': 'quyet-dinh', 'Quyết định công bố': 'quyet-dinh',
}
const FILE_FIX = 'Sửa tệp theo hướng dẫn trên rồi thả lại tệp.'
const HINTS = {
  'file-expired': 'Tệp đã hết hạn giữ, hãy thả lại tệp',
  'in-review': 'Chờ Lãnh đạo duyệt xong phần đang chờ, rồi chạy lại.',
  'no-workflow': 'Phác quy trình trước, rồi nhờ trợ lý sửa.',
  'draft-changed': 'Bấm «Thử lại» để làm lại việc này trên bản mới nhất.',
  'ai-no-model': 'Báo quản trị viên cài mô hình cho máy AI.',
  'no-text': FILE_FIX, encrypted: FILE_FIX, 'bad-file': FILE_FIX, 'too-many-pages': FILE_FIX, 'too-heavy': FILE_FIX, 'sketch-too-long': FILE_FIX,
}
// A retry of the sketch over a draft that has steps is refused (refuseSketchOver): only a new run asks first.
const SKETCH_HINTS = { 'draft-changed': 'Bạn chạy lượt mới để trợ lý hỏi trước khi phác lại.' }
// Why a step was left out on purpose. A skip for one of these is no failure, so the steps after it still run.
const REASONS = new Set(['khong-co-tep', 'khong-co-giay-to', 'khong-co-can-cu', 'khong-co-quy-trinh', 'da-co'])
const INTERRUPTED = { code: 'interrupted', message: 'Việc này bị dừng giữa chừng vì hệ thống gặp sự cố.', hint: RETRY }
const ASK_MODE = [{ id: 'full', label: 'Phác lại từ đầu' }, { id: 'missing', label: 'Làm phần còn thiếu' }]

/** The steps of a chat sentence after the run, made of the steps of the script so their skills stay the same. */
function reviseScript(agent) {
  const of = (id) => agent.script.find((s) => s.step === id)
  const steps = [
    { step: 'sua_quy_trinh', tool: 'sua_quy_trinh', skills: ['phac-quy-trinh-qd3424'], after: [] },
    { ...of('kiem_cau_truc'), after: ['sua_quy_trinh'] },
    of('tu_sua_cau_truc'),
    of('kiem_lai_cau_truc'),
  ]
  return [...steps, { ...of('kiem_goi'), after: steps.map((s) => s.step) }]
}

/**
 * What a run is, read back from its events alone, so a restart of the server loses nothing a retry needs: the input and
 * files of run.start, the mode answered, the last outcome of every step and whether the run ended or waits. `segment` holds
 * the outcomes since the start or the last chat sentence, `open` the steps started there that have no outcome yet.
 */
function replay(events) {
  const state = { start: null, mode: null, ask: null, revise: null, outcomes: new Map(), segment: new Map(), open: new Set(), status: 'chay' }
  for (const { type, data } of events) {
    // A retry or a chat sentence writes no event before its first step: a step after run.done means it is running.
    if (type.startsWith('step.')) state.status = 'chay'
    if (type === 'step.start') state.open.add(data.step)
    if (['step.done', 'step.error', 'step.skip'].includes(type)) {
      state.open.delete(data.step)
      state.segment.set(data.step, true)
    }
    if (type === 'run.start') {
      state.start = data
      state.mode = data.mode ?? null
    } else if (type === 'ask') {
      state.ask = data
      state.status = 'cho'
    } else if (type === 'answer' && data.id === 'message') {
      state.revise = data.prompt
      state.segment = new Map()
      state.open = new Set()
      state.status = 'chay'
    } else if (type === 'answer' && data.id === state.ask?.id) {
      state.mode = data.choice
      state.consent = data.choice === 'full' ? data.draft ?? null : null
      state.ask = null
      state.status = 'chay'
    } else if (type === 'step.done') state.outcomes.set(data.step, { kind: 'done', data: data.data })
    else if (type === 'step.error') state.outcomes.set(data.step, { kind: 'error', code: data.code })
    else if (type === 'step.skip') state.outcomes.set(data.step, { kind: 'skip', because: data.because })
    else if (type === 'run.done') state.status = 'xong'
    else if (type === 'run.error') state.status = 'loi'
    else if (type === 'run.cancel') state.status = 'huy'
  }
  return state
}

// Only the sketch has a larger limit on Claude; the form reader always runs on this machine.
const claudeWouldHelp = (def, state) => ['phac_quy_trinh', 'sua_quy_trinh'].includes(def.tool) && state.start?.provider !== 'anthropic'

/** The sentence for a document over the limit, true also when the model overflowed below it or Claude would not help. */
function tooLongSay(err, def, state) {
  const { chars, limit = err.params?.max } = err.params ?? {}
  const advice = claudeWouldHelp(def, state) ? '' : '-chon-tep'
  return Number.isFinite(chars) && Number.isFinite(limit) && chars > limit
    ? [`tep-qua-dai${advice}`, { so_ky_tu: chars, gioi_han: limit }]
    : [`qua-suc-doc${advice}`, {}]
}

/** A failure as the trace shows it: never the text of an error that was not written for the officer. */
function failure(err, def, state) {
  if (err instanceof ToolError || err instanceof ReadError) {
    const hint = err.code === 'too-long'
      ? (claudeWouldHelp(def, state) ? 'Chọn tệp ngắn hơn, hoặc nhờ quản trị viên bật Claude.' : 'Chọn tệp ngắn hơn.')
      : (def.tool === 'phac_quy_trinh' ? SKETCH_HINTS[err.code] : undefined) ?? HINTS[err.code] ?? RETRY
    return { code: err.code, message: err.message, hint }
  }
  // HttpError texts are written for users (index.js sends them as they are); its detail is not and stays out.
  if (err instanceof HttpError) return { code: `http-${err.status}`, message: err.message, hint: RETRY }
  return { code: 'internal', message: GENERIC, hint: RETRY }
}

const fileSha = (body) => (body instanceof Uint8Array ? createHash('sha256').update(body).digest('hex') : undefined)
const labelled = (state, label) => (state.start.input.files ?? []).filter((f) => LABELS[f.label] === label).map((f) => f.id)
const nameOf = (state, id) => state.start.files.find((f) => f.id === id)?.name ?? ''
const dataOf = (outcomes, step) => (outcomes.get(step)?.kind === 'done' ? outcomes.get(step).data ?? {} : {})

async function hasForm(ctx, token) {
  const [reading] = await ctx.gw(token, `/data/service_readings?service_code=eq.${enc(ctx.code)}&kind=eq.form&dismissed_at=is.null&select=id&limit=1`)
  if (reading) return true
  const [row] = await ctx.gw(token, `/data/services?code=eq.${enc(ctx.code)}&select=jsonld,draft`)
  const fields = (row?.draft ?? row?.jsonld)?.['x:fields']
  return Array.isArray(fields) && fields.length > 0
}

async function hasRules(ctx, token) {
  const [mine] = await ctx.gw(token, `/data/rule_suggestions?service_code=eq.${enc(ctx.code)}&created_by=eq.${enc(ctx.user.username)}&select=article&limit=1`)
  if (mine) return true
  const [draft] = await ctx.gw(token, `/data/drafts?kind=eq.quy-tac&ref=eq.${enc(ctx.code)}&status=neq.da-duyet&select=id&limit=1`)
  if (draft) return true
  const rules = (await storedRules(ctx.gw, token, ctx.code))?.rules
  return Array.isArray(rules) && rules.length > 0
}

/**
 * The input of a step from the run's input and the stored results of the steps before it, or the reason it is skipped.
 * A skip of the chat is followed by its sentence.
 */
async function prepare(def, state, outcomes, ctx) {
  const { input } = state.start
  const missing = state.mode === 'missing'
  const token = () => ctx.bffToken()
  switch (def.step) {
    case 'tra_ma_thu_tuc':
      return { input: Object.fromEntries(['name', 'jurisdiction'].filter((k) => input[k] !== undefined).map((k) => [k, input[k]])) }
    case 'doc_to_khai': {
      const [fileId] = labelled(state, 'to-khai')
      if (!fileId) return { skip: 'khong-co-tep', say: ['khong-co-to-khai', {}] }
      if (missing && await hasForm(ctx, await token())) return { skip: 'da-co' }
      return { input: { fileId } }
    }
    case 'trich_giay_to': {
      // The internal process file lists what to hand in; the announcement is the fallback.
      const [fileId] = [...labelled(state, 'quy-trinh'), ...labelled(state, 'quyet-dinh')]
      return fileId ? { input: { fileId } } : { skip: 'khong-co-tep' }
    }
    case 'trich_can_cu': {
      const fileIds = labelled(state, 'quyet-dinh')
      return fileIds.length ? { input: { fileIds } } : { skip: 'khong-co-tep' }
    }
    case 'tra_dieu_luat': {
      const ids = [...(dataOf(outcomes, 'tra_ma_thu_tuc').legislation ?? []), ...(dataOf(outcomes, 'trich_can_cu').articles ?? [])]
      return { input: { ids: [...new Set(ids)] } }
    }
    case 'phac_quy_trinh': {
      if (missing) return { skip: 'da-co' }
      const fileIds = labelled(state, 'quy-trinh')
      return fileIds.length ? { input: { fileIds, prompt: input.prompt } } : { skip: 'khong-co-tep' }
    }
    case 'de_xuat_quy_tac': {
      const articles = (dataOf(outcomes, 'tra_dieu_luat').articles ?? []).slice(0, MAX_RULE_ARTICLES).map((a) => a.id)
      if (!articles.length) return { skip: 'khong-co-can-cu' }
      if (missing && await hasRules(ctx, await token())) return { skip: 'da-co' }
      return { input: { articles } }
    }
    case 'sua_quy_trinh':
      return { input: { prompt: state.revise } }
    default:
      if (def.tool === 'kiem_cau_truc' || def.tool === 'tu_sua_cau_truc') {
        return await findWorkflow(ctx, await token()) ? { input: {} } : { skip: 'khong-co-quy-trinh' }
      }
      if (def.tool === 'phac_buoc_nguoi_dan') return await findWorkflow(ctx, await token()) ? { input: {} } : { skip: 'chua-co-quy-trinh' }
      return { input: {} }
  }
}

/** The gaps of a fix sentence: the step fixed, and for an inserted step also its title and the step it now leads to. */
export function insertedVars(f, steps = []) {
  const title = (id) => steps.find((s) => s.id === id)?.title ?? ''
  const added = f.after?.next?.[0]?.to
  return { buoc: f.after?.title ?? '', moi: title(added), sau: title(steps.find((s) => s.id === added)?.next?.[0]?.to) }
}

/** What the assistant says after a step that went through, from its result only. */
function saysAfter(def, result, state) {
  const data = result.data ?? {}
  switch (def.step) {
    case 'tra_ma_thu_tuc':
      return [[{ snapshot: 'ma-trong-danh-muc', row: 'thu-tuc-da-co' }[data.source] ?? 'ma-ngoai-danh-muc', {}]]
    case 'doc_to_khai':
      return [['to-khai-xong', { so_o: data.count ?? 0, ten_tep: nameOf(state, state.inputs.get(def.step)?.fileId) }]]
    case 'trich_giay_to':
      return [data.count ? ['giay-to-xong', { so_giay: data.count, ten_tep: nameOf(state, state.inputs.get(def.step)?.fileId) }] : ['khong-co-giay-to', {}]]
    case 'phac_buoc_nguoi_dan':
      return [['buoc-nguoi-dan-xong', { so_buoc: data.count ?? 0 }]]
    case 'tra_dieu_luat':
      return [data.articles?.length ? ['can-cu-xong', { so_dieu: data.articles.length }] : ['khong-tim-thay-can-cu', {}]]
    case 'phac_quy_trinh':
      return [['phac-xong', { so_buoc: data.steps?.length ?? 0 }]]
    case 'tu_sua_cau_truc':
      return (data.fixes ?? []).map((f) => ['tu-sua', { cau: sayFix(f.rule, { buoc: f.after?.title ?? '' }) }])
    case 'kiem_lai_cau_truc':
      return data.errors?.length ? [['cau-truc-con-loi', { so_loi: data.errors.length }]] : []
    case 'de_xuat_quy_tac': {
      const byArticle = data.byArticle ?? {}
      const count = Object.values(byArticle).flat().length
      const fruitful = Object.values(byArticle).filter((rules) => rules?.length).length
      return [count ? ['quy-tac-xong', { so_quy_tac: count, so_dieu: fruitful }] : ['khong-co-quy-tac', {}]]
    }
    case 'sua_quy_trinh':
      return [
        data.changed ? ['sua-xong', { so_buoc: data.steps?.length ?? 0 }] : ['chi-sua-quy-trinh', {}],
        ...(data.fixes ?? []).map((f) => ['tu-sua', { cau: sayFix(f.rule, insertedVars(f, data.steps)) }]),
      ]
    case 'kiem_goi':
      if (data.blockers?.length) return [['con-viec', { so_viec: data.blockers.length }]]
      // Nothing left to fix and nothing changed is no reason to send anything for approval.
      return [data.changed === false ? ['chua-co-thay-doi', {}] : ['het-viec', {}]]
    default:
      return []
  }
}

const saysAfterError = (def, err, state) => (err instanceof ReadError && err.code === 'too-long' ? [tooLongSay(err, def, state)] : [])

/**
 * The model turns of one pass, so of one run (a run never has two passes at once): one step that calls the model at a
 * time, because the local model serves one call at a time and a call queued behind another gives up after a while
 * («Hệ thống đang bận»). Waiting steps get the model in the order of `steps`. A turn resolves to its release, or to null
 * when the signal aborts while it waits; a release frees only a turn that holds the model.
 */
function modelTurns(steps, signal) {
  let holder = null
  const queue = []
  const handOn = () => {
    holder = null
    queue.sort((a, b) => a.order - b.order)
    queue.shift()?.take()
  }
  return (def) => new Promise((resolve) => {
    if (signal?.aborted) return resolve(null)
    const turn = { order: steps.indexOf(def) }
    const release = () => { if (holder === turn) handOn() }
    const leave = () => {
      queue.splice(queue.indexOf(turn), 1)
      resolve(null)
    }
    turn.take = () => {
      signal?.removeEventListener('abort', leave)
      holder = turn
      resolve(release)
    }
    if (!holder) return turn.take()
    queue.push(turn)
    signal?.addEventListener('abort', leave, { once: true })
  })
}

/**
 * Runs `steps` side by side as their `after` allows, the ones that call the model one at a time, writing each one's events, then sums the pass up with run.done
 * (or run.cancel once the signal is aborted). `outcomes` holds the stored results of the steps outside this pass.
 */
async function runPass(env, steps) {
  const { store, run, ctx, state } = env
  const { outcomes } = state
  const signal = ctx.signal
  const waiting = [...steps]
  const active = new Map()
  const ids = new Set(steps.map((s) => s.step))
  let fatal = null
  const settled = (id) => !ids.has(id) || (!active.has(id) && !waiting.some((s) => s.step === id))
  const modelTurn = modelTurns(steps, signal)
  const append = (type, data) => store.append(run.id, type, data)
  // Built before anything is appended: a template that throws must leave no half-written result behind.
  const sentences = (list) => list.map(([key, vars]) => ({ key, text: say(key, vars) }))
  const sayEvents = (built) => built.map((line) => append('say', line))
  // The step is closed once its result is written, whatever happens to the sentences after it; Promise.all reports
  // a failed write, so the branch that only closes the step needs no error handling of its own.
  const settle = (step, [result, ...sentencesWritten]) => {
    result.then(() => env.open.delete(step), () => {})
    return Promise.all([result, ...sentencesWritten])
  }

  async function execute(def) {
    const root = def.always ? null : def.after.map((id) => outcomes.get(id)).reduce((found, o, i) => found
      ?? (o?.kind === 'error' ? def.after[i] : o?.kind === 'skip' && !REASONS.has(o.because) ? o.because : null), null)
    if (root) {
      outcomes.set(def.step, { kind: 'skip', because: root })
      return append('step.skip', { step: def.step, because: root })
    }
    let plan
    try {
      plan = await prepare(def, state, outcomes, ctx)
    } catch (err) {
      plan = { error: err }
    }
    if (signal?.aborted) return
    if (plan.skip) {
      const built = sentences(plan.say ? [plan.say] : [])
      outcomes.set(def.step, { kind: 'skip', because: plan.skip })
      return Promise.all([append('step.skip', { step: def.step, because: plan.skip }), ...sayEvents(built)])
    }
    // Which tools call the model is read from their declaration, so a tool given in place of one takes the same turns.
    const release = getTool(def.tool)?.usesModel ? await modelTurn(def) : () => {}
    // A cancel while the step waited for the model leaves it unstarted.
    if (!release) return
    try {
      return await perform(def, plan)
    } finally {
      release()
    }
  }

  async function perform(def, plan) {
    const tool = env.tools[def.tool] ?? getTool(def.tool)
    const skills = def.skills.map((name) => ({ name, sha256: env.agent.skills.find((s) => s.name === name)?.sha256 ?? null }))
    await append('step.start', { step: def.step, tool: def.tool, skills })
    env.open.add(def.step)
    const begun = Date.now()
    const stepCtx = {
      ...ctx,
      files: env.files,
      // Tools call this without waiting, so a line that cannot be written is logged and never left unhandled.
      progress: (text) => {
        if (typeof text !== 'string' || !text) return
        append('step.progress', { step: def.step, text }).catch((err) => env.log.error({ runId: run.id, step: def.step, err }, 'agent progress not written'))
      },
    }
    let result
    try {
      if (plan.error) throw plan.error
      state.inputs.set(def.step, plan.input)
      result = await tool.run(plan.input, stepCtx)
    } catch (err) {
      // A cancelled tool throws as it stops: the run ends with run.cancel, and nothing failed.
      if (signal?.aborted) return
      const shown = failure(err, def, state)
      if (shown.code === 'internal' || shown.code.startsWith('http-5')) env.log.error({ runId: run.id, step: def.step, err }, 'agent step failed')
      const built = sentences(saysAfterError(def, err, state))
      outcomes.set(def.step, { kind: 'error', code: shown.code })
      return settle(def.step, [append('step.error', { step: def.step, ...shown }), ...sayEvents(built)])
    }
    const data = result?.data ?? {}
    const built = sentences(saysAfter(def, result ?? {}, state))
    // A tool that finds nothing to give ends as a skipped step, with the reason it names.
    if (result?.skip) {
      outcomes.set(def.step, { kind: 'skip', because: result.skip })
      return settle(def.step, [append('step.skip', { step: def.step, because: result.skip }), ...sayEvents(built)])
    }
    outcomes.set(def.step, { kind: 'done', data })
    // The sentences go into the queue right behind the result, so no event of a step beside it comes between.
    return settle(def.step, [
      append('step.done', { step: def.step, summary: result?.summary ?? '', data, sources: result?.sources ?? [], ...(result?.fix && { fix: result.fix }), ms: Date.now() - begun }),
      ...sayEvents(built),
    ])
  }

  while (waiting.length || active.size) {
    if (!signal?.aborted && !fatal) {
      for (const def of [...waiting]) {
        const ready = def.always ? waiting.length === 1 && !active.size : def.after.every(settled)
        if (!ready) continue
        waiting.splice(waiting.indexOf(def), 1)
        active.set(def.step, execute(def).catch((err) => { fatal ??= err }).finally(() => active.delete(def.step)))
      }
    }
    if (!active.size) break
    await Promise.race(active.values())
  }
  if (fatal) throw fatal
  if (signal?.aborted) {
    await append('run.cancel', {})
    await store.setStatus(run.id, 'huy')
    return
  }
  const check = outcomes.get('kiem_goi')
  await append('run.done', { todo: check?.kind === 'done' ? check.data.blockers ?? [] : null })
  await store.setStatus(run.id, 'xong')
}


/** A failure of the runner itself ends the run in error; nothing here ever rejects to the caller. */
async function guarded(env, work) {
  try {
    await work()
  } catch (err) {
    env.log.error({ runId: env.run.id, err }, 'agent run failed')
    try {
      // A step whose result could not be written still gets one, so a retry finds it failed.
      for (const step of env.open) await env.store.append(env.run.id, 'step.error', { step, ...INTERRUPTED })
      await env.store.append(env.run.id, 'run.error', { code: 'internal', message: GENERIC })
      await env.store.setStatus(env.run.id, 'loi')
    } catch (again) {
      env.log.error({ runId: env.run.id, err: again }, 'agent run error not written')
    }
  }
}

const envOf = ({ store, files, ctx, agent, run, tools = {}, log = console }, state) => ({ store, files, ctx, agent, run, tools, log, open: new Set(), state: { inputs: new Map(), ...state } })

/** Closes the steps a lost run left started without a result (a restart of the server, a runner failure), as interrupted. */
async function closeOpen(env) {
  for (const step of env.state.open ?? []) {
    await env.store.append(env.run.id, 'step.error', { step, ...INTERRUPTED })
    env.state.outcomes.set(step, { kind: 'error', code: INTERRUPTED.code })
  }
}

/**
 * Throws when `steps` would sketch over a workflow that has steps, unless the officer chose «Phác lại từ đầu» in this run
 * for exactly that draft and nobody changed it since.
 */
async function refuseSketchOver(steps, state, ctx) {
  const sketches = steps.some((s) => s.tool === 'phac_quy_trinh') && state.mode !== 'missing' && labelled(state, 'quy-trinh').length
  if (!sketches) return
  const row = await draftWithSteps(ctx)
  if (!row || (state.consent?.id === row.id && state.consent?.updated_at === row.updated_at)) return
  throw new HttpError(409, 'Thủ tục đã có quy trình đang soạn. Bạn chạy lượt mới để trợ lý hỏi trước khi phác lại.')
}

/** The steps that wait for `id` in `script`, directly or through others; `after` only names earlier steps. */
function dependents(script, id) {
  const found = new Set()
  for (const s of script) if (!s.always && s.after.some((a) => a === id || found.has(a))) found.add(s.step)
  return found
}

async function stored(args) {
  const state = replay(await args.store.events(args.run.id))
  if (!state.start) throw new HttpError(409, 'Lượt chạy chưa bắt đầu')
  return state
}

/** The workflow draft being worked on, when it has steps a sketch would replace; else null. */
async function draftWithSteps(ctx) {
  const [row] = await ctx.gw(await ctx.bffToken(), `/data/drafts?kind=eq.quy-trinh&ref=eq.${enc(ctx.code)}&status=in.(nhap,tra-ve)&select=id,body,updated_at&order=updated_at.desc&limit=1`)
  return Array.isArray(row?.body?.steps) && row.body.steps.length ? row : null
}

// The kept or edited steps of a workflow being drafted: the run asks before it may sketch over them.
async function draftToAsk(ctx) {
  const row = await draftWithSteps(ctx)
  return row ? row.body.steps.filter((s) => s?.status === 'kept' || s?.status === 'edited').length : null
}

/**
 * Runs the script of `agent` for `input` { code, name?, jurisdiction?, prompt, files: [{ id, label }] }, writing every step
 * into the trace of `run`. `mode` is 'full' or 'missing'; without one, a procedure whose workflow is being drafted gets an
 * ask and the run waits. Never rejects: a failure of the runner ends the run with run.error.
 */
export async function startRun(args) {
  const { store, files, ctx, agent, run, input, mode } = args
  const env = envOf(args, { start: null, mode: mode ?? null, outcomes: new Map() })
  await guarded(env, async () => {
    const start = {
      // The run row names what Task 10 chose; without it, what chat answers with now.
      agent: agent.name, script: agent.script, model: run.model ?? providerInfo().model, provider: run.provider ?? providerInfo().provider,
      files: (input.files ?? []).map(({ id, label }) => {
        const held = files.get(id, ctx.user.username)
        const sha256 = fileSha(held?.body)
        return { id, name: held?.name ?? '', label, ...(sha256 && { sha256 }) }
      }),
      input,
      ...(mode && { mode }),
    }
    env.state.start = start
    await store.append(run.id, 'run.start', start)
    await store.append(run.id, 'say', { key: 'bat-dau', text: say('bat-dau') })
    // Without a workflow file there is nothing to sketch over, so nothing to ask.
    if (!mode && labelled(env.state, 'quy-trinh').length) {
      const giu = await draftToAsk(ctx)
      if (giu !== null) {
        await store.append(run.id, 'ask', { id: 'mode', question: say('hoi-chay-lai', { giu }), choices: ASK_MODE })
        await store.setStatus(run.id, 'cho')
        return
      }
    }
    await runPass(env, agent.script)
  })
}

/** Answers the ask of a waiting run with `choice` and runs the script on. Rejects only, before writing, a run that waits for no such answer. */
export async function answerRun(args) {
  const state = await stored(args)
  if (state.status !== 'cho' || !state.ask) throw new HttpError(409, 'Lượt chạy không chờ câu trả lời')
  if (!state.ask.choices.some((c) => c.id === args.choice)) throw new HttpError(400, 'Lựa chọn không hợp lệ')
  const env = envOf(args, { ...state, mode: args.choice })
  await guarded(env, async () => {
    // «Phác lại từ đầu» consents to replacing this very draft: a retry of a failed sketch may go on while it is unchanged.
    const row = args.choice === 'full' ? await draftWithSteps(args.ctx) : null
    await args.store.append(args.run.id, 'answer', { id: state.ask.id, choice: args.choice, ...(row && { draft: { id: row.id, updated_at: row.updated_at } }) })
    await args.store.setStatus(args.run.id, 'chay')
    await runPass(env, args.agent.script)
  })
}

/**
 * Runs a failed or interrupted step again in the same run, then every step that waits for it, the steps of its part the
 * lost run never reached, and the bundle check. Rejects only, before writing: a run that has not ended, a step that did
 * not fail, or a sketch over a workflow that has steps by now (a new run asks before that).
 */
export async function retryStep(args) {
  const state = await stored(args)
  if (!ENDED.has(state.status)) throw new HttpError(409, 'Chỉ thử lại được khi lượt chạy đã dừng')
  if (state.outcomes.get(args.step)?.kind !== 'error' && !state.open.has(args.step)) throw new HttpError(409, 'Việc này không lỗi, không cần thử lại')
  const revised = reviseScript(args.agent)
  const inRevise = state.revise !== null && revised.some((s) => s.step === args.step)
  const script = inRevise ? revised : args.agent.script
  const def = script.find((s) => s.step === args.step)
  if (!def) throw new HttpError(409, 'Việc này không lỗi, không cần thử lại')
  const waits = dependents(script, args.step)
  // Only the part being run now can have steps it never reached: after a chat sentence, those of the script all ran.
  const ownPart = inRevise === (state.revise !== null)
  const unreached = (s) => ownPart && !state.segment.has(s.step) && !state.open.has(s.step)
  const again = script.filter((s) => s.step === args.step || waits.has(s.step) || s.always || unreached(s))
  await refuseSketchOver(again, state, args.ctx)
  const env = envOf(args, state)
  await guarded(env, async () => {
    await args.store.setStatus(args.run.id, 'chay')
    await closeOpen(env)
    await runPass(env, again)
  })
}

/**
 * A chat sentence after the run: recorded as an answer, then the workflow is revised by it and checked again in the same
 * run. Rejects only, before writing, a run that has not ended or a sentence that is not text.
 */
export async function reviseRun(args) {
  const state = await stored(args)
  if (!ENDED.has(state.status)) throw new HttpError(409, 'Lượt chạy chưa xong')
  const prompt = checkPrompt(args.prompt)
  const env = envOf(args, { ...state, revise: prompt })
  await guarded(env, async () => {
    await closeOpen(env)
    await args.store.append(args.run.id, 'answer', { id: 'message', prompt })
    await args.store.setStatus(args.run.id, 'chay')
    await runPass(env, reviseScript(args.agent))
  })
}
