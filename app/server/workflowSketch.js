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
import { readFileSync } from 'node:fs'
import { DATA } from './docReader.js'
import { createItemScanner } from './jsonItems.js'
import { sketchChat } from './agent.js'
import { redact } from './redact.js'
import { ReadError } from './readErrors.js'
import { AI_TASKS, MAX_STEPS, applyOps, checkStep, mergeLanes } from './luong.js'

// The first three steps of one process of the HCM 3424 decision, as the table rows `docText` makes of a Word table.
const EXAMPLE = (() => {
  const { processes } = JSON.parse(readFileSync(new URL('../data/qtnb/hcm-3424.json', import.meta.url), 'utf8'))
  const done = processes[0].branches[0].steps.slice(0, 3)
  const rows = done.map((s) => `${s.no} | ${s.content} | ${s.role} | ${s.time.trim()}`)
  const steps = done.map((s, i) => ({
    id: `b${i + 1}`, title: s.content, lane: s.role, kind: i === 0 ? 'start' : i === done.length - 1 ? 'end' : 'task',
    next: i === done.length - 1 ? [] : [{ to: `b${i + 2}` }], source: 's1', quote: rows[i],
  }))
  return `Ví dụ (tài liệu s1):\n<<<\n${rows.map((row, i) => `[${i + 1}] ${row}`).join('\n')}\n>>>\nTrả về: ${JSON.stringify({ steps })}`
})()

const STEP_PROPS = {
  id: { type: 'string' },
  title: { type: 'string' },
  lane: { type: 'string' },
  kind: { type: 'string', enum: ['start', 'task', 'decision', 'end', 'ai', 'gate'] },
  next: { type: 'array', items: { type: 'object', properties: { to: { type: 'string' }, label: { type: 'string' } }, required: ['to'] } },
  source: { type: 'string' },
  quote: { type: 'string' },
  does: { type: 'string', enum: Object.keys(AI_TASKS) },
}
// `does` only means something for an ai step, so it is the one property a step may leave out.
const STEP = { type: 'object', properties: STEP_PROPS, required: Object.keys(STEP_PROPS).filter((k) => k !== 'does') }

export const SCHEMA_SKETCH = { type: 'object', properties: { steps: { type: 'array', items: STEP } }, required: ['steps'] }

export const SCHEMA_REVISE = {
  type: 'object',
  properties: {
    ops: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          op: { type: 'string', enum: ['add', 'edit', 'drop', 'link'] },
          id: { type: 'string' },
          from: { type: 'string' },
          to: { type: 'string' },
          label: { type: 'string' },
          step: STEP,
          patch: { type: 'object', properties: STEP_PROPS },
        },
        required: ['op'],
      },
    },
  },
  required: ['ops'],
}

const RULES = `- id: mã ngắn không trùng nhau ("b1", "b2", ...). title: tên bước bằng tiếng Việt.
- lane: tên vai thực hiện bước, chép đúng như trong tài liệu; source: mã tài liệu (ví dụ "s1").
- quote: chép nguyên văn dòng của tài liệu nói về bước đó (đúng từng chữ, giữ dấu và dấu « | » giữa các ô của bảng), không kèm số dòng "[n]". Vai và thời gian của bước phải nằm trong câu trích.
- Không tự viết con số (giờ, ngày) ngoài câu trích. Chỉ dùng điều có trong tài liệu.
- kind: "start" cho bước đầu, "end" cho bước cuối, "decision" cho bước rẽ nhánh (2 đến 4 phần tử next, mỗi phần tử có label như "Đạt", "Chưa đạt"), còn lại "task".
- next: các bước kế tiếp ({"to": mã bước, "label": nhãn nhánh nếu có}); mã trong "to" phải là mã bước có thật.
- kind "ai": bước máy làm, chỉ dùng khi tài liệu hoặc yêu cầu nói có việc đọc giấy tờ, đối chiếu thành phần hồ sơ, hoặc soạn kết quả, thông báo; does là "doc-giay", "doi-chieu" hoặc "soan"; lane để "Trợ lý AI".
- Sau mỗi bước "ai" phải là một bước "gate": người chốt kết quả, ở làn của người đó; gate có 1 đến 4 next, hơn 1 thì mỗi next có label.
- Dùng "gate" (không dùng "decision") khi một người ra quyết định về hồ sơ.
- Tối đa ${MAX_STEPS} bước.
${DATA}`

export const PROMPT_SKETCH = `Bạn phác quy trình xử lý một thủ tục hành chính từ các tài liệu cán bộ gửi, theo yêu cầu của cán bộ, thành các bước theo thứ tự.
${RULES}
Trả về JSON {"steps": [...]}.

${EXAMPLE}`

export const PROMPT_REVISE = `Bạn sửa một quy trình đã phác theo yêu cầu mới của cán bộ. Mỗi bước hiện có kèm "locked": bước locked là bước cán bộ đã giữ, không được sửa hoặc bỏ.
Chỉ trả về phần thay đổi, là danh sách lệnh ops:
- {"op": "add", "step": {...}}: thêm bước mới với mã chưa có.
- {"op": "edit", "id": mã, "patch": {...}}: sửa bước chưa locked; patch chỉ gồm trường cần đổi.
- {"op": "drop", "id": mã}: bỏ bước chưa locked.
- {"op": "link", "from": mã, "to": mã, "label": nhãn}: thêm cạnh; từ bước locked chỉ được nối tới bước mới thêm.
Một bước ({...}) có các trường:
${RULES}
Trả về JSON {"ops": [...]}.`

const docsText = (sources) => sources.map((s) => `TÀI LIỆU ${s.id} «${s.name}» (${s.lines.length} dòng):\n<<<\n${s.lines.map((l) => `[${l.n}] ${l.text}`).join('\n')}\n>>>`).join('\n\n')
const userSketch = (prompt, sources) => `${DATA}\n\n${docsText(sources)}\n\nYÊU CẦU CỦA CÁN BỘ: ${prompt}`
const userRevise = (luong, prompt, sources) => {
  const steps = luong.steps.map((s) => ({
    id: s.id, title: s.title, lane: luong.lanes.find((l) => l.id === s.lane)?.name ?? s.lane, kind: s.kind, next: s.next,
    ...(s.kind === 'ai' ? { does: s.does } : {}),
    locked: s.status === 'kept' || s.status === 'edited',
  }))
  return `${DATA}\n\nQUY TRÌNH HIỆN CÓ: ${JSON.stringify(steps)}\n\n${docsText(sources)}\n\nYÊU CẦU MỚI CỦA CÁN BỘ: ${prompt}`
}

// Every line passes through redact() before a model sees it and before checkStep runs on it, so a masked value never breaks
// a quote match. redact() keeps newlines and is idempotent, so line numbers hold and sketchChat redacting again changes nothing.
const redactSources = (sources) => sources.map((s) => ({ ...s, lines: s.lines.map((l) => ({ ...l, text: redact(l.text) })) }))
const sourceInfo = (s) => ({ id: s.id, name: s.name, sha256: s.sha256, lines: s.lines.length })

// Marks an answer that is not the JSON asked for, so it is read once more instead of failing the whole read.
class BadAnswer extends Error {}

/** Runs `attempt` up to twice: a BadAnswer calls onReset and tries again; a second one is reader-failed. */
async function twice(attempt, onReset) {
  for (let n = 1; ; n++) {
    try {
      return await attempt()
    } catch (err) {
      if (!(err instanceof BadAnswer)) throw err
      if (n === 2) throw new ReadError('reader-failed')
      onReset()
    }
  }
}

// One streamed answer: each item of `arrayKey` goes to onItem. A fallback of sketchChat (Claude cut off, Ollama starts over)
// gets a new scanner, voids what the caller collected (resetState) and calls onReset, like a bad answer.
async function streamItems({ messages, schema, arrayKey, signal, chat, onItem, onReset, resetState }) {
  let scanner = createItemScanner(arrayKey)
  const onContent = (text) => {
    let raws
    try {
      raws = scanner.push(text)
    } catch {
      // Not the scanner's message: it can quote model output built from the document.
      throw new BadAnswer('The model answer is not the expected JSON')
    }
    raws.forEach(onItem)
  }
  const onFallback = () => {
    scanner = createItemScanner(arrayKey)
    resetState()
    onReset()
  }
  const answer = await chat(messages, { schema, signal, onContent, onFallback })
  if (!scanner.complete()) throw new BadAnswer('The model answer is incomplete')
  return answer
}

/**
 * Sketches a workflow from documents and the officer's prompt. `sources` is [{ id, name, sha256, lines: [{ n, text }] }].
 * onStep(step) gets each checked step as it arrives (its `lane` is still the role name; the returned luong has merged lane
 * ids); onReset() means the steps sent so far are void (a bad answer read again, or Claude cut off and Ollama starts over).
 * Steps beyond MAX_STEPS are ignored without a word (structureErrors says nothing about them), as are steps with no id and
 * later steps whose id is already used. `next` edges to an id that is not a step are dropped and counted in `droppedEdges`;
 * the other structure problems are left to structureErrors. Errors of chat (ReadError, AbortError) pass through unchanged;
 * two bad answers give ReadError('reader-failed').
 * @returns {Promise<{ luong: object, droppedEdges: number, model: string, provider: string, seconds: number }>}
 */
export async function sketch({ prompt, sources, signal, chat = sketchChat, onStep = () => {}, onReset = () => {} }) {
  const docs = redactSources(sources)
  const messages = [{ role: 'system', content: PROMPT_SKETCH }, { role: 'user', content: userSketch(prompt, docs) }]
  let steps = []
  const onItem = (raw) => {
    const step = steps.length < MAX_STEPS && checkStep(raw, { sources: docs })
    if (!step || !step.id || steps.some((s) => s.id === step.id)) return
    steps.push(step)
    onStep(step)
  }
  const answer = await twice(async () => {
    steps = []
    const a = await streamItems({ messages, schema: SCHEMA_SKETCH, arrayKey: 'steps', signal, chat, onItem, onReset, resetState: () => { steps = [] } })
    if (!steps.length) throw new BadAnswer('The model answer has no usable step')
    return a
  }, onReset)
  const ids = new Set(steps.map((s) => s.id))
  const edges = steps.reduce((n, s) => n + s.next.length, 0)
  steps = steps.map((s) => ({ ...s, next: s.next.filter((e) => ids.has(e.to)) }))
  const droppedEdges = edges - steps.reduce((n, s) => n + s.next.length, 0)
  const luong = { prompt, sources: docs.map(sourceInfo), ...mergeLanes(steps) }
  return { luong, droppedEdges, model: answer.model, provider: answer.provider, seconds: answer.seconds }
}

/**
 * Asks for edits to `luong` (steps `kept` or `edited` are marked locked) and applies them with applyOps, which refuses any
 * op that touches a locked step. `sources` is required: the lines of every source in luong.sources plus any new ones (a missing
 * or non-array value throws TypeError); ones luong does not know yet are added to its sources.
 * @returns {Promise<{ luong: object, refused: string[], model: string, provider: string, seconds: number }>}
 */
export async function revise({ luong, prompt, sources, signal, chat = sketchChat, onReset = () => {} }) {
  if (!Array.isArray(sources)) throw new TypeError('revise needs sources: the lines of every source of the workflow')
  const docs = redactSources(sources)
  const messages = [{ role: 'system', content: PROMPT_REVISE }, { role: 'user', content: userRevise(luong, prompt, docs) }]
  let ops = []
  let answer
  await twice(async () => {
    ops = []
    answer = await streamItems({ messages, schema: SCHEMA_REVISE, arrayKey: 'ops', signal, chat, onItem: (o) => ops.push(o), onReset, resetState: () => { ops = [] } })
  }, onReset)
  const applied = applyOps(luong, ops, { sources: docs })
  const known = new Set((luong.sources ?? []).map((s) => s.id))
  const added = docs.filter((s) => !known.has(s.id)).map(sourceInfo)
  return {
    luong: { ...applied.luong, prompt, sources: [...(luong.sources ?? []), ...added] },
    refused: applied.refused, model: answer.model, provider: answer.provider, seconds: answer.seconds,
  }
}
