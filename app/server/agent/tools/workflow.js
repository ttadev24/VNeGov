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
import { isDeepStrictEqual } from 'node:util'
import { sketchConfig } from '../../agent.js'
import { extractText } from '../../docText.js'
import { createDraft, updateDraft } from '../../drafts.js'
import { ReadError } from '../../readErrors.js'
import { readerConfig } from '../../readerLlm.js'
import { charsOf, checkPrompt, loadSources, storeSource } from '../../routes/workflow.js'
import { edgesOf, unlabeledForks } from '../../luong.js'
import { revise, sketch } from '../../workflowSketch.js'
import { ToolError, refuseInReview } from './errors.js'
import { findWorkflow, openWorkflow } from './structure.js'

const guard = async (ctx) => {
  const token = await ctx.bffToken()
  await refuseInReview(ctx, token)
  return token
}

/**
 * The draft to write over, read again after the model, or null when there is still none. Throws when it is not the one
 * read before the model: a save only checks the status, so it would silently undo what the officer did meanwhile.
 */
async function unchanged(ctx, token, before) {
  const row = await findWorkflow(ctx, token)
  if (row?.id !== before?.id || row?.updated_at !== before?.updated_at) throw new ToolError('draft-changed')
  return row
}

// `params` always carries both numbers for the sentence of the run, also when the model reports the overflow without any.
const tooLong = (chars, limit, error = new ReadError('too-long', { chars, max: limit })) => Object.assign(error, { params: { chars, limit } })

/** Runs a model call over `sources`, refusing documents over the sketch limit before and after it as too-long. */
async function withinLimit(sources, call) {
  const limit = sketchConfig().maxChars
  const chars = charsOf(sources)
  if (chars > limit) throw tooLong(chars, limit)
  try {
    return await call()
  } catch (err) {
    throw err instanceof ReadError && err.code === 'too-long' ? tooLong(chars, limit, err) : err
  }
}

/**
 * A step the assistant adds usually gets linked from a step that already leads on, which would leave an unlabelled fork.
 * Where the step is new and the fork has no label, the new step goes in series instead: P → new → what P led to before.
 * The input is not changed.
 */
function insertInSeries(before, revised) {
  const out = structuredClone(revised)
  const old = new Set(before.steps.map((s) => s.id))
  const byId = new Map(out.steps.map((s) => [s.id, s]))
  const fixes = []
  for (const id of unlabeledForks(out)) {
    const p = byId.get(id)
    const edges = edgesOf(p.next)
    const added = edges.filter((e) => !old.has(e.to))
    const added1 = added.length === 1 && byId.get(added[0].to)
    if (!old.has(id) || !added1) continue
    const prev = structuredClone(p)
    const onward = edges.filter((e) => old.has(e.to))
    // A new step that already leads somewhere keeps its own way on.
    if (!edgesOf(added1.next).length) added1.next = onward
    p.next = [added[0]]
    fixes.push({ rule: 'nhanh-khong-nhan', stepId: id, before: prev, after: structuredClone(p) })
  }
  return { luong: out, fixes }
}

/** The file and line of every step whose sentence was found in its document, each once. */
function lineRefs(steps, sources) {
  const hashes = new Map(sources.map((s) => [s.id, s.sha256]))
  const refs = steps.flatMap(({ src }) => (src?.from != null && hashes.has(src.source) ? [{ sha256: hashes.get(src.source), line: src.from }] : []))
  return [...new Map(refs.map((r) => [`${r.sha256}:${r.line}`, r])).values()]
}

async function draw({ fileIds, prompt }, ctx) {
  const asked = checkPrompt(prompt)
  const before = await findWorkflow(ctx, await guard(ctx))
  // Every file is looked up before the first write, so a lost one leaves nothing half kept.
  const files = fileIds.map((id) => {
    const file = ctx.files.get(id, ctx.user.username)
    if (!file) throw new ToolError('file-expired')
    return file
  })
  const { extractTimeoutMs: timeoutMs, maxPages } = readerConfig()
  const read = new Map()
  for (const file of files) {
    ctx.signal?.throwIfAborted()
    ctx.progress(`Đang đọc tệp «${file.name}»`)
    const doc = await extractText(file.body, file.docKind, { timeoutMs, maxPages })
    if (!read.has(doc.sha256)) read.set(doc.sha256, { name: file.name, doc })
  }
  for (const source of read.values()) {
    ctx.signal?.throwIfAborted()
    await storeSource({ gw: ctx.gw, token: await ctx.bffToken(), ...source, user: ctx.user })
  }
  const sources = [...read.values()].map(({ name, doc }, i) => ({ id: `s${i + 1}`, name, sha256: doc.sha256, lines: doc.lines }))
  let count = 0
  const { luong } = await withinLimit(sources, () => sketch({
    prompt: asked, sources, signal: ctx.signal, chat: ctx.chat.sketch,
    onStep: () => ctx.progress(`Đã phác ${++count} bước`),
    onReset: () => {
      count = 0
      ctx.progress('AI phác lại từ đầu')
    },
  }))
  ctx.signal?.throwIfAborted()
  const token = await guard(ctx)
  const row = await unchanged(ctx, token, before)
  const write = { gw: ctx.gw, token, body: luong, user: ctx.user, now: ctx.now?.() }
  // The row's own day goes back: updateDraft clears it when none is given.
  const saved = row ? await updateDraft({ ...write, row, effectiveFrom: row.effective_from }) : await createDraft({ ...write, kind: 'quy-trinh', ref: ctx.code })
  return {
    summary: `Đã phác ${saved.body.steps.length} bước.`,
    data: { draftId: saved.id, steps: saved.body.steps },
    sources: lineRefs(saved.body.steps, sources),
  }
}

async function change({ prompt }, ctx) {
  const asked = checkPrompt(prompt)
  const first = await guard(ctx)
  const before = await openWorkflow(ctx, first)
  const luong = before.body
  const known = luong.sources ?? []
  const rows = await loadSources({ gw: ctx.gw, token: first, hashes: known.map((s) => s.sha256) })
  const sources = rows.map((r, i) => ({ id: known[i].id, name: r.name, sha256: r.sha256, lines: r.lines }))
  ctx.progress('Đang sửa quy trình theo yêu cầu')
  const revised = await withinLimit(sources, () => revise({
    luong, prompt: asked, sources, signal: ctx.signal, chat: ctx.chat.sketch,
    onReset: () => ctx.progress('AI đọc lại từ đầu'),
  }))
  ctx.signal?.throwIfAborted()
  const token = await guard(ctx)
  const row = await unchanged(ctx, token, before)
  const { luong: body, fixes } = insertInSeries(luong, revised.luong)
  const { steps, lanes } = body
  const answer = (summary, saved, changed, edited) => ({
    summary, data: { draftId: row.id, steps: saved, refused: revised.refused, changed: edited, fixes }, sources: lineRefs(changed, sources),
  })
  // Saving makes the saver the drafter, who may then not approve: an answer that changes nothing saves nothing.
  if (isDeepStrictEqual([steps, lanes], [luong.steps, luong.lanes])) return answer('Không có thay đổi nào cho quy trình.', luong.steps, [], false)
  const saved = await updateDraft({ gw: ctx.gw, token, row, body, effectiveFrom: row.effective_from, user: ctx.user, now: ctx.now?.() })
  const changed = saved.body.steps.filter((s) => !luong.steps.some((old) => isDeepStrictEqual(old, s)))
  return answer(`Đã sửa quy trình, hiện có ${saved.body.steps.length} bước.`, saved.body.steps, changed, true)
}

const prompt = { type: 'string', minLength: 1, maxLength: 500 }

export const tools = [
  {
    name: 'phac_quy_trinh', title: 'Phác quy trình', access: 'draft', usesModel: true,
    input: { type: 'object', properties: { fileIds: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 5 }, prompt }, required: ['fileIds', 'prompt'], additionalProperties: false },
    run: draw,
  },
  {
    name: 'sua_quy_trinh', title: 'Sửa quy trình theo yêu cầu', access: 'draft', usesModel: true,
    input: { type: 'object', properties: { prompt }, required: ['prompt'], additionalProperties: false },
    run: change,
  },
]
