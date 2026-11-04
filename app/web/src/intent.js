// SPDX-License-Identifier: Apache-2.0
// What the citizen was about to file when the chat sent them to the form. Kept in sessionStorage so it survives the login redirect.
const KEY = 'filing-intent'

export function readIntent() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY)) ?? null
  } catch {
    return null
  }
}

export function saveIntent(intent) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(intent))
  } catch { /* private mode: the form simply opens without a prefill */ }
}

export function clearIntent() {
  try {
    sessionStorage.removeItem(KEY)
  } catch { /* nothing to clear */ }
}
