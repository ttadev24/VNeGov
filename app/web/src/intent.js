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
// Things the citizen must not lose when the page changes: the chat (a citation chip or "Quay lại" leaves the view) and the
// filing they were about to start (it must survive the login redirect). sessionStorage can be unavailable; then nothing is kept.
const INTENT = 'filing-intent'
const CHAT = 'chat'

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

export const readIntent = () => read(INTENT)
export const saveIntent = (intent) => write(INTENT, intent)
function remove(key) {
  try {
    sessionStorage.removeItem(key)
  } catch { /* nothing to clear */ }
}
export const clearIntent = () => remove(INTENT)
/** On logout: the next person at the same browser must not see this conversation. */
export const clearChat = () => remove(CHAT)

/** Saved chat messages; anything that is not an array of messages is ignored. */
const validMessage = (m) => Number.isInteger(m?.id) && (m.role === 'user' ? typeof m.text === 'string' : m.role === 'bot' && (typeof m.error === 'string' || typeof m.result?.kind === 'string'))
export const readChat = () => (Array.isArray(read(CHAT)) ? read(CHAT).filter(validMessage) : [])
export const saveChat = (messages) => write(CHAT, messages)
