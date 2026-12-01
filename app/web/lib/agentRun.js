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
import { fmtDateTime } from './helpers.js'
import { DRAWS_STEPS } from './stepDiff.js'

/** The parts of the procedure each step works on, which stay locked while it runs. */
export const PART_OF_STEP = {
  tra_ma_thu_tuc: ['thong-tin', 'to-khai', 'giay-to'],
  trich_can_cu: ['thong-tin'],
  tra_dieu_luat: ['thong-tin'],
  doc_to_khai: ['to-khai'],
  trich_giay_to: ['giay-to'],
  phac_buoc_nguoi_dan: ['quy-trinh'],
  phac_quy_trinh: ['quy-trinh'],
  sua_quy_trinh: ['quy-trinh'],
  kiem_cau_truc: ['quy-trinh'],
  tu_sua_cau_truc: ['quy-trinh'],
  kiem_lai_cau_truc: ['quy-trinh'],
  de_xuat_quy_tac: ['quy-tac'],
  kiem_goi: [],
}

/** The names shown while the list of the server's tools is not loaded. */
export const STEP_TITLES = {
  tra_ma_thu_tuc: 'Tra mã thủ tục',
  trich_can_cu: 'Trích căn cứ từ quyết định công bố',
  tra_dieu_luat: 'Tra điều luật',
  doc_to_khai: 'Đọc mẫu tờ khai',
  trich_giay_to: 'Trích giấy tờ phải nộp',
  phac_buoc_nguoi_dan: 'Phác các bước người dân thấy',
  phac_quy_trinh: 'Phác quy trình',
  sua_quy_trinh: 'Sửa quy trình theo yêu cầu',
  kiem_cau_truc: 'Kiểm cấu trúc quy trình',
  tu_sua_cau_truc: 'Tự sửa cấu trúc quy trình',
  kiem_lai_cau_truc: 'Kiểm lại cấu trúc quy trình',
  de_xuat_quy_tac: 'Đề xuất quy tắc',
  kiem_goi: 'Kiểm gói trước khi trình',
}

/**
 * The title of the card of `run`: the title of its tool in the declaration of the assistant (`tools`, null until read) when
 * the step is named after the tool it runs, else STEP_TITLES. A step that runs another's tool keeps its own words.
 */
export function stepTitle(run, tools) {
  const tool = tools?.find((t) => t.name === run.id)
  return (tool && (run.tool ?? run.id) === tool.name ? tool.title : null) ?? STEP_TITLES[run.id] ?? run.id
}

/** The tool the card of `run` names: the one its start named, or for a skipped step its id when a tool of `tools` has it. */
export const toolName = (run, tools) => run.tool ?? (tools?.some((t) => t.name === run.id) ? run.id : null)

const REVIEW_PARTS = {
  doc_to_khai: 'to-khai',
  trich_giay_to: 'giay-to',
  phac_buoc_nguoi_dan: 'quy-trinh',
  phac_quy_trinh: 'quy-trinh',
  sua_quy_trinh: 'quy-trinh',
  tu_sua_cau_truc: 'quy-trinh',
  de_xuat_quy_tac: 'quy-tac',
}

const NO_FILE = {
  trich_can_cu: 'Không có tệp quyết định công bố',
  doc_to_khai: 'Không có tệp mẫu tờ khai',
  trich_giay_to: 'Không có tệp quy trình nội bộ hay quyết định công bố',
  phac_buoc_nguoi_dan: 'Không có tệp quy trình nội bộ',
  phac_quy_trinh: 'Không có tệp quy trình nội bộ',
}

const REASONS = {
  'da-co': 'Phần này đã có, bạn chọn làm phần còn thiếu',
  'khong-co-can-cu': 'Chưa tìm thấy căn cứ pháp lý',
  'khong-co-quy-trinh': 'Chưa có quy trình để kiểm',
  'chua-co-quy-trinh': 'Chưa có quy trình',
  'khong-co-giay-to': 'Không thấy giấy tờ nào trong mục thành phần hồ sơ',
}

// What the server writes on such a step when a retry starts, so its card reads the same before and after.
const INTERRUPTED = { code: 'interrupted', message: 'Việc này bị dừng giữa chừng vì hệ thống gặp sự cố.', hint: 'Bấm «Thử lại» để làm lại việc này.' }

const ENDINGS = { 'run.done': 'xong', 'run.error': 'loi', 'run.cancel': 'huy' }

export const RUN_IDLE = {
  status: 'idle', model: null, provider: null, files: [], lastSeq: 0, startedAt: null,
  items: [], steps: {}, passes: [], todo: null,
}

const newRun = (id, fields) => ({
  id, tool: null, skills: [], state: 'chay', startAt: null, endAt: null, ms: null, summary: null,
  data: null, sources: [], fix: null, error: null, because: null, progress: null, ...fields,
})

const addStep = (state, seq, run) => ({
  ...state,
  steps: { ...state.steps, [run.id]: run },
  items: [...state.items, { kind: 'step', seq, step: run.id, run }],
})

// The server marks no retry, but only a retry begins or skips a step on an ended run without a message or an answer
// first. A step.error is no such sign: a message has the server close the interrupted steps before its answer.
const resume = (state, seq, at) => ({
  ...(['xong', 'loi'].includes(state.status) ? addPass(state, seq, at, 'retry', '') : state),
  status: 'chay',
})

// An event of a step belongs to its latest run: the cards of the earlier passes keep what they showed.
function patchStep(state, id, patch) {
  const old = state.steps[id]
  if (!old) return state
  const run = { ...old, ...patch }
  return {
    ...state,
    steps: { ...state.steps, [id]: run },
    items: state.items.map((item) => (item.run === old ? { ...item, run } : item)),
  }
}

const closeRunning = (state, patch) => Object.values(state.steps)
  .filter((run) => run.state === 'chay')
  .reduce((next, run) => patchStep(next, run.id, patch), state)

function addPass(state, seq, at, label, text) {
  const pass = { seq, label, text }
  return { ...state, passes: [...state.passes, pass], items: [...state.items, { kind: 'pass', at, ...pass }] }
}

function apply(state, { seq, at, type, data }) {
  const addItem = (next, item) => ({ ...next, items: [...next.items, { ...item, seq, at }] })
  switch (type) {
    case 'run.start': {
      const { agent, model, provider, files = [] } = data
      return addItem({ ...state, status: 'chay', model, provider, files, startedAt: at }, { kind: 'start', agent, model, provider, files })
    }
    case 'say':
      return addItem(state, { kind: 'say', key: data.key, text: data.text })
    case 'step.start':
      return addStep(resume(state, seq, at), seq, newRun(data.step, { tool: data.tool, skills: data.skills ?? [], startAt: at }))
    case 'step.skip':
      return addStep(resume(state, seq, at), seq, newRun(data.step, { state: 'bo-qua', because: data.because, startAt: at, endAt: at }))
    case 'step.progress':
      return patchStep(state, data.step, { progress: data.text })
    case 'step.done': {
      const { summary, data: result, sources = [], fix = null, ms } = data
      return patchStep(state, data.step, { state: 'xong', endAt: at, ms, summary, data: result, sources, fix })
    }
    case 'step.error': {
      const { step, ...error } = data
      // A retry closes the steps of a lost run long after they stopped: the end they already have stands, or the trace would
      // stretch their bars over the downtime.
      return patchStep(state, step, { state: 'loi', endAt: state.steps[step]?.endAt ?? at, error })
    }
    case 'ask':
      return addItem({ ...state, status: 'cho' }, { kind: 'ask', id: data.id, question: data.question, choices: data.choices })
    case 'answer': {
      const message = data.id === 'message'
      const asked = state.items.findLast((item) => item.kind === 'ask' && item.id === data.id)
      const text = message ? data.prompt : asked?.choices?.find((c) => c.id === data.choice)?.label ?? data.choice
      const next = addPass({ ...state, status: 'chay' }, seq, at, message ? 'message' : 'answer', text)
      return addItem(next, { kind: 'answer', ...(message ? { prompt: data.prompt } : { choice: data.choice }) })
    }
    case 'run.done':
    case 'run.error':
    case 'run.cancel': {
      const status = ENDINGS[type]
      const todo = type === 'run.done' ? data.todo : state.todo
      // A restart of the server writes run.error without closing its steps, which would stay busy for good.
      const left = type === 'run.cancel' ? { state: 'dung', endAt: at } : { state: 'loi', endAt: at, error: INTERRUPTED }
      const closed = type === 'run.done' ? state : closeRunning(state, left)
      return addItem({ ...closed, status, todo }, {
        kind: 'end', status, todo: type === 'run.done' ? data.todo : null, error: type === 'run.error' ? data : null,
      })
    }
    default:
      return state
  }
}

/** Folds one event of a run into what the chat and the trace show; the state given in is left as it was. */
export const runReducer = (state, event) => ({ ...apply(state, event), lastSeq: event.seq })

/** The parts some running step is working on. */
export const busyParts = (state) => new Set(
  Object.values(state.steps).filter((run) => run.state === 'chay').flatMap((run) => PART_OF_STEP[run.id] ?? []),
)

const DRAFT_PARTS = ['thong-tin', 'to-khai', 'giay-to']
const TAB_PARTS = ['quy-tac', 'quy-trinh']
// The steps that may write the legislation of the draft, whose articles then have a status to read again.
const CITING = ['tra_ma_thu_tuc']
// The steps whose tools only read (access 'read' in the server's declaration of the tools): they leave nothing to read again.
const READS_ONLY = ['trich_can_cu', 'tra_dieu_luat', 'kiem_cau_truc', 'kiem_lai_cau_truc', 'kiem_goi']
const NOTHING = { draft: [], tabs: [], citations: false, check: false }

// Whether a step that ended wrote the chart of the workflow: a check only reads it, and an auto-fix writes it only when it fixed something.
const drewChart = (step, data) => DRAWS_STEPS.has(step) && (step !== 'tu_sua_cau_truc' || data?.fixes?.length > 0)

/**
 * What the page reads again once `step` ends with the result `data`: the parts of the draft it wrote, the parts that read
 * their own drafts, whether the status of the cited articles may have changed, and whether the check of the procedure may
 * have (`check`). A step that wrote nothing has nothing to read again.
 */
export function reloadsFor(step, data = null) {
  if (READS_ONLY.includes(step) || (step === 'tu_sua_cau_truc' && !drewChart(step, data))) return NOTHING
  const parts = (PART_OF_STEP[step] ?? []).filter((id) => id !== 'quy-trinh' || drewChart(step, data))
  return { draft: parts.filter((id) => DRAFT_PARTS.includes(id)), tabs: parts.filter((id) => TAB_PARTS.includes(id)), citations: CITING.includes(step), check: true }
}

/**
 * Whether the page must not write the draft of the procedure now: a step is writing one of its parts, what a step wrote has
 * not been read back yet (`stale`), or the assistant is creating a procedure the page has never saved (`fresh`).
 */
export const draftHeld = ({ busy, stale, fresh, going }) => DRAFT_PARTS.some((id) => busy.has(id)) || stale || (fresh && going)

/** The parts of the steps whose latest try failed. */
export const failedParts = (state) => new Set(
  Object.values(state.steps).filter((run) => run.state === 'loi').flatMap((run) => PART_OF_STEP[run.id] ?? []),
)

/** The part a finished step leaves something to review in, or null. `data` is the result of the step. */
export const reviewPart = (stepId, data) => (
  // The second check writes nothing, so only what it still finds wrong is left to look at.
  stepId === 'kiem_lai_cau_truc' && data?.errors?.length ? 'quy-trinh' : REVIEW_PARTS[stepId] ?? null
)

/** Why a step was left out: `because` is a reason of the server, or the step before it that did not go through. */
export function skipText(step, because, titleOf = (id) => STEP_TITLES[id]) {
  if (Object.hasOwn(STEP_TITLES, because)) return `Vì việc «${titleOf(because) ?? STEP_TITLES[because]}» không xong`
  const reasons = because === 'khong-co-tep' ? NO_FILE : REASONS
  const key = because === 'khong-co-tep' ? step : because
  return Object.hasOwn(reasons, key) ? reasons[key] : ''
}

export const fmtMs = (ms) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1).replace('.', ',')} s`)

const restarted = (mine) => `Lượt chạy bị ngắt vì máy chủ khởi động lại.${mine ? ' Bạn bấm «Thử lại» ở thẻ bị lỗi, hoặc bắt đầu «Lượt mới».' : ''}`

/**
 * The last line of a run, from its end item and for the officer who ran it (`mine`) or someone else: { text, todo }.
 * The list is the one left when that end came, not what is left now.
 */
export function endLine({ status, todo, error }, mine) {
  if (status === 'huy') return { text: 'Đã dừng', todo: [] }
  if (status === 'loi') {
    // The server writes no sentence for a run it lost with a restart.
    if (error?.code === 'bff-restart') return { text: restarted(mine), todo: [] }
    return { text: ['Lượt chạy bị lỗi.', error?.message].filter(Boolean).join(' '), todo: [] }
  }
  if (!todo) return { text: 'Chưa kiểm được gói, bạn mở từng phần để xem', todo: [] }
  const left = todo.length ? `còn ${todo.length} việc` : 'không còn việc nào'
  const text = mine ? `${left[0].toUpperCase()}${left.slice(1)} trước khi trình` : `Lúc lượt chạy xong, ${left}`
  return { text, todo }
}

/**
 * What the status region of the page tells of `event`, the latest of `view`, for the officer who ran it (`mine`) or
 * someone else, `who` being the officer of the run: a step that ends or fails, a question, the end of the run. Null for
 * every other event, which only the log shows.
 */
export function newsLine(view, event, mine, who) {
  const { type, data } = event
  if (type === 'step.done') return `Xong: ${STEP_TITLES[data.step] ?? data.step}`
  if (type === 'step.error') return [`Lỗi: ${STEP_TITLES[data.step] ?? data.step}.`, data.message].filter(Boolean).join(' ')
  if (type === 'ask') return mine ? `Trợ lý đang chờ bạn: ${data.question}` : `Trợ lý đang chờ ${who} trả lời: ${data.question}`
  if (!Object.hasOwn(ENDINGS, type)) return null
  const end = view.items.findLast((item) => item.kind === 'end')
  return end ? endLine(end, mine).text : null
}

const RUN_STATES = { chay: 'Đang chạy', cho: 'Chờ bạn', xong: 'Xong', loi: 'Lỗi', huy: 'Đã dừng' }

/** The fold line of an earlier run, from its row in the list of runs; `mine` says the run is the reader's own. */
export const runLine = ({ started_at: at, created_by: by, status, mine }) => (
  [fmtDateTime(at), by, status === 'cho' && !mine ? 'Chờ trả lời' : RUN_STATES[status] ?? status].join(' · ')
)

/**
 * Whether the run on show holds the page's writes and «Trình duyệt» back: while a step runs, or while the reader's own run
 * waits for their answer. Another officer's waiting run writes nothing until that officer answers.
 */
export const runHolds = ({ status, mine }) => status === 'chay' || (status === 'cho' && mine)

/** Why «Trình duyệt» is shut while the run on show holds the page (runHolds), for the reader; null when it does not. */
export function submitShut({ status, mine, by }) {
  if (!runHolds({ status, mine })) return null
  if (!mine) return `Trợ lý đang làm lượt của ${by}: chờ việc đang chạy xong rồi mới trình duyệt.`
  return status === 'cho'
    ? 'Trợ lý đang chờ bạn trả lời: trả lời hoặc dừng lượt rồi mới trình duyệt.'
    : 'Trợ lý chưa xong lượt chạy: chờ xong hoặc dừng lượt rồi mới trình duyệt.'
}

/** How often a run that waits on someone else is read again: the events route takes 60 reads a minute of each person. */
export const REREAD_MS = 10000

/**
 * Whether the run on show is read again every REREAD_MS: its stream ends at the question, and only its own officer's answer,
 * which opens the stream again on that officer's page, would show the reader that it moved on.
 */
export const watchesWaiting = ({ status, mine }) => status === 'cho' && !mine

/** The rows of `runs` (the latest first) besides the run `shownId`, the oldest first: the chat has its newest at the bottom. */
export const earlierRuns = (runs, shownId) => runs.filter((row) => row.id !== shownId).reverse()

/** Whether an earlier run of the list can be put on show by `officer` (a Chuyên viên): their own run that goes or waits. */
export const canShowEarlier = (row, officer) => officer && row.mine && ['chay', 'cho'].includes(row.status)

/** Whether the choices of an ask can be pressed: the server takes an answer from the officer of a run that waits. */
export const canAnswer = (state, item, mine) => mine && state.status === 'cho' && state.items.findLast((other) => other.kind === 'ask') === item

/** The hint of a step's error worth showing: one that sends the officer to «Thử lại» only where that button is (`retry`). */
export const errorHint = (error, retry) => (error?.hint && (retry || !error.hint.includes('«Thử lại»')) ? error.hint : null)

/** Whether a failed card offers a retry: the server takes one from the officer of an ended run, for the step as it is now. */
export const canRetry = (state, item, mine) => (
  mine && item.run.state === 'loi' && ['xong', 'loi'].includes(state.status) && state.steps[item.step] === item.run
)

/** The sentences the assistant said about the fixes of one auto-fix card: the event of the step itself holds none. */
export function fixSentences(items, card) {
  const after = items.slice(items.indexOf(card) + 1)
  const next = after.findIndex((item) => item.kind === 'step' && item.step === card.step)
  return after.slice(0, next < 0 ? after.length : next).filter((item) => item.kind === 'say' && item.key === 'tu-sua').map((item) => item.text)
}
