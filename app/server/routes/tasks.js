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
import { HttpError, toVariables, describe } from '../forms.js'
import { FLOW_ROLES } from '../layers.js'
import { loadWorkCalendar } from '../workHours.js'
import { stepDue, clockOf, shiftedDeadline, addBranchHours } from '../deadlines.js'

const enc = encodeURIComponent
// The fixed spine (layers.js flowErrors): each step's task key, its role and its decisions.
const STEPS = {
  'tiep-nhan': { role: 'mot-cua', decisions: ['tiep-nhan', 'tra-lai'] },
  'tham-dinh': { role: 'cong-chuc', decisions: ['chuyen-ky', 'xac-minh', 'tra-lai', 'tu-choi'] },
  'xac-minh': { role: 'cong-chuc', decisions: ['xong'] },
  ky: { role: 'lanh-dao', decisions: ['duyet', 'tra-ve'] },
  'tra-ket-qua': { role: 'mot-cua', decisions: ['da-tra'] },
}
export const STAFF_STEPS = Object.keys(STEPS)
const NEEDS_REASON = ['tra-lai', 'tu-choi', 'tra-ve', 'xong']
const MAX_REASON = 500
// A send-back clears an approval left by a failed issue (BPMN notIssued returns to ky), so the case reads as undecided again.
const RESULT = { ky: { duyet: 'duyet', 'tra-ve': '' }, 'tham-dinh': { 'tu-choi': 'tu-choi' } }
const parseNotes = (json) => { try { return JSON.parse(json) } catch { return [] } }
const byName = (vars) => Object.fromEntries(vars.map((x) => [x.name, x.value]))

export default async function taskRoutes(app, { gw, bffToken, catalog: { startForm }, calendar = loadWorkCalendar(), now = () => new Date() }) {
  const taskForm = async (svc, taskId) => (await gw(svc, `/workflow/form/form-data?taskId=${enc(taskId)}`)).formProperties

  // A citizen handles only the supplement task assigned to them; staff only a step of a request filed to their own ward,
  // with one of their roles among the task's candidate groups. The ward is the process variable set by the BFF at filing,
  // never api.requests.ward_code (user-writable).
  const inWard = (user, wardCode) => !!user.wardCode && wardCode === user.wardCode

  async function allowedTask(svc, user, taskId) {
    const task = await gw(svc, `/workflow/runtime/tasks/${enc(taskId)}`)
    const vars = await gw(svc, `/workflow/runtime/process-instances/${enc(task.processInstanceId)}/variables`)
    if (task.taskDefinitionKey === 'supplement' && task.assignee === user.username) return { task, vars }
    if (STEPS[task.taskDefinitionKey] && inWard(user, byName(vars).wardCode)) {
      const links = await gw(svc, `/workflow/runtime/tasks/${enc(taskId)}/identitylinks`)
      if (links.some((l) => l.type === 'candidate' && FLOW_ROLES.includes(l.group) && user.roles.includes(l.group))) return { task, vars }
    }
    throw new HttpError(403, 'Bạn không có quyền xử lý việc này')
  }

  // The step's own hours come from `flow` (the branch has its own), and it is never due after the case.
  function clockOfTask(task, v) {
    const flow = JSON.parse(v.flow)
    const key = task.taskDefinitionKey
    const hours = key === 'xac-minh' ? flow.xacMinh?.so_gio : flow.buoc.find((s) => s.ma === key)?.so_gio
    // The hand-over step that the BPMN adds when the flow has none carries no hours: it is due with the case.
    const due = stepDue({ createdAt: new Date(task.createTime), hours: hours ?? 0, deadlineAt: new Date(v.deadlineAt) }, calendar)
    return clockOf({ now: now(), due }, calendar)
  }

  app.get('/api/tasks', async (req) => {
    const svc = await bffToken()
    const query = (body) => gw(svc, '/workflow/query/tasks', { method: 'POST', body: { ...body, includeProcessVariables: true, size: 100 } })
    const { username, wardCode } = req.user
    const roles = req.user.roles.filter((r) => FLOW_ROLES.includes(r))
    const [mine, ward] = await Promise.all([
      query({ assignee: username, taskDefinitionKey: 'supplement' }),
      // Flowable 7.1 ignores unknown body fields (`candidateGroups` returns every task), so the name must be candidateGroupIn.
      roles.length && wardCode ? query({ candidateGroupIn: roles,
        processInstanceVariables: [{ name: 'wardCode', value: wardCode, operation: 'equals', type: 'string' }] }) : { data: [] },
    ])
    // The same rule as allowedTask, applied again to what Flowable returned; the spine fixes each step's candidate group.
    // Tasks of definitions from before the three roles (key `review`, group `officer`) match no step and are left out.
    return [...new Map([...mine.data, ...ward.data].map((t) => [t.id, t])).values()].flatMap((t) => {
      const v = byName(t.variables ?? [])
      const step = STEPS[t.taskDefinitionKey]
      const visible = t.taskDefinitionKey === 'supplement' ? t.assignee === username : !!step && roles.includes(step.role) && inWard(req.user, v.wardCode)
      if (!visible) return []
      // The citizen's own time does not count against the office, so a supplement carries no clock.
      const clock = step ? clockOfTask(t, v) : { due: null, remainingHours: null, state: null }
      return [{ id: t.id, name: t.name, taskDefinitionKey: t.taskDefinitionKey, createTime: t.createTime, title: v.title,
        processInstanceId: t.processInstanceId, initiator: v.initiator, wardCode: v.wardCode, serviceCode: v.serviceCode,
        due: clock.due, remainingHours: clock.remainingHours, clock: clock.state }]
    })
  })

  app.get('/api/tasks/:id', async (req) => {
    const svc = await bffToken()
    const { task, vars } = await allowedTask(svc, req.user, req.params.id)
    const [form, pi] = await Promise.all([
      taskForm(svc, task.id),
      gw(svc, `/workflow/runtime/process-instances/${enc(task.processInstanceId)}`),
    ])
    // Flowable returns date variables as ISO datetimes; people and forms want the day.
    const plain = vars.map((x) => (x.type === 'date' && x.value ? { ...x, value: String(x.value).slice(0, 10) } : x))
    const v = byName(plain)
    const key = task.taskDefinitionKey
    return {
      id: task.id,
      taskDefinitionKey: key,
      name: task.name,
      process: pi.processDefinitionName,
      initiator: v.initiator,
      wardCode: v.wardCode,
      serviceCode: v.serviceCode,
      form: form.map((p) => ({ ...p, value: p.value ?? v[p.id] ?? '' })),
      details: describe(await startForm(svc, pi.processDefinitionId), plain),
      // Each goes only to the step that acts on it; the citizen's supplement task gets none.
      issueError: (key === 'ky' && v.issueError) || null,
      lastComment: v.comment || null,
      returnReason: (key === 'tham-dinh' && v.decision === 'tra-ve' && v.comment) || null,
      aiNotes: key === 'tham-dinh' && v.aiNotes ? parseNotes(v.aiNotes) : [],
    }
  })

  // Checks a staff decision against its step and the case; returns the process variables the decision adds.
  function decisionVariables(user, key, v, values) {
    const { decision } = values
    const flow = JSON.parse(v.flow)
    if (!STEPS[key].decisions.includes(decision) || (decision === 'xac-minh' && !flow.xacMinh)) throw new HttpError(400, 'Quyết định không hợp lệ')
    const reason = typeof values.comment === 'string' ? values.comment.trim() : ''
    if (NEEDS_REASON.includes(decision) && !reason) throw new HttpError(400, 'Cần ghi lý do')
    if (NEEDS_REASON.includes(decision) && reason.length > MAX_REASON) throw new HttpError(400, `Lý do tối đa ${MAX_REASON} ký tự`)
    if (key === 'ky' && v['tham-dinh_by'] === user.username) throw new HttpError(403, 'Không được ký hồ sơ do chính mình thẩm định')
    const result = RESULT[key]?.[decision]
    return [
      // The gateway after `supplement` sends the case back to the step that asked for it.
      ...(decision === 'tra-lai' ? [{ name: 'supplementFrom', type: 'string', value: key }] : []),
      ...(result !== undefined ? [{ name: 'result', type: 'string', value: result }] : []),
      // The branch adds its hours once; a later round of appraisal does not add them again.
      ...(decision === 'xac-minh' && !v.xac_minh_da_cong ? [
        { name: 'deadlineAt', type: 'string', value: addBranchHours(new Date(v.deadlineAt), flow.xacMinh.so_gio, calendar).toISOString() },
        { name: 'xac_minh_da_cong', type: 'boolean', value: true },
      ] : []),
    ]
  }

  async function completeTask(svc, user, task, v, values = {}) {
    const key = task.taskDefinitionKey
    const extra = STEPS[key] ? decisionVariables(user, key, v, values) : []
    const given = toVariables(await taskForm(svc, task.id), values)
    // Moving on without a comment clears the reason of an earlier return.
    const comment = STEPS[key] && !given.some((x) => x.name === 'comment') ? [{ name: 'comment', type: 'string', value: '' }] : []
    // The citizen's time on a supplement does not count; a process started before M04 has no deadline to move.
    const shifted = key === 'supplement' && v.deadlineAt
      ? [{ name: 'deadlineAt', type: 'string', value: shiftedDeadline(new Date(v.deadlineAt), new Date(task.createTime), now(), calendar).toISOString() }]
      : []
    const by = `${key}_by`
    // The name and position print on the certificate this officer approves.
    const who = [
      { name: by, type: 'string', value: user.username },
      ...(user.name ? [{ name: `${by}_name`, type: 'string', value: user.name }] : []),
      ...(user.title ? [{ name: `${by}_title`, type: 'string', value: user.title }] : []),
    ]
    const variables = [...given, ...comment, ...who, ...extra, ...shifted]
    await gw(svc, `/workflow/runtime/tasks/${enc(task.id)}`, { method: 'POST', body: { action: 'complete', variables } })
  }

  app.post('/api/tasks/:id', async (req) => {
    const svc = await bffToken()
    // Body: { values } (any task) or { decision, comment } (a staff step).
    const body = req.body ?? {}
    const { task, vars } = await allowedTask(svc, req.user, req.params.id)
    await completeTask(svc, req.user, task, byName(vars), body.values ?? body)
    return { ok: true }
  })

  // Questions the assistant could not answer. Not ward-scoped: any one-stop desk may take them.
  const deskOnly = { preHandler: async (req) => { if (!req.user.roles.includes('mot-cua')) throw new HttpError(403, 'Chỉ cán bộ một cửa được xem câu hỏi chuyển đến') } }
  app.get('/api/referred-questions', deskOnly, async () =>
    gw(await bffToken(), '/data/referred_questions?select=id,question,asked_at,answered&order=answered.asc,asked_at.desc&limit=100'))
  app.post('/api/referred-questions/:id/answered', deskOnly, async (req) => {
    const found = /^\d{1,15}$/.test(req.params.id) ? await gw(await bffToken(), `/data/referred_questions?id=eq.${req.params.id}&select=id`,
      { method: 'PATCH', body: { answered: true }, prefer: 'return=representation' }) : []
    if (!found?.length) throw new HttpError(404, 'Không tìm thấy câu hỏi')
    return { ok: true }
  })
}
