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
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { extractText } from '../server/docText.js'
import { readDocument } from '../server/docReader.js'
import { readerChat, readerConfig } from '../server/readerLlm.js'
import { expectedItems, gate, scoreItems, summarize } from './readerScore.js'

const say = (s = '') => console.error(s)
// Credentials may be embedded in a configured URL; the log shows the host only.
const hostOnly = (url) => { try { return new URL(url).host } catch { return 'unparsable URL' } }
const round = (x) => Math.round(x * 100) / 100
const read = (name) => readFileSync(new URL(name, import.meta.url))

/** Reads one document `runs` times with `chat`; every run is scored on its own so a failed read does not hide the others. */
export async function measureCase(c, answers, { chat, runs, config }) {
  const expected = expectedItems(answers, c.answer, c.kind)
  const kind = c.file.endsWith('.pdf') ? 'pdf' : 'docx'
  const { lines } = await extractText(read(`docs/${c.file}`), kind, { timeoutMs: config.extractTimeoutMs, maxPages: config.maxPages })
  const results = []
  for (let n = 1; n <= runs; n++) {
    const t0 = performance.now()
    let firstItemSeconds = null
    try {
      const result = await readDocument({
        kind: c.kind,
        lines,
        chat,
        onItem: () => { firstItemSeconds ??= round((performance.now() - t0) / 1000) },
      })
      results.push({ run: n, seconds: round((performance.now() - t0) / 1000), firstItemSeconds, score: scoreItems(result.items, expected, c.kind) })
    } catch (err) {
      // The code is enough to tell what failed; the message of a ReadError may quote the document.
      results.push({ run: n, error: err?.code ?? err?.name ?? 'Error', seconds: round((performance.now() - t0) / 1000) })
    }
  }
  return { id: c.id, file: c.file, kind: c.kind, expected: expected.length, runs: results }
}

export function report(cases, { commit, config }) {
  const runs = cases.flatMap((c) => c.runs)
  const summary = summarize(runs, cases.flatMap((c) => c.runs.map(() => c.expected)))
  return { commit, model: config.model, context: config.context, runs: cases[0]?.runs.length ?? 0, cases, summary, gate: gate(config.model, summary) }
}

// A hand-built result: one step with the wrong role but a flag, one with the wrong hours and no flag.
function selftest() {
  const expected = [
    { ma: 'a', vai: 'mot-cua', so_gio_ok: [1], keys: ['nhận'] },
    { ma: 'b', vai: 'cong-chuc', so_gio_ok: [2], keys: ['thẩm định'] },
  ]
  const step = (key, ten, vai, so_gio, flags) => ({ key, kind: 'step', value: { ten, vai, so_gio }, quote: '', quoteStatus: 'verbatim', flags })
  const s = scoreItems([step('s1', 'Nhận hồ sơ', 'cong-chuc', 1, [{ code: 'role-suspect' }]), step('s2', 'Thẩm định', 'cong-chuc', 5, [])], expected, 'flow')
  if (s.unflaggedWrong !== 1 || s.wrong.length !== 2 || s.found !== 2) throw new Error(`selftest failed: ${JSON.stringify(s)}`)
  console.log('selftest ok')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.env.EVAL_SELFTEST === '1') {
    selftest()
  } else {
    const config = readerConfig()
    const runs = Math.max(1, Math.floor(Number(process.env.EVAL_RUNS)) || 3)
    say(`Reading with ${config.model} at ${hostOnly(config.base)}, context ${config.context}, ${runs} run(s) per document`)
    const answers = JSON.parse(read('docs/answers.json'))
    const caseList = JSON.parse(read('reader-cases.json'))
    const cases = []
    for (const c of caseList) {
      const m = await measureCase(c, answers, { chat: readerChat, runs, config })
      cases.push(m)
      for (const r of m.runs) {
        say(`${r.error ? 'ERR ' : r.score.unflaggedWrong ? 'MISS' : 'ok  '} ${c.id} run ${r.run}: ${r.error ?? `${r.score.found}/${r.score.expected} rows, ${r.score.unflaggedWrong} unflagged wrong`} (${r.seconds}s)`)
      }
    }
    const out = report(cases, { commit: process.env.EVAL_COMMIT ?? null, config })
    const { flows, forms } = out.summary
    say(`\n${out.model}: procedure rows ${flows.found}/${flows.expected}, form fields ${forms.found}/${forms.expected} strict, ${forms.foundLenient}/${forms.expected} lenient, unflagged wrong ${out.summary.unflaggedWrong}, gate ${out.gate.name} ${out.gate.pass ? 'PASS' : `FAIL (${out.gate.reasons.join('; ')})`}`)
    process.stdout.write(JSON.stringify(out, null, 2) + '\n')
    // 3 is a failed gate; any other non-zero code is a crash, so the script can tell them apart.
    if (!out.gate.pass) process.exitCode = 3
  }
}
