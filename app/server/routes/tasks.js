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

const enc = encodeURIComponent
const NEEDS_REASON = ['tra-lai', 'tu-choi']
const parseNotes = (json) => { try { return JSON.parse(json) } catch { return [] } }

export default async function taskRoutes(app, { gw, bffToken, catalog: { startForm } }) {
  const taskForm = async (svc, taskId) => (await gw(svc, `/workflow/form/form-data?taskId=${enc(taskId)}`)).formProperties

  // A citizen handles only the supplement task assigned to them; an officer only review tasks of a request filed to
  // their own ward. The ward is the process variable set by the BFF at filing, never api.requests.ward_code (user-writable).
  const isOfficerOf = (user, wardCode) => user.roles.includes('officer') && !!user.wardCode && wardCode === user.wardCode
  const processVars = async (svc, pid) =>
    Object.fromEntries((await gw(svc, `/workflow/runtime/process-instances/${enc(pid)}/variables`)).map((x) => [x.name, x.value]))

  async function allowedTask(svc, user, taskId) {
    const task = await gw(svc, `/workflow/runtime/tasks/${enc(taskId)}`)
    if (task.taskDefinitionKey === 'supplement' && task.assignee === user.username) return task
    if (task.taskDefinitionKey === 'review' && isOfficerOf(user, (await processVars(svc, task.processInstanceId)).wardCode)) {
      const links = await gw(svc, `/workflow/runtime/tasks/${enc(taskId)}/identitylinks`)
      if (links.some((l) => l.type === 'candidate' && user.roles.includes(l.group))) return task
    }
    throw new HttpError(403, 'Bạn không có quyền xử lý việc này')
  }

  app.get('/api/tasks', async (req) => {
    const svc = await bffToken()
    const query = (body) => gw(svc, '/workflow/query/tasks', { method: 'POST', body: { ...body, includeProcessVariables: true, size: 100 } })
    const { username, wardCode } = req.user
    const officer = isOfficerOf(req.user, wardCode)
    const [mine, ward] = await Promise.all([
      query({ assignee: username, taskDefinitionKey: 'supplement' }),
      officer ? query({ candidateGroup: 'officer', taskDefinitionKey: 'review',
        processInstanceVariables: [{ name: 'wardCode', value: wardCode, operation: 'equals', type: 'string' }] }) : { data: [] },
    ])
    // The same rule as allowedTask, applied again to what Flowable returned.
    return [...new Map([...mine.data, ...ward.data].map((t) => [t.id, t])).values()].flatMap((t) => {
      const v = Object.fromEntries((t.variables ?? []).map((x) => [x.name, x.value]))
      const visible = t.taskDefinitionKey === 'supplement' ? t.assignee === username : t.taskDefinitionKey === 'review' && isOfficerOf(req.user, v.wardCode)
      return visible ? [{ id: t.id, name: t.name, taskDefinitionKey: t.taskDefinitionKey, createTime: t.createTime, title: v.title,
        processInstanceId: t.processInstanceId, initiator: v.initiator, wardCode: v.wardCode, serviceCode: v.serviceCode }] : []
    })
  })

  app.get('/api/tasks/:id', async (req) => {
    const svc = await bffToken()
    const task = await allowedTask(svc, req.user, req.params.id)
    const [form, vars, pi] = await Promise.all([
      taskForm(svc, task.id),
      gw(svc, `/workflow/runtime/process-instances/${enc(task.processInstanceId)}/variables`),
      gw(svc, `/workflow/runtime/process-instances/${enc(task.processInstanceId)}`),
    ])
    // Flowable returns date variables as ISO datetimes; people and forms want the day.
    const plain = vars.map((x) => (x.type === 'date' && x.value ? { ...x, value: String(x.value).slice(0, 10) } : x))
    const v = Object.fromEntries(plain.map((x) => [x.name, x.value]))
    const review = task.taskDefinitionKey === 'review'
    return {
      id: task.id,
      taskDefinitionKey: task.taskDefinitionKey,
      name: task.name,
      process: pi.processDefinitionName,
      initiator: v.initiator,
      wardCode: v.wardCode,
      serviceCode: v.serviceCode,
      form: form.map((p) => ({ ...p, value: p.value ?? v[p.id] ?? '' })),
      details: describe(await startForm(svc, pi.processDefinitionId), plain),
      // Officer-only: the citizen's supplement task gets neither.
      issueError: (review && v.issueError) || null,
      lastComment: v.comment || null,
      aiNotes: review && v.aiNotes ? parseNotes(v.aiNotes) : [],
    }
  })

  async function completeTask(svc, user, task, values = {}) {
    const review = task.taskDefinitionKey === 'review'
    if (review && NEEDS_REASON.includes(values.decision) && (typeof values.comment !== 'string' || !values.comment.trim())) throw new HttpError(400, 'Cần ghi lý do')
    const props = await taskForm(svc, task.id)
    const given = toVariables(props, values)
    // An approval without a comment clears the reason of an earlier return.
    const comment = review && !given.some((x) => x.name === 'comment') ? [{ name: 'comment', type: 'string', value: '' }] : []
    const by = `${task.taskDefinitionKey}_by`
    const who = [
      { name: by, type: 'string', value: user.username },
      ...(user.name ? [{ name: `${by}_name`, type: 'string', value: user.name }] : []),
      ...(user.title ? [{ name: `${by}_title`, type: 'string', value: user.title }] : []),
    ]
    const variables = [...given, ...comment, ...who]
    await gw(svc, `/workflow/runtime/tasks/${enc(task.id)}`, { method: 'POST', body: { action: 'complete', variables } })
  }

  app.post('/api/tasks/:id', async (req) => {
    const svc = await bffToken()
    // Body: { values } (any task) or { decision, comment } (review).
    const body = req.body ?? {}
    await completeTask(svc, req.user, await allowedTask(svc, req.user, req.params.id), body.values ?? body)
    return { ok: true }
  })

  // Questions the assistant could not answer. Not ward-scoped: any officer may take them.
  const officerOnly = { preHandler: async (req) => { if (!req.user.roles.includes('officer')) throw new HttpError(403, 'Chỉ cán bộ được xem câu hỏi chuyển đến') } }
  app.get('/api/referred-questions', officerOnly, async () =>
    gw(await bffToken(), '/data/referred_questions?select=id,question,asked_at,answered&order=answered.asc,asked_at.desc&limit=100'))
  app.post('/api/referred-questions/:id/answered', officerOnly, async (req) => {
    const found = /^\d{1,15}$/.test(req.params.id) ? await gw(await bffToken(), `/data/referred_questions?id=eq.${req.params.id}&select=id`,
      { method: 'PATCH', body: { answered: true }, prefer: 'return=representation' }) : []
    if (!found?.length) throw new HttpError(404, 'Không tìm thấy câu hỏi')
    return { ok: true }
  })
}
