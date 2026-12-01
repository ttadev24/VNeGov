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

export const AGENT_FILE_TTL_MINUTES = Math.max(1, Number(process.env.AGENT_FILE_TTL_MINUTES) || 120)
// Two runs of five files each: enough for a run and its retry, while one account cannot fill the memory of the BFF.
export const AGENT_FILES_PER_USER = 10

/**
 * The files of agent runs, held in memory only and read back by their owner for ttlMinutes.
 * shortcut: one process holds them and a restart loses them; store them with the run if the BFF is ever scaled out.
 */
export function createRunFiles({ ttlMinutes = AGENT_FILE_TTL_MINUTES, perUser = AGENT_FILES_PER_USER, now = Date.now } = {}) {
  const held = new Map()
  const expired = (entry) => Number(now()) - entry.at >= ttlMinutes * 60_000
  const sweep = () => {
    for (const [id, entry] of held) if (expired(entry)) held.delete(id)
  }
  return {
    put({ name, label, body, docKind, user }) {
      // A file without an owner would be handed to any caller that has no user either.
      if (typeof user !== 'string' || !user) throw new TypeError('a run file needs the username of its owner')
      sweep()
      // The oldest files of this officer go first, as a Map keeps the order they came in; a retry needing one hears it expired.
      const mine = [...held].filter(([, entry]) => entry.user === user)
      for (const [old] of mine.slice(0, Math.max(0, mine.length - perUser + 1))) held.delete(old)
      const id = randomUUID()
      held.set(id, { user, file: { name, label, body, docKind }, at: Number(now()) })
      return id
    },
    get(id, user) {
      const entry = held.get(id)
      return entry && entry.user === user && !expired(entry) ? { ...entry.file } : null
    },
    sweep,
  }
}
