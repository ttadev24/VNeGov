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
const CHOICE = 'vnegov.character'
const VOICE_USED = 'vnegov.voiceUsed'
const ELDERLY = 'vnegov.elderly' // written by the older-user mode

/** The four states of the character, from what the page is doing. The microphone wins, then a sentence being heard, then a search. */
export function characterState({ micPhase, busy, playerState }) {
  if (micPhase && micPhase !== 'idle') return 'listening'
  if (playerState === 'playing') return 'speaking'
  if (busy || playerState === 'preparing') return 'thinking'
  return 'idle'
}

const CHIPS = { listening: 'Đang nghe', thinking: 'Đang tìm căn cứ', speaking: 'Đang đọc' }

export function chipText({ state, playerState, live }) {
  if (!live) return 'Chạm micro để trò chuyện'
  if (state !== 'idle') return CHIPS[state]
  if (playerState === 'paused') return 'Tạm dừng'
  if (playerState === 'blocked') return 'Bấm Đọc to để nghe'
  return 'Sẵn sàng'
}

/**
 * hidden: no card at all (no speech on the server, no WebGL, older-user mode). button: only "Hiện nhân vật" (turned off, or reduced
 * motion that the person has not overridden). placeholder: the still CSS figure before the first use of voice. live: the 3D character.
 */
export function characterView({ speak, webgl, elderly, reducedMotion, choice, voiceUsed }) {
  if (!speak || webgl === false || elderly) return 'hidden'
  if (choice === 'off' || (reducedMotion && choice !== 'on')) return 'button'
  return voiceUsed ? 'live' : 'placeholder'
}

export function rms(samples) {
  if (!samples.length) return 0
  let sum = 0
  for (const s of samples) sum += s * s
  return Math.sqrt(sum / samples.length)
}

const SILENCE = 0.01
const FULL = 0.15 // the loudness that opens the mouth all the way
const EASE = 0.45 // share of the way to the target covered each frame

/** How open the mouth is, 0 to 1, moving from the previous frame toward the loudness of the voice. */
export function mouthOpen(level, prev) {
  const target = Math.min(1, Math.max(0, (level - SILENCE) / (FULL - SILENCE)))
  return prev + (target - prev) * EASE
}

/** The mouth for this frame: shut unless speaking with the sound running (a call can suspend the context mid-sentence). */
export function speakingMouth({ state, contextState, loudness, prev }) {
  if (state !== 'speaking' || contextState !== 'running') return 0
  return mouthOpen(loudness, prev)
}

/** The mood the latest reply leaves on the face: pleased by an answer, sorry when it handed over or failed, curious when it asks back. */
export function moodOf(message) {
  if (message?.role !== 'bot') return null
  if (message.error || message.result?.kind === 'no-basis') return 'sorry'
  if (message.result?.kind === 'answer') return 'happy'
  if (message.result?.kind === 'choose-ward' || message.result?.kind === 'ask-district') return 'curious'
  return null
}

// ARKit blend-shape weights of the 3D character's face. A slight smile at rest; listening opens the eyes and lifts the
// brows, thinking presses the lips and knits the brows. A mood shows only while idle or speaking. The model's shapes move
// a few millimetres at full weight, so a face that reads at the size of the card needs weights well above half.
const SMILE = (v) => ({ mouthSmileLeft: v, mouthSmileRight: v })
const STATE_FACE = {
  idle: SMILE(0.3),
  speaking: SMILE(0.22),
  listening: { ...SMILE(0.3), browOuterUpLeft: 0.5, browOuterUpRight: 0.5, eyeWideLeft: 0.4, eyeWideRight: 0.4 },
  thinking: { browInnerUp: 0.55, browDownLeft: 0.3, browDownRight: 0.3, mouthPressLeft: 0.5, mouthPressRight: 0.5 },
}
const MOOD_FACE = {
  happy: { ...SMILE(0.85), cheekSquintLeft: 0.55, cheekSquintRight: 0.55, eyeSquintLeft: 0.3, eyeSquintRight: 0.3 },
  sorry: { browInnerUp: 0.9, mouthFrownLeft: 0.55, mouthFrownRight: 0.55, mouthPressLeft: 0.35, mouthPressRight: 0.35 },
  curious: { ...SMILE(0.35), browOuterUpLeft: 0.75, browOuterUpRight: 0.35 },
}

/** The face for a state and mood, as blend-shape weights from 0 to 1; shapes not named are at 0. */
export function faceWeights({ state, mood }) {
  const base = STATE_FACE[state] ?? STATE_FACE.idle
  const shows = (state === 'idle' || state === 'speaking') && MOOD_FACE[mood]
  return shows ? { ...MOOD_FACE[mood] } : { ...base }
}

/** A morph name of the model file (blendShape1.AK_44_MouthSmileLeft, blendShape1.AA_VI_10_aa) as the face names it. */
export const morphKey = (name) => name.replace(/^blendShape1\./, '').replace(/^AA_VI_\d\d_/, 'viseme_').replace(/^AK_\d\d_(.)/, (_, c) => c.toLowerCase())

const unit = (v) => Math.min(1, Math.max(0, v))
/** Where the eyes look, x and y from -1 to 1 as the viewer sees it (x > 0: toward the viewer's right, y > 0: up). */
export function gazeWeights(x, y) {
  const right = unit(x)
  const left = unit(-x)
  return {
    eyeLookOutLeft: right, eyeLookInRight: right, eyeLookInLeft: left, eyeLookOutRight: left,
    eyeLookUpLeft: unit(y), eyeLookUpRight: unit(y), eyeLookDownLeft: unit(-y), eyeLookDownRight: unit(-y),
  }
}

// The vowel shapes a syllable can take: how far the jaw drops and which viseme shapes the lips. Every shape names all
// five visemes so the one before is released.
const SHAPES = { aa: [0.24, 'aa', 0.45], O: [0.2, 'O', 0.55], E: [0.15, 'E', 0.5], I: [0.1, 'I', 0.5], U: [0.12, 'U', 0.8] }
export const VOWELS = Object.keys(SHAPES)

/** The mouth while reading aloud: open (0 to 1) sets how far, the vowel of the current syllable sets the shape. */
export function mouthWeights(open, vowel) {
  const o = unit(open)
  const [jaw, viseme, lips] = SHAPES[vowel] ?? SHAPES.aa
  const out = { jawOpen: jaw * o }
  for (const v of VOWELS) out[`viseme_${v}`] = v === viseme ? lips * o : 0
  return out
}

/** A syllable starts when the mouth opens again from half shut or less; the scene picks a new vowel there. */
export const syllableStarts = (prev, open) => prev < 0.5 && open - prev > 0.2

function read(key) {
  try {
    return globalThis.localStorage?.getItem(key) ?? null
  } catch {
    return null
  }
}

function write(key, value) {
  try {
    globalThis.localStorage?.setItem(key, value)
  } catch { /* the choice lasts until the page closes */ }
}

export function loadCharacterPrefs() {
  const choice = read(CHOICE)
  return { choice: choice === 'on' || choice === 'off' ? choice : null, voiceUsed: read(VOICE_USED) === '1', elderly: read(ELDERLY) === '1' }
}

export const saveCharacterChoice = (choice) => write(CHOICE, choice)
export const markVoiceUsed = () => write(VOICE_USED, '1')
