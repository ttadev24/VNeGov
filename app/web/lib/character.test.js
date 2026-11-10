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
import { test } from 'node:test'
import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { setElderly } from './elderly.js'
import { characterColors, characterState, characterView, chipText, loadCharacterPrefs, markVoiceUsed, mouthOpen, rms, saveCharacterChoice, speakingMouth } from './character.js'

const storage = (init = {}) => {
  const data = { ...init }
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = String(v) }, data }
}

test('the microphone wins over everything, then speaking, then thinking', () => {
  assert.equal(characterState({ micPhase: 'listening', busy: true, playerState: 'playing' }), 'listening')
  assert.equal(characterState({ micPhase: 'starting', busy: false, playerState: null }), 'listening')
  assert.equal(characterState({ micPhase: 'sending', busy: false, playerState: null }), 'listening')
  assert.equal(characterState({ micPhase: 'idle', busy: true, playerState: 'playing' }), 'speaking')
  assert.equal(characterState({ micPhase: 'idle', busy: true, playerState: null }), 'thinking')
  assert.equal(characterState({ micPhase: 'idle', busy: false, playerState: 'preparing' }), 'thinking')
  for (const s of [null, 'idle', 'paused', 'blocked']) assert.equal(characterState({ micPhase: 'idle', busy: false, playerState: s }), 'idle')
})

test('the chip follows the table of the design', () => {
  assert.equal(chipText({ state: 'idle', playerState: null, live: false }), 'Chạm micro để trò chuyện')
  assert.equal(chipText({ state: 'idle', playerState: 'idle', live: true }), 'Sẵn sàng')
  assert.equal(chipText({ state: 'idle', playerState: 'paused', live: true }), 'Tạm dừng')
  assert.equal(chipText({ state: 'idle', playerState: 'blocked', live: true }), 'Bấm Đọc to để nghe')
  assert.equal(chipText({ state: 'listening', playerState: null, live: true }), 'Đang nghe')
  assert.equal(chipText({ state: 'thinking', playerState: null, live: true }), 'Đang tìm căn cứ')
  assert.equal(chipText({ state: 'speaking', playerState: 'playing', live: true }), 'Đang đọc')
})

test('the character hides without speech or WebGL, and in older-user mode', () => {
  const base = { speak: true, webgl: null, elderly: false, reducedMotion: false, choice: null, voiceUsed: false }
  assert.equal(characterView(base), 'placeholder')
  assert.equal(characterView({ ...base, voiceUsed: true }), 'live')
  assert.equal(characterView({ ...base, speak: false }), 'hidden')
  assert.equal(characterView({ ...base, voiceUsed: true, webgl: false }), 'hidden')
  assert.equal(characterView({ ...base, elderly: true, choice: 'on' }), 'hidden')
  assert.equal(characterView({ ...base, choice: 'off', voiceUsed: true }), 'button')
  assert.equal(characterView({ ...base, reducedMotion: true, voiceUsed: true }), 'button')
  assert.equal(characterView({ ...base, reducedMotion: true, choice: 'on', voiceUsed: true }), 'live')
})

test('the mouth closes in silence and opens with sound', () => {
  assert.equal(rms(new Float32Array(128)), 0)
  assert.ok(Math.abs(rms(new Float32Array([0.5, -0.5])) - 0.5) < 1e-9)
  let m = 0.8
  for (let i = 0; i < 10; i++) m = mouthOpen(0, m)
  assert.ok(m < 0.02)
  assert.ok(mouthOpen(0.2, 0) > 0)
  assert.ok(mouthOpen(5, 1) <= 1)
})

test('colours come from the design tokens', () => {
  const values = { '--character-skin': ' #eec3a1', '--ink-800': '#1f2937', '--cream-100': '#f5f5f4', '--brand-500': '#c81e1e', '--ink-900': '#111827' }
  const style = { getPropertyValue: (n) => values[n] ?? '' }
  assert.deepEqual(characterColors(style), { skin: '#eec3a1', hair: '#1f2937', shirt: '#f5f5f4', accent: '#c81e1e', eyes: '#111827' })
})

test('choices fall back to the defaults when storage is blocked', () => {
  globalThis.localStorage = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.deepEqual(loadCharacterPrefs(), { choice: null, voiceUsed: false, elderly: false })
  assert.doesNotThrow(() => { saveCharacterChoice('off'); markVoiceUsed() })
})

test('choices are remembered in this browser', () => {
  globalThis.localStorage = storage({ 'vnegov.elderly': '1' })
  saveCharacterChoice('off')
  markVoiceUsed()
  assert.deepEqual(loadCharacterPrefs(), { choice: 'off', voiceUsed: true, elderly: true })
})

const WEB = fileURLToPath(new URL('..', import.meta.url))

async function sources(dir) {
  const out = []
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (['.next', 'out', 'node_modules'].includes(e.name)) continue
    const p = join(dir, e.name)
    if (e.isDirectory()) out.push(...await sources(p))
    else if (e.name.endsWith('.js')) out.push(p)
  }
  return out
}

test('three is imported only by the scene, and the scene is never imported statically', async () => {
  const files = await sources(WEB)
  const users = []
  for (const f of files) {
    const text = await readFile(f, 'utf8')
    if (/from\s+['"]three['"]/.test(text)) users.push(relative(WEB, f))
    assert.doesNotMatch(text, /(?:^|\n)\s*import\s[^;(]*['"][^'"]*characterScene(?:\.js)?['"]/, relative(WEB, f))
  }
  assert.deepEqual(users, ['lib/characterScene.js'])
})

test('the character card loads the scene with import()', async () => {
  const text = await readFile(join(WEB, 'components/Character.js'), 'utf8')
  assert.match(text, /import\(\s*['"]\.\.\/lib\/characterScene\.js['"]\s*\)/)
})

test('the mouth shuts when the sound stops: not speaking, or the audio context suspended by a call', () => {
  assert.equal(speakingMouth({ state: 'idle', contextState: 'running', loudness: 0.2, prev: 0.6 }), 0)
  assert.equal(speakingMouth({ state: 'speaking', contextState: 'interrupted', loudness: 0.2, prev: 0.6 }), 0)
  assert.equal(speakingMouth({ state: 'speaking', contextState: 'suspended', loudness: 0.2, prev: 0.6 }), 0)
  assert.ok(speakingMouth({ state: 'speaking', contextState: 'running', loudness: 0.2, prev: 0 }) > 0)
})

test('every custom property the character styles use is declared', async () => {
  // The tokens and the old screen styles were split out of globals.css in M11 (legacy.css holds the character styles).
  const css = (await readFile(join(WEB, 'app/tokens.css'), 'utf8')) + (await readFile(join(WEB, 'app/legacy.css'), 'utf8'))
  const declared = new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]))
  const start = css.indexOf('/* 3D character (DESIGN.md')
  const used = [...css.slice(start).matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1])
  assert.ok(used.length > 0)
  assert.deepEqual(used.filter((n) => !declared.has(n)), [])
})

test('turning the older-user mode on with setElderly is what hides the 3D character', () => {
  const data = {}
  globalThis.localStorage = { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = String(v) }, removeItem: (k) => { delete data[k] } }
  setElderly(true)
  assert.equal(loadCharacterPrefs().elderly, true)
  assert.equal(characterView({ speak: true, webgl: null, reducedMotion: false, choice: 'on', voiceUsed: true, elderly: loadCharacterPrefs().elderly }), 'hidden')
  setElderly(false)
  assert.equal(loadCharacterPrefs().elderly, false)
})
