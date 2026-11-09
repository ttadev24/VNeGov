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

export function characterColors(style) {
  const v = (name) => style.getPropertyValue(name).trim()
  return { skin: v('--character-skin'), hair: v('--ink-800'), shirt: v('--cream-100'), accent: v('--brand-500'), eyes: v('--ink-900') }
}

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
