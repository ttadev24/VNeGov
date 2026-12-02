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
import { isDeepStrictEqual } from 'node:util'
import { publish } from './designer.js'
import { syncChunks } from './rag.js'
import { todayVN } from './lawTime.js'

const DATE = /^\d{4}-\d{2}-\d{2}$/

// The version of a procedure in force on `asOf`: the row with the latest effective_from not after that day, or null when none started yet.
export async function versionAt({ gw, svc, code, asOf }) {
  if (!DATE.test(asOf)) throw new Error('asOf must be YYYY-MM-DD')
  const rows = await gw(svc, `/data/service_versions?code=eq.${encodeURIComponent(code)}&effective_from=lte.${asOf}&select=jsonld,effective_from&order=effective_from.desc&limit=1`)
  return rows[0] ? { jsonld: rows[0].jsonld, effectiveFrom: rows[0].effective_from } : null
}

// Publishes, for each procedure, the latest version whose day has come when it differs from the running one or the service is not yet published. Every
// approved publish also writes a service_versions row, so the latest due row is always the one that should be live;
// draft saves only touch the draft column and never change either side of the comparison. Failures are logged per
// procedure; the others still go.
export async function promoteDueVersions({ gw, svc, today = todayVN(), sync, log, afterPublish, publishFn = publish }) {
  const [due, running] = await Promise.all([
    gw(svc, `/data/service_versions?effective_from=lte.${today}&select=code,effective_from,jsonld&order=effective_from.desc`),
    gw(svc, '/data/services?select=code,jsonld,status'),
  ])
  const live = new Map(running.map((r) => [r.code, r]))
  const latest = new Map()
  for (const row of due) if (!latest.has(row.code)) latest.set(row.code, row)
  const promoted = []
  for (const [code, row] of latest) {
    const current = live.get(code)
    // A row still in draft status is not served to citizens even when its jsonld already equals the due version.
    if (!current || (current.status === 'xuat-ban' && isDeepStrictEqual(current.jsonld, row.jsonld))) continue
    try {
      await publishFn(svc, row.jsonld, 'phien-ban', { gw, sync, afterPublish })
      promoted.push(code)
    } catch (err) {
      log?.error({ err, code, effectiveFrom: row.effective_from }, 'procedure version could not be promoted')
    }
  }
  return promoted
}

// Rule sets and workflows whose day has come go live in one database call; the function returns the codes it changed.
export async function promoteDueParts({ gw, svc, today = todayVN(), log }) {
  try {
    return await gw(svc, '/data/rpc/promote_due_parts', { method: 'POST', body: { p: { today } } })
  } catch (err) {
    log?.error({ err }, 'rule sets and workflows could not be promoted')
    return { rules: [], workflows: [] }
  }
}

// A caller that does not wait for the chunk rebuild passes this as `sync`.
export const backgroundSync = (log) => (args) => {
  syncChunks(args).catch((err) => log?.error({ err }, 'chunk sync after promoting a version failed'))
}
