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
import { useEffect, useState } from 'react'
import { api } from './api.js'
import { countsFrom, REFRESH_EVENT } from './soCounts.js'

/**
 * The numbers beside the rail items, read again when the page changes, when the window is focused and when a page asks (refreshSoCounts).
 * `access` is { staff, leader }: who is signed in; without staff nothing is called. undefined until the first answer.
 */
export function useSoCounts({ staff, leader }, path) {
  const [counts, setCounts] = useState(undefined)
  useEffect(() => {
    if (!staff) return undefined
    let alive = true
    const load = async () => {
      try {
        const [questions, approvals] = await Promise.all([api('/questions'), leader ? api('/approvals') : null])
        if (alive) setCounts(countsFrom(questions, approvals))
      } catch {
        // The badge is only a hint; the page itself tells the person when the server does not answer.
      }
    }
    load()
    window.addEventListener('focus', load)
    window.addEventListener(REFRESH_EVENT, load)
    return () => {
      alive = false
      window.removeEventListener('focus', load)
      window.removeEventListener(REFRESH_EVENT, load)
    }
  }, [staff, leader, path])
  return counts
}
