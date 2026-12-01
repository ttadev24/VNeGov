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
import { completeTask, definitionIdOf, deleteProcess, findTask, latestDefinitionId, startProcess } from './workflow.js'
import { PROCESS_KEY } from './questions.js'
import { clarifyClock } from './clarify.js'

const enc = encodeURIComponent
// The question's text and address are not read: nothing here needs them, and nothing read can reach a log.
const COLUMNS = 'id,code,status,context,process_instance_id,waiting_since,wait_no'
// lam-ro is here for a question taken into Làm rõ while the app started, before the new definition was deployed.
const MOVABLE = ['moi', 'lam-ro', 'dang-soan', 'cho-dan', 'cho-duyet']
// Not the error itself: a platform error may quote the row it refused.
const failure = (err) => ({ errName: err?.name, status: err?.status })

// The steps that take a fresh instance to where the question stands. Each completion names its decision, as Flowable keeps the
// variables of the steps before it.
const stepsTo = (status, env) => ({
  moi: [],
  'lam-ro': [['phan-loai', { action: 'clarify' }]],
  'dang-soan': [['phan-loai', { action: 'draft' }]],
  'cho-dan': [['phan-loai', { action: 'clarify' }], ['lam-ro', { outcome: 'ask', ...clarifyClock(env), remindDue: false, waitExpired: false }]],
  'cho-duyet': [['phan-loai', { action: 'draft' }], ['soan', { next: 'submit' }]],
})[status]

/**
 * What the row needs besides its new instance. A wait from before the Làm rõ stage gets a start and a first number, so the sweep and
 * the citizen's answer can find it. The start is the department's last message, the moment the old reply counted the wait from, so
 * leaving the wait moves the due time by the whole wait as before; with no message it is the migration time.
 */
async function rowPatch({ gw, token, row, newId, now }) {
  const patch = { process_instance_id: newId }
  if (row.status !== 'cho-dan') return patch
  if (!row.waiting_since) {
    const [asked] = await gw(token, `/data/question_messages?question_id=eq.${enc(row.id)}&sender=eq.so&select=at&order=at.desc,id.desc&limit=1`)
    patch.waiting_since = asked?.at ?? now().toISOString()
  }
  if (!row.wait_no) patch.wait_no = 1
  return patch
}

/**
 * Starts the new instance the way submitQuestion does and walks it to the row's step. On a failure the new instance goes, unless the
 * row's write may have landed and could not be read back.
 */
async function moveOne({ gw, token, row, env, now, log }) {
  const { id } = await startProcess({ gw, token, key: PROCESS_KEY, businessKey: row.id, variables: { code: row.code, serviceCode: row.context?.serviceCode } })
  let moved = false
  // Set while the row may point at the new instance without this run knowing: the new instance then stays.
  let unsure = false
  try {
    for (const [taskKey, variables] of stepsTo(row.status, env)) {
      const task = await findTask({ gw, token, processInstanceId: id, taskKey })
      if (!task) throw new Error(`the new process is not at ${taskKey}`)
      await completeTask({ gw, token, id: task.id, variables })
    }
    const body = await rowPatch({ gw, token, row, newId: id, now })
    // Only a row that still has the status and the instance it was read with moves: an officer's step in between keeps the old one.
    try {
      const changed = await gw(token, `/data/questions?id=eq.${enc(row.id)}&status=eq.${enc(row.status)}&process_instance_id=eq.${enc(row.process_instance_id)}`, {
        method: 'PATCH', prefer: 'return=representation', body,
      })
      moved = changed.length > 0
    } catch (err) {
      // A write that went through but whose answer was lost: the row already points at the new instance, which must then stay.
      unsure = true
      const [saved] = await gw(token, `/data/questions?id=eq.${enc(row.id)}&select=process_instance_id`)
      unsure = false
      moved = saved?.process_instance_id === id
      if (!moved) throw err
    }
  } finally {
    if (!moved && !unsure) await deleteProcess({ gw, token, id }).catch((e) => log?.error({ code: row.code, ...failure(e) }, 'could not remove the new process of a question that did not move'))
  }
  if (!moved) return false
  await deleteProcess({ gw, token, id: row.process_instance_id })
    .catch((e) => log?.error({ code: row.code, ...failure(e) }, 'could not remove the old process of a moved question'))
  return true
}

/**
 * Moves the open questions whose process follows an older definition of the answer loop onto the latest one, at the step their
 * status says. Drafts, messages and every other column stay. A question that fails is logged with its code, left as it was and tried
 * again at the next start; `skipped` counts those and the questions an officer moved meanwhile. Run it after the deployment.
 */
export async function migrateOpenQuestions({ gw, token, env = process.env, now = () => new Date(), log }) {
  const result = { moved: 0, skipped: 0 }
  const rows = await gw(token, `/data/questions?status=in.${enc(`(${MOVABLE.join(',')})`)}&process_instance_id=not.is.null&select=${COLUMNS}`)
  if (!rows.length) return result
  const latest = await latestDefinitionId({ gw, token, key: PROCESS_KEY })
  for (const row of rows) {
    try {
      const current = await definitionIdOf({ gw, token, processInstanceId: row.process_instance_id })
      // An instance that has ended has nothing to carry over.
      if (current === null || current === latest) continue
      if (await moveOne({ gw, token, row, env, now, log })) result.moved += 1
      else result.skipped += 1
    } catch (err) {
      log?.error({ code: row.code, ...failure(err) }, 'could not move a question to the new process')
      result.skipped += 1
    }
  }
  return result
}
