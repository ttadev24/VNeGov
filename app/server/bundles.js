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
import { randomUUID } from 'node:crypto'
import { HttpError, isCalendarDate } from './forms.js'
import { contentHash } from './knowledge.js'
import { pendingSuggestions } from './pending-suggestions.js'
import { COLUMNS, createDraft, updateDraft, draftErrors, submitDraft, approveDraft, returnDraft, isOwnDraft, unprocessable, RETURN_PARTS } from './drafts.js'
import { SERVICE_ERROR_PART } from './designer.js'

const enc = encodeURIComponent
export const KIND_ORDER = ['thu-tuc', 'quy-tac', 'quy-trinh']
export const PART_LABEL = { 'thu-tuc': 'Thủ tục', 'quy-tac': 'Quy tắc', 'quy-trinh': 'Quy trình' }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const byOrder = (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)
const bodyOf = (rows) => rows.find((r) => r.kind === 'thu-tuc')?.body
// A rule set and a workflow are parts of their own; a refusal of the procedure body belongs to the part of the field it names.
const partOf = (kind, message) => (kind !== 'thu-tuc' ? kind : SERVICE_ERROR_PART.find(([pattern]) => pattern.test(message))?.[1] ?? 'thong-tin')

const openDrafts = (gw, token, code, statuses) =>
  gw(token, `/data/drafts?ref=eq.${enc(code)}&kind=in.(${KIND_ORDER.join(',')})&status=in.(${statuses})&select=${COLUMNS}`)

/**
 * Throws away what an officer was drafting so the procedure can be started over: the procedure draft, the open
 * (nhap or tra-ve) drafts and the AI rule suggestions. A procedure never published has no body in force, so its row goes
 * too unless an approved version already points at it. Readings are never deleted: unapplied ones are marked dismissed.
 * The BFF holds no DELETE on drafts or services, so api.reset_service_draft (033_xuong_reset.sql) does the work in one
 * transaction.
 */
export async function resetDraft({ gw, token, code }) {
  // The gateway hides the body of the 500 that PostgREST gives the function's P0404, so the BFF cannot tell it from any other
  // failure: an unknown code is answered here, and the function's own refusal only covers a procedure removed in between.
  const [stored] = await gw(token, `/data/services?code=eq.${enc(code)}&select=code`)
  if (!stored) throw new HttpError(404, 'Không tìm thấy thủ tục')
  try {
    await gw(token, '/data/rpc/reset_service_draft', { method: 'POST', body: { p_code: code } })
  } catch (err) {
    if (/P0404/.test(err.detail ?? '')) throw new HttpError(404, 'Không tìm thấy thủ tục')
    if (/P0409/.test(err.detail ?? '')) throw new HttpError(409, 'Bản này đang chờ Lãnh đạo Sở duyệt, chưa làm lại được.')
    throw err
  }
}

/**
 * The parts a procedure could send: its draft (api.services.draft, shown as a row of kind thu-tuc), and the open
 * (nhap or tra-ve) rule set and workflow drafts. `changed` is whether the body differs from the one in force; a procedure
 * never published (status nhap) has nothing in force, even though its row was created with jsonld equal to the draft.
 */
export async function bundleParts({ gw, token, code }) {
  const [[service], [rules], [workflow], open] = await Promise.all([
    gw(token, `/data/services?code=eq.${enc(code)}&select=code,status,jsonld,draft`),
    gw(token, `/data/service_rules?service_code=eq.${enc(code)}&select=body`),
    gw(token, `/data/service_workflows?service_code=eq.${enc(code)}&select=body`),
    openDrafts(gw, token, code, 'nhap,tra-ve'),
  ])
  const live = { 'thu-tuc': service?.status === 'nhap' ? null : service?.jsonld, 'quy-tac': rules?.body, 'quy-trinh': workflow?.body }
  const rows = [...(service?.draft ? [{ kind: 'thu-tuc', ref: code, body: service.draft }] : []), ...open.filter((r) => r.kind !== 'thu-tuc')]
  return rows.sort(byOrder).map((row) => ({ kind: row.kind, row, changed: !live[row.kind] || contentHash(row.body) !== contentHash(live[row.kind]) }))
}

const blockersOf = async ({ gw, token, parts, now, service }) => {
  const todo = parts.filter((p) => p.changed)
  const rows = todo.map((p) => p.row)
  // A procedure sent without a rule set must still fit the rule set in force: it may not drop a document the rules ask for.
  if (service && rows.some((r) => r.kind === 'thu-tuc') && !rows.some((r) => r.kind === 'quy-tac')) {
    const code = rows[0].ref
    const [live] = await gw(token, `/data/service_rules?service_code=eq.${enc(code)}&select=body`)
    if (live) rows.push({ kind: 'quy-tac', ref: code, body: live.body, live: true })
  }
  const found = await Promise.all(rows.filter((r) => r.kind !== 'thu-tuc' || todo.some((p) => p.row === r)).map(async (r) => (await draftErrors({ gw, token, row: r, now, service })).map((message) => ({ kind: r.kind, part: partOf(r.kind, message), message: `«${PART_LABEL[r.kind]}»: ${message}` }))))
  return found.flat()
}

/**
 * Runs the checks of every changed part (rules against the bundle's own procedure body); writes nothing. `blockers` lists
 * first what `user` still has open from the AI, then the failed checks. `returnReason` is the Lãnh đạo's reason when a
 * part was sent back, else null, and `returnPart` the tab to fix (or null): the procedure part comes from services.draft, which has none.
 */
export async function checkBundle({ gw, token, code, now = new Date(), effectiveFrom, user }) {
  const [parts, pending, returned] = await Promise.all([
    bundleParts({ gw, token, code }),
    pendingSuggestions({ gw, token, code, user }),
    openDrafts(gw, token, code, 'tra-ve'),
  ])
  const procedure = parts.find((p) => p.kind === 'thu-tuc')
  if (procedure && effectiveFrom) procedure.row = { ...procedure.row, effective_from: effectiveFrom }
  return {
    parts: parts.map(({ kind, changed }) => ({ kind, changed })),
    blockers: [...pending, ...await blockersOf({ gw, token, parts, now, service: procedure?.row.body })],
    returnReason: returned.map((r) => r.return_reason).find(Boolean) ?? null,
    returnPart: returned.find((r) => r.return_reason)?.return_part ?? null,
  }
}

// A run tied to a bundle outlives the retention of runs and tells the Lãnh đạo what the AI did. A tag is never moved: when
// the latest run already has one, the earlier bundle keeps it and no older run is taken instead. The bundle is already sent
// when this runs, so a failure is only logged; the log keeps the kind of the error, as a database error can quote a document.
async function tieLatestRun({ gw, token, code, bundle, user, log }) {
  try {
    const [run] = await gw(token, `/data/agent_runs?service_code=eq.${enc(code)}&created_by=eq.${enc(user.username)}&select=id,bundle&order=started_at.desc&limit=1`)
    // The filter on the write keeps the first tag when two submits read the run before either wrote it.
    if (run && !run.bundle) await gw(token, `/data/agent_runs?id=eq.${enc(run.id)}&bundle=is.null`, { method: 'PATCH', prefer: 'return=minimal', body: { bundle } })
  } catch (err) {
    log?.error({ code, bundle, errName: err?.name, status: err?.status }, 'agent run not tied to the submitted bundle')
  }
}

// A returned part left out of what is being sent is back to the version in use, so its note has been answered and must not
// outlive the new bundle or win over a later return. Only the note goes: the draft stays «tra-ve» with its Flowable task.
async function dropReturnNotes({ gw, token, open, sending }) {
  const kept = new Set(sending.map((r) => r.id))
  for (const r of open.filter((r) => r.status === 'tra-ve' && !kept.has(r.id) && (r.return_reason || r.return_part))) {
    await gw(token, `/data/drafts?id=eq.${enc(r.id)}&status=eq.tra-ve`, { method: 'PATCH', prefer: 'return=minimal', body: { return_reason: null, return_part: null } })
  }
}

/**
 * Sends the changed parts of a procedure to the Lãnh đạo Sở as one bundle with one effective day. 409 while a part waits
 * for approval, 422 when nothing changed or a check fails. Retry after a failure half way: when every waiting part
 * shares one bundle and parts of that bundle are still nhap or tra-ve, the same call submits just those and returns that bundle.
 * Before anything is sent, returned parts left out of the bundle lose their return reason and tab.
 * A sent bundle is recorded on the submitter's latest agent run of the procedure, when that run has no bundle yet.
 */
export async function submitBundle({ gw, token, code, effectiveFrom, user, now = new Date(), log }) {
  if (effectiveFrom != null && !isCalendarDate(effectiveFrom)) throw new HttpError(400, 'Ngày hiệu lực không hợp lệ')
  const open = await openDrafts(gw, token, code, 'nhap,tra-ve,cho-duyet')
  const waiting = open.filter((r) => r.status === 'cho-duyet').sort(byOrder)
  if (waiting.length) {
    const bundle = waiting[0].bundle
    const rest = bundle ? open.filter((r) => r.bundle === bundle && r.status !== 'cho-duyet').sort(byOrder) : []
    if (!bundle || waiting.some((r) => r.bundle !== bundle) || !rest.length) {
      throw new HttpError(409, `Phần «${PART_LABEL[waiting[0].kind]}» của thủ tục ${code} đang chờ duyệt. Hãy chờ Lãnh đạo Sở duyệt hoặc trả về.`)
    }
    const parts = open.filter((r) => r.bundle === bundle)
    const service = bodyOf(parts)
    await dropReturnNotes({ gw, token, open, sending: parts })
    for (const r of rest) await submitDraft({ gw, token, row: r, user, now, log, service })
    await tieLatestRun({ gw, token, code, bundle, user, log })
    return { bundle, submitted: rest.map((r) => r.kind) }
  }
  const checked = await checkBundle({ gw, token, code, now, effectiveFrom, user })
  if (!checked.parts.some((p) => p.changed)) throw new HttpError(422, 'Chưa có thay đổi nào để trình.')
  if (checked.blockers.length) throw unprocessable(checked.blockers.map((b) => b.message))

  const bundle = randomUUID()
  const sending = (await bundleParts({ gw, token, code })).filter((p) => p.changed)
  const rows = []
  for (const { kind, row } of sending) {
    let saved = row
    if (kind === 'thu-tuc') {
      const mine = open.find((r) => r.kind === 'thu-tuc')
      saved = mine ? await updateDraft({ gw, token, row: mine, body: row.body, effectiveFrom, user, now }) : await createDraft({ gw, token, kind, ref: code, body: row.body, effectiveFrom, user, now })
    }
    const [tagged] = await gw(token, `/data/drafts?id=eq.${enc(saved.id)}`, { method: 'PATCH', prefer: 'return=representation', body: { bundle, effective_from: effectiveFrom ?? null } })
    rows.push(tagged)
  }
  const service = bodyOf(rows)
  await dropReturnNotes({ gw, token, open, sending: rows })
  for (const r of rows) await submitDraft({ gw, token, row: r, user, now, log, service })
  await tieLatestRun({ gw, token, code, bundle, user, log })
  return { bundle, submitted: rows.map((r) => r.kind) }
}

export async function bundleRows({ gw, token, bundle }) {
  if (!UUID.test(bundle ?? '')) return []
  return (await gw(token, `/data/drafts?bundle=eq.${enc(bundle)}&select=${COLUMNS}`)).sort(byOrder)
}

async function loadBundle({ gw, token, bundle }) {
  const rows = await bundleRows({ gw, token, bundle })
  if (!rows.length) throw new HttpError(404, 'Không tìm thấy gói')
  return rows
}

/**
 * Approves every part of a bundle: four eyes and every check run before the first approval, so a failure approves nothing.
 * Parts already approved by an earlier run only close their task, so a second call finishes what the first left.
 */
export async function approveBundle({ gw, token, bundle, user, now = new Date(), sync, putFile, log, onRulesLive }) {
  const rows = await loadBundle({ gw, token, bundle })
  if (rows.some((r) => isOwnDraft(r, user))) throw new HttpError(409, 'Người duyệt phải khác người soạn')
  if (rows.some((r) => !['cho-duyet', 'da-duyet'].includes(r.status))) throw new HttpError(409, 'Gói chưa chờ duyệt')
  if (rows.some((r) => r.status === 'cho-duyet' && !r.process_instance_id)) throw new HttpError(409, 'Gói chưa sẵn sàng để duyệt, thử lại sau ít giây')
  const service = bodyOf(rows)
  const waiting = rows.filter((r) => r.status === 'cho-duyet').map((row) => ({ kind: row.kind, row, changed: true }))
  const blockers = await blockersOf({ gw, token, parts: waiting, now, service })
  if (blockers.length) throw unprocessable(blockers.map((b) => b.message))
  const parts = []
  for (const row of rows) {
    const done = await approveDraft({ gw, token, row, user, now, sync, putFile, log, service, onRulesLive })
    parts.push({ kind: row.kind, ref: row.ref, effectiveFrom: done.effectiveFrom ?? null })
  }
  return { status: 'da-duyet', parts }
}

/** Returns every part still waiting with the same reason; the drafter edits and sends the bundle again. */
export async function returnBundle({ gw, token, bundle, reason, part = null, log }) {
  const why = typeof reason === 'string' ? reason.trim() : ''
  if (why.length < 5 || why.length > 500) throw new HttpError(400, 'Lý do trả lại cần từ 5 đến 500 ký tự')
  if (part !== null && !RETURN_PARTS.includes(part)) throw new HttpError(400, 'Phần cần sửa không hợp lệ')
  const rows = await loadBundle({ gw, token, bundle })
  if (rows.some((r) => r.status === 'da-duyet')) throw new HttpError(409, 'Gói đã duyệt một phần, hãy bấm Duyệt để hoàn tất.')
  for (const row of rows.filter((r) => r.status === 'cho-duyet')) await returnDraft({ gw, token, row, reason: why, part, log })
  return { status: 'tra-ve' }
}
