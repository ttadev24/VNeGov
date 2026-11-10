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

export const FIRST_DAY = '2020-01-01'
export const LAST_DAY = '2040-12-31'
export const STORAGE_KEY = 'vnegov.asOf'

// The same day rule as server/asOf.js parseAsOf (see asOf.test.js for the shared table): a real calendar day inside the range.
// The round trip through Date catches 2027-02-30; the day itself is never compared as a Date, only as text.
export function isValidDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && value >= FIRST_DAY && value <= LAST_DAY
}

/** The Vietnam day of the clock: the ward's calendar day, whatever zone the browser is in. */
export const todayVN = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })

/** The day to look at, or null for "today": a stored value that is empty, not a valid day, or today itself means no other day. */
export const viewDay = (stored, today) => (isValidDay(stored) && stored !== today ? stored : null)

/** YYYY-MM-DD -> dd/mm/yyyy, by cutting the text: no Date, so no time-zone shift. */
export const formatDay = (iso) => iso.split('-').reverse().join('/')

/** The path with exactly one asOf=day; one it already had is replaced and the other parameters stay as they were. No day: unchanged. */
export function withAsOf(path, day) {
  if (!day) return path
  const [base, query = ''] = path.split('?')
  const kept = query.split('&').filter((part) => part && part !== 'asOf' && !part.startsWith('asOf='))
  return `${base}?${[...kept, `asOf=${day}`].join('&')}`
}

/** The path without any asOf parameter; the other parameters stay as they were. */
export function withoutAsOf(path) {
  const [base, query = ''] = path.split('?')
  const kept = query.split('&').filter((part) => part && part !== 'asOf' && !part.startsWith('asOf='))
  return kept.length ? `${base}?${kept.join('&')}` : base
}

/** The stored day as text, or null when there is none or the storage is missing or blocked (private window, site data off). */
export function readStored(storage) {
  try {
    return storage?.getItem(STORAGE_KEY) ?? null
  } catch {
    return null
  }
}

/** Keeps the day (none removes it). False when the storage is missing or blocked: the day then lasts for this visit only. */
export function writeStored(storage, day) {
  try {
    if (!storage) return false
    if (day) storage.setItem(STORAGE_KEY, day)
    else storage.removeItem(STORAGE_KEY)
    return true
  } catch {
    return false
  }
}

// The calls whose answer depends on the day. Anything else is left alone: a day on a write or on an unrelated read means nothing.
const DATED_GETS = [/^\/packages(\?|$)/, /^\/designer\/articles(\?|$)/, /^\/designer\/lookup\//, /^\/law-impact(\?|$)/]

/**
 * What to send for a call made while the day is `day`: the path or body carrying it, and whether the call depends on the day.
 * A call depends on the day even when the day is today (none is sent): it must still be stopped when the person picks another one.
 * `undated: true` in the options opts a call out (labels that must not change with the day).
 */
export function dateRequest(path, options, day) {
  const { undated, ...rest } = options ?? {}
  const method = (rest.method ?? 'GET').toUpperCase()
  const isQuestion = method === 'POST' && path === '/ask'
  if (undated || !(isQuestion || (method === 'GET' && DATED_GETS.some((pattern) => pattern.test(path))))) return { path, options: rest, dated: false }
  if (!day) return { path, options: rest, dated: true }
  if (isQuestion) return { path, options: { ...rest, body: { ...rest.body, asOf: day } }, dated: true }
  return { path: withAsOf(path, day), options: rest, dated: true }
}
