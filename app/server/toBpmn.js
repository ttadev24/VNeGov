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
export const BRANCH_VAR = 'branch'

const STEP_ID = /^[A-Za-z0-9_-]{1,40}$/
const PROCESS_KEY = /^[A-Za-z_][A-Za-z0-9_.-]{0,99}$/
const NAMESPACE = 'http://www.omg.org/spec/BPMN/20100524/MODEL'

export const taskKey = (stepId) => `t-${stepId}`
export const stepOf = (key) => key.slice(2)

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** The BPMN id a step's own node gets: start and end become events, everything else a user task. */
const nodeId = (s) => (s.kind === 'start' || s.kind === 'end' ? `e-${s.id}` : taskKey(s.id))
const target = (steps, id) => nodeId(steps.find((s) => s.id === id))

/**
 * A luong that passed structureErrors -> BPMN 2.0 XML for Flowable. Every step but start and end is a user task
 * `t-<id>`; a step with several edges goes through an exclusive gateway `x-<id>` that routes on the `branch` variable.
 * Output depends only on the arguments, because the deployment name is a hash of the XML.
 */
export function toBpmn(luong, { key }) {
  if (!PROCESS_KEY.test(String(key))) throw new Error(`khoá quy trình không hợp lệ: ${key}`)
  const steps = luong.steps
  for (const s of steps) if (!STEP_ID.test(String(s.id))) throw new Error(`bước có mã không hợp lệ: ${s.id}`)

  const nodes = []
  const flows = []
  const flowIds = new Set()
  const flow = (id, from, to, cond) => {
    // Hyphens are legal in step ids, so distinct edges can map to one id; Flowable would reject the deployment.
    if (flowIds.has(id)) throw new Error(`hai đường nối trùng mã: ${id}`)
    flowIds.add(id)
    flows.push(cond
    ? `    <sequenceFlow id="${id}" sourceRef="${from}" targetRef="${to}">\n      <conditionExpression xsi:type="tFormalExpression">\${${BRANCH_VAR} == '${cond}'}</conditionExpression>\n    </sequenceFlow>`
    : `    <sequenceFlow id="${id}" sourceRef="${from}" targetRef="${to}"/>`)
  }

  for (const s of steps) {
    const id = nodeId(s)
    if (s.kind === 'start') nodes.push(`    <startEvent id="${id}" name="${esc(s.title)}"/>`)
    else if (s.kind === 'end') nodes.push(`    <endEvent id="${id}" name="${esc(s.title)}"/>`)
    else nodes.push(`    <userTask id="${id}" name="${esc(s.title)}"/>`)

    const edges = s.next ?? []
    if (edges.length === 1) flow(`f-${s.id}-${edges[0].to}`, id, target(steps, edges[0].to))
    else if (edges.length > 1) {
      const gw = `x-${s.id}`
      nodes.push(`    <exclusiveGateway id="${gw}"/>`)
      flow(`f-${s.id}-x`, id, gw)
      for (const e of edges) flow(`f-x-${s.id}-${e.to}`, gw, target(steps, e.to), e.to)
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="${NAMESPACE}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" targetNamespace="https://vnegov.vn/trial">
  <process id="${key}" name="${esc(key)}" isExecutable="true">
${[...nodes, ...flows].join('\n')}
  </process>
</definitions>
`
}
