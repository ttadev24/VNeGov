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
'use client'
import { useEffect, useRef, useState } from 'react'
import { publicApi } from './api.js'
import { createPlayer } from './player.js'

/**
 * Reading signed sentences aloud for a page that has one text to read: { speak, reading, read(speech), handlers }.
 * `speak` is true when the server can read aloud; `reading` is the { state, index, notes } ReadAloud draws. Leaving the page silences it.
 */
export function useSpeech() {
  const [speak, setSpeak] = useState(false)
  const [reading, setReading] = useState(null)
  const player = useRef(null)
  const get = () => (player.current ??= createPlayer())

  useEffect(() => {
    publicApi('/voice').then((v) => setSpeak(Boolean(v.speak)), () => setSpeak(false))
    return () => { player.current?.close(); player.current = null }
  }, [])

  function read(speech) {
    const p = get()
    p.unlock()
    setReading({ state: 'preparing', index: null, notes: {} })
    p.play(speech, {
      sentence: (i) => setReading((r) => r && { ...r, index: i }),
      skip: (i, note) => setReading((r) => r && { ...r, notes: { ...r.notes, [i]: note } }),
      state: (s) => setReading((r) => r && { ...r, state: s }),
    })
  }
  const handlers = (speech) => ({ onRead: () => read(speech), onPause: () => get().pause(), onResume: () => get().resume(), onStop: () => get().stop() })
  const stop = () => player.current?.stop()
  return { speak, reading, read, stop, handlers }
}
