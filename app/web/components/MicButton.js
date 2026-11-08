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
'use client'
import { useEffect, useRef, useState } from 'react'
import { publicApi } from '../lib/api.js'
import { encodeWav, rms, createSilenceTracker } from '../lib/wav.js'

const RATE = 16000
const MAX_SAMPLES = 30 * RATE
const LABEL = { idle: 'Bấm để nói', listening: 'Đang nghe… bấm để dừng', sending: 'Đang nhận giọng…' }

/** Whatever the browser recorded (webm, mp4, ogg) becomes the 16 kHz mono samples the server accepts. */
async function toSamples(blob) {
  const ctx = new AudioContext()
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer())
    const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * RATE)), RATE)
    const source = offline.createBufferSource()
    source.buffer = decoded
    source.connect(offline.destination)
    source.start()
    return (await offline.startRendering()).getChannelData(0).slice(0, MAX_SAMPLES)
  } finally {
    ctx.close()
  }
}

/**
 * Tap-to-talk button. Hidden unless the speech service is up; without a secure context (HTTPS or localhost) it
 * shows why the microphone is missing. The recognised text goes to onText for the person to edit; nothing is sent on its own.
 * onStatus gets the line to show under the question box: the state while listening, or why something failed.
 */
export default function MicButton({ onText, onStatus, disabled }) {
  const [mode, setMode] = useState('hidden') // hidden | ready
  const [phase, setPhase] = useState('idle') // idle | listening | sending
  const live = useRef(null) // { recorder, stream, ctx, frame, tracker }

  useEffect(() => {
    let gone = false
    publicApi('/voice').then((v) => {
      if (gone || !v.asr) return
      if (window.isSecureContext && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') setMode('ready')
      else onStatus('Micro cần kết nối an toàn (HTTPS). Bạn vẫn gõ câu hỏi được.')
    }, () => {})
    return () => { gone = true; release() }
  }, [])

  function release() {
    const s = live.current
    live.current = null
    if (!s) return
    cancelAnimationFrame(s.frame)
    if (s.recorder.state !== 'inactive') s.recorder.stop()
    s.stream.getTracks().forEach((t) => t.stop())
    s.ctx.close()
  }

  async function start() {
    onStatus('')
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      onStatus('Bạn chưa cho phép dùng micro.')
      return
    }
    const ctx = new AudioContext()
    const analyser = ctx.createAnalyser()
    ctx.createMediaStreamSource(stream).connect(analyser)
    const level = new Float32Array(analyser.fftSize)
    const recorder = new MediaRecorder(stream)
    const chunks = []
    const tracker = createSilenceTracker()
    const state = { recorder, stream, ctx, frame: 0, tracker }
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    recorder.onstop = () => finish(new Blob(chunks, { type: recorder.mimeType }), tracker.heardSpeech())
    const tick = (now) => {
      analyser.getFloatTimeDomainData(level)
      if (tracker.update(rms(level), now) === 'stop') stop()
      else state.frame = requestAnimationFrame(tick)
    }
    live.current = state
    recorder.start()
    setPhase('listening')
    onStatus(LABEL.listening)
    state.frame = requestAnimationFrame(tick)
  }

  function stop() {
    const s = live.current
    if (!s) return
    cancelAnimationFrame(s.frame)
    if (s.recorder.state !== 'inactive') s.recorder.stop() // onstop continues in finish()
  }

  async function finish(blob, heard) {
    release()
    if (!heard) {
      setPhase('idle')
      onStatus('Chưa nghe thấy tiếng, bạn thử lại nhé.')
      return
    }
    setPhase('sending')
    onStatus(LABEL.sending)
    try {
      const wav = encodeWav(await toSamples(blob), RATE)
      const { text } = await publicApi('/transcribe', { method: 'POST', body: new Blob([wav], { type: 'audio/wav' }), headers: { 'Content-Type': 'audio/wav' } })
      onStatus('')
      onText(text)
    } catch (e) {
      onStatus(e.message)
    }
    setPhase('idle')
  }

  if (mode !== 'ready') return null
  const listening = phase === 'listening'
  return (
    <button type="button" className={`mic${listening ? ' on' : ''}`} aria-pressed={listening} aria-label={LABEL[phase]} disabled={disabled || phase === 'sending'} onClick={listening ? stop : start}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
      </svg>
    </button>
  )
}
