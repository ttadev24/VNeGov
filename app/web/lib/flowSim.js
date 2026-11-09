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
import { ROLES } from './helpers.js'
import { BO_NO_FLOW } from './roles.js'
import { vnNumber } from './reader.js'

// flowShape, decisionsOf, decisionTargets and the helpers they use are the same as in app/server/flow.js (web code may
// not import the server): change both together. SIM_CASES in both test files hold them to the same routes.

// Same as app/server/flow.js RESULT_STEP: change both together.
const RESULT_STEP = { ma: 'tra-ket-qua', ten: 'Trả kết quả', vai: 'mot-cua', so_gio: 0, added: true }

// Same as app/server/flow.js flowShape: change both together.
/** The main line of a flow plus the steps the rules single out. Expects a flow that passed flowErrors. */
export function flowShape(buoc, xacMinh) {
  const signIdx = buoc.findLastIndex((s) => s.vai === 'lanh-dao')
  const signStep = buoc[signIdx]?.ma ?? null
  const firstClerkStep = buoc.find((s) => s.vai === 'cong-chuc')?.ma ?? null
  const needsResult = signIdx === buoc.length - 1 && !buoc.some((s) => s.ma === RESULT_STEP.ma)
  return {
    steps: needsResult ? [...buoc, { ...RESULT_STEP }] : buoc,
    signStep,
    firstClerkStep,
    branchStep: xacMinh ? xacMinh.buoc ?? firstClerkStep : null,
  }
}

// Same as app/server/flow.js indexOf, isAfterSign and previousStep: change both together.
const indexOf = (shape, ma) => shape.steps.findIndex((s) => s.ma === ma)

function isAfterSign(shape, ma) {
  const i = indexOf(shape, ma)
  return i >= 0 && i > indexOf(shape, shape.signStep)
}

function previousStep(shape, ma) {
  const i = indexOf(shape, ma)
  return i > 0 ? shape.steps[i - 1].ma : null
}

// Same as app/server/flow.js decisionsOf: change both together.
/** Decision codes a step accepts. */
export function decisionsOf(shape, ma) {
  if (ma === 'xac-minh') return ['xong']
  const i = indexOf(shape, ma)
  if (i < 0) return []
  if (isAfterSign(shape, ma)) return ['da-tra']
  if (ma === shape.signStep) return ['duyet', 'tra-ve']
  // Một cửa only receives and passes on; a request for supplement comes from a Công chức step (idea/v1/06).
  if (i === 0) return ['chuyen-tiep']
  switch (shape.steps[i].vai) {
    case 'mot-cua': return ['chuyen-tiep', 'tra-ve']
    case 'cong-chuc': return ['chuyen-tiep', 'tra-ve', 'tra-lai', 'tu-choi', ...(ma === shape.branchStep ? ['xac-minh'] : [])]
    default: return ['chuyen-tiep', 'tra-ve']
  }
}

// Same as app/server/flow.js stepAfter and forwardTo: change both together.
/** The main line step just after `ma`. */
const stepAfter = (shape, ma) => shape.steps[indexOf(shape, ma) + 1]?.ma

// Going forward into the first clerk step always passes the AI notes; a return does not.
const forwardTo = (shape, ma) => (ma === shape.firstClerkStep ? 'ai-notes' : ma)

// Same as app/server/flow.js decisionTargets: change both together.
/** Where each decision leads from step `ma`: a step code, or one of the reserved ids the generated process adds. */
export function decisionTargets(shape, issues) {
  const after = (ma) => stepAfter(shape, ma)
  return {
    'chuyen-tiep': (ma) => forwardTo(shape, after(ma)),
    'tra-ve': (ma) => previousStep(shape, ma),
    'tra-lai': () => 'supplement',
    'tu-choi': () => 'end-rejected',
    'xac-minh': () => 'xac-minh',
    duyet: () => (issues ? 'issue' : after(shape.signStep)),
    'da-tra': (ma) => after(ma) ?? 'end-approved',
    xong: () => after(shape.branchStep),
  }
}

// The labels of DECISION_NAMES in app/server/designer.js (change both together), plus the two moves only the trial
// run has: the citizen's supplement and the issuing worker's answer.
export const DECISION_TEXT = {
  'chuyen-tiep': 'Chuyển bước tiếp theo', 'tra-ve': 'Trả về bước trước', 'tra-lai': 'Trả lại để bổ sung', 'tu-choi': 'Từ chối',
  'xac-minh': 'Cần xác minh', xong: 'Đã xác minh', duyet: 'Duyệt', 'da-tra': 'Đã trả kết quả',
  'bo-sung': 'Người dân đã bổ sung', 'tiep-tuc': 'Tiếp tục',
}

// A red flow may loop (tra-ve, tra-lai) for ever; the cap keeps the log and the page bounded.
export const MAX_TURNS = 200

const NO_FLOW = 'Bản nháp chưa có luồng xử lý; lưu nháp để có luồng mặc định'
const NOT_HERE = 'Quyết định này không có ở bước hiện tại'
export const BAD_HOURS = 'Giờ đã dùng phải là số không âm, bội của 0,5'
const STUCK = 'Luồng không đi tiếp được từ bước này'
const CAPPED = `Đã đi quá ${MAX_TURNS} lượt; chạy lại từ đầu`
const OUTCOME_TEXT = { approved: 'Đã trả kết quả', rejected: 'Bị từ chối', stuck: 'Dừng giữa chừng' }
// Neither waits on a clerk, so neither takes hours: the citizen's time does not count and the worker's is not a step's.
const UNTIMED = ['bo-sung', 'tiep-tuc']

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
const isHours = (h) => typeof h === 'number' && Number.isFinite(h) && h >= 0
const isText = (v) => typeof v === 'string' && v !== ''

/** Why a draft's flow cannot be walked, or null. flowShape and decisionsOf assume a flow that passed flowErrors. */
function flowProblem(flow, readOnly) {
  if (!Array.isArray(flow) || flow.length === 0) return readOnly ? BO_NO_FLOW : NO_FLOW
  // PUT stores a draft without checking its flow, so a step may be anything until flow-check says so.
  const bad = flow.findIndex((s) => !isRecord(s) || !isText(s.ma) || typeof s.ten !== 'string' || typeof s.vai !== 'string' || !isHours(s.so_gio))
  if (bad >= 0) return `Bước ${bad + 1} chưa hợp lệ; sửa ở cột Thủ tục`
  const twice = flow.find((s, i) => flow.findIndex((o) => o.ma === s.ma) !== i)
  if (twice) return `Hai bước cùng mã "${twice.ma}"; sửa ở cột Thủ tục`
  if (!flow.some((s) => s.vai === 'lanh-dao')) return 'Luồng chưa có bước Lãnh đạo ký duyệt nên không chạy thử được'
  return null
}

const BLANK = { problem: null, shape: null, issues: false, branch: null, at: null, supplementFrom: null, outcome: null, branchTaken: false, usedHours: 0, turns: 0, log: [] }

/** Moves the run onto `target`, the way the generated process does past its service tasks and gateways. */
function land(state, target, from) {
  const { shape } = state
  if (target === 'ai-notes') return land(state, shape.firstClerkStep, from)
  if (target === 'end-approved') return { ...state, status: 'done', at: null, outcome: 'approved' }
  if (target === 'end-rejected') return { ...state, status: 'done', at: null, outcome: 'rejected' }
  // gwResubmit sends the supplemented file back to the step that asked for it (directly, or through the AI notes).
  if (target === 'supplement') return { ...state, at: 'supplement', supplementFrom: from }
  if (target === 'issue' || target === 'xac-minh') return { ...state, at: target }
  if (typeof target === 'string' && indexOf(shape, target) >= 0) return { ...state, at: target }
  return { ...state, status: 'done', at: null, outcome: 'stuck', problem: STUCK }
}

/**
 * A trial run of the draft's flow, before anyone has decided anything. `status` is 'refused' (with `problem` saying
 * why), 'running' or 'done'; `problem` alone may also be a refused move on a running case. `readOnly` is the Bộ role,
 * which cannot save, so it is not told to save for a default flow.
 */
export function start(draft, { readOnly = false } = {}) {
  const flow = draft?.['x:flow']
  const problem = flowProblem(flow, readOnly)
  if (problem) return { ...BLANK, status: 'refused', problem }
  const xm = draft['x:xacMinh']
  const branch = isRecord(xm) && isHours(xm.so_gio) ? { vai: typeof xm.vai === 'string' ? xm.vai : 'cong-chuc', so_gio: xm.so_gio, buoc: xm.buoc } : null
  const shape = flowShape(flow, branch)
  const state = { ...BLANK, status: 'running', shape, issues: draft['x:issuesCertificate'] === true, branch }
  return land(state, forwardTo(shape, shape.steps[0].ma), null)
}

/** The step the run stands on: its code, name, role and hours, or null once the run has stopped. */
export function current(state) {
  if (state.status !== 'running') return null
  if (state.at === 'supplement') return { ma: 'supplement', ten: 'Bổ sung hồ sơ', vai: null, so_gio: 0 }
  if (state.at === 'issue') return { ma: 'issue', ten: 'Cấp giấy', vai: null, so_gio: 0 }
  if (state.at === 'xac-minh' && state.branch) return { ma: 'xac-minh', ten: 'Xác minh', vai: state.branch.vai, so_gio: state.branch.so_gio }
  const { ma, ten, vai, so_gio } = state.shape.steps[indexOf(state.shape, state.at)]
  return { ma, ten, vai, so_gio }
}

/** The decisions the current step offers. */
export function options(state) {
  if (state.status !== 'running') return []
  if (state.at === 'supplement') return ['bo-sung']
  if (state.at === 'issue') return ['tiep-tuc']
  return decisionsOf(state.shape, state.at)
}

/**
 * The run after `decision`, with `hoursUsed` working hours spent on the current step (a multiple of 0.5). A move the
 * step does not take returns the same run with `problem` set; the next accepted move clears it.
 */
export function step(state, decision, hoursUsed) {
  if (state.status !== 'running') return { ...state, problem: state.problem ?? NOT_HERE }
  if (!options(state).includes(decision)) return { ...state, problem: NOT_HERE }
  const timed = !UNTIMED.includes(decision)
  if (timed && !(isHours(hoursUsed) && Number.isInteger(hoursUsed * 2))) return { ...state, problem: BAD_HOURS }

  const here = current(state)
  const moved = {
    ...state,
    problem: null,
    turns: state.turns + 1,
    supplementFrom: decision === 'bo-sung' ? null : state.supplementFrom,
    branchTaken: state.branchTaken || decision === 'xac-minh',
    usedHours: timed ? state.usedHours + hoursUsed : state.usedHours,
    // An untimed move is logged too, with no hours, so the log shows the citizen's turn and the issuing.
    log: [...state.log, { ma: here.ma, ten: here.ten, vai: here.vai, decision, hours: timed ? hoursUsed : null, over: timed && hoursUsed > here.so_gio }],
  }
  const target = decision === 'bo-sung' ? state.supplementFrom
    : decision === 'tiep-tuc' ? stepAfter(state.shape, state.shape.signStep)
    : decisionTargets(state.shape, state.issues)[decision](state.at)
  const next = land(moved, target, state.at)
  return next.status === 'running' && next.turns >= MAX_TURNS ? { ...next, status: 'done', at: null, outcome: 'stuck', problem: CAPPED } : next
}

/**
 * The outcome and the hours of a run. `caseHours` is what the case may take: the steps' hours plus the branch hours
 * once the branch was taken, as tasks.js moves deadlineAt. `limitHours` is the legal deadline from flow-check, read when
 * drawing because its answer comes after the edit.
 */
export function summary(state, { limitHours = null } = {}) {
  const stepHours = state.shape ? state.shape.steps.reduce((sum, s) => sum + s.so_gio, 0) : 0
  return {
    outcome: state.outcome,
    text: OUTCOME_TEXT[state.outcome] ?? 'Chưa có kết cục',
    usedHours: state.usedHours,
    caseHours: stepHours + (state.branchTaken ? state.branch.so_gio : 0),
    limitHours,
  }
}

/**
 * The outcome line, or null while the run goes on. Only an approved case of a flow that passed the barrier is a success;
 * `hoursUnchecked` is a flow that publishes but whose deadline has no hours to compare with.
 */
export function outcomeLine(sum, passed, { hoursUnchecked = false } = {}) {
  if (!sum?.outcome) return null
  if (passed !== true && hoursUnchecked === true) return { tone: 'info', text: `${sum.text} (xuất bản được; thời hạn chưa quy ra giờ nên chưa so được số giờ)` }
  if (passed !== true) return { tone: 'warn', text: `${sum.text} (chỉ để xem, luồng chưa xuất bản được)` }
  return { tone: sum.outcome === 'approved' ? 'ok' : 'warn', text: sum.text }
}

/** The «Giờ đã dùng» box as step() takes it. An empty or unreadable box is NaN, which step refuses, never a silent 0. */
export const hoursFrom = (text) => (typeof text === 'string' && text.trim() !== '' ? Number(text) : NaN)

// current() has no role while the citizen supplements or the certificate is issued: neither is a clerk's step.
const NOT_A_CLERK = { supplement: 'Người dân', issue: 'Hệ thống cấp giấy' }

/** Who acts at the step, in words. A role the editor does not offer is the draft's own word, shown as typed. */
export function whoText(here) {
  if (!here) return ''
  if (here.vai === null) return NOT_A_CLERK[here.ma] ?? ''
  return ROLES[here.vai] ?? here.vai
}

const positive = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0
const late = (used, limit) => (used > limit ? `, quá hạn ${vnNumber(used - limit)} giờ` : '')

/**
 * The hours of a run, counted as the workshop's budget counts them: the main line against the legal deadline, and the
 * verification branch on a line of its own, against the national cap when there is one. Branch hours never join the
 * main line. `check` is flow-check's answer for this very draft, or null while it is out or when it `failed`.
 */
export function runHours(state, check, { failed = false } = {}) {
  const spent = (branch) => state.log.reduce((n, e) => n + ((e.ma === 'xac-minh') === branch && typeof e.hours === 'number' ? e.hours : 0), 0)
  const main = spent(false)
  const declared = `các bước khai ${vnNumber(state.shape ? state.shape.steps.reduce((n, s) => n + s.so_gio, 0) : 0)} giờ`
  const limit = check?.limitHours
  // Without an answer the deadline is not known yet, which is not the same as a deadline that has no hours.
  const unknown = check ? null : failed ? 'chưa kiểm được luồng nên chưa so được' : 'đang kiểm luồng nên chưa so được'
  const lines = [unknown ? { id: 'main', tone: 'info', text: `Đường chính: đã dùng ${vnNumber(main)} giờ; ${declared}; ${unknown} với thời hạn` }
    : positive(limit)
    ? { id: 'main', tone: main > limit ? 'warn' : 'info', text: `Đường chính: đã dùng ${vnNumber(main)} / ${vnNumber(limit)} giờ${late(main, limit)}; ${declared}` }
    : { id: 'main', tone: 'info', text: `Đường chính: đã dùng ${vnNumber(main)} giờ; ${declared}; thời hạn chưa quy ra giờ được` }]
  if (!state.branch) return lines
  if (!state.branchTaken) return [...lines, { id: 'branch', tone: 'info', text: 'Khi xác minh: hồ sơ này chưa đi nhánh xác minh' }]
  const extra = spent(true)
  if (unknown) return [...lines, { id: 'branch', tone: 'info', text: `Khi xác minh: thêm ${vnNumber(extra)} giờ; ${unknown} với giới hạn` }]
  const cap = check?.branchLimitHours
  if (!positive(cap)) return [...lines, { id: 'branch', tone: 'info', text: `Khi xác minh: thêm ${vnNumber(extra)} giờ, không tính vào thời hạn đường chính` }]
  const both = main + extra
  return [...lines, { id: 'branch', tone: both > cap ? 'warn' : 'info', text: `Khi xác minh: đã dùng ${vnNumber(both)} / ${vnNumber(cap)} giờ${late(both, cap)}` }]
}

const HOLDER_SAMPLE = { holderName: 'Nguyễn Văn A', holderBirthDate: '1990-01-01' }
const TYPE_SAMPLE = { string: 'Giá trị mẫu', long: 1, date: '1990-01-01' }

/**
 * Sample values for the form fieldsAsForm builds. It turns a file field into a string one, so only `fileFields` tells
 * them apart; the trial run never uploads, a file field gets a made-up file name.
 */
export function sampleValues(form, fileFields) {
  const files = new Set(fileFields)
  return Object.fromEntries(form.map((f) => {
    if (Object.hasOwn(HOLDER_SAMPLE, f.id)) return [f.id, HOLDER_SAMPLE[f.id]]
    if (files.has(f.id)) return [f.id, 'tep-mau.pdf']
    if (f.type === 'enum') return [f.id, f.enumValues?.[0]?.id ?? '']
    return [f.id, Object.hasOwn(TYPE_SAMPLE, f.type) ? TYPE_SAMPLE[f.type] : '']
  }))
}

/** Changes exactly when the run would walk a different flow, so a run is restarted only then. */
export const runKey = (draft) => JSON.stringify([draft?.['x:flow'] ?? null, draft?.['x:xacMinh'] ?? null, draft?.['x:issuesCertificate'] === true])
