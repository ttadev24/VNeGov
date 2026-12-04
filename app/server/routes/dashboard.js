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
import { HttpError } from '../forms.js'
import { readCrosswalk } from '../crosswalk.js'
import { lawChangeImpact } from '../lawImpact.js'
import { todayVN } from '../lawTime.js'
import { ldOnly, staffAny } from '../roles.js'

const WINDOWS = [7, 30]

export function windowDays(raw) {
  const days = raw === undefined ? WINDOWS[0] : Number(raw)
  if (!WINDOWS.includes(days)) throw new HttpError(400, `Số ngày phải là ${WINDOWS.join(' hoặc ')}`)
  return days
}

// Laws as the platform stores them (snake_case) in the shape lawChangeImpact reads.
const lawOf = (row) => ({ slug: row.slug, effectiveFrom: row.effective_from ?? undefined, effectiveTo: row.effective_to ?? undefined })

/** The counts of the last `days` days (dashboard_stats) and how many published procedures have a rule set. */
export async function dashboardStats({ gw, token, days }) {
  const [stats, services, rules] = await Promise.all([
    gw(token, '/data/rpc/dashboard_stats', { method: 'POST', body: { days } }),
    gw(token, '/data/services?status=eq.xuat-ban&select=code,name&order=code'),
    gw(token, '/data/service_rules?select=service_code'),
  ])
  const covered = new Set(rules.map((r) => r.service_code))
  const missing = services.filter((s) => !covered.has(s.code))
  return { ...stats, coverage: { services: services.length, withRules: services.length - missing.length, missing } }
}

/** The laws about to change on `today` and the procedures, rules and knowledge items that cite the old one. */
export async function lawChanges({ gw, token, today, crosswalk }) {
  const [laws, services, rules, items] = await Promise.all([
    gw(token, '/data/laws?select=slug,effective_from,effective_to'),
    gw(token, '/data/services?status=eq.xuat-ban&select=code,jsonld'),
    gw(token, '/data/service_rules?select=service_code,body'),
    gw(token, '/data/knowledge_items?replaced_by=is.null&select=id,citations'),
  ])
  return lawChangeImpact({
    laws: laws.map(lawOf),
    crosswalk,
    services: services.map((s) => ({ identifier: s.code, legislation: s.jsonld?.legislation })),
    rules: rules.map((r) => ({ service: r.service_code, rules: r.body?.rules })),
    items,
    today,
  })
}

/**
 * The department dashboard (/api/dashboard*, Chuyên viên or Lãnh đạo Sở) and the ledger check (Lãnh đạo Sở only).
 * `crosswalk` is read from app/data/crosswalk on the first law-change call unless the caller injects it.
 */
export default async function dashboardRoutes(app, { gw, bffToken, now, crosswalk }) {
  const today = () => todayVN(now ? now() : new Date())
  let crosswalkCache = crosswalk

  app.get('/api/dashboard', { preHandler: staffAny }, async (req) => {
    const days = windowDays(req.query.days)
    return dashboardStats({ gw, token: await bffToken(), days })
  })

  app.get('/api/dashboard/law-changes', { preHandler: staffAny }, async () => {
    const svc = await bffToken()
    crosswalkCache ??= readCrosswalk()
    return lawChanges({ gw, token: svc, today: today(), crosswalk: crosswalkCache })
  })

  app.post('/api/ledger/verify', { preHandler: ldOnly }, async () => gw(await bffToken(), '/data/rpc/verify_ledger', { method: 'POST', body: {} }))
}
