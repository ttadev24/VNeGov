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
import { useState } from 'react'

// Actions may overlap (Lưu nháp pressed while an apply runs), so each is kept until it ends, and the page stays busy
// until the last one has: one shared label would be cleared by whichever ended first.
export const started = (tasks, task) => [...tasks, task]
export const ended = (tasks, task) => tasks.filter((t) => t !== task)
export const busyLabel = (tasks) => tasks.at(-1)?.label ?? ''

/** A label while an action runs and the message of the error it ended with; onError also sees the error itself. */
export function useBusy(onError) {
  const [tasks, setTasks] = useState([])
  const [error, setError] = useState('')
  async function run(label, fn) {
    const task = { label }
    setError('')
    setTasks((t) => started(t, task))
    try {
      await fn()
    } catch (e) {
      // A call the person cancelled by changing the viewed day is not a failure; the page reads again for the new day.
      if (e?.superseded) return
      setError(e.message)
      onError?.(e)
    } finally {
      setTasks((t) => ended(t, task))
    }
  }
  return { busy: busyLabel(tasks), error, run, clearError: () => setError('') }
}
