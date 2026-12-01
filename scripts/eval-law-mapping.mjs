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
import { localChat as chat } from '../app/server/agent.js'
import { readCrosswalk } from '../app/server/crosswalk.js'
import { todayVN } from '../app/server/lawTime.js'
import { mapArticle, scoreMapping, formatTable } from '../app/server/lawMapping.js'

// Above the 60 s of one agent.js call: the rest covers the wait in the shared LLM queue.
const ARTICLE_TIMEOUT_MS = 120_000
const say = (s = '') => console.error(s)

const crosswalk = readCrosswalk()
const articlesOf = (slug) => JSON.parse(readFileSync(new URL(`../app/data/laws/${slug}.json`, import.meta.url), 'utf8'))
  .articles.map((a) => ({ id: `${slug}/dieu-${a.number}`, number: a.number, title: a.title, text: a.text }))
const oldArticles = articlesOf(crosswalk.from)
const newArticles = articlesOf(crosswalk.to)
const numbers = [...new Set(crosswalk.rows.map((r) => r.from.article))].sort((a, b) => a - b)

// One article at a time: the measure is the time a reviewer waits per line, not the throughput of the queue.
const items = []
for (const number of numbers) {
  const oldArticle = oldArticles.find((a) => a.number === number)
  if (!oldArticle) {
    // Counted as a miss: the table and the law file disagree, and the measure must show it rather than stop.
    const id = `${crosswalk.from}/dieu-${number}`
    say(`${id}: error: ${crosswalk.from} has no Điều ${number}`)
    items.push({ old_article: id, proposal: { source: 'ai', to: [], error: `${crosswalk.from} không có Điều ${number}` } })
    continue
  }
  const proposal = await mapArticle({ oldArticle, newArticles, chat, signal: AbortSignal.timeout(ARTICLE_TIMEOUT_MS) })
  items.push({ old_article: oldArticle.id, proposal })
  const kept = proposal.to.map((t) => t.article).join(', ') || '-'
  say(`${oldArticle.id}: ${proposal.error ? `error: ${proposal.error}` : `AI ${kept}, old quote ${proposal.checks.old ? 'verbatim' : 'not verbatim'}`} (${proposal.seconds}s)`)
}

const score = scoreMapping(items, crosswalk)
const seconds = items.map((i) => i.proposal.seconds ?? 0)
const summary = {
  date: todayVN(),
  model: items.find((i) => i.proposal.model)?.proposal.model ?? null,
  crosswalk: `${crosswalk.from} -> ${crosswalk.to}`,
  correct: score.correct,
  total: score.total,
  rate: score.rate,
  errors: items.filter((i) => i.proposal.error).length,
  seconds: { perArticle: Object.fromEntries(items.map((i) => [i.old_article, i.proposal.seconds])), total: Math.round(seconds.reduce((s, x) => s + x, 0) * 100) / 100 },
}
say(`\n${summary.model}, ${summary.date}, ${summary.crosswalk}`)
say(formatTable(score))
say(`Model errors: ${summary.errors}; seconds in total: ${summary.seconds.total}`)
// A measure, not a gate: a low score still exits 0.
process.stdout.write(JSON.stringify({ summary, rows: score.rows, items }, null, 2) + '\n')
