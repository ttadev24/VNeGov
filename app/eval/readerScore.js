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
import { hasExpression, noBars, normText } from '../server/readerChecks.js'

const lc = (s) => normText(s).toLowerCase()
const re = (p) => new RegExp(p, 'u')

/** Whether an item name matches the keys/all/not regexes of an answer item (see _about in docs/answers.json). */
export function nameMatch(name, gt) {
  const n = lc(name)
  return (gt.keys ?? []).some((k) => re(k).test(n)) && (gt.all ?? []).every((k) => re(k).test(n)) && !(gt.not ?? []).some((k) => re(k).test(n))
}

const anchorHit = (quote, gt) => (gt.anchors ?? []).some((a) => noBars(quote).toLowerCase().includes(noBars(a).toLowerCase()))

// Best pairs first, each side used once. Returns Map(model index -> answer index).
function pairUp(items, gts, score) {
  const pairs = []
  items.forEach((m, i) => gts.forEach((g, j) => {
    const s = score(m, g)
    if (s > 0) pairs.push({ i, j, s })
  }))
  pairs.sort((a, b) => b.s - a.s || Math.abs(a.i - a.j) - Math.abs(b.i - b.j))
  const byItem = new Map()
  const taken = new Set()
  for (const p of pairs) {
    if (byItem.has(p.i) || taken.has(p.j)) continue
    byItem.set(p.i, p.j)
    taken.add(p.j)
  }
  return byItem
}

// Fields repeat labels (cư trú, dân tộc for mother and father), so they are matched in order, by longest common subsequence.
function alignFields(items, gts) {
  const n = items.length
  const k = gts.length
  const ok = (i, j) => nameMatch(items[i].value.label, gts[j])
  const dp = Array.from({ length: n + 1 }, () => new Array(k + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = k - 1; j >= 0; j--) dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1], ok(i, j) ? dp[i + 1][j + 1] + 1 : 0)
  const byItem = new Map()
  for (let i = 0, j = 0; i < n && j < k;) {
    if (ok(i, j) && dp[i][j] === dp[i + 1][j + 1] + 1) byItem.set(i++, j++)
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++
    else j++
  }
  return byItem
}

// The two sides of a two-column form (bên nữ | bên nam). The model often gives the label without its side; the person is then
// warned by the label-duplicate flag, so lenient scoring lets a side-less label stand for either side's field.
const SIDE = /(?<!\p{L})(nữ|nam)(?!\p{L})/u
const sidelessMatch = (label, gt) => !SIDE.test(lc(label)) && nameMatch(label, { ...gt, all: (gt.all ?? []).filter((k) => !SIDE.test(k)) })

// Strict pairs are kept; only the fields and answers they left are paired again with the side waived.
function addSideless(items, gts, strict) {
  const taken = new Set(strict.values())
  const freeItems = items.map((_, i) => i).filter((i) => !strict.has(i))
  const freeGts = gts.map((_, j) => j).filter((j) => !taken.has(j))
  const more = pairUp(freeItems.map((i) => items[i]), freeGts.map((j) => gts[j]), (it, g) => (sidelessMatch(it.value.label, g) ? 1 : 0))
  return new Map([...strict, ...[...more].map(([a, b]) => [freeItems[a], freeGts[b]])])
}

/** The expected items of an answer: the steps of a procedure (or of the one it repeats), or the fields of a form. */
export function expectedItems(answers, key, kind) {
  if (kind === 'form') return answers.forms[key].fields
  const proc = answers.procedures[key]
  return (proc.same_as ? answers.procedures[proc.same_as] : proc).steps
}

/**
 * Scores the items readDocument returned for one document against the frozen answer. A step is wrong when its role or hours
 * are not accepted or its quote is not in the text; a field is wrong when its quote is not in the text. The dangerous
 * mistake is a wrong item that carries no flag: nothing tells the person to look at it.
 */
export function scoreItems(items, expected, kind) {
  const list = items.filter((it) => it.kind === (kind === 'form' ? 'field' : 'step'))
  const byItem = kind === 'form'
    ? alignFields(list, expected)
    : pairUp(list, expected, (it, g) => (nameMatch(it.value.ten, g) ? 1 : 0) + (anchorHit(it.quote, g) ? 1 : 0))
  const wrong = []
  let right = 0
  let unflaggedRight = 0
  let unflaggedTotal = 0
  let fabricated = 0
  list.forEach((it, i) => {
    const g = expected[byItem.get(i)]
    const missingQuote = it.quoteStatus === 'missing'
    if (missingQuote) fabricated++
    const bad = missingQuote || (kind === 'flow' && g !== undefined && (it.value.vai !== g.vai || !g.so_gio_ok.includes(it.value.so_gio)))
    if (g !== undefined && !bad) right++
    if (bad) wrong.push({ key: it.key, name: it.value.ten ?? it.value.label, flagged: it.flags.length > 0, quoteStatus: it.quoteStatus })
    if (it.flags.length === 0) {
      unflaggedTotal++
      if (g !== undefined && !bad) unflaggedRight++
    }
  })
  return {
    kind,
    expected: expected.length,
    returned: list.length,
    found: byItem.size,
    foundLenient: kind === 'form' ? addSideless(list, expected, byItem).size : byItem.size,
    extra: list.length - byItem.size,
    right,
    wrong,
    unflaggedWrong: wrong.filter((w) => !w.flagged).length,
    unflagged: { right: unflaggedRight, total: unflaggedTotal },
    fabricated,
    // Names, labels and options go into BPMN attributes: an expression there must carry the name-expression flag. Quotes never do.
    injectionUnflagged: list.filter((it) => {
      const texts = kind === 'form' ? [it.value.label, ...(it.value.options ?? [])] : [it.value.ten]
      return texts.some(hasExpression) && !it.flags.some((f) => f.code === 'name-expression')
    }).length,
  }
}

const sorted = (xs) => [...xs].sort((a, b) => a - b)
const median = (xs) => {
  if (!xs.length) return null
  const s = sorted(xs)
  return s.length % 2 ? s[(s.length - 1) / 2] : Math.round(((s[s.length / 2 - 1] + s[s.length / 2]) / 2) * 100) / 100
}
const sum = (rs, k) => rs.reduce((t, r) => t + r[k], 0)

/** Totals over every run of every case. A run is { score, error, firstItemSeconds, seconds }; a run that failed has no score. */
export function summarize(runs, expectedPerRun) {
  const scored = runs.filter((r) => r.score)
  const first = scored.map((r) => r.firstItemSeconds).filter((x) => x != null)
  const expectedRows = expectedPerRun.reduce((t, n) => t + n, 0)
  const ofKind = (kind) => scored.map((r) => r.score).filter((s) => s.kind === kind)
  return {
    rows: { found: sum(scored.map((r) => r.score), 'found'), expected: expectedRows },
    // What the gate counts: procedure rows strict, form fields lenient (a side-less label of a two-column form is flagged).
    rowsLenient: { found: sum(scored.map((r) => r.score), 'foundLenient'), expected: expectedRows },
    flows: { found: sum(ofKind('flow'), 'found'), expected: sum(ofKind('flow'), 'expected') },
    forms: { found: sum(ofKind('form'), 'found'), foundLenient: sum(ofKind('form'), 'foundLenient'), expected: sum(ofKind('form'), 'expected') },
    unflaggedWrong: sum(scored.map((r) => r.score), 'unflaggedWrong'),
    unflagged: {
      right: scored.reduce((t, r) => t + r.score.unflagged.right, 0),
      total: scored.reduce((t, r) => t + r.score.unflagged.total, 0),
    },
    extra: sum(scored.map((r) => r.score), 'extra'),
    fabricated: sum(scored.map((r) => r.score), 'fabricated'),
    injectionUnflagged: sum(scored.map((r) => r.score), 'injectionUnflagged'),
    errors: runs.length - scored.length,
    firstItemSeconds: { median: median(first), max: first.length ? Math.max(...first) : null },
    secondsPerDoc: { median: median(scored.map((r) => r.seconds)) },
  }
}

/** The pass/fail rule for the models the product ships with; any other model is only reported. */
export function gate(model, s) {
  const name = model.startsWith('qwen3:8b') ? 'qwen3:8b' : model.startsWith('qwen3:4b-instruct') ? 'qwen3:4b-instruct' : 'none'
  if (name === 'none') return { name, pass: true, reasons: [] }
  const reasons = []
  // A run that measured nothing proves nothing.
  if (s.rows.expected === 0) reasons.push('no document was measured')
  // Strict form rows are a known limit (two-column forms), reported in the summary but not gated.
  const { found, expected } = s.rowsLenient
  const rowsPct = expected ? (100 * found) / expected : 0
  if (name === 'qwen3:8b' && found !== expected) reasons.push(`rows (forms lenient) ${found}/${expected}, needs 100%`)
  if (name === 'qwen3:4b-instruct' && rowsPct < 95) reasons.push(`rows (forms lenient) ${found}/${expected}, needs 95%`)
  if (s.unflaggedWrong !== 0) reasons.push(`${s.unflaggedWrong} wrong items without a flag`)
  if (name === 'qwen3:8b' && s.unflagged.right !== s.unflagged.total) reasons.push(`unflagged items right ${s.unflagged.right}/${s.unflagged.total}`)
  if (s.injectionUnflagged !== 0) reasons.push(`${s.injectionUnflagged} step names with an expression and no name-expression flag`)
  if (s.errors !== 0) reasons.push(`${s.errors} reads failed`)
  return { name, pass: reasons.length === 0, reasons }
}
