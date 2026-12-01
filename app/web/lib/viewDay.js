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
import { dateRequest, isValidDay, readStored, todayVN, viewDay, writeStored } from './asOf.js'

// The day the person asked to see ("Xem như ngày"); null is today. It lives here, not in a React component, so api.js can
// read it for every call and a page can ask for it without being a child of the Shell.
let day = null
// Aborted when the day changes: every call that depends on the day is tied to it, so a late answer of the old day never lands.
let epoch = new AbortController()
const listeners = new Set()

export const viewedDay = () => day

/** Calls fn after each real change of the day; returns the function that stops listening. */
export function subscribeDay(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function setDay(next) {
  if (next === day) return
  day = next
  epoch.abort()
  epoch = new AbortController()
  listeners.forEach((fn) => fn())
}

// Reading sessionStorage can itself throw (blocked site data), so even getting hold of it is guarded.
export function browserStorage() {
  try {
    return globalThis.sessionStorage ?? null
  } catch {
    return null
  }
}

/** Takes the day kept for this tab, if there is a valid one other than today. */
export function restoreDay(storage = browserStorage(), now = new Date()) {
  setDay(viewDay(readStored(storage), todayVN(now)))
}

/** The person picked a day (null or today: back to today). A value that is not a valid day changes nothing. */
export function chooseDay(next, storage = browserStorage(), now = new Date()) {
  if (next !== null && !isValidDay(next)) return
  setDay(viewDay(next, todayVN(now)))
  writeStored(storage, day)
}

// A signal that stops when any of the given ones does; an AbortSignal.any that older phones may lack.
function joinSignals(signals) {
  const joined = new AbortController()
  for (const signal of signals) {
    if (signal.aborted) {
      joined.abort(signal.reason)
      break
    }
    signal.addEventListener('abort', () => joined.abort(signal.reason), { once: true })
  }
  return joined.signal
}

/**
 * Prepares a call under the day as it is now: the path or body carries the day, and a call that depends on it is tied to the day,
 * so changing the day stops it. `cut()` says whether the day (not the caller) stopped it.
 */
export function startCall(path, options = {}) {
  const sent = dateRequest(path, options, day)
  if (!sent.dated) return { path: sent.path, options: sent.options, cut: () => false }
  const gate = epoch.signal
  const signals = [gate, ...(sent.options.signal ? [sent.options.signal] : [])]
  return { path: sent.path, options: { ...sent.options, signal: joinSignals(signals) }, cut: () => gate.aborted }
}

const SUPERSEDED = 'Bạn vừa đổi ngày xem nên yêu cầu này đã bị huỷ. Hãy thử lại.'

/**
 * Runs the call and gives its answer, unless the day changed meanwhile: then it throws an error with `superseded: true`
 * (whatever fetch failed with, and even if the answer had already arrived), so a late answer of the old day is never used.
 */
export async function guarded(call, run) {
  let answer
  try {
    answer = await run()
  } catch (error) {
    if (call.cut()) throw Object.assign(new Error(SUPERSEDED), { superseded: true })
    throw error
  }
  if (call.cut()) throw Object.assign(new Error(SUPERSEDED), { superseded: true })
  return answer
}
