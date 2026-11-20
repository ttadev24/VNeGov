// ============================================================================
// VNeGov — Chính Quyền Số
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
import { useCallback, useEffect, useRef, useState } from 'react'
import { nextSave } from './wizard.js'

/** Saves value delay ms after its last change while ready; one save at a time, a change during a save is saved right after. */
export function useAutosave({ value, ready, save, delay = 1500 }) {
  const [status, setStatus] = useState('idle')
  const [savedAt, setSavedAt] = useState(null)
  const r = useRef({ value, save, changedAt: 0, dirty: false, saving: null, timer: null })
  r.current.save = save

  const run = useCallback(async () => {
    const s = r.current
    if (s.saving) return s.saving
    s.saving = (async () => {
      try {
        while (s.dirty) {
          s.dirty = false
          setStatus('saving')
          await s.save(s.value)
        }
        setSavedAt(new Date())
        setStatus('saved')
      } catch {
        s.dirty = true
        setStatus('error')
      } finally {
        s.saving = null
      }
    })()
    return s.saving
  }, [])

  const tick = useCallback(() => {
    const s = r.current
    const d = nextSave({ changedAt: s.changedAt, now: Date.now(), delay, saving: !!s.saving })
    if (d === 'save') run()
    // 'queue': the running save loops again because dirty is set; 'wait' never reaches here.
  }, [delay, run])

  useEffect(() => {
    const s = r.current
    if (!ready || Object.is(s.value, value)) return
    s.value = value
    s.dirty = true
    s.changedAt = Date.now()
    clearTimeout(s.timer)
    s.timer = setTimeout(tick, delay)
  }, [value, ready, delay, tick])

  useEffect(() => () => clearTimeout(r.current.timer), [])

  const flush = useCallback(async () => {
    const s = r.current
    clearTimeout(s.timer)
    await s.saving
    if (s.dirty) await run()
    if (s.dirty) throw new Error('Chưa lưu được bản nháp')
  }, [run])

  const retry = useCallback(() => run(), [run])

  return { status, savedAt, flush, retry }
}
