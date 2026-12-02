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
const RATE = 48000 // what GET /public/speech/:token sends: 16-bit mono PCM, little-endian
const RESUME_WAIT_MS = 300
const MESSAGE = 'Chưa đọc được câu này, mời bạn đọc trên màn hình'

/** 16-bit little-endian PCM as numbers between -1 and 1. */
export function pcmToFloat(buf) {
  const view = new DataView(buf)
  const out = new Float32Array(buf.byteLength >> 1)
  for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true) / 32768
  return out
}

/** Whether a reading is under way: it has a «Dừng», which must stay within reach. */
export const underWay = (reading) => ['preparing', 'playing', 'paused'].includes(reading?.state)

/**
 * Plays checked sentences one after another: asks the server for sentence i + 1 while i is playing. Calls
 * on.sentence(i) when sentence i starts (null when reading ends), on.skip(i, message) for one that could not be read, and
 * on.state('preparing' | 'playing' | 'paused' | 'idle' | 'blocked').
 *
 * Own AudioContext, apart from the microphone's: on iPhone a context that has recorded can keep playing through the earpiece.
 * unlock() must run inside a tap (Send, microphone, Read aloud, a ward button), because Safari plays only after a gesture;
 * if the context is still suspended when a sentence should start, the state is 'blocked' and the person taps Read aloud.
 */
export function createPlayer({ fetch = globalThis.fetch?.bind(globalThis), AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext } = {}) {
  let ctx = null
  let gain = null
  let current = null
  let paused = false
  let closed = false

  function unlock() {
    if (!AudioContext || closed) return
    if (!ctx) {
      ctx = new AudioContext()
      gain = ctx.createGain()
      gain.connect(ctx.destination)
    }
    if (ctx.state !== 'running' && !paused) ctx.resume().catch(() => {})
  }

  function stop() {
    const r = current
    current = null
    if (paused) { paused = false; ctx?.resume().catch(() => {}) }
    if (!r) return
    r.stopped = true
    r.ctl.abort()
    try { r.source?.stop() } catch { /* already ended */ }
    r.cancel?.()
    r.on.sentence(null)
    r.on.state('idle')
  }

  function play(items, on) {
    stop()
    if (closed) return
    unlock()
    if (!ctx) return on.state('blocked')
    const r = { stopped: false, ctl: new AbortController(), source: null, cancel: null, loaded: [], on }
    current = r
    const emit = (name, ...args) => { if (!r.stopped) on[name](...args) }

    const fetchOne = async (i) => {
      const res = await fetch(`/public/speech/${items[i].token}`, { signal: r.ctl.signal })
      if (!res.ok) throw Object.assign(new Error((await res.json().catch(() => ({}))).message || MESSAGE), { status: res.status })
      const floats = pcmToFloat(await res.arrayBuffer())
      const buffer = ctx.createBuffer(1, floats.length, RATE)
      buffer.copyToChannel(floats, 0)
      return buffer
    }
    const load = (i) => {
      if (i >= items.length) return null
      if (!r.loaded[i]) {
        r.loaded[i] = fetchOne(i)
        r.loaded[i].catch(() => {}) // a prefetch nobody awaits yet must not be an unhandled rejection
      }
      return r.loaded[i]
    }

    ;(async () => {
      emit('state', 'preparing')
      for (let i = 0; i < items.length && !r.stopped; i++) {
        let buffer
        try {
          buffer = await load(i)
        } catch (err) {
          if (r.stopped) return
          emit('skip', i, err.status ? err.message : MESSAGE)
          if (err.status === 404) break // the tokens are old: the rest would fail the same way
          continue
        }
        if (r.stopped) return
        if (ctx.state !== 'running' && !paused) await Promise.race([ctx.resume().catch(() => {}), new Promise((done) => setTimeout(done, RESUME_WAIT_MS))])
        if (r.stopped) return
        if (ctx.state !== 'running' && !paused) { current = null; return emit('state', 'blocked') } // suspended, or interrupted by a call
        emit('sentence', i)
        emit('state', paused ? 'paused' : 'playing')
        load(i + 1)
        await new Promise((done) => {
          const source = ctx.createBufferSource()
          source.buffer = buffer
          source.connect(gain)
          source.onended = done
          r.source = source
          r.cancel = done
          source.start()
        })
      }
      if (r.stopped) return
      r.ctl.abort() // the request for a sentence after the last one, if any
      current = null
      emit('sentence', null)
      emit('state', 'idle')
    })()
  }

  return {
    unlock,
    play,
    stop,
    /** Leaving the page: silence, cancel, and give the context back (older iOS allows only a few per page). */
    close() {
      stop()
      closed = true
      ctx?.close().catch(() => {})
      ctx = null
      gain = null
    },
    pause() {
      if (!current || paused) return
      paused = true
      ctx.suspend().catch(() => {})
      current.on.state('paused')
    },
    resume() {
      if (!current || !paused) return
      paused = false
      ctx.resume().catch(() => {})
      current.on.state('playing')
    },
    /** The GainNode every sentence goes through, where a later slice plugs in an analyser. */
    get output() { return gain },
  }
}
