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
import { useCallback, useEffect, useRef, useState } from 'react'
import { nextSave } from './wizard.js'

/**
 * Saves value delay ms after the last change while ready and dirty (dirty: the caller says value differs from what is saved).
 * One save at a time; an edit during a save is saved right after. flush() saves now when ready and dirty and waits for a running save.
 */
export function useAutosave({ value, ready, dirty, save, delay = 1500 }) {
  const [status, setStatus] = useState('idle')
  const [savedAt, setSavedAt] = useState(null)
  const r = useRef({ changedAt: 0, saving: null, failed: false, timer: null })
  Object.assign(r.current, { value, ready, dirty, save })

  const run = useCallback(() => {
    const s = r.current
    if (s.saving) return s.saving
    s.saving = (async () => {
      try {
        setStatus('saving')
        let v
        do {
          v = s.value
          await s.save(v)
        } while (s.value !== v && s.ready && s.dirty)
        s.failed = false
        setSavedAt(new Date())
        setStatus('saved')
      } catch {
        s.failed = true
        setStatus('error')
      } finally {
        s.saving = null
      }
    })()
    return s.saving
  }, [])

  const tick = useCallback(() => {
    const s = r.current
    if (!s.ready || !s.dirty) return
    const now = Date.now()
    const d = nextSave({ changedAt: s.changedAt, now, delay, saving: !!s.saving })
    // A timer may fire a few ms early: wait out the rest instead of dropping the edit.
    if (d === 'wait') s.timer = setTimeout(tick, s.changedAt + delay - now)
    else if (d === 'save') run()
    // 'queue': the running save loops again for the newer value.
  }, [delay, run])

  useEffect(() => {
    const s = r.current
    clearTimeout(s.timer)
    if (!ready || !dirty) return
    s.changedAt = Date.now()
    s.timer = setTimeout(tick, delay)
  }, [value, ready, dirty, delay, tick])

  useEffect(() => () => clearTimeout(r.current.timer), [])

  const flush = useCallback(async () => {
    const s = r.current
    clearTimeout(s.timer)
    await s.saving
    if (s.ready && s.dirty) await run()
    if (s.failed) throw new Error('Chưa lưu được bản nháp')
  }, [run])

  const retry = useCallback(() => run(), [run])

  return { status, savedAt, flush, retry }
}
