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
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildApp } from '../index.js'
import { HttpError } from '../forms.js'
import { MAX_STEPS } from '../luong.js'
import { PROMPT_CITIZEN } from './tools/workflow.js'
import { PROMPT_C, PROMPT_P } from '../docReader.js'
import { PROMPT_REVISE, PROMPT_SKETCH } from '../workflowSketch.js'
import { PROMPT_RULES, SUGGEST_TOOL } from '../ruleSuggest.js'
import { tools as bundle } from './tools/bundle.js'
import { tools as form } from './tools/form.js'
import { tools as legal } from './tools/legal.js'
import { tools as lookup } from './tools/lookup.js'
import { tools as papers } from './tools/papers.js'
import { tools as rules } from './tools/rules.js'
import { tools as structure } from './tools/structure.js'
import { tools as workflow } from './tools/workflow.js'
import { SKILLS_DIR, defineAgent, getAgent, listAgents, loadSkills } from './registry.js'

const SKILL_NAMES = ['dat-quy-tac-neu-thi', 'doc-mau-to-khai', 'noi-cho-nguoi-lon-tuoi', 'phac-buoc-nguoi-dan', 'phac-quy-trinh-qd3424', 'trich-can-cu', 'trich-giay-to', 'tu-sua-cau-truc']
const TOOL_ACCESS = {
  kiem_cau_truc: 'read', tu_sua_cau_truc: 'draft', tra_dieu_luat: 'read', trich_can_cu: 'read', tra_ma_thu_tuc: 'draft',
  doc_to_khai: 'suggest', trich_giay_to: 'suggest', phac_quy_trinh: 'draft', phac_buoc_nguoi_dan: 'suggest', sua_quy_trinh: 'draft', de_xuat_quy_tac: 'suggest', kiem_goi: 'read',
}
const MODEL_TOOLS = ['doc_to_khai', 'trich_giay_to', 'phac_quy_trinh', 'phac_buoc_nguoi_dan', 'sua_quy_trinh', 'de_xuat_quy_tac']
const SAY_KEYS = {
  'bat-dau': [], 'ma-trong-danh-muc': [], 'ma-ngoai-danh-muc': [], 'to-khai-xong': ['so_o', 'ten_tep'], 'giay-to-xong': ['so_giay', 'ten_tep'], 'khong-co-giay-to': [], 'khong-co-to-khai': [],
  'can-cu-xong': ['so_dieu'], 'khong-tim-thay-can-cu': [], 'phac-xong': ['so_buoc'], 'buoc-nguoi-dan-xong': ['so_buoc'], 'tep-qua-dai': ['so_ky_tu', 'gioi_han'],
  'tu-sua': ['cau'], 'cau-truc-con-loi': ['so_loi'], 'quy-tac-xong': ['so_quy_tac', 'so_dieu'], 'con-viec': ['so_viec'], 'het-viec': [],
  'hoi-chay-lai': ['giu'], 'thu-tuc-da-co': [], 'tep-qua-dai-chon-tep': ['so_ky_tu', 'gioi_han'], 'qua-suc-doc': [], 'qua-suc-doc-chon-tep': [],
  'khong-co-quy-tac': [], 'sua-xong': ['so_buoc'], 'chi-sua-quy-trinh': [], 'chua-co-thay-doi': [],
}
const FIX_KEYS = ['mui-ten-hong', 'thieu-bat-dau', 'thieu-ket-thuc-mot', 'thieu-ket-thuc-nhieu', 'nhanh-khong-nhan']
const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1])

const step = (over = {}) => ({ step: 'kiem_goi', tool: 'kiem_goi', skills: [], after: [], ...over })
const declaration = (over = {}) => ({ name: 'thu', title: 'Thử', mission: 'Thử', tools: ['kiem_goi'], skills: [], script: [step()], ...over })

function skillDir(t, text) {
  const dir = mkdtempSync(join(tmpdir(), 'skills-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'thu'))
  writeFileSync(join(dir, 'thu', 'SKILL.md'), text)
  return dir
}

test('the six skills load with the hash of their whole file', () => {
  const skills = loadSkills()
  assert.deepEqual([...skills.keys()].sort(), SKILL_NAMES)
  for (const [name, s] of skills) {
    assert.equal(s.name, name)
    assert.ok(s.description)
    assert.ok(Array.isArray(s.tools))
    assert.match(s.sha256, /^[0-9a-f]{64}$/)
    assert.equal(s.sha256, createHash('sha256').update(readFileSync(join(SKILLS_DIR, name, 'SKILL.md'))).digest('hex'))
    // The page shows the body: neither the licence header nor the front matter belongs in it.
    assert.doesNotMatch(s.body, /Licensed under|^---/)
  }
})

test('the chat sentences cover every key, each with its own placeholders', () => {
  const { templates } = loadSkills().get('noi-cho-nguoi-lon-tuoi')
  assert.ok(templates['to-khai-xong'].includes('{so_o}'))
  assert.deepEqual(Object.keys(templates).sort(), Object.keys(SAY_KEYS).sort())
  for (const [key, wanted] of Object.entries(SAY_KEYS)) assert.deepEqual(placeholders(templates[key]).sort(), [...wanted].sort(), key)
})

test('every fix rule has a sentence, and the end-step ones say «kết thúc»', () => {
  const { templates } = loadSkills().get('tu-sua-cau-truc')
  assert.deepEqual(Object.keys(templates).sort(), [...FIX_KEYS].sort())
  for (const key of FIX_KEYS) assert.deepEqual(placeholders(templates[key]).filter((p) => p !== 'buoc' && !(key === 'nhanh-khong-nhan' && ['moi', 'sau'].includes(p))), [], key)
  assert.ok(templates['thieu-ket-thuc-mot'].includes('kết thúc'))
  assert.ok(templates['thieu-ket-thuc-nhieu'].includes('kết thúc'))
})

test('the sketch skill carries the instructions and the example of workflowSketch', () => {
  const { body } = loadSkills().get('phac-quy-trinh-qd3424')
  assert.ok(body.includes(PROMPT_SKETCH))
  assert.ok(PROMPT_SKETCH.includes(`Tối đa ${MAX_STEPS} bước.`))
})

test('the sketch skill carries the instructions a revision sends', () => {
  assert.ok(loadSkills().get('phac-quy-trinh-qd3424').body.includes(PROMPT_REVISE))
})

// Every sentence ruleSuggest sends: its system prompt and the descriptions inside the tool it offers.
const descriptions = (node) => (node && typeof node === 'object' ? Object.entries(node).flatMap(([k, v]) => (k === 'description' && typeof v === 'string' ? [v] : descriptions(v))) : [])

test('the rule skill carries everything ruleSuggest sends to the model', () => {
  const { body } = loadSkills().get('dat-quy-tac-neu-thi')
  const sent = [PROMPT_RULES, ...descriptions(SUGGEST_TOOL)]
  assert.equal(sent.length, 5)
  for (const text of sent) assert.ok(body.includes(text), text)
})

test('every tool of the agent can be run', () => {
  const all = [bundle, form, legal, lookup, papers, rules, structure, workflow].flat()
  assert.deepEqual(all.map((t) => t.name).sort(), Object.keys(TOOL_ACCESS).sort())
  for (const t of all) assert.equal(typeof t.run, 'function', t.name)
})

test('the form reading skill carries the instructions of docReader', () => {
  assert.ok(loadSkills().get('doc-mau-to-khai').body.includes(PROMPT_C))
})

test('the papers skill carries the instructions of docReader', () => {
  assert.ok(loadSkills().get('trich-giay-to').body.includes(PROMPT_P))
})

test('the citizen steps skill carries the instructions sent to the model', () => {
  assert.ok(loadSkills().get('phac-buoc-nguoi-dan').body.includes(PROMPT_CITIZEN))
})

test('a skill without a name is refused with its file path', (t) => {
  const dir = skillDir(t, '---\ndescription: Thiếu tên\ntools: []\n---\nThân\n')
  assert.throws(() => loadSkills(dir), (err) => err.message.includes(join(dir, 'thu', 'SKILL.md')) && err.message.includes('name'))
})

test('a skill with Windows line ends, a tool list and templates is read', (t) => {
  const dir = skillDir(t, '<!--\r\nheader\r\n-->\r\n---\r\nname: thu\r\ndescription: Thử: có dấu hai chấm\r\ntools: [a, b]\r\n---\r\n# Thử\r\n\r\n## Câu mẫu\r\n\r\n- chao: Chào {ten}.\r\n\r\n## Khác\r\n\r\n- khong: Không phải câu mẫu\r\n')
  const s = loadSkills(dir).get('thu')
  assert.equal(s.description, 'Thử: có dấu hai chấm')
  assert.deepEqual(s.tools, ['a', 'b'])
  assert.deepEqual(s.templates, { chao: 'Chào {ten}.' })
})

test('defineAgent refuses a tool that does not exist', () => {
  assert.throws(() => defineAgent(declaration({ tools: ['kiem_goi', 'khong_co'] })), (err) => err instanceof Error && err.message.includes('khong_co'))
})

test('defineAgent refuses an unknown skill and a skill whose tools are not granted', () => {
  assert.throws(() => defineAgent(declaration({ skills: ['khong-co'] })), /khong-co/)
  assert.throws(() => defineAgent(declaration({ skills: ['dat-quy-tac-neu-thi'] })), /dat-quy-tac-neu-thi.*de_xuat_quy_tac/)
})

test('defineAgent refuses a script that steps outside the agent', () => {
  const bad = (script, pattern) => assert.throws(() => defineAgent(declaration({ script })), pattern)
  bad([step({ tool: 'kiem_cau_truc' })], /kiem_cau_truc/)
  bad([step({ skills: ['trich-can-cu'] })], /trich-can-cu/)
  bad([step({ after: ['buoc_la'] })], /buoc_la/)
  bad([step(), step()], /trùng mã bước «kiem_goi»/)
  // A step may only wait for an earlier one, so the script can never wait on itself.
  bad([step({ step: 'a', after: ['b'] }), step({ step: 'b', after: ['a'] })], /bước «a».*«b»/)
})

test('the procedure builder is granted the twelve tools of the spec, with their access', () => {
  const agent = getAgent('dung-thu-tuc')
  assert.deepEqual(Object.fromEntries(agent.tools.map((t) => [t.name, t.access])), TOOL_ACCESS)
  assert.deepEqual(agent.tools.filter((t) => t.usesModel).map((t) => t.name).sort(), [...MODEL_TOOLS].sort())
  for (const t of agent.tools) assert.deepEqual(Object.keys(t), ['name', 'title', 'access', 'usesModel'])
  assert.deepEqual(agent.skills.map((s) => s.name).sort(), SKILL_NAMES)
  for (const s of agent.skills) assert.deepEqual(Object.keys(s), ['name', 'description', 'sha256'])
  assert.deepEqual(listAgents(), [agent])
  assert.equal(getAgent('khong-co'), null)
})

test('the script runs the tools in the order of the spec', () => {
  assert.deepEqual(getAgent('dung-thu-tuc').script.map((s) => s.tool), ['tra_ma_thu_tuc', 'doc_to_khai', 'trich_giay_to', 'trich_can_cu', 'tra_dieu_luat', 'phac_quy_trinh', 'kiem_cau_truc', 'tu_sua_cau_truc', 'kiem_cau_truc', 'phac_buoc_nguoi_dan', 'de_xuat_quy_tac', 'kiem_goi'])
})

test('each step waits for what spec 6.1 says, and the bundle check always runs last', () => {
  const { script } = getAgent('dung-thu-tuc')
  assert.deepEqual(Object.fromEntries(script.map((s) => [s.step, s.after])), {
    tra_ma_thu_tuc: [], doc_to_khai: ['tra_ma_thu_tuc'], trich_giay_to: ['tra_ma_thu_tuc'], trich_can_cu: ['tra_ma_thu_tuc'], tra_dieu_luat: ['trich_can_cu'],
    phac_quy_trinh: ['tra_ma_thu_tuc'], kiem_cau_truc: ['phac_quy_trinh'], tu_sua_cau_truc: ['kiem_cau_truc'],
    kiem_lai_cau_truc: ['tu_sua_cau_truc'], phac_buoc_nguoi_dan: ['kiem_lai_cau_truc'], de_xuat_quy_tac: ['tra_dieu_luat'], kiem_goi: script.slice(0, -1).map((s) => s.step),
  })
  assert.deepEqual(script.filter((s) => s.always).map((s) => s.step), ['kiem_goi'])
})

test('a caller cannot change the registry through what it is given', () => {
  getAgent('dung-thu-tuc').script[0].after.push('kiem_goi')
  assert.deepEqual(getAgent('dung-thu-tuc').script[0].after, [])
})

async function start(t) {
  const app = await buildApp({
    logger: false,
    verifyUser: async (header) => { if (!header) throw new HttpError(401, 'Chưa đăng nhập'); return { username: 'chuyenvien.an', roles: ['chuyen-vien-so'], token: 'user' } },
    bffToken: async () => 's',
    gw: async () => [],
  })
  t.after(() => app.close())
  return (url, headers = { authorization: 'Bearer x' }) => app.inject({ method: 'GET', url, headers })
}

test('GET /api/agents lists the agents for a chuyên viên and needs a login', async (t) => {
  const get = await start(t)
  const res = await get('/api/agents')
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json(), listAgents())
  assert.ok(res.json().some((a) => a.name === 'dung-thu-tuc'))
  assert.equal((await get('/api/agents', {})).statusCode, 401)
})

test('GET /api/agents/skills/:name gives the text and hash of one skill', async (t) => {
  const get = await start(t)
  const { body, sha256 } = loadSkills().get('trich-can-cu')
  const res = await get('/api/agents/skills/trich-can-cu')
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json(), { name: 'trich-can-cu', body, sha256 })
  assert.equal((await get('/api/agents/skills/khong-co')).statusCode, 404)
  assert.equal((await get('/api/agents/skills/..%2F..%2Fpackage.json')).statusCode, 404)
  assert.equal((await get('/api/agents/skills/trich-can-cu', {})).statusCode, 401)
})
