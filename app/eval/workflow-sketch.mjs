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
import { readFileSync } from 'node:fs'
import { sketch } from '../server/workflowSketch.js'
import { providerInfo } from '../server/agent.js'

const say = (s = '') => console.error(s)
const round = (x) => Math.round(x * 1000) / 1000
const norm = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase()
// Five QĐ 3424 procedures of the first branch each; the table is rebuilt the way docText joins a Word row.
const CODES = ['2.000908', '1.002211', '1.001193', '1.000894', '2.000815']
const data = JSON.parse(readFileSync(new URL('../data/qtnb/hcm-3424.json', import.meta.url)))

export function asLines(proc) {
  const rows = proc.branches[0].steps.map((s) => [s.no, s.content, s.remark, s.role, s.time].map((c) => String(c ?? '').replace(/\s+/g, ' ').trim()).join(' | '))
  const texts = [`Quy trình nội bộ giải quyết thủ tục hành chính: ${proc.name} (mã ${proc.code})`, 'Bước | Nội dung công việc | Ghi chú | Trách nhiệm thực hiện | Thời gian xử lý', ...rows]
  return texts.map((text, i) => ({ n: i + 1, p: 1, text }))
}

const words = (s) => new Set(norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean))
const similar = (a, b) => {
  const x = words(a); const y = words(b)
  const hit = [...x].filter((w) => y.has(w)).length
  return hit / Math.max(1, Math.min(x.size, y.size)) >= 0.7
}

/** Scores one sketch against the expected steps: a step is found when a produced title is close to the expected content. */
export function score(expected, luong) {
  const steps = luong.steps
  const laneName = (s) => luong.lanes.find((l) => l.id === s.lane)?.name ?? ''
  const found = expected.map((e) => steps.find((s) => similar(s.title, e.content)))
  const roleOk = expected.filter((e, i) => found[i] && (norm(laneName(found[i])).includes(norm(e.role)) || norm(e.role).includes(norm(laneName(found[i]))))).length
  return {
    expected: expected.length,
    produced: steps.length,
    namesFound: found.filter(Boolean).length,
    rolesOk: roleOk,
    withQuote: steps.filter((s) => s.src.from !== null).length,
    statusAi: steps.filter((s) => s.status === 'ai').length,
    aiWithoutGate: steps.filter((s) => s.kind === 'ai' && (s.next.length === 0 || s.next.some((e) => steps.find((t) => t.id === e.to)?.kind !== 'gate'))).length,
  }
}

function selftest() {
  const expected = [{ content: 'Thẩm định, xử lý hồ sơ', role: 'Công chức' }]
  const luong = { lanes: [{ id: 'cc', name: 'Công chức được phân công xử lý hồ sơ' }], steps: [{ title: 'Thẩm định hồ sơ, xử lý', lane: 'cc', src: { from: 3 }, status: 'ai' }] }
  const s = score(expected, luong)
  if (s.namesFound !== 1 || s.rolesOk !== 1 || s.withQuote !== 1) throw new Error(`selftest failed: ${JSON.stringify(s)}`)
  const ai = (id, to) => ({ id, kind: 'ai', next: [{ to }], title: '', lane: 'cc', src: { from: null }, status: 'ai' })
  const bad = score(expected, { lanes: luong.lanes, steps: [ai('a', 'e'), { id: 'e', kind: 'end', next: [], title: '', lane: 'cc', src: { from: null }, status: 'ai' }] })
  const good = score(expected, { lanes: luong.lanes, steps: [ai('a', 'g'), { id: 'g', kind: 'gate', next: [], title: '', lane: 'cc', src: { from: null }, status: 'ai' }] })
  const dead = score(expected, { lanes: luong.lanes, steps: [{ ...ai('a', 'x'), next: [] }] })
  if (dead.aiWithoutGate !== 1 || bad.aiWithoutGate !== 1 || good.aiWithoutGate !== 0) throw new Error(`selftest failed: ${JSON.stringify({ bad, good })}`)
  console.log('selftest ok')
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  if (process.env.EVAL_SELFTEST === '1') {
    selftest()
  } else {
    const wanted = process.env.EVAL_CASES ? process.env.EVAL_CASES.split(',') : CODES
    const only = wanted.filter((c) => data.processes.some((p) => p.code === c))
    for (const c of wanted.filter((c) => !only.includes(c))) say(`Unknown code ${c}, skipped`)
    const info = providerInfo()
    say(`Sketching with ${info.provider} / ${info.model}, ${only.length} case(s)`)
    const cases = []
    for (const code of only) {
      const proc = data.processes.find((p) => p.code === code)
      const lines = asLines(proc)
      const sources = [{ id: 's1', name: `QT ${code}.docx`, sha256: createHash('sha256').update(JSON.stringify(lines)).digest('hex'), lines }]
      const prompt = `Tạo quy trình ${proc.name.toLowerCase()}`
      try {
        const r = await sketch({ prompt, sources })
        const s = score(proc.branches[0].steps, r.luong)
        cases.push({ code, provider: r.provider, model: r.model, seconds: round(r.seconds), droppedEdges: r.droppedEdges, ...s })
        say(`ok  ${code}: names ${s.namesFound}/${s.expected}, roles ${s.rolesOk}/${s.expected}, quotes ${s.withQuote}/${s.produced} (${round(r.seconds)}s via ${r.provider})`)
      } catch (err) {
        cases.push({ code, error: err?.code ?? err?.name ?? 'Error' })
        say(`ERR ${code}: ${err?.code ?? err?.name}`)
      }
    }
    const ok = cases.filter((c) => !c.error)
    const sum = (k) => ok.reduce((n, c) => n + c[k], 0)
    const pct = (a, b) => (b ? round((100 * a) / b) : null)
    const summary = {
      cases: cases.length, failed: cases.length - ok.length,
      namesPct: pct(sum('namesFound'), sum('expected')), rolesPct: pct(sum('rolesOk'), sum('expected')), quotePct: pct(sum('withQuote'), sum('produced')),
      aiWithoutGate: sum('aiWithoutGate'), // target 0
    }
    say(`\nnames ${summary.namesPct}%, roles ${summary.rolesPct}%, steps with a quote ${summary.quotePct}%, ai steps without a gate ${summary.aiWithoutGate} (target 0)`)
    process.stdout.write(JSON.stringify({ date: new Date().toISOString().slice(0, 10), commit: process.env.EVAL_COMMIT ?? null, provider: info.provider, model: info.model, summary, cases }, null, 2) + '\n')
  }
}
