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
import { chat, providerInfo } from '../server/agent.js'
import { precheckFields, questionsOf } from '../server/precheck.js'
import { fillForm, guessFacts, maskNames } from '../server/precheckAi.js'
import { redact } from '../server/redact.js'
import { caseRows, summarize } from './precheckScore.js'

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const say = (s = '') => console.error(s)
const quantile = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)] ?? null }

// The answer key is written against the procedure and the rules in the repository, so the run reads the same files.
const cases = readJson('./precheck-cases.json')
const questions = questionsOf(readJson('../data/rules/1.004873.json'))
const fields = precheckFields(readJson('../data/services/1.004873.jsonld'))

// The model that answered each call: Claude falls back to Ollama on its own.
const answeredBy = {}
const counted = async (...args) => {
  const message = await chat(...args)
  answeredBy[message.model] = (answeredBy[message.model] ?? 0) + 1
  return message
}
const log = { warn: ({ tool, error }, text) => say(`${text}: ${tool}, ${error}`) }

const byKey = (list, key) => Object.fromEntries(list.map((x) => [x[key], x.value]))
const calls = {
  guess: async (said) => {
    const { guesses, down } = await guessFacts({ chat: counted, questions, said, log })
    return { returned: guesses, got: byKey(guesses, 'fact'), down }
  },
  fill: async (said) => {
    const { values, down } = await fillForm({ chat: counted, fields, said, log })
    return { returned: values, got: byKey(values, 'field'), down }
  },
  // Each hidden stretch of the original sentence is a name the model found.
  names: async (said) => {
    const { spans, down } = await maskNames({ chat: counted, text: said[0], log })
    const text = redact(said[0])
    return { returned: spans, got: { names: spans.map(({ start, length }) => text.slice(start, start + length)) }, down }
  },
}

const results = []
for (const [kind, call] of Object.entries(calls)) {
  for (const c of cases[kind]) {
    const t0 = performance.now()
    const { returned, got, down } = await call(c.said)
    const seconds = Math.round((performance.now() - t0) / 10) / 100
    const rows = caseRows(kind, c, { got, down })
    results.push({ kind, id: c.id, said: c.said, seconds, down, returned, rows })
    const misses = rows.filter((r) => r.score !== 'dung')
    say(`${down ? 'DOWN' : misses.length ? 'MISS' : 'ok  '} ${c.id} (${seconds}s)${misses.map((r) => ` ${r.key}: ${r.expected} -> ${r.got}`).join(';')}`)
  }
}
// A run in which no call answered measures nothing, so it saves no result.
if (results.every((r) => r.down)) throw new Error('Mô hình không trả lời ca nào')

const rows = results.flatMap((r) => r.rows)
const seconds = results.map((r) => r.seconds)
const summary = {
  date: new Date().toISOString().slice(0, 10),
  commit: process.env.EVAL_COMMIT ?? null,
  provider: providerInfo().provider,
  model: providerInfo().model,
  answeredBy,
  cases: Object.fromEntries(Object.keys(calls).map((k) => [k, cases[k].length])),
  down: Object.fromEntries(Object.keys(calls).map((k) => [k, results.filter((r) => r.kind === k && r.down).length])),
  all: summarize(rows),
  // Without the rows where saying nothing is right, which a model that never answers would also get.
  answerable: summarize(rows.filter((r) => r.expected !== null)),
  seconds: { p50: quantile(seconds, 0.5), p95: quantile(seconds, 0.95) },
}

say(`\n${summary.model}, commit ${summary.commit}, ${summary.date}`)
for (const [m, n] of Object.entries(answeredBy)) say(`Mô hình đã trả lời: ${m} x ${n}`)
for (const [name, scores] of [['Mọi mục', summary.all], ['Mục có đáp án', summary.answerable]]) {
  for (const [kind, m] of Object.entries(scores)) say(`${name}, ${kind}: đúng ${m.dung}/${m.n} = ${m.pct}%, sai ${m.sai}, bỏ trống ${m.boTrong}, lời gọi hỏng ${summary.down[kind]}`)
}
say(`Giây mỗi lời gọi: p50 ${summary.seconds.p50}, p95 ${summary.seconds.p95}`)

process.stdout.write(JSON.stringify({ summary, results }, null, 2) + '\n')
