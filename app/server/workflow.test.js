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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { deployProcesses, deployDefinition, deployInBackground, startProcess, findTask, completeTask, toVariables, readProcessFiles, readVariables, activeTaskKey, latestDefinitionId, definitionIdOf } from './workflow.js'
import { HttpError } from './forms.js'

const XML = '<definitions/>'
const nameOf = (key, xml) => `${key}-${createHash('sha256').update(xml).digest('hex').slice(0, 16)}`

test('deploy skips an existing deployment name', async () => {
  const calls = []
  const gw = async (_t, path, opts = {}) => {
    calls.push({ path, method: opts.method ?? 'GET' })
    return path.includes(`name=${nameOf('vong-tra-loi', XML)}`) ? { data: [{ id: 'd1' }] } : { data: [] }
  }
  await deployProcesses({ gw, token: 't', files: [{ name: 'vong-tra-loi.bpmn20.xml', xml: XML }] })
  assert.deepEqual(calls.map((c) => c.method), ['GET'])
})

test('deploy sends a new file as multipart under a content-named deployment', async () => {
  const posts = []
  const gw = async (_t, path, opts = {}) => {
    if (opts.method === 'POST') posts.push({ path, form: opts.form })
    return { data: [] }
  }
  await deployProcesses({ gw, token: 't', files: [{ name: 'duyet-ban-thao.bpmn20.xml', xml: XML }] })
  assert.equal(posts.length, 1)
  assert.equal(posts[0].path, `/workflow/repository/deployments?deploymentName=${nameOf('duyet-ban-thao', XML)}`)
  assert.equal(posts[0].form.get('file').name, 'duyet-ban-thao.bpmn20.xml')
})

test('start sends businessKey and variables', async () => {
  let sent
  const gw = async (_t, path, opts) => { sent = { path, body: opts.body }; return { id: 'p1' } }
  const pi = await startProcess({ gw, token: 't', key: 'vong-tra-loi', businessKey: 'q-1', variables: { code: 'HD-1', serviceCode: undefined } })
  assert.deepEqual(pi, { id: 'p1' })
  assert.equal(sent.path, '/workflow/runtime/process-instances')
  assert.deepEqual(sent.body, { processDefinitionKey: 'vong-tra-loi', businessKey: 'q-1', variables: [{ name: 'code', value: 'HD-1' }] })
})

test('deployDefinition answers the definition of the deployment named after this XML, deployed now or before', async () => {
  const paths = []
  const gw = (existing) => async (_t, path, opts = {}) => {
    paths.push(`${opts.method ?? 'GET'} ${path}`)
    if (path.startsWith('/workflow/repository/deployments?name=')) return { data: existing ? [{ id: 'd-old' }] : [] }
    if (path.startsWith('/workflow/repository/deployments?deploymentName=')) return { id: 'd-new' }
    if (path.startsWith('/workflow/repository/process-definitions?deploymentId=')) return { data: [{ id: `def-of-${path.split('=')[1]}` }] }
    throw new Error(`unexpected ${path}`)
  }
  const file = { name: 'thu-1.bpmn20.xml', xml: XML }
  assert.equal(await deployDefinition({ gw: gw(true), token: 't', file }), 'def-of-d-old')
  assert.equal(paths.some((p) => p.startsWith('POST')), false)
  assert.equal(await deployDefinition({ gw: gw(false), token: 't', file }), 'def-of-d-new')
  assert.ok(paths.includes(`POST /workflow/repository/deployments?deploymentName=${nameOf('thu-1', XML)}`))
  const empty = async (_t, path) => (path.includes('process-definitions') ? { data: [] } : { data: [{ id: 'd-x' }] })
  await assert.rejects(deployDefinition({ gw: empty, token: 't', file }), /holds no process/)
})

test('start by definition id names that definition instead of the key', async () => {
  let sent
  const gw = async (_t, _path, opts) => { sent = opts.body; return { id: 'p2' } }
  await startProcess({ gw, token: 't', definitionId: 'thu-1:3:9', businessKey: 'r-1', variables: {} })
  assert.deepEqual(sent, { processDefinitionId: 'thu-1:3:9', businessKey: 'r-1', variables: [] })
})

test('findTask asks for the task key and answers null when there is none', async () => {
  let body
  const gw = async (_t, _p, opts) => { body = opts.body; return { data: [] } }
  assert.equal(await findTask({ gw, token: 't', processInstanceId: 'p1', taskKey: 'soan' }), null)
  assert.equal(body.processInstanceId, 'p1')
  assert.equal(body.taskDefinitionKey, 'soan')
  assert.deepEqual(await findTask({ gw: async () => ({ data: [{ id: 't9', name: 'x' }] }), token: 't', processInstanceId: 'p1', taskKey: 'soan' }), { id: 't9' })
})

test('complete posts the complete action with variables', async () => {
  let sent
  await completeTask({ gw: async (_t, path, opts) => { sent = { path, body: opts.body } }, token: 't', id: 't9', variables: { action: 'draft' } })
  assert.equal(sent.path, '/workflow/runtime/tasks/t9')
  assert.deepEqual(sent.body, { action: 'complete', variables: [{ name: 'action', value: 'draft' }] })
})

test('readVariables turns the Flowable list into a name to value object', async () => {
  let path
  const gw = async (_t, p) => { path = p; return [{ name: 'remindDue', type: 'boolean', value: true, scope: 'global' }, { name: 'outcome', type: 'string', value: 'ask', scope: 'global' }] }
  assert.deepEqual(await readVariables({ gw, token: 't', processInstanceId: 'p/1' }), { remindDue: true, outcome: 'ask' })
  assert.equal(path, '/workflow/runtime/process-instances/p%2F1/variables')
})

test('activeTaskKey answers the open user task key, or null when none is open', async () => {
  let body
  const gw = async (_t, _p, opts) => { body = opts.body; return { data: [{ id: 't1', taskDefinitionKey: 'cho-nguoi-dan' }] } }
  assert.equal(await activeTaskKey({ gw, token: 't', processInstanceId: 'p1' }), 'cho-nguoi-dan')
  assert.equal(body.processInstanceId, 'p1')
  assert.equal(await activeTaskKey({ gw: async () => ({ data: [] }), token: 't', processInstanceId: 'p1' }), null)
})

test('latestDefinitionId asks for the latest version of the key', async () => {
  let path
  const gw = async (_t, p) => { path = p; return { data: [{ id: 'vong-tra-loi:3:abc' }] } }
  assert.equal(await latestDefinitionId({ gw, token: 't', key: 'vong-tra-loi' }), 'vong-tra-loi:3:abc')
  const query = new URLSearchParams(path.split('?')[1])
  assert.equal(query.get('key'), 'vong-tra-loi')
  assert.equal(query.get('latest'), 'true')
  await assert.rejects(latestDefinitionId({ gw: async () => ({ data: [] }), token: 't', key: 'vong-tra-loi' }), /vong-tra-loi/)
})

test('definitionIdOf answers the running definition, null when the instance has ended, and passes other errors on', async () => {
  let path
  const gw = async (_t, p) => { path = p; return { id: 'p1', processDefinitionId: 'vong-tra-loi:2:x' } }
  assert.equal(await definitionIdOf({ gw, token: 't', processInstanceId: 'p1' }), 'vong-tra-loi:2:x')
  assert.equal(path, '/workflow/runtime/process-instances/p1')
  assert.equal(await definitionIdOf({ gw: async () => { throw new HttpError(404, 'gone') }, token: 't', processInstanceId: 'p1' }), null)
  await assert.rejects(definitionIdOf({ gw: async () => { throw new HttpError(502, 'down') }, token: 't', processInstanceId: 'p1' }), /down/)
})

test('toVariables drops missing values and keeps ready pairs', () => {
  assert.deepEqual(toVariables({ a: 1, b: null, c: false }), [{ name: 'a', value: 1 }, { name: 'c', value: false }])
  assert.deepEqual(toVariables([{ name: 'x', value: 1 }]), [{ name: 'x', value: 1 }])
})

test('the shipped processes have the keys and candidate groups the app relies on', () => {
  const files = Object.fromEntries(readProcessFiles().map((f) => [f.name, f.xml]))
  const vong = files['vong-tra-loi.bpmn20.xml']
  assert.match(vong, /<process id="vong-tra-loi"/)
  for (const id of ['phan-loai', 'soan', 'duyet']) assert.match(vong, new RegExp(`<userTask id="${id}"`))
  assert.match(vong, /<userTask id="duyet"[^>]*candidateGroups="lanh-dao-so"/)
  assert.match(vong, /<userTask id="soan"[^>]*candidateGroups="chuyen-vien-so"/)
  assert.match(vong, /<endEvent id="da-ket-thuc"/)
  assert.match(vong, /<exclusiveGateway id="gw-phan-loai" default="f-soan"/)
  assert.match(vong, /<exclusiveGateway id="decision" default="f-tra-lai"/)
  assert.match(vong, /<userTask id="lam-ro" name="Làm rõ với người dân"[^>]*candidateGroups="chuyen-vien-so"/)
  assert.match(vong, /<userTask id="cho-nguoi-dan" name="Người dân trả lời"\/>/)
  assert.match(vong, /<exclusiveGateway id="gw-soan" default="f-trinh"/)
  assert.match(vong, /<endEvent id="da-dong"/)
  const duyet = files['duyet-ban-thao.bpmn20.xml']
  assert.match(duyet, /<process id="duyet-ban-thao"/)
  assert.match(duyet, /<exclusiveGateway id="decision" default="f-tra-lai"/)
  assert.match(duyet, /<userTask id="sua"[^>]*candidateGroups="chuyen-vien-so"/)
})

test('default flows have no condition and the other branches keep theirs', () => {
  const flowOf = (xml, id) => xml.match(new RegExp(`<sequenceFlow id="${id}"[^>]*?(?:/>|>[\\s\\S]*?</sequenceFlow>)`))[0]
  const files = Object.fromEntries(readProcessFiles().map((f) => [f.name, f.xml]))
  const vong = files['vong-tra-loi.bpmn20.xml']
  const duyet = files['duyet-ban-thao.bpmn20.xml']
  for (const [xml, id] of [[vong, 'f-soan'], [vong, 'f-tra-lai'], [vong, 'f-trinh'], [duyet, 'f-tra-lai']]) assert.doesNotMatch(flowOf(xml, id), /conditionExpression/)
  for (const [xml, id] of [[vong, 'f-dinh-kem'], [vong, 'f-duyet'], [duyet, 'f-duyet']]) assert.match(flowOf(xml, id), /conditionExpression/)
})

test('the clarification steps branch on the variables the app sends', () => {
  const vong = readProcessFiles().find((f) => f.name === 'vong-tra-loi.bpmn20.xml').xml
  const flow = (source, target) => vong.match(new RegExp(`<sequenceFlow id="[^"]+" sourceRef="${source}" targetRef="${target}"[^>]*?(?:/>|>[\\s\\S]*?</sequenceFlow>)`))?.[0] ?? ''
  assert.match(flow('gw-phan-loai', 'lam-ro'), /\$\{action == 'clarify'\}/)
  assert.match(flow('soan', 'gw-soan'), /sequenceFlow/)
  assert.match(flow('gw-soan', 'lam-ro'), /\$\{next == 'clarify'\}/)
  assert.match(flow('gw-soan', 'duyet'), /sequenceFlow/)
  assert.match(flow('gw-lam-ro', 'cho-nguoi-dan'), /\$\{outcome == 'ask'\}/)
  assert.match(flow('gw-lam-ro', 'soan'), /\$\{outcome == 'clear'\}/)
  assert.match(flow('gw-lam-ro', 'da-dong'), /\$\{outcome == 'close'\}/)
  assert.match(flow('cho-nguoi-dan', 'lam-ro'), /sequenceFlow/)
  assert.match(vong, /<boundaryEvent id="nhac" attachedToRef="cho-nguoi-dan" cancelActivity="false">\s*<timerEventDefinition>\s*<timeDuration>\$\{remindAfter\}<\/timeDuration>/)
  assert.match(vong, /<boundaryEvent id="het-han-cho" attachedToRef="cho-nguoi-dan" cancelActivity="true">\s*<timerEventDefinition>\s*<timeDuration>\$\{waitLimit\}<\/timeDuration>/)
  assert.match(flow('dat-het-han', 'lam-ro'), /sequenceFlow/)
})


test('background deploy logs a Flowable error and tries again until it works', async () => {
  let tries = 0
  const logs = []
  const gw = async (_t, _p, opts = {}) => {
    if (opts.method === 'POST') return null
    if (++tries < 3) throw new Error('flowable down')
    return { data: [] }
  }
  const log = { info: (...a) => logs.push(['info', ...a]), warn: (...a) => logs.push(['warn', ...a]) }
  const waits = []
  const stop = deployInBackground({ gw, bffToken: async () => 't', files: [{ name: 'a.bpmn20.xml', xml: XML }], log, wait: async (ms) => { waits.push(ms) } })
  await stop.done
  assert.deepEqual(waits, [30_000, 30_000])
  assert.equal(logs.filter((l) => l[0] === 'warn').length, 2)
  assert.equal(logs.at(-1)[0], 'info')
})
