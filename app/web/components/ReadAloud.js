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

const NOTE_DEFAULT = 'Câu này mời bạn đọc trên màn hình'

// Pieces of the text in order: plain stretches between sentences, and the sentences to read with their number.
function pieces(text, speech) {
  const out = []
  let at = 0
  speech.forEach(({ start, end }, i) => {
    const from = Math.max(start, at) // ranges that overlap or come out of order must not print text twice
    if (end <= from) return
    if (from > at) out.push({ text: text.slice(at, from) })
    out.push({ text: text.slice(from, end), i })
    at = end
  })
  if (at < text.length) out.push({ text: text.slice(at) })
  return out
}

const Icon = ({ children }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
)
const SPEAKER = <Icon><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M16.5 8.5a5 5 0 0 1 0 7" /></Icon>
const PAUSE = <Icon><path d="M9 5v14M15 5v14" /></Icon>
const PLAY = <Icon><path d="M7 5l12 7-12 7z" /></Icon>
const STOP = <Icon><rect x="6" y="6" width="12" height="12" rx="1" /></Icon>

/**
 * The buttons that read an answer aloud and the state of the reading; `reading` and the handlers are those of ReadAloud.
 * A screen that keeps the text and its buttons apart (the answer card puts them in its actions row) draws this on its own.
 * `label` names the button that starts it.
 */
export function ReadBar({ total, reading, label = 'Đọc to', onRead, onPause, onResume, onStop }) {
  const state = reading?.state ?? 'idle'
  if (!total) return null
  return (
    <div className="read-bar">
      {(state === 'idle' || state === 'blocked') && <button type="button" className="btn" onClick={onRead}>{SPEAKER} {label}</button>}
      {state === 'playing' && <button type="button" className="btn" onClick={onPause}>{PAUSE} Tạm dừng</button>}
      {state === 'paused' && <button type="button" className="btn" onClick={onResume}>{PLAY} Tiếp tục</button>}
      {(state === 'preparing' || state === 'playing' || state === 'paused') && <button type="button" className="btn" onClick={onStop}>{STOP} Dừng</button>}
      {state === 'preparing' && <span className="read-state">Đang chuẩn bị giọng đọc…</span>}
      {(state === 'playing' || state === 'paused') && <span className="read-state">{state === 'paused' ? 'Tạm dừng, ' : ''}Đang đọc câu {(reading.index ?? 0) + 1}/{total}</span>}
      {state === 'blocked' && <span className="read-state">{`Bấm ${label} để nghe`}</span>}
    </div>
  )
}

/**
 * An answer with the controls to hear it. `reading` is null, or { state, index, notes } of this answer being read:
 * state is preparing | playing | paused | idle | blocked, index the sentence being read, notes the sentences that were skipped.
 * The sentence being read is lit with <mark>; the text is not a live region, so lighting it announces nothing.
 * `bar` false leaves the buttons out, for a screen that draws ReadBar elsewhere.
 */
export default function ReadAloud({ text, speech, reading, className = 'answer', bar = true, onRead, onPause, onResume, onStop }) {
  const notes = reading?.notes ?? {}
  const total = speech?.length ?? 0
  return (
    <>
      <div className="read-aloud" aria-live="off">
      <p className={className}>
        {total === 0 ? text : pieces(text, speech).map((p, k) => (
          <span key={k}>
            {p.i !== undefined && p.i === reading?.index ? <mark className="reading">{p.text}</mark> : p.text}
            {p.i !== undefined && p.i in notes && <small className="read-note"> ({notes[p.i] || NOTE_DEFAULT})</small>}
          </span>
        ))}
      </p>
      {bar && <ReadBar total={total} reading={reading} onRead={onRead} onPause={onPause} onResume={onResume} onStop={onStop} />}
      </div>
    </>
  )
}
