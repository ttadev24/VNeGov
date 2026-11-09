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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BO_NO_FLOW } from './roles.js'
import { flowShape, decisionsOf, decisionTargets, start, options, step as move, summary, outcomeLine, sampleValues, runKey, hoursFrom, runHours, whoText, DECISION_TEXT, MAX_TURNS } from './flowSim.js'

const step = (ma, vai) => ({ ma, ten: ma, vai, so_gio: 1 })
const DEFAULT = [step('tiep-nhan', 'mot-cua'), step('tham-dinh', 'cong-chuc'), step('ky', 'lanh-dao')]
const SIX = [step('nhan', 'mot-cua'), step('kiem-tra', 'cong-chuc'), step('tham-dinh', 'cong-chuc'), step('trinh-ky', 'lanh-dao'), step('ky', 'lanh-dao'), step('tra', 'mot-cua')]

// The same cases as SIM_CASES in app/server/flow.test.js (web code may not import the server): change both together.
const SIM_CASES = [
  {
    name: 'default flow with a branch, issuing a certificate',
    flow: DEFAULT,
    xacMinh: { vai: 'cong-chuc', so_gio: 8 },
    issues: true,
    routes: {
      'tiep-nhan': [['chuyen-tiep', 'ai-notes']],
      'tham-dinh': [['chuyen-tiep', 'ky'], ['tra-ve', 'tiep-nhan'], ['tra-lai', 'supplement'], ['tu-choi', 'end-rejected'], ['xac-minh', 'xac-minh']],
      ky: [['duyet', 'issue'], ['tra-ve', 'tham-dinh']],
      'tra-ket-qua': [['da-tra', 'end-approved']],
      'xac-minh': [['xong', 'ky']],
    },
  },
  {
    name: 'default flow without a branch or a certificate',
    flow: DEFAULT,
    xacMinh: null,
    issues: false,
    routes: {
      'tiep-nhan': [['chuyen-tiep', 'ai-notes']],
      'tham-dinh': [['chuyen-tiep', 'ky'], ['tra-ve', 'tiep-nhan'], ['tra-lai', 'supplement'], ['tu-choi', 'end-rejected']],
      ky: [['duyet', 'tra-ket-qua'], ['tra-ve', 'tham-dinh']],
      'tra-ket-qua': [['da-tra', 'end-approved']],
    },
  },
  {
    name: 'six steps with the branch on tham-dinh, no certificate',
    flow: SIX,
    xacMinh: { vai: 'cong-chuc', so_gio: 2, buoc: 'tham-dinh' },
    issues: false,
    routes: {
      nhan: [['chuyen-tiep', 'ai-notes']],
      'kiem-tra': [['chuyen-tiep', 'tham-dinh'], ['tra-ve', 'nhan'], ['tra-lai', 'supplement'], ['tu-choi', 'end-rejected']],
      'tham-dinh': [['chuyen-tiep', 'trinh-ky'], ['tra-ve', 'kiem-tra'], ['tra-lai', 'supplement'], ['tu-choi', 'end-rejected'], ['xac-minh', 'xac-minh']],
      'trinh-ky': [['chuyen-tiep', 'ky'], ['tra-ve', 'tham-dinh']],
      ky: [['duyet', 'tra'], ['tra-ve', 'trinh-ky']],
      tra: [['da-tra', 'end-approved']],
      'xac-minh': [['xong', 'trinh-ky']],
    },
  },
]

test('decisionsOf and decisionTargets route every step of the shared cases', () => {
  for (const { name, flow, xacMinh, issues, routes } of SIM_CASES) {
    const shape = flowShape(flow, xacMinh)
    const targets = decisionTargets(shape, issues)
    const codes = [...shape.steps.map((s) => s.ma), ...(xacMinh ? ['xac-minh'] : [])]
    assert.deepEqual(Object.keys(routes), codes, name)
    for (const ma of codes) {
      assert.deepEqual(decisionsOf(shape, ma), routes[ma].map(([d]) => d), `${name}: ${ma}`)
      for (const [d, to] of routes[ma]) assert.equal(targets[d](ma), to, `${name}: ${ma} ${d}`)
    }
  }
})

const timed = (ma, vai, so_gio) => ({ ma, ten: `Bước ${ma}`, vai, so_gio })
const FLOW = [timed('tiep-nhan', 'mot-cua', 2), timed('tham-dinh', 'cong-chuc', 4), timed('ky', 'lanh-dao', 2)]
const DRAFT = { name: 'Thủ tục thử', 'x:flow': FLOW, 'x:xacMinh': { vai: 'cong-chuc', so_gio: 8 }, 'x:issuesCertificate': true }

/** Plays [decision, hours] moves from the start of the draft, failing on any refused move. */
function play(draft, moves) {
  let state = start(draft)
  for (const [decision, hours] of moves) {
    state = move(state, decision, hours)
    assert.equal(state.problem, null, `${decision}: ${state.problem}`)
  }
  return state
}

test('start tells the Bộ role, who cannot save, that a Sở designer must save the draft; other reasons stay the same', () => {
  for (const draft of [{ name: 'x' }, { 'x:flow': [] }]) {
    const state = start(draft, { readOnly: true })
    assert.equal(state.status, 'refused')
    assert.equal(state.problem, BO_NO_FLOW)
    assert.equal(start(draft, { readOnly: false }).problem, start(draft).problem)
  }
  const unsigned = { 'x:flow': [timed('a', 'mot-cua', 1), timed('b', 'cong-chuc', 1)] }
  assert.equal(start(unsigned, { readOnly: true }).problem, start(unsigned).problem)
  assert.equal(start({ 'x:flow': FLOW }, { readOnly: true }).status, 'running')
})

test('start refuses a draft it cannot walk, with the reason and no decisions', () => {
  const cases = [
    [{ name: 'x' }, 'Bản nháp chưa có luồng xử lý; lưu nháp để có luồng mặc định'],
    [{ 'x:flow': [] }, 'Bản nháp chưa có luồng xử lý; lưu nháp để có luồng mặc định'],
    [{ 'x:flow': [FLOW[0], null, FLOW[2]] }, 'Bước 2 chưa hợp lệ; sửa ở cột Thủ tục'],
    [{ 'x:flow': [FLOW[0], { ...FLOW[1], ma: '' }, FLOW[2]] }, 'Bước 2 chưa hợp lệ; sửa ở cột Thủ tục'],
    [{ 'x:flow': [{ ...FLOW[0], ma: 7 }, FLOW[1], FLOW[2]] }, 'Bước 1 chưa hợp lệ; sửa ở cột Thủ tục'],
    [{ 'x:flow': [FLOW[0], { ...FLOW[1], so_gio: '4' }, FLOW[2]] }, 'Bước 2 chưa hợp lệ; sửa ở cột Thủ tục'],
    [{ 'x:flow': [FLOW[0], FLOW[1], { ...FLOW[2], so_gio: -1 }] }, 'Bước 3 chưa hợp lệ; sửa ở cột Thủ tục'],
    [{ 'x:flow': [timed('a', 'mot-cua', 1), timed('a', 'cong-chuc', 1), timed('ky', 'lanh-dao', 1)] }, 'Hai bước cùng mã "a"; sửa ở cột Thủ tục'],
    [{ 'x:flow': [timed('a', 'mot-cua', 1), timed('b', 'cong-chuc', 1)] }, 'Luồng chưa có bước Lãnh đạo ký duyệt nên không chạy thử được'],
  ]
  for (const [draft, problem] of cases) {
    const state = start(draft)
    assert.equal(state.problem, problem, JSON.stringify(draft))
    assert.equal(state.status, 'refused')
    assert.deepEqual(options(state), [])
    assert.equal(move(state, 'chuyen-tiep', 1).status, 'refused')
  }
})

test('one full run passes every kind of step and adds the branch hours once', () => {
  let state = start(DRAFT)
  assert.equal(state.problem, null)
  assert.equal(state.status, 'running')
  assert.equal(state.at, 'tiep-nhan')
  assert.deepEqual(options(state), ['chuyen-tiep'])

  state = move(state, 'chuyen-tiep', 2)
  assert.equal(state.at, 'tham-dinh', 'the AI notes are skipped')
  state = move(state, 'tra-lai', 1)
  assert.equal(state.at, 'supplement')
  assert.deepEqual(options(state), ['bo-sung'])
  state = move(state, 'bo-sung')
  assert.equal(state.at, 'tham-dinh', 'the supplement goes back to the step that asked')
  assert.equal(state.usedHours, 3, 'the citizen time does not count')
  state = move(state, 'xac-minh', 3)
  assert.equal(state.at, 'xac-minh')
  assert.deepEqual(options(state), ['xong'])
  state = move(state, 'xong', 8)
  assert.equal(state.at, 'ky')
  state = move(state, 'duyet', 2)
  assert.equal(state.at, 'issue')
  assert.deepEqual(options(state), ['tiep-tuc'])
  state = move(state, 'tiep-tuc')
  assert.equal(state.at, 'tra-ket-qua')
  state = move(state, 'da-tra', 0)
  assert.equal(state.problem, null)
  assert.equal(state.status, 'done')
  assert.deepEqual(options(state), [])

  const sum = summary(state)
  assert.equal(sum.outcome, 'approved')
  assert.equal(sum.text, 'Đã trả kết quả')
  assert.equal(sum.usedHours, 16)
  assert.equal(sum.caseHours, 16)
  assert.equal(sum.limitHours, null)
  assert.equal(summary(state, { limitHours: 24 }).limitHours, 24)

  assert.deepEqual(state.log, [
    { ma: 'tiep-nhan', ten: 'Bước tiep-nhan', vai: 'mot-cua', decision: 'chuyen-tiep', hours: 2, over: false },
    { ma: 'tham-dinh', ten: 'Bước tham-dinh', vai: 'cong-chuc', decision: 'tra-lai', hours: 1, over: false },
    // The citizen's supplement and the issuing are logged too, with no hours: they are part of the case's way.
    { ma: 'supplement', ten: 'Bổ sung hồ sơ', vai: null, decision: 'bo-sung', hours: null, over: false },
    { ma: 'tham-dinh', ten: 'Bước tham-dinh', vai: 'cong-chuc', decision: 'xac-minh', hours: 3, over: false },
    { ma: 'xac-minh', ten: 'Xác minh', vai: 'cong-chuc', decision: 'xong', hours: 8, over: false },
    { ma: 'ky', ten: 'Bước ky', vai: 'lanh-dao', decision: 'duyet', hours: 2, over: false },
    { ma: 'issue', ten: 'Cấp giấy', vai: null, decision: 'tiep-tuc', hours: null, over: false },
    { ma: 'tra-ket-qua', ten: 'Trả kết quả', vai: 'mot-cua', decision: 'da-tra', hours: 0, over: false },
  ])
})

test('the branch hours count only once the branch is taken, and only once', () => {
  const direct = play(DRAFT, [['chuyen-tiep', 2], ['chuyen-tiep', 4], ['duyet', 2], ['tiep-tuc'], ['da-tra', 0]])
  assert.equal(summary(direct).caseHours, 8)
  const twice = play(DRAFT, [['chuyen-tiep', 2], ['xac-minh', 1], ['xong', 1], ['tra-ve', 1], ['xac-minh', 1], ['xong', 1]])
  assert.equal(summary(twice).caseHours, 16)
  assert.equal(summary(twice).outcome, null)
  assert.equal(summary(twice).text, 'Chưa có kết cục')
})

test('a refusal ends the run as rejected', () => {
  const state = play(DRAFT, [['chuyen-tiep', 2], ['tu-choi', 1]])
  assert.equal(state.status, 'done')
  assert.deepEqual(options(state), [])
  const sum = summary(state)
  assert.equal(sum.outcome, 'rejected')
  assert.equal(sum.text, 'Bị từ chối')
  assert.equal(sum.usedHours, 3)
})

test('a step that takes longer than its hours is marked over', () => {
  const state = play(DRAFT, [['chuyen-tiep', 2], ['chuyen-tiep', 5]])
  assert.deepEqual(state.log.map((l) => l.over), [false, true])
  assert.equal(play(DRAFT, [['chuyen-tiep', 2.5]]).log[0].over, true)
})

test('a wrong hours value or decision keeps the state and says why; the next good move clears it', () => {
  const before = start(DRAFT)
  for (const hours of [0.3, -1, Number.NaN, Infinity, '2', undefined]) {
    const after = move(before, 'chuyen-tiep', hours)
    assert.equal(after.problem, 'Giờ đã dùng phải là số không âm, bội của 0,5', String(hours))
    assert.deepEqual({ ...after, problem: null }, before)
    assert.deepEqual(options(after), ['chuyen-tiep'], 'the decisions stay offered')
  }
  const wrong = move(before, 'duyet', 1)
  assert.equal(wrong.problem, 'Quyết định này không có ở bước hiện tại')
  assert.deepEqual({ ...wrong, problem: null }, before)
  assert.equal(move(wrong, 'chuyen-tiep', 0.5).problem, null)
  assert.equal(move(before, 'bo-sung').problem, 'Quyết định này không có ở bước hiện tại')
  assert.equal(move(play(DRAFT, [['chuyen-tiep', 2], ['tu-choi', 1]]), 'chuyen-tiep', 1).problem, 'Quyết định này không có ở bước hiện tại')
})

test('a run stops after the turn limit and takes no further move', () => {
  assert.equal(MAX_TURNS, 200)
  let state = start(DRAFT)
  for (let i = 0; i < MAX_TURNS / 2 - 1; i++) state = move(move(state, 'chuyen-tiep', 0), 'tra-ve', 0)
  assert.equal(state.problem, null)
  state = move(move(state, 'chuyen-tiep', 0), 'tra-ve', 0)
  assert.equal(state.turns, MAX_TURNS)
  assert.equal(state.problem, 'Đã đi quá 200 lượt; chạy lại từ đầu')
  assert.equal(state.status, 'done')
  assert.deepEqual(options(state), [])
  const later = move(state, 'chuyen-tiep', 0)
  assert.equal(later.turns, MAX_TURNS)
  assert.equal(later.problem, 'Đã đi quá 200 lượt; chạy lại từ đầu')
  assert.notEqual(summary(later).outcome, 'approved')
})

test('a red flow whose first step signs still starts, and a missing target stops it as stuck', () => {
  const draft = { 'x:flow': [timed('ky', 'lanh-dao', 1), timed('xu-ly', 'cong-chuc', 1), timed('tra', 'mot-cua', 0)] }
  const state = start(draft)
  assert.equal(state.problem, null)
  assert.equal(state.at, 'ky')
  assert.deepEqual(options(state), ['duyet', 'tra-ve'])
  const stuck = move(state, 'tra-ve', 1)
  assert.equal(stuck.problem, 'Luồng không đi tiếp được từ bước này')
  assert.equal(stuck.status, 'done')
  assert.deepEqual(options(stuck), [])
  assert.equal(summary(stuck).outcome, 'stuck')
  assert.equal(stuck.log.length, 1, 'the move that got stuck is still logged')
})

test('every missing target is stuck and never approved', () => {
  // Steps after the sign step are only da-tra, so a flow whose sign step leads nowhere after issuing is stuck.
  const flow = [timed('tra-ket-qua', 'mot-cua', 0), timed('xu-ly', 'cong-chuc', 1), timed('ky', 'lanh-dao', 1)]
  const issued = play({ 'x:flow': flow, 'x:issuesCertificate': true }, [['chuyen-tiep', 0], ['chuyen-tiep', 1], ['duyet', 1]])
  const stuck = move(issued, 'tiep-tuc')
  assert.equal(stuck.problem, 'Luồng không đi tiếp được từ bước này')
  assert.equal(summary(stuck).outcome, 'stuck')
  assert.deepEqual(options(stuck), [])
  const plain = move(play({ 'x:flow': flow }, [['chuyen-tiep', 0], ['chuyen-tiep', 1]]), 'duyet', 1)
  assert.equal(plain.problem, 'Luồng không đi tiếp được từ bước này')
  assert.equal(summary(plain).outcome, 'stuck')
})

test('a branch with unusable hours or no record is treated as no branch', () => {
  for (const xacMinh of ['co', { vai: 'cong-chuc', so_gio: '8' }, { vai: 'cong-chuc', so_gio: -2 }]) {
    const state = start({ ...DRAFT, 'x:xacMinh': xacMinh })
    assert.equal(state.problem, null)
    assert.deepEqual(options(move(state, 'chuyen-tiep', 2)), ['chuyen-tiep', 'tra-ve', 'tra-lai', 'tu-choi'], JSON.stringify(xacMinh))
  }
})

test('outcomeLine is ok only for an approved run of a flow that passed the barrier', () => {
  const approved = summary(play(DRAFT, [['chuyen-tiep', 2], ['chuyen-tiep', 4], ['duyet', 2], ['tiep-tuc'], ['da-tra', 0]]))
  const rejected = summary(play(DRAFT, [['chuyen-tiep', 2], ['tu-choi', 4]]))
  assert.deepEqual(outcomeLine(approved, true), { tone: 'ok', text: 'Đã trả kết quả' })
  for (const passed of [false, null, undefined, 'true']) {
    const line = outcomeLine(approved, passed)
    assert.equal(line.tone, 'warn', String(passed))
    assert.match(line.text, /^Đã trả kết quả/)
    assert.match(line.text, /chỉ để xem, luồng chưa xuất bản được/)
  }
  assert.equal(outcomeLine(rejected, true).tone, 'warn')
  assert.equal(outcomeLine(rejected, true).text, 'Bị từ chối')
  assert.match(outcomeLine(rejected, false).text, /chỉ để xem, luồng chưa xuất bản được/)
  assert.equal(outcomeLine(summary(start(DRAFT)), true), null, 'no outcome line while the run is going')
})

test('outcomeLine for a deadline without hours says publishing is allowed, never «chưa xuất bản được»', () => {
  const approved = summary(play(DRAFT, [['chuyen-tiep', 2], ['chuyen-tiep', 4], ['duyet', 2], ['tiep-tuc'], ['da-tra', 0]]))
  const note = ' (xuất bản được; thời hạn chưa quy ra giờ nên chưa so được số giờ)'
  assert.deepEqual(outcomeLine(approved, false, { hoursUnchecked: true }), { tone: 'info', text: `Đã trả kết quả${note}` })
  assert.deepEqual(outcomeLine(summary(play(DRAFT, [['chuyen-tiep', 2], ['tu-choi', 4]])), false, { hoursUnchecked: true }), { tone: 'info', text: `Bị từ chối${note}` })
  assert.deepEqual(outcomeLine(approved, true, { hoursUnchecked: true }), { tone: 'ok', text: 'Đã trả kết quả' })
})

test('runHours while the check is out or has failed says so, not that the deadline has no hours', () => {
  const run = play(DRAFT, [['chuyen-tiep', 2], ['xac-minh', 4], ['xong', 1]])
  assert.deepEqual(runHours(run, null), [
    { id: 'main', tone: 'info', text: 'Đường chính: đã dùng 6 giờ; các bước khai 8 giờ; đang kiểm luồng nên chưa so được với thời hạn' },
    { id: 'branch', tone: 'info', text: 'Khi xác minh: thêm 1 giờ; đang kiểm luồng nên chưa so được với giới hạn' },
  ])
  assert.deepEqual(runHours(run, null, { failed: true }), [
    { id: 'main', tone: 'info', text: 'Đường chính: đã dùng 6 giờ; các bước khai 8 giờ; chưa kiểm được luồng nên chưa so được với thời hạn' },
    { id: 'branch', tone: 'info', text: 'Khi xác minh: thêm 1 giờ; chưa kiểm được luồng nên chưa so được với giới hạn' },
  ])
})

test('sampleValues fills every field by type, the holder fields with the sample person', () => {
  const form = [
    { id: 'holderName', type: 'string' },
    { id: 'holderBirthDate', type: 'date' },
    { id: 'diaChi', type: 'string' },
    { id: 'soNguoi', type: 'long' },
    { id: 'ngay', type: 'date' },
    { id: 'loai', type: 'enum', enumValues: [{ id: 'mot', name: 'mot' }, { id: 'hai', name: 'hai' }] },
    { id: 'trong', type: 'enum', enumValues: [] },
    { id: 'banSao', type: 'string' },
  ]
  assert.deepEqual(sampleValues(form, ['banSao']), {
    holderName: 'Nguyễn Văn A',
    holderBirthDate: '1990-01-01',
    diaChi: 'Giá trị mẫu',
    soNguoi: 1,
    ngay: '1990-01-01',
    loai: 'mot',
    trong: '',
    banSao: 'tep-mau.pdf',
  })
  assert.deepEqual(sampleValues([], []), {})
})

test('runKey follows the flow, the branch and the certificate, not the name', () => {
  const key = runKey(DRAFT)
  assert.equal(runKey({ ...DRAFT, name: 'Tên khác' }), key)
  assert.notEqual(runKey({ ...DRAFT, 'x:flow': [...FLOW, timed('tra', 'mot-cua', 0)] }), key)
  assert.notEqual(runKey({ ...DRAFT, 'x:flow': [FLOW[0], { ...FLOW[1], so_gio: 5 }, FLOW[2]] }), key)
  assert.notEqual(runKey({ ...DRAFT, 'x:xacMinh': { ...DRAFT['x:xacMinh'], buoc: 'tham-dinh' } }), key)
  assert.notEqual(runKey({ ...DRAFT, 'x:issuesCertificate': false }), key)
})

test('DECISION_TEXT names every decision the run can offer', () => {
  for (const d of ['chuyen-tiep', 'tra-ve', 'tra-lai', 'tu-choi', 'xac-minh', 'xong', 'duyet', 'da-tra', 'bo-sung', 'tiep-tuc']) {
    assert.equal(typeof DECISION_TEXT[d], 'string', d)
    assert.ok(DECISION_TEXT[d].length > 0, d)
  }
})

test('hoursFrom reads the hours box as step takes it: an empty or unreadable box is never 0', () => {
  assert.equal(hoursFrom('2'), 2)
  assert.equal(hoursFrom(' 1.5 '), 1.5)
  assert.equal(hoursFrom('0'), 0)
  assert.ok(Number.isNaN(hoursFrom('')))
  assert.ok(Number.isNaN(hoursFrom('   ')))
  assert.ok(Number.isNaN(hoursFrom('1,5')))
  assert.ok(Number.isNaN(hoursFrom(undefined)))
})

test('whoText names who acts in words, never a code or null', () => {
  assert.equal(whoText({ ma: 'nhan', vai: 'mot-cua' }), 'Một cửa')
  assert.equal(whoText({ ma: 'tham-dinh', vai: 'cong-chuc' }), 'Công chức')
  assert.equal(whoText({ ma: 'ky', vai: 'lanh-dao' }), 'Lãnh đạo')
  assert.equal(whoText({ ma: 'supplement', vai: null }), 'Người dân')
  assert.equal(whoText({ ma: 'issue', vai: null }), 'Hệ thống cấp giấy')
  // A red flow may carry a role the editor does not offer: it is the draft's own word, shown as typed.
  assert.equal(whoText({ ma: 'x', vai: 'ke-toan' }), 'ke-toan')
  assert.equal(whoText(null), '')
})

test('runHours counts the main line against the deadline and the branch on its own, as the budget does', () => {
  const check = { limitHours: 7.5, branchLimitHours: null }
  // Main line 2 + 6 + 2 + 3.5 = 13.5 h over a 7.5 h deadline; the 2 h spent verifying never join it.
  const branched = play(DRAFT, [['chuyen-tiep', 2], ['xac-minh', 6], ['xong', 2], ['duyet', 2], ['tiep-tuc'], ['da-tra', 3.5]])
  assert.deepEqual(runHours(branched, check), [
    { id: 'main', tone: 'warn', text: 'Đường chính: đã dùng 13,5 / 7,5 giờ, quá hạn 6 giờ; các bước khai 8 giờ' },
    { id: 'branch', tone: 'info', text: 'Khi xác minh: thêm 2 giờ, không tính vào thời hạn đường chính' },
  ])
  // With a national cap the branch line sets main and branch together against it, like the budget's branch line.
  assert.deepEqual(runHours(branched, { limitHours: 24, branchLimitHours: 20 }), [
    { id: 'main', tone: 'info', text: 'Đường chính: đã dùng 13,5 / 24 giờ; các bước khai 8 giờ' },
    { id: 'branch', tone: 'info', text: 'Khi xác minh: đã dùng 15,5 / 20 giờ' },
  ])
  assert.equal(runHours(branched, { limitHours: 24, branchLimitHours: 15 })[1].text, 'Khi xác minh: đã dùng 15,5 / 15 giờ, quá hạn 0,5 giờ')
  assert.equal(runHours(branched, { limitHours: 24, branchLimitHours: 15 })[1].tone, 'warn')

  const direct = play(DRAFT, [['chuyen-tiep', 2]])
  assert.deepEqual(runHours(direct, check), [
    { id: 'main', tone: 'info', text: 'Đường chính: đã dùng 2 / 7,5 giờ; các bước khai 8 giờ' },
    { id: 'branch', tone: 'info', text: 'Khi xác minh: hồ sơ này chưa đi nhánh xác minh' },
  ])
  const plain = play({ ...DRAFT, 'x:xacMinh': undefined }, [['chuyen-tiep', 2]])
  assert.deepEqual(runHours(plain, check).map((l) => l.id), ['main'])
  for (const limitHours of [null, 0, -1, NaN, '24']) {
    assert.equal(runHours(plain, { limitHours })[0].text, 'Đường chính: đã dùng 2 giờ; các bước khai 8 giờ; thời hạn chưa quy ra giờ được')
  }
})
