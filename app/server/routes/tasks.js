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
import { flowShape, decisionsOf, previousStep, stepRole } from '../flow.js'
import { deskOnly } from '../guards.js'
import { speechFor } from '../speech.js'

const enc = encodeURIComponent
const NEEDS_REASON = ['tra-lai', 'tu-choi', 'tra-ve', 'xong']
const MAX_REASON = 500
const parseNotes = (json) => { try { return JSON.parse(json) } catch { return [] } }
const byName = (vars) => Object.fromEntries(vars.map((x) => [x.name, x.value]))

export default async function taskRoutes(app, { gw, bffToken, signer, catalog: { startForm }, calendar = loadWorkCalendar(), now = () => new Date() }) {
  const taskForm = async (svc, taskId) => (await gw(svc, `/workflow/form/form-data?taskId=${enc(taskId)}`)).formProperties

  // A citizen handles only the supplement task assigned to them; staff only a step of a request filed to their own ward,
  // with one of their roles among the task's candidate groups. The ward is the process variable set by the BFF at filing,
  // never api.requests.ward_code (user-writable).
  const inWard = (user, wardCode) => !!user.wardCode && wardCode === user.wardCode

  // The case's own flow, or null for a task it does not explain: a definition from before the flow variable, a malformed
  // case, a key outside the flow, hours or a deadline no clock can use. One such case must not take a ward's list down,
  // so this logs and never throws.
  function shapeOfTask(task, v) {
    const key = task.taskDefinitionKey
    try {
      const { buoc, xacMinh } = JSON.parse(v.flow)
      const shape = flowShape(buoc, xacMinh)
      const hours = key === 'xac-minh' ? xacMinh?.so_gio : shape.steps.find((s) => s.ma === key)?.so_gio
      const hasClock = Number.isFinite(hours) && hours >= 0 && !Number.isNaN(Date.parse(v.deadlineAt))
      if (shape.signStep && stepRole(shape, key) && hasClock) return { ...shape, xacMinh, hours }
      app.log.warn({ task: task.id, key }, 'task does not fit the flow or the deadline of its case')
    } catch (err) {
      app.log.warn({ err, task: task.id, key }, 'task has no usable flow')
    }
    return null
  }

  async function allowedTask(svc, user, taskId) {
    const task = await gw(svc, `/workflow/runtime/tasks/${enc(taskId)}`)
    const vars = await gw(svc, `/workflow/runtime/process-instances/${enc(task.processInstanceId)}/variables`)
    const v = byName(vars)
    const key = task.taskDefinitionKey
    if (key === 'supplement' && task.assignee === user.username) return { task, vars }
    const shape = key !== 'supplement' && inWard(user, v.wardCode) && shapeOfTask(task, v)
    if (shape) {
      const links = await gw(svc, `/workflow/runtime/tasks/${enc(taskId)}/identitylinks`)
      if (links.some((l) => l.type === 'candidate' && FLOW_ROLES.includes(l.group) && user.roles.includes(l.group))) return { task, vars, shape }
    }
    throw new HttpError(403, 'Bạn không có quyền xử lý việc này')
  }

  // The step's own hours come from `flow` (the branch has its own), and it is never due after the case.
  function clockOfTask(task, shape, v) {
    const due = stepDue({ createdAt: new Date(task.createTime), hours: shape.hours, deadlineAt: new Date(v.deadlineAt) }, calendar)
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
    // The same rule as allowedTask, applied again to what Flowable returned; the flow fixes each step's candidate group.
    // Tasks of definitions from before the three roles (key `review`, group `officer`) have no flow and are left out.
    return [...new Map([...mine.data, ...ward.data].map((t) => [t.id, t])).values()].flatMap((t) => {
      const v = byName(t.variables ?? [])
      const key = t.taskDefinitionKey
      const shape = key !== 'supplement' && inWard(req.user, v.wardCode) && shapeOfTask(t, v)
      const visible = key === 'supplement' ? t.assignee === username : !!shape && roles.includes(stepRole(shape, key))
      if (!visible) return []
      // The citizen's own time does not count against the office, so a supplement carries no clock.
      const clock = shape ? clockOfTask(t, shape, v) : { due: null, remainingHours: null, state: null }
      return [{ id: t.id, name: t.name, taskDefinitionKey: t.taskDefinitionKey, createTime: t.createTime, title: v.title,
        processInstanceId: t.processInstanceId, initiator: v.initiator, wardCode: v.wardCode, serviceCode: v.serviceCode,
        due: clock.due, remainingHours: clock.remainingHours, clock: clock.state }]
    })
  })

  app.get('/api/tasks/:id', async (req) => {
    const svc = await bffToken()
    const { task, vars, shape } = await allowedTask(svc, req.user, req.params.id)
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
      form: form.map((p) => ({ ...p, value: p.value ?? v[p.id] ?? '', speech: speechFor(p.name ?? '', signer) })),
      details: describe(await startForm(svc, pi.processDefinitionId), plain),
      // Each goes only to the step that acts on it; the citizen's supplement task gets none.
      issueError: (key === shape?.signStep && v.issueError) || null,
      lastComment: v.comment || null,
      lastCommentSpeech: v.comment ? speechFor(v.comment, signer) : [],
      returnReason: (shape && v.decision === 'tra-ve' && v.comment) || null,
      notesStep: key === shape?.firstClerkStep,
      aiNotes: key === shape?.firstClerkStep && v.aiNotes ? parseNotes(v.aiNotes) : [],
    }
  })

  // Checks a staff decision against its step and the case; returns the process variables the decision adds.
  function decisionVariables(user, key, shape, v, values) {
    const { decision } = values
    // The generated gateways have no default, so a decision they do not name would throw inside Flowable.
    if (!decisionsOf(shape, key).includes(decision)) throw new HttpError(400, 'Quyết định không hợp lệ')
    const reason = typeof values.comment === 'string' ? values.comment.trim() : ''
    if (NEEDS_REASON.includes(decision) && !reason) throw new HttpError(400, 'Cần ghi lý do')
    if (NEEDS_REASON.includes(decision) && reason.length > MAX_REASON) throw new HttpError(400, `Lý do tối đa ${MAX_REASON} ký tự`)
    const atSign = key === shape.signStep
    const signs = atSign && decision === 'duyet'
    // Only approving is barred: the same person may still send the case back.
    if (signs && v[`${previousStep(shape, key)}_by`] === user.username) throw new HttpError(403, 'Không được ký hồ sơ do chính mình xử lý ở bước trước')
    // A send-back clears an approval left by a failed issue (BPMN notIssued returns to the signing step), so the case reads as undecided again.
    const result = signs ? 'duyet' : decision === 'tu-choi' ? 'tu-choi' : atSign ? '' : undefined
    return [
      // The gateway after `supplement` sends the case back to the step that asked for it.
      ...(decision === 'tra-lai' ? [{ name: 'supplementFrom', type: 'string', value: key }] : []),
      ...(result !== undefined ? [{ name: 'result', type: 'string', value: result }] : []),
      // The name and position print on the certificate; always written, so no earlier value can stand for the approver.
      ...(signs ? [
        { name: 'signed_by', type: 'string', value: user.username },
        { name: 'signed_by_name', type: 'string', value: user.name || user.username },
        { name: 'signed_by_title', type: 'string', value: user.title || '' },
      ] : []),
      // The next visit to this step is a new decision, so the failure of the earlier issue no longer applies.
      ...(atSign && decision === 'tra-ve' ? [{ name: 'issueError', type: 'string', value: '' }] : []),
      // The branch adds its hours once; a later round of appraisal does not add them again.
      ...(decision === 'xac-minh' && !v.xac_minh_da_cong ? [
        { name: 'deadlineAt', type: 'string', value: addBranchHours(new Date(v.deadlineAt), shape.xacMinh.so_gio, calendar).toISOString() },
        { name: 'xac_minh_da_cong', type: 'boolean', value: true },
      ] : []),
    ]
  }

  async function completeTask(svc, user, task, shape, v, values = {}) {
    const key = task.taskDefinitionKey
    const extra = shape ? decisionVariables(user, key, shape, v, values) : []
    const given = toVariables(await taskForm(svc, task.id), values)
    // Moving on without a comment clears the reason of an earlier return.
    const comment = shape && !given.some((x) => x.name === 'comment') ? [{ name: 'comment', type: 'string', value: '' }] : []
    // The citizen's time on a supplement does not count; a process started before M04 has no deadline to move.
    const shifted = key === 'supplement' && v.deadlineAt
      ? [{ name: 'deadlineAt', type: 'string', value: shiftedDeadline(new Date(v.deadlineAt), new Date(task.createTime), now(), calendar).toISOString() }]
      : []
    const variables = [...given, ...comment, { name: `${key}_by`, type: 'string', value: user.username }, ...extra, ...shifted]
    await gw(svc, `/workflow/runtime/tasks/${enc(task.id)}`, { method: 'POST', body: { action: 'complete', variables } })
  }

  app.post('/api/tasks/:id', async (req) => {
    const svc = await bffToken()
    // Body: { values } (any task) or { decision, comment } (a staff step).
    const body = req.body ?? {}
    const { task, vars, shape } = await allowedTask(svc, req.user, req.params.id)
    await completeTask(svc, req.user, task, shape, byName(vars), body.values ?? body)
    return { ok: true }
  })

  // Questions the assistant could not answer. Not ward-scoped: any one-stop desk may take them.
  app.get('/api/referred-questions', deskOnly, async () =>
    gw(await bffToken(), '/data/referred_questions?select=id,question,asked_at,answered&order=answered.asc,asked_at.desc&limit=100'))
  app.post('/api/referred-questions/:id/answered', deskOnly, async (req) => {
    const found = /^\d{1,15}$/.test(req.params.id) ? await gw(await bffToken(), `/data/referred_questions?id=eq.${req.params.id}&select=id`,
      { method: 'PATCH', body: { answered: true }, prefer: 'return=representation' }) : []
    if (!found?.length) throw new HttpError(404, 'Không tìm thấy câu hỏi')
    return { ok: true }
  })
}
