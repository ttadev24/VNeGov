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
import { createDownsampler } from '../lib/pcm.js'
import { rms, createSilenceTracker } from '../lib/speech.js'

const LABEL = { idle: 'Bấm để nói', starting: 'Đang mở micro…', listening: 'Đang nghe… bấm để dừng', sending: 'Đang chốt câu…' }
const FINAL_WAIT_MS = 15000
const FAILED = 'Chưa nhận được giọng nói, bạn hãy gõ câu hỏi'

/**
 * Tap-to-talk button. The microphone streams to the server while the person speaks, and the words heard so far come back every
 * half second, so onText(text, false) fills the question box live; onText(text, true) is the final text. Nothing is sent as a question.
 * Hidden unless the speech service is up; without a secure context (HTTPS or localhost) it shows why the microphone is missing.
 * onStatus gets the line to show under the question box: the state while listening, or why something failed.
 * large is the 96px version of the older-user mode, with its state written under it. onPhase, when given, gets the phase each time it changes (idle | starting | listening | sending), for the 3D character.
 */
export default function MicButton({ onText, onStatus, onPhase, disabled, large = false }) {
  const [mode, setMode] = useState('hidden') // hidden | ready
  const [phase, setPhase] = useState('idle') // idle | starting | listening | sending
  const phaseTo = useRef(onPhase)
  phaseTo.current = onPhase
  useEffect(() => { phaseTo.current?.(phase) }, [phase])
  const live = useRef(null) // { ctx, stream, node, ws, tracker, timer }
  const opening = useRef(false) // a tap is waiting for the microphone; a second tap must not open another
  const gone = useRef(false) // the page was left; nothing may record, send or write any more

  useEffect(() => {
    gone.current = false
    publicApi('/voice').then((v) => {
      if (gone.current || !v.asr) return
      if (window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.AudioWorkletNode) setMode('ready')
      else onStatus('Micro cần kết nối an toàn (HTTPS). Bạn vẫn gõ câu hỏi được.')
    }, () => {})
    return () => { gone.current = true; release() }
  }, [])

  /** Stops the microphone and the audio graph; the socket is left to the caller. */
  function hush(s) {
    if (s.hushed) return
    s.hushed = true
    s.node.port.onmessage = null
    s.node.disconnect()
    s.stream.getTracks().forEach((t) => t.stop())
    s.ctx.close()
  }

  function release() {
    const s = live.current
    live.current = null
    if (!s) return
    clearTimeout(s.timer)
    hush(s)
    s.ws.onmessage = s.ws.onclose = s.ws.onerror = null
    s.ws.close()
  }

  async function start() {
    if (opening.current || live.current) return
    opening.current = true
    setPhase('starting')
    onStatus('')
    let ctx = null
    let stream = null
    let ws = null
    try {
      ctx = new AudioContext() // made inside the tap: iOS Safari starts a context made later suspended, and it would hear nothing
      ctx.resume()
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      await ctx.audioWorklet.addModule('/pcm-worklet.js')
      if (gone.current) throw new Error('left')
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/public/transcribe/live`)
      ws.binaryType = 'arraybuffer'
      const node = new AudioWorkletNode(ctx, 'pcm-tap')
      const silent = ctx.createGain() // the node must reach the speakers' graph to be pulled; this gain keeps it inaudible
      silent.gain.value = 0
      ctx.createMediaStreamSource(stream).connect(node)
      node.connect(silent).connect(ctx.destination)
      const down = createDownsampler(ctx.sampleRate)
      const tracker = createSilenceTracker()
      const waiting = [] // frames made before the socket opened
      const state = { ctx, stream, node, ws, tracker, timer: 0, hushed: false }
      ws.onopen = () => waiting.splice(0).forEach((f) => ws.send(f))
      ws.onmessage = (e) => reply(JSON.parse(e.data))
      ws.onclose = ws.onerror = () => { if (live.current === state) fail(FAILED) }
      node.port.onmessage = (e) => {
        const frame = down.push(e.data).buffer
        if (ws.readyState === WebSocket.OPEN) ws.send(frame)
        else waiting.push(frame)
        if (tracker.update(rms(e.data), performance.now()) === 'stop') stop()
      }
      live.current = state
      setPhase('listening')
      onStatus(LABEL.listening)
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop())
      ctx?.close()
      ws?.close()
      setPhase('idle')
      if (!gone.current) onStatus(e?.name === 'NotAllowedError' ? 'Bạn chưa cho phép dùng micro.' : 'Không bật được micro, bạn hãy gõ câu hỏi.')
    } finally {
      opening.current = false
    }
  }

  /** The person stopped, or the silence tracker did: close the microphone and ask for the final text. */
  function stop() {
    const s = live.current
    if (!s || s.hushed || gone.current) return
    const heard = s.tracker.heardSpeech()
    hush(s)
    if (!heard) {
      release()
      setPhase('idle')
      onStatus('Chưa nghe thấy tiếng, bạn thử lại nhé.')
      return
    }
    setPhase('sending')
    onStatus(LABEL.sending)
    if (s.ws.readyState === WebSocket.OPEN) s.ws.send('end')
    else s.ws.addEventListener('open', () => s.ws.send('end'), { once: true })
    s.timer = setTimeout(() => fail(FAILED), FINAL_WAIT_MS)
  }

  function reply(m) {
    if (gone.current || !live.current) return
    if (m.type === 'partial') return onText(m.text, false)
    release()
    setPhase('idle')
    if (m.type === 'final') {
      onStatus('')
      onText(m.text, true)
    } else onStatus(m.message || FAILED)
  }

  function fail(message) {
    release()
    if (gone.current) return
    setPhase('idle')
    onStatus(message)
  }

  if (mode !== 'ready') return null
  const listening = phase === 'listening'
  const button = (
    <button type="button" className={`mic${large ? ' mic-large' : ''}${listening ? ' on' : ''}`} aria-pressed={listening} aria-label={LABEL[phase]} disabled={disabled || phase === 'sending' || phase === 'starting'} onClick={listening ? stop : start}>
      <svg viewBox="0 0 24 24" width={large ? 44 : 22} height={large ? 44 : 22} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
      </svg>
    </button>
  )
  return large ? <span className="mic-wrap">{button}<span className="mic-label" aria-hidden="true">{LABEL[phase]}</span></span> : button
}
