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
export const EVENT_KINDS = ['call', 'grant', 'revoke', 'create', 'level', 'draft']
// The columns of api.mcp_events; the table has none for a question, an answer or tool parameters (design D14).
const FIELDS = ['kind', 'username', 'actor', 'tool', 'ok', 'status', 'ms', 'client', 'ref']
const SHOWN = 'at,kind,username,tool,ok,status,ms,actor,ref'
const DEFAULT_LIMIT = 100
const MAX_LIMIT = 200
const DAY_MS = 24 * 3600e3
// Newest first with a limit well above a day's traffic: if a row cap ever applies, it drops the oldest calls, not the latest.
const COUNT_LIMIT = 50_000

export function createMcpEvents({ gw, bffToken }) {
  return {
    async record(event) {
      if (!EVENT_KINDS.includes(event?.kind)) throw new Error('mcp event kind must be one of ' + EVENT_KINDS.join(', '))
      const row = Object.fromEntries(FIELDS.filter((f) => event[f] !== undefined).map((f) => [f, event[f]]))
      await gw(await bffToken(), '/data/mcp_events', { method: 'POST', body: row })
    },
    async recent(limit = DEFAULT_LIMIT) {
      const asked = Number(limit)
      const n = Math.min(Number.isInteger(asked) && asked > 0 ? asked : DEFAULT_LIMIT, MAX_LIMIT)
      return gw(await bffToken(), `/data/mcp_events?select=${SHOWN}&order=at.desc,id.desc&limit=${n}`)
    },
    async counts24h(now = new Date()) {
      const since = encodeURIComponent(new Date(now.getTime() - DAY_MS).toISOString())
      const rows = await gw(await bffToken(), `/data/mcp_events?select=username,at&kind=eq.call&at=gte.${since}&order=at.desc&limit=${COUNT_LIMIT}`)
      const counts = {}
      for (const { username, at } of rows) {
        const seen = counts[username] ?? { calls: 0, lastAt: at }
        counts[username] = { calls: seen.calls + 1, lastAt: at > seen.lastAt ? at : seen.lastAt }
      }
      return counts
    },
  }
}
