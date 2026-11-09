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
import { HttpError, toVariables } from '../forms.js'
import { serviceSummary } from '../catalog.js'
import { loadWorkCalendar } from '../workHours.js'
import { flowOf, initialDeadline } from '../deadlines.js'
import { isGuest } from '../guests.js'
import { speechFor } from '../speech.js'
import { currentStepOf, workerStep, progressOf, progressSentence } from '../progress.js'

const enc = encodeURIComponent
const aiLimit = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }

export default async function requestRoutes(app, { gw, bffToken, draftForm, catalog, guestLimits, signer, calendar = loadWorkCalendar(), now = () => new Date() }) {
  const { startForm, publishedServices, latestDefinition, publishedService, startableDefinition } = catalog

  app.get('/api/services', async (req) => {
    const svc = await bffToken()
    // shortcut: two workflow calls per service for its start form; fine for a handful of services, cache by definition id when the catalogue grows.
    return Promise.all((await publishedServices(req.user.token)).map(async (r) =>
      ({ ...serviceSummary(r),
        // Each label comes with its signed sentences, so the older-user mode can read it aloud; the browser never sends text to be spoken.
        form: (await startForm(svc, (await latestDefinition(svc, r.process_key)).id)).map((f) => ({ ...f, speech: speechFor(f.name ?? '', signer) })),
        // Flowable has no file type (a file field is a string), so the page learns which fields take an upload from the service.
        fileFields: (r.jsonld['x:fields'] ?? []).filter((f) => f.type === 'file').map((f) => f.id) })))
  })

  app.post('/api/requests/draft', aiLimit, async (req) => {
    const { serviceCode, conversation } = req.body ?? {}
    if (typeof conversation !== 'string' || !conversation.trim() || conversation.length > 2000) throw new HttpError(400, 'Hãy mô tả yêu cầu (tối đa 2000 ký tự)')
    const svc = await bffToken()
    const service = await publishedService(req.user.token, serviceCode)
    const def = await startableDefinition(svc, req.user, (await latestDefinition(svc, service.process_key)).id)
    return { values: await draftForm(service.name, await startForm(svc, def.id), conversation) }
  })

  app.post('/api/requests', async (req) => {
    const { serviceCode, wardCode, values } = req.body ?? {}
    // Counted with the guest's own token: RLS shows only their rows.
    if (isGuest(req.user.username) && (await gw(req.user.token, '/data/requests?select=id')).length >= guestLimits.maxCases) {
      throw new HttpError(409, `Phiên khách nộp tối đa ${guestLimits.maxCases} hồ sơ`)
    }
    const svc = await bffToken()
    const service = await publishedService(req.user.token, serviceCode)
    const known = typeof wardCode === 'string' && /^\d{5}$/.test(wardCode) ? await gw(svc, `/data/areas?select=code&code=eq.${wardCode}`) : []
    if (!known.length) throw new HttpError(400, 'Phường/xã không hợp lệ')
    const def = await startableDefinition(svc, req.user, (await latestDefinition(svc, service.process_key)).id)
    const flow = flowOf(service.jsonld)
    const variables = [
      ...toVariables(await startForm(svc, def.id), values),
      { name: 'wardCode', type: 'string', value: wardCode },
      { name: 'serviceCode', type: 'string', value: service.code },
      { name: 'initiator', type: 'string', value: req.user.username },
      { name: 'flow', type: 'string', value: JSON.stringify(flow) },
      { name: 'deadlineAt', type: 'string', value: initialDeadline(flow.buoc, now(), calendar).toISOString() },
      { name: 'xac_minh_da_cong', type: 'boolean', value: false },
    ]
    const pi = await gw(svc, '/workflow/runtime/process-instances', { method: 'POST', body: { processDefinitionId: def.id, variables } })
    try {
      const [row] = await gw(req.user.token, '/data/requests', {
        method: 'POST',
        body: { process_instance_id: pi.id, process_key: service.process_key, service_code: service.code, ward_code: wardCode, title: service.name },
      })
      return { id: row.id, processInstanceId: row.process_instance_id }
    } catch (e) {
      // Without its row nobody could see the process, so undo it.
      await gw(svc, `/workflow/runtime/process-instances/${enc(pi.id)}`, { method: 'DELETE' }).catch((err) => req.log.error(err))
      throw e
    }
  })

  // The path of one case, or null when its flow or place cannot be trusted: one such case must not take the whole list down.
  async function progressOfCase({ svc, pid, v, status, openKey }) {
    try {
      const flow = JSON.parse(v.flow)
      let current = null
      if (status === 'dang-xu-ly' && !openKey) {
        // No open task while the case runs: the AI notes worker has it, and it stands at the first clerk step.
        current = workerStep({ flow })
      } else if (status !== 'da-duyet') {
        current = currentStepOf({ flow, openKey, finishedKeys: [] })
        if (!current) {
          // Waiting for the citizen or already closed: the latest finished step of the flow.
          const done = await gw(svc, `/workflow/history/historic-task-instances?processInstanceId=${pid}&finished=true&sort=endTime&order=desc&size=10`)
          current = currentStepOf({ flow, openKey: null, finishedKeys: done.data.map((t) => t.taskDefinitionKey) })
        }
      }
      return progressOf({ flow, status, current, passedBranch: v.xac_minh_da_cong === true, deadlineAt: v.deadlineAt, now: now(), cal: calendar })
    } catch (err) {
      if (v.flow) app.log.warn({ err, process: pid }, 'no progress path for a case') // a case filed before `flow` existed has none, quietly
      return null
    }
  }

  app.get('/api/requests', async (req) => {
    const rows = await gw(req.user.token, '/data/requests?order=created_at.desc&limit=50')
    const svc = await bffToken()
    // shortcut: 2-4 workflow calls per row; fine for a citizen's few requests, use one Flowable query when lists grow.
    return Promise.all(rows.map(async (r) => {
      const pid = enc(r.process_instance_id)
      const [hist, vars] = await Promise.all([
        gw(svc, `/workflow/history/historic-process-instances/${pid}`),
        gw(svc, `/workflow/history/historic-variable-instances?processInstanceId=${pid}&size=100`),
      ])
      const v = Object.fromEntries(vars.data.map((x) => [x.variable.name, x.variable.value]))
      // Users can write process_instance_id through /data, so the row only counts for the process's initiator.
      if (v.initiator !== req.user.username) return null
      // The leader's approval counts before the hand-over ends the process. shortcut: requests filed before `result` existed (ended with `decision`) show as rejected, no compatibility code.
      let status = v.result === 'duyet' ? 'da-duyet' : v.result === 'tu-choi' || hist.endTime ? 'tu-choi' : null
      let open = []
      if (!status) {
        open = (await gw(svc, `/workflow/runtime/tasks?processInstanceId=${pid}`)).data
        status = open.some((t) => t.taskDefinitionKey === 'supplement') ? 'can-bo-sung' : 'dang-xu-ly'
      }
      const progress = await progressOfCase({ svc, pid, v, status, openKey: open[0]?.taskDefinitionKey ?? null })
      return {
        ...r, status, comment: v.comment || null, commentSpeech: v.comment ? speechFor(v.comment, signer) : [],
        progress, progressSpeech: progress ? speechFor(progressSentence(progress), signer) : [],
      }
    })).then((list) => list.filter(Boolean))
  })
}
