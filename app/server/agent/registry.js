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
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import dungThuTuc from './agents/dung-thu-tuc.js'
import { tools as bundle } from './tools/bundle.js'
import { tools as form } from './tools/form.js'
import { tools as legal } from './tools/legal.js'
import { tools as lookup } from './tools/lookup.js'
import { tools as papers } from './tools/papers.js'
import { tools as rules } from './tools/rules.js'
import { tools as structure } from './tools/structure.js'
import { tools as workflow } from './tools/workflow.js'

// Beside this module, not the working directory: the app image and the tests start from different places.
export const SKILLS_DIR = fileURLToPath(new URL('./skills/', import.meta.url))

const FRONT_MATTER = /^\s*(?:<!--[\s\S]*?-->\s*)?---\n([\s\S]*?)\n---\n([\s\S]*)$/
const TEMPLATES = '## Câu mẫu'

function templatesOf(body) {
  const lines = body.split('\n')
  const start = lines.indexOf(TEMPLATES)
  if (start < 0) return {}
  const rest = lines.slice(start + 1)
  const end = rest.findIndex((line) => line.startsWith('## '))
  return Object.fromEntries(rest.slice(0, end < 0 ? rest.length : end).flatMap((line) => {
    const found = /^- ([a-z0-9-]+):\s*(.+)$/.exec(line)
    return found ? [[found[1], found[2].trim()]] : []
  }))
}

// Only the three one-line keys a skill needs, so no YAML library: `tools` is written as [a, b].
function readSkill(path) {
  const bytes = readFileSync(path)
  const found = FRONT_MATTER.exec(bytes.toString('utf8').replaceAll('\r\n', '\n'))
  if (!found) throw new Error(`Kỹ năng ${path}: thiếu khối --- ở đầu tệp`)
  const head = Object.fromEntries(found[1].split('\n').flatMap((line) => {
    const at = line.indexOf(':')
    return at < 0 ? [] : [[line.slice(0, at).trim(), line.slice(at + 1).trim()]]
  }))
  for (const key of ['name', 'description', 'tools']) if (!head[key]) throw new Error(`Kỹ năng ${path}: thiếu «${key}»`)
  const list = /^\[(.*)\]$/.exec(head.tools)
  if (!list) throw new Error(`Kỹ năng ${path}: «tools» phải có dạng [a, b]`)
  const body = found[2].trim()
  return {
    name: head.name,
    description: head.description,
    tools: list[1].split(',').map((t) => t.trim()).filter(Boolean),
    body,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    templates: templatesOf(body),
  }
}

/** Every `<dir>/<name>/SKILL.md`, by name. Throws on a file it cannot read as a skill, naming the file. */
export function loadSkills(dir = SKILLS_DIR) {
  const folders = readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort()
  return new Map(folders.map((folder) => {
    const path = join(dir, folder, 'SKILL.md')
    const skill = readSkill(path)
    if (skill.name !== folder) throw new Error(`Kỹ năng ${path}: «name» phải trùng tên thư mục «${folder}»`)
    return [skill.name, skill]
  }))
}

const TOOLS = new Map([structure, legal, lookup, form, papers, workflow, rules, bundle].flat().map((t) => [t.name, t]))
const SKILLS = loadSkills()

/**
 * Checks a declaration against the tools and skills that exist and returns the agent as the API shows it.
 * Throws at start-up on anything the agent uses but does not have; a step may only wait for an earlier step.
 */
export function defineAgent({ name, title, mission, tools, skills, script }) {
  const fail = (why) => { throw new Error(`Agent «${name}»: ${why}`) }
  for (const t of tools) if (!TOOLS.has(t)) fail(`công cụ «${t}» không có`)
  for (const s of skills) {
    if (!SKILLS.has(s)) fail(`kỹ năng «${s}» không có`)
    for (const t of SKILLS.get(s).tools) if (!tools.includes(t)) fail(`kỹ năng «${s}» cần công cụ «${t}» chưa được cấp`)
  }
  const earlier = new Set()
  for (const step of script) {
    if (earlier.has(step.step)) fail(`trùng mã bước «${step.step}»`)
    if (!tools.includes(step.tool)) fail(`bước «${step.step}» dùng công cụ «${step.tool}» chưa được cấp`)
    for (const s of step.skills) if (!skills.includes(s)) fail(`bước «${step.step}» dùng kỹ năng «${s}» chưa được nạp`)
    for (const id of step.after) if (!earlier.has(id)) fail(`bước «${step.step}» chờ «${id}» không phải bước đứng trước`)
    earlier.add(step.step)
  }
  return {
    name,
    title,
    mission,
    tools: tools.map((t) => {
      const { title: label, access, usesModel } = TOOLS.get(t)
      return { name: t, title: label, access, usesModel }
    }),
    skills: skills.map((s) => ({ name: s, description: SKILLS.get(s).description, sha256: SKILLS.get(s).sha256 })),
    script,
  }
}

const AGENTS = new Map([dungThuTuc].map((d) => [d.name, defineAgent(d)]))

/** A copy, so a caller cannot change what the next one is given; null for an unknown name. */
export const getAgent = (name) => structuredClone(AGENTS.get(name) ?? null)
export const listAgents = () => [...AGENTS.keys()].map(getAgent)
export const getSkill = (name) => SKILLS.get(name) ?? null
/** The tool itself, with its `run`, for the script runner; null for an unknown name. */
export const getTool = (name) => TOOLS.get(name) ?? null
