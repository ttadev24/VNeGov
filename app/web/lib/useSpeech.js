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
 * Reading signed sentences aloud, one text at a time: { speak, reading, read(speech, id), handlers(speech, id), stop }.
 * `speak` is true when the server can read aloud; `reading` is the { id, state, index, notes } ReadAloud draws. A page with more
 * than one text to read gives each an `id` and shows the reading under that text only. Leaving the page silences it.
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

  function read(speech, id) {
    const p = get()
    p.unlock()
    setReading({ id, state: 'preparing', index: null, notes: {} })
    // Starting this one stops the one before, whose last words about itself must not land here.
    const patch = (change) => setReading((r) => (r && r.id === id ? { ...r, ...change(r) } : r))
    p.play(speech, {
      sentence: (i) => patch(() => ({ index: i })),
      skip: (i, note) => patch((r) => ({ notes: { ...r.notes, [i]: note } })),
      state: (s) => patch(() => ({ state: s })),
    })
  }
  const handlers = (speech, id) => ({ onRead: () => read(speech, id), onPause: () => get().pause(), onResume: () => get().resume(), onStop: () => get().stop() })
  const stop = () => player.current?.stop()
  return { speak, reading, read, stop, handlers }
}
