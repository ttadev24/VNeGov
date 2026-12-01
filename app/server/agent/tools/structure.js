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
import { AI_LANE, MAX_STEPS, edgesOf, structureErrors } from '../../luong.js'
import { COLUMNS, updateDraft } from '../../drafts.js'
import { ToolError, refuseInReview } from './errors.js'

const END_TITLE = 'Kết thúc'

const reopened = (s) => ({ status: s.status === 'unsourced' ? 'unsourced' : 'ai', ...(s.status === 'edited' && { wasEdited: true }) })

/**
 * Applies the four rules of the skill «tu-sua-cau-truc», in its order, each one only where structureErrors reports the
 * matching problem. The input is not changed. A changed step must be reviewed again (`ai`); an `unsourced` one stays so,
 * because a repaired arrow gives it no source. One that was `edited` is marked `wasEdited`, so «Giữ» makes it `edited`
 * again: its time was typed by the officer and must not be compared with the source line. Some steps are never given a
 * kind that breaks the rule of their own kind: no start is made of an AI step, an end, a gate or a decision; no end of
 * the start, an AI step or a gate right after an AI step; no «Kết thúc» is added at MAX_STEPS steps. A fix may still
 * leave another error, for the second check to report.
 * @param {object} luong
 * @returns {{ luong: object, fixes: { rule: string, stepId: string, before: object|null, after: object }[] }}
 */
export function autoFix(luong) {
  const out = structuredClone(luong)
  const steps = (Array.isArray(out?.steps) ? out.steps : []).filter((s) => s && typeof s === 'object')
  const fixes = []
  const change = (rule, step, patch) => {
    const before = structuredClone(step)
    Object.assign(step, patch, reopened(step))
    fixes.push({ rule, stepId: step.id, before, after: structuredClone(step) })
  }

  const ids = new Set(steps.map((s) => s.id))
  for (const s of steps) {
    const edges = edgesOf(s.next)
    const sound = edges.filter((e) => ids.has(e.to))
    if (sound.length < edges.length) change('mui-ten-hong', s, { next: sound })
  }

  if (!steps.some((s) => s.kind === 'start')) {
    const targets = new Set(steps.flatMap((s) => edgesOf(s.next).map((e) => e.to)))
    const first = steps.find((s) => !targets.has(s.id))
    // As the start, an AI step, an end, a gate or a decision would lose what its own kind does: the AI work, the end of
    // the flow, the human gate or the labelled branches.
    if (first && !['ai', 'end', 'gate', 'decision'].includes(first.kind)) change('thieu-bat-dau', first, { kind: 'start' })
  }

  if (steps.some((s) => s.kind === 'end')) return { luong: out, fixes }
  const open = steps.filter((s) => !edgesOf(s.next).length)
  if (open.length === 1) {
    // As the end, the start or an AI step would break the rule about the start or about the AI lane, and the gate after
    // an AI step would leave that AI work without its human gate.
    const [only] = open
    const gatesAi = only.kind === 'gate' && steps.some((s) => s.kind === 'ai' && edgesOf(s.next).some((e) => e.to === only.id))
    if (only.kind !== 'start' && only.kind !== 'ai' && !gatesAi) change('thieu-ket-thuc-mot', only, { kind: 'end' })
  } else if (open.length > 1 && steps.length < MAX_STEPS) {
    const last = Math.max(0, ...steps.map((s) => Number(/^b(\d+)$/.exec(s.id)?.[1] ?? 0)))
    const end = {
      id: `b${last + 1}`, kind: 'end', title: END_TITLE,
      lane: steps.findLast((s) => s.lane !== AI_LANE.id)?.lane ?? null,
      time: { text: null, hours: null, days: null }, next: [],
      src: { source: null, from: null, to: null, quote: '' }, status: 'ai',
    }
    for (const s of open) Object.assign(s, { next: [{ to: end.id }] }, reopened(s))
    out.steps.push(end)
    fixes.push({ rule: 'thieu-ket-thuc-nhieu', stepId: end.id, before: null, after: structuredClone(end) })
  }
  return { luong: out, fixes }
}

/** The workflow draft of the procedure that is not yet approved, or null. */
export async function findWorkflow(ctx, token) {
  const [row] = await ctx.gw(token, `/data/drafts?kind=eq.quy-trinh&ref=eq.${encodeURIComponent(ctx.code)}&status=neq.da-duyet&select=${COLUMNS}&order=updated_at.desc&limit=1`)
  return row ?? null
}

export async function openWorkflow(ctx, token) {
  const row = await findWorkflow(ctx, token)
  if (!row) throw new ToolError('no-workflow')
  return row
}

async function check(_input, ctx) {
  const row = await openWorkflow(ctx, await ctx.bffToken())
  const errors = structureErrors(row.body)
  return { summary: errors.length ? `Quy trình còn ${errors.length} lỗi cấu trúc.` : 'Không thấy lỗi cấu trúc.', data: { errors }, sources: [] }
}

async function repair(_input, ctx) {
  const token = await ctx.bffToken()
  await refuseInReview(ctx, token)
  const row = await openWorkflow(ctx, token)
  const { luong, fixes } = autoFix(row.body)
  if (!fixes.length) return { summary: 'Không có lỗi cấu trúc nào tự sửa được.', data: { fixes, steps: luong.steps }, sources: [] }
  ctx.signal?.throwIfAborted()
  // The row's own day goes back: updateDraft clears it when none is given.
  const saved = await updateDraft({ gw: ctx.gw, token, row, body: luong, effectiveFrom: row.effective_from, user: ctx.user })
  return { summary: `Đã sửa ${fixes.length} lỗi cấu trúc.`, data: { fixes, steps: saved.body.steps }, sources: [], fix: fixes[0] }
}

export const tools = [
  { name: 'kiem_cau_truc', title: 'Kiểm cấu trúc quy trình', access: 'read', usesModel: false, input: { type: 'object', properties: {}, additionalProperties: false }, run: check },
  { name: 'tu_sua_cau_truc', title: 'Tự sửa cấu trúc quy trình', access: 'draft', usesModel: false, input: { type: 'object', properties: {}, additionalProperties: false }, run: repair },
]
