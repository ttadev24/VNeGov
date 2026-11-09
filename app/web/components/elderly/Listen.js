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
// For more information, visit: https://github.com/ttadev24/VNeGov
// ============================================================================
'use client'
import { useEffect, useRef, useState } from 'react'
import { createPlayer } from '../../lib/player.js'

const SKIPPED = 'Câu này mời bạn đọc trên màn hình'

/**
 * "Đọc to" for a short text the server signed (a field label, an officer's comment). It draws nothing when the server cannot read
 * aloud or sent no speech; a sentence that cannot be read says so beside the button instead of failing the screen.
 */
export default function Listen({ speech, speak }) {
  const player = useRef(null)
  const [state, setState] = useState('idle')
  const [note, setNote] = useState('')
  useEffect(() => () => player.current?.close(), [])
  if (!speak || !speech?.length) return null
  const active = state === 'preparing' || state === 'playing' || state === 'paused'
  function read() {
    player.current ??= createPlayer()
    player.current.unlock() // inside the tap: Safari plays only after a gesture
    setNote('')
    player.current.play(speech, { state: setState, sentence: () => {}, skip: (_i, message) => setNote(message || SKIPPED) })
  }
  return (
    <span className="listen">
      <button type="button" className="secondary" onClick={active ? () => player.current.stop() : read}>{active ? 'Dừng' : 'Đọc to'}</button>
      {note && <small className="read-note">{note}</small>}
    </span>
  )
}
