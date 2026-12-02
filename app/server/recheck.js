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
import { loadProcedure, evaluateRow, wardNameOf, checklistTtlDays } from './checklists.js'
import { recheckMail, validAddress } from './mail.js'
import { publicUrlOf } from './questionMail.js'

const enc = encodeURIComponent
const DAY = 86_400_000
const COLUMNS = 'code,service_code,ward_code,facts,confirmed,ticked,issues,form,others,unknown_papers,outcome,question_code,notify_email,updated_at,created_at'

/**
 * Moves a case written as "Trường hợp khác" onto an option the rules gained from an answer: for each question held in
 * others, the first option of the rule set carrying `from` in questionIds becomes the answer and the case is dropped.
 */
export function adoptOptions({ facts, others }, ruleSet, questionIds) {
  const nextFacts = { ...facts }
  const nextOthers = { ...others }
  for (const id of Object.keys(others)) {
    const option = (ruleSet?.facts ?? []).find((f) => f.id === id)?.options.find((o) => o.from && questionIds.includes(o.from))
    if (!option) continue
    nextFacts[id] = option.value
    delete nextOthers[id]
  }
  return { facts: nextFacts, others: nextOthers }
}

/**
 * The ids, then the codes, of the question a file is linked to (by its HD code), of the one it was merged into, and of
 * every question answered by the same knowledge entry as the file's question, or, when it holds none, as the one it was
 * merged into: whoever attached it confirmed the same case. An option names its question by id; the codes are for options
 * saved earlier under the question's code.
 */
export async function linkedIds({ gw, svc, code }) {
  const [row] = await gw(svc, `/data/questions?code=eq.${enc(code)}&select=id,code,merged_into,knowledge_id`)
  if (!row) return []
  const [into] = row.merged_into ? await gw(svc, `/data/questions?id=eq.${enc(row.merged_into)}&select=code,knowledge_id`) : []
  // A question merged before the other was handed an entry holds none itself.
  const entry = row.knowledge_id ?? into?.knowledge_id
  const sameEntry = entry ? await gw(svc, `/data/questions?knowledge_id=eq.${enc(entry)}&select=id,code`) : []
  const ids = [row.id, row.merged_into, ...sameEntry.map((q) => q.id)]
  const codes = [code, into?.code, ...sameEntry.map((q) => q.code)]
  return [...new Set([...ids, ...codes].filter(Boolean))]
}

// The codes of a question and of the questions merged into it: a file linked to any of them is waiting for this answer.
async function relatedCodes({ gw, svc, code }) {
  const [row] = await gw(svc, `/data/questions?code=eq.${enc(code)}&select=id`)
  if (!row) return [code]
  const merged = await gw(svc, `/data/questions?merged_into=eq.${enc(row.id)}&select=code`)
  return [code, ...merged.map((m) => m.code)]
}

/**
 * Reads the files of a procedure still held as "Chưa đủ căn cứ" and computes them again against the rules in force. The
 * outcome is stored without touching updated_at, so a re-check never extends the life of a file; the citizen is mailed
 * only when it changed. Never throws: a row that fails is logged and the others go on.
 */
export async function recheckChecklists({ gw, svc, serviceCode, questionCode, catalog = [], now = () => new Date(), ttlDays = checklistTtlDays(), mailer, budget, env = process.env, log }) {
  const done = { checked: 0, changed: 0, mailed: 0 }
  try {
    const loaded = await loadProcedure({ gw, svc, serviceCode })
    const cutoff = new Date(now().getTime() - ttlDays * DAY).toISOString()
    const codes = questionCode ? await relatedCodes({ gw, svc, code: questionCode }) : null
    const link = codes ? `&question_code=in.(${codes.map(enc).join(',')})` : ''
    const rows = await gw(svc, `/data/checklists?service_code=eq.${enc(serviceCode)}&outcome=eq.chua-du-can-cu&updated_at=gte.${enc(cutoff)}${link}&select=${COLUMNS}`)
    // Files waiting for one question share its links, read once a run; a read that failed is tried again for the next file.
    const links = new Map()
    const linksOf = async (code) => {
      if (!links.has(code)) links.set(code, await linkedIds({ gw, svc, code }))
      return links.get(code)
    }
    for (const row of rows) {
      try {
        await recheckRow({ row, loaded, linksOf, gw, svc, catalog, now, ttlDays, mailer, budget, env, log, done })
      } catch (err) {
        log?.error({ err, code: row.code }, 'saved pre-check file could not be checked again')
      }
    }
  } catch (err) {
    log?.error({ err, serviceCode }, 'saved pre-check files could not be checked again')
  }
  return done
}

async function recheckRow({ row, loaded, linksOf, gw, svc, catalog, now, ttlDays, mailer, budget, env, log, done }) {
  const ids = row.question_code ? await linksOf(row.question_code) : []
  const adopted = adoptOptions({ facts: row.facts ?? {}, others: row.others ?? {} }, loaded.ruleSet, ids)
  const ward = await wardNameOf({ gw, svc, wardCode: row.ward_code })
  const { precheck } = await evaluateRow({ row: { ...row, ...adopted }, loaded, ward, catalog, log })
  if (!precheck) return
  const { result } = precheck
  const at = now().toISOString()
  // One conditional write: it lands only if the file is still the one read (same updated_at, still waiting), so a citizen's edit
  // made meanwhile is not overwritten and a second overlapping re-check finds nothing to write, hence mails nothing.
  const stamp = row.updated_at ? `updated_at=eq.${enc(row.updated_at)}` : 'updated_at=is.null'
  const written = await gw(svc, `/data/checklists?code=eq.${enc(row.code)}&${stamp}&outcome=eq.chua-du-can-cu`, { method: 'PATCH', prefer: 'return=representation', body: { ...adopted, outcome: result.outcome, checked_at: at, rechecked_at: at } })
  if (!written?.length) {
    log?.info({ code: row.code }, 'saved pre-check file changed while it was checked again; left as it is')
    return
  }
  done.checked += 1
  if (result.outcome === row.outcome) return
  done.changed += 1
  if (!mailer || !validAddress(row.notify_email) || !budget?.take(row.code)) return
  const last = row.updated_at ?? row.created_at
  const message = recheckMail({ code: row.code, name: precheck.name, result, publicUrl: publicUrlOf(env), expiresAt: last ? new Date(new Date(last).getTime() + ttlDays * DAY).toISOString() : null })
  try {
    await mailer.send({ to: row.notify_email, ...message })
    done.mailed += 1
  } catch (err) {
    budget.release(row.code)
    log?.warn({ err, code: row.code }, 're-check mail not sent')
  }
}
