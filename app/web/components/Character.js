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
import { characterState, characterView, chipText, loadCharacterPrefs, rms, saveCharacterChoice, speakingMouth } from '../lib/character.js'

const REDUCED = '(prefers-reduced-motion: reduce)'
const onIdle = (fn) => (globalThis.requestIdleCallback ? { idle: requestIdleCallback(fn) } : { timer: setTimeout(fn, 1) })
const cancelIdle = (h) => (h?.idle ? cancelIdleCallback(h.idle) : clearTimeout(h?.timer))

/**
 * The 3D character beside the answers. A layer on top: without it asking, listening and reading aloud work the same.
 * getOutput() is the player's GainNode (null before the first tap), where an analyser reads how loud the voice is for the mouth.
 */
export default function Character({ speak, voiceUsed, micPhase, busy, playerState, getOutput, mood }) {
  const [prefs, setPrefs] = useState(null) // read after mount: the page is exported static
  const [reducedMotion, setReducedMotion] = useState(false)
  const [webgl, setWebgl] = useState(null)
  const [ready, setReady] = useState(false)
  const [paused, setPaused] = useState(false)
  const canvas = useRef(null)
  const scene = useRef(null)
  const live = useRef({})
  const state = characterState({ micPhase, busy, playerState })
  live.current = { state, paused, getOutput, voiceUsed }

  useEffect(() => {
    setPrefs(loadCharacterPrefs())
    const mq = globalThis.matchMedia?.(REDUCED)
    if (!mq) return
    const update = () => setReducedMotion(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  const view = prefs
    ? characterView({ speak, webgl, elderly: prefs.elderly, reducedMotion, choice: prefs.choice, voiceUsed: voiceUsed || prefs.voiceUsed })
    : 'hidden'

  useEffect(() => { scene.current?.setState(state) }, [state, ready])
  useEffect(() => { scene.current?.setMood(mood ?? null) }, [mood, ready])
  useEffect(() => { if (scene.current) (paused ? scene.current.pause() : scene.current.resume()) }, [paused, ready])

  useEffect(() => {
    if (view !== 'live') return
    let made = null
    let gone = false
    let out = null
    let analyser = null
    let mouth = 0
    let samples = null
    let onScreen = true
    const cleanups = []

    const level = () => {
      if (live.current.state !== 'speaking') return (mouth = 0)
      const o = live.current.getOutput()
      if (o && o !== out) {
        if (analyser) out.disconnect(analyser)
        out = o
        analyser = o.context.createAnalyser()
        analyser.fftSize = 1024
        samples = new Float32Array(analyser.fftSize)
        o.connect(analyser)
      }
      if (!analyser) return 0
      analyser.getFloatTimeDomainData(samples)
      return (mouth = speakingMouth({ state: live.current.state, contextState: out.context.state, loudness: rms(samples), prev: mouth }))
    }
    // Off screen or in a hidden tab the scene stops drawing; the person's own pause wins over both.
    const sync = () => {
      if (!made) return
      if (onScreen && !document.hidden && !live.current.paused) made.resume()
      else made.pause()
    }

    async function start() {
      const { createCharacter } = await import('../lib/characterScene.js')
      if (gone || !canvas.current) return
      let created
      try {
        created = await createCharacter(canvas.current, { level })
      } catch {
        // No WebGL, or the model did not load: the card goes and asking works the same.
        if (!gone) setWebgl(false)
        return
      }
      if (gone) return created.dispose()
      made = created
      scene.current = made
      made.setState(live.current.state)
      const size = new ResizeObserver(([e]) => made.resize(e.contentRect.width, e.contentRect.height))
      size.observe(canvas.current)
      const seen = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync() })
      seen.observe(canvas.current)
      document.addEventListener('visibilitychange', sync)
      cleanups.push(() => size.disconnect(), () => seen.disconnect(), () => document.removeEventListener('visibilitychange', sync))
      sync()
      setReady(true)
    }

    // Voice used on an earlier visit: load when the browser is idle. Voice used just now: load at once.
    const waiting = live.current.voiceUsed ? (start(), null) : onIdle(start)
    return () => {
      gone = true
      cancelIdle(waiting)
      cleanups.forEach((f) => f())
      made?.dispose()
      if (analyser) out.disconnect(analyser)
      scene.current = null
      setReady(false)
    }
  }, [view])

  const choose = (choice) => {
    saveCharacterChoice(choice)
    setPrefs((p) => ({ ...p, choice }))
    setPaused(false)
  }

  if (view === 'hidden') return null
  if (view === 'button') {
    return (
      <div className="character character-off">
        <button type="button" className="secondary" onClick={() => choose('on')}>Hiện nhân vật</button>
      </div>
    )
  }
  return (
    <aside className="character character-card" aria-label="Nhân vật trợ lý">
      <div className="character-stage">
        {!ready && <span className="character-still" aria-hidden="true" />}
        {view === 'live' && <canvas ref={canvas} className={ready ? 'on' : ''} aria-hidden="true" />}
      </div>
      <div className="character-side">
        <span className="chip">{chipText({ state, playerState, live: ready })}</span>
        {ready && (
          <button type="button" className="secondary" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
            {paused ? 'Tiếp tục' : 'Tạm dừng nhân vật'}
          </button>
        )}
        <button type="button" className="secondary" onClick={() => choose('off')}>Tắt nhân vật</button>
      </div>
    </aside>
  )
}
