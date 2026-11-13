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
import { createHash } from 'node:crypto'
import { deployProcesses, deployInBackground, startProcess, findTask, completeTask, toVariables, readProcessFiles } from './workflow.js'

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
  for (const [xml, id] of [[vong, 'f-soan'], [vong, 'f-tra-lai'], [duyet, 'f-tra-lai']]) assert.doesNotMatch(flowOf(xml, id), /conditionExpression/)
  for (const [xml, id] of [[vong, 'f-dinh-kem'], [vong, 'f-duyet'], [duyet, 'f-duyet']]) assert.match(flowOf(xml, id), /conditionExpression/)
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
