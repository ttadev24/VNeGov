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
import { readFileSync, readdirSync } from 'node:fs'

const enc = encodeURIComponent
const SUFFIX = '.bpmn20.xml'
const DEPLOY_RETRY_MS = 30_000

export const PROCESS_DIR = new URL('../processes/', import.meta.url)

/** The BPMN files the app ships: [{ name: 'vong-tra-loi.bpmn20.xml', xml }]. */
export function readProcessFiles(dir = PROCESS_DIR) {
  return readdirSync(dir).filter((f) => f.endsWith(SUFFIX)).sort().map((name) => ({ name, xml: readFileSync(new URL(name, dir), 'utf8') }))
}

// Flowable infers the variable type from the JSON value; a missing value is left out rather than sent as null. A list that is already name/value pairs passes through.
export const toVariables = (obj) => Array.isArray(obj) ? obj : Object.entries(obj ?? {}).filter(([, value]) => value !== undefined && value !== null).map(([name, value]) => ({ name, value }))

/**
 * Deploys each file once. The deployment is named after the content, so a changed file is deployed again and
 * an unchanged one is skipped, however many times the app starts.
 */
export async function deployProcesses({ gw, token, files }) {
  for (const file of files) await deployOne({ gw, token, file })
}

// The id of the deployment named after this file's content: the one already there, else a new one.
async function deployOne({ gw, token, file: { name: file, xml } }) {
  const key = file.endsWith(SUFFIX) ? file.slice(0, -SUFFIX.length) : file
  const name = `${key}-${createHash('sha256').update(xml).digest('hex').slice(0, 16)}`
  const [same] = (await gw(token, `/workflow/repository/deployments?name=${enc(name)}`)).data
  if (same) return same.id
  const form = new FormData()
  form.append('file', new Blob([xml], { type: 'text/xml' }), `${key}${SUFFIX}`)
  // deployProcesses ignores the answer, so one without a body still counts as deployed there.
  return (await gw(token, `/workflow/repository/deployments?deploymentName=${enc(name)}`, { method: 'POST', form }))?.id
}

/**
 * Deploys one file like deployProcesses and answers the id of the definition in the deployment of exactly this XML. A start
 * by that id runs this XML even when a deployment of other XML under the same key came later and is the latest version.
 */
export async function deployDefinition({ gw, token, file }) {
  const deploymentId = await deployOne({ gw, token, file })
  const [definition] = (await gw(token, `/workflow/repository/process-definitions?deploymentId=${enc(deploymentId)}`)).data
  if (!definition) throw new Error(`deployment ${deploymentId} holds no process`)
  return definition.id
}

/**
 * Deploys at start-up without holding anything up: public pages work while Flowable is down, and the deployment
 * is tried again every 30 seconds until it succeeds. Returns a stop function.
 */
export function deployInBackground({ gw, bffToken, files = readProcessFiles(), log, delayMs = DEPLOY_RETRY_MS, wait = (ms) => new Promise((r) => setTimeout(r, ms).unref()) }) {
  let stopped = false
  const run = async () => {
    while (!stopped) {
      try {
        await deployProcesses({ gw, token: await bffToken(), files })
        log.info({ files: files.length }, 'processes deployed')
        return
      } catch (err) {
        log.warn({ err: err.message, detail: err.detail }, 'processes not deployed yet, retrying')
        await wait(delayMs)
      }
    }
  }
  const done = run()
  return Object.assign(() => { stopped = true }, { done })
}

/** Starts the latest version of `key`, or exactly the definition `definitionId` when one is given. */
export async function startProcess({ gw, token, key, definitionId, businessKey, variables }) {
  const definition = definitionId ? { processDefinitionId: definitionId } : { processDefinitionKey: key }
  const pi = await gw(token, '/workflow/runtime/process-instances', {
    method: 'POST', body: { ...definition, businessKey, variables: toVariables(variables) },
  })
  return { id: pi.id }
}

/** Ends a process instance that was started but could not be recorded, so it leaves no open task behind. */
export async function deleteProcess({ gw, token, id }) {
  await gw(token, `/workflow/runtime/process-instances/${enc(id)}`, { method: 'DELETE' })
}

export async function findTask({ gw, token, processInstanceId, taskKey }) {
  const found = await gw(token, '/workflow/query/tasks', { method: 'POST', body: { processInstanceId, taskDefinitionKey: taskKey, size: 1 } })
  const task = found.data[0]
  return task ? { id: task.id } : null
}

export async function completeTask({ gw, token, id, variables }) {
  await gw(token, `/workflow/runtime/tasks/${enc(id)}`, { method: 'POST', body: { action: 'complete', variables: toVariables(variables) } })
}

/** The process instance's own variables as { name: value }. */
export async function readVariables({ gw, token, processInstanceId }) {
  const list = await gw(token, `/workflow/runtime/process-instances/${enc(processInstanceId)}/variables`)
  return Object.fromEntries(list.map((v) => [v.name, v.value]))
}

/** The key of the user task open on the instance; null once the instance has ended. The process keeps one user task open at a time. */
export async function activeTaskKey({ gw, token, processInstanceId }) {
  const found = await gw(token, '/workflow/query/tasks', { method: 'POST', body: { processInstanceId, size: 1 } })
  return found.data[0]?.taskDefinitionKey ?? null
}

export async function latestDefinitionId({ gw, token, key }) {
  const found = await gw(token, `/workflow/repository/process-definitions?key=${enc(key)}&latest=true`)
  const id = found.data[0]?.id
  if (!id) throw new Error(`process ${key} is not deployed`)
  return id
}

/** The definition a running instance follows; null once the instance has ended (Flowable answers 404). */
export async function definitionIdOf({ gw, token, processInstanceId }) {
  try {
    const pi = await gw(token, `/workflow/runtime/process-instances/${enc(processInstanceId)}`)
    return pi.processDefinitionId
  } catch (err) {
    if (err.status === 404) return null
    throw err
  }
}
