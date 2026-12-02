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
import { validSavedPhotos } from './paperTurn.js'

const CHAT = 'chat'
const OFFICER_MARKS = 'officer-marks'

function read(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key)) ?? null
  } catch {
    return null
  }
}

function write(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value))
  } catch { /* private mode or full: the page simply forgets */ }
}

function remove(key) {
  try {
    sessionStorage.removeItem(key)
  } catch { /* nothing to clear */ }
}
/** On logout: the next person at the same browser must not see this conversation. */
export const clearChat = () => {
  remove(CHAT)
  remove(OFFICER_MARKS)
}

/** Ids of the last message on the page at each question sent to the Sở; they outlive a reload with the chat they point into. */
export const readOfficerMarks = () => {
  const saved = read(OFFICER_MARKS)
  return Array.isArray(saved) ? saved.filter(Number.isInteger) : []
}
export const saveOfficerMarks = (ids) => write(OFFICER_MARKS, ids.filter(Number.isInteger))

/** Saved chat messages; anything that is not an array of messages is ignored. A turn of photos is checked for the shape the page draws. */
const validMessage = (m) => Number.isInteger(m?.id) && (m.role === 'user' ? typeof m.text === 'string' && (m.files === undefined || validSavedPhotos(m))
  : m.role === 'bot' && (m.kind === 'papers' ? validSavedPhotos(m) : typeof m.error === 'string' || typeof m.result?.kind === 'string'))
const MAX_MESSAGES = 200 // a long session comes back with its newest messages only
export const readChat = () => (Array.isArray(read(CHAT)) ? read(CHAT).filter(validMessage).slice(-MAX_MESSAGES) : [])
export const saveChat = (messages) => write(CHAT, messages)
