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
import { characterState, characterView, chipText, faceWeights, gazeWeights, loadCharacterPrefs, markVoiceUsed, moodOf, morphKey, mouthOpen, mouthWeights, syllableStarts, VOWELS, rms, saveCharacterChoice, speakingMouth } from './character.js'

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

test('the mood follows the latest reply: pleased by an answer, sorry when it had to hand over, curious when it asks back', () => {
  assert.equal(moodOf(undefined), null)
  assert.equal(moodOf({ role: 'user', text: 'x' }), null)
  assert.equal(moodOf({ role: 'bot', result: { kind: 'answer' } }), 'happy')
  assert.equal(moodOf({ role: 'bot', result: { kind: 'referred' } }), 'sorry')
  assert.equal(moodOf({ role: 'bot', error: 'Lỗi hệ thống' }), 'sorry')
  assert.equal(moodOf({ role: 'bot', result: { kind: 'choose-ward' } }), 'curious')
  assert.equal(moodOf({ role: 'bot', result: { kind: 'ask-district' } }), 'curious')
})

test('the face is friendly at rest, shows the mood when idle or speaking, and listening or thinking win over the mood', () => {
  const inRange = (w) => Object.values(w).every((v) => v >= 0 && v <= 1)
  const rest = faceWeights({ state: 'idle', mood: null })
  assert.ok(rest.mouthSmileLeft > 0 && rest.mouthSmileLeft === rest.mouthSmileRight)
  const happy = faceWeights({ state: 'idle', mood: 'happy' })
  assert.ok(happy.mouthSmileLeft > rest.mouthSmileLeft && happy.cheekSquintLeft > 0)
  const sorry = faceWeights({ state: 'speaking', mood: 'sorry' })
  assert.ok(sorry.browInnerUp > 0.3 && sorry.mouthFrownLeft > 0 && !sorry.mouthSmileLeft)
  assert.deepEqual(faceWeights({ state: 'thinking', mood: 'happy' }), faceWeights({ state: 'thinking', mood: null }))
  assert.deepEqual(faceWeights({ state: 'listening', mood: 'sorry' }), faceWeights({ state: 'listening', mood: null }))
  for (const state of ['idle', 'listening', 'thinking', 'speaking']) for (const mood of [null, 'happy', 'sorry', 'curious']) assert.ok(inRange(faceWeights({ state, mood })))
})

test('the eyes look where they are told, from the viewer: right is the left eye looking out', () => {
  assert.deepEqual(gazeWeights(0, 0), { eyeLookOutLeft: 0, eyeLookInRight: 0, eyeLookInLeft: 0, eyeLookOutRight: 0, eyeLookUpLeft: 0, eyeLookUpRight: 0, eyeLookDownLeft: 0, eyeLookDownRight: 0 })
  const right = gazeWeights(0.5, 0)
  assert.equal(right.eyeLookOutLeft, 0.5)
  assert.equal(right.eyeLookInRight, 0.5)
  assert.equal(right.eyeLookInLeft, 0)
  const upLeft = gazeWeights(-2, 0.4)
  assert.equal(upLeft.eyeLookInLeft, 1)
  assert.equal(upLeft.eyeLookUpRight, 0.4)
  assert.equal(upLeft.eyeLookDownLeft, 0)
})

test('the model\u2019s morph names become the ARKit and viseme names the face uses', () => {
  assert.equal(morphKey('blendShape1.AK_44_MouthSmileLeft'), 'mouthSmileLeft')
  assert.equal(morphKey('blendShape1.AA_VI_10_aa'), 'viseme_aa')
  assert.equal(morphKey('blendShape1.AA_VI_13_O'), 'viseme_O')
  assert.equal(morphKey('jawOpen'), 'jawOpen')
})

test('the mouth stays shut in silence, never opens wider than talking needs, and each vowel has its own shape', () => {
  for (const v of VOWELS) for (const w of Object.values(mouthWeights(0, v))) assert.equal(w, 0)
  for (const v of VOWELS) {
    const w = mouthWeights(1, v)
    assert.ok(w.jawOpen > 0 && w.jawOpen <= 0.35)
    assert.ok(Object.values(w).every((x) => x >= 0 && x <= 1))
  }
  const top = (w) => Object.entries(w).filter(([k]) => k.startsWith('viseme_')).sort((a, b) => b[1] - a[1])[0][0]
  assert.equal(new Set(VOWELS.map((v) => top(mouthWeights(1, v)))).size, VOWELS.length)
  assert.ok(mouthWeights(1, 'aa').jawOpen > mouthWeights(1, 'I').jawOpen)
})

test('a new syllable starts when the mouth opens again from half shut or less', () => {
  assert.equal(syllableStarts(0.1, 0.5), true)
  assert.equal(syllableStarts(0.5, 0.8), false)
  assert.equal(syllableStarts(0.1, 0.2), false)
  assert.equal(syllableStarts(0.4, 0.7), true)
})

test('every morph the face drives is in the model file', async () => {
  const glb = await readFile(join(WEB, 'public/nhan-vat/nhan-vat.glb'))
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)))
  const inFile = new Set(json.meshes.flatMap((m) => m.extras?.targetNames ?? []).map(morphKey))
  const used = new Set(['eyeBlinkLeft', 'eyeBlinkRight', ...Object.keys(gazeWeights(1, 1)), ...VOWELS.flatMap((v) => Object.keys(mouthWeights(1, v)))])
  for (const state of ['idle', 'listening', 'thinking', 'speaking']) for (const mood of [null, 'happy', 'sorry', 'curious']) for (const k of Object.keys(faceWeights({ state, mood }))) used.add(k)
  assert.deepEqual([...used].filter((k) => !inFile.has(k)), [])
})
