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
/** The event types after which the server has nothing more to send until the officer acts. */
export const QUIET_TYPES = ['run.done', 'run.error', 'run.cancel', 'ask']

const DELAYS = [500, 1000, 2000, 4000, 8000]
const WAKE_TRIES = 5

function frameOf(block) {
  const frame = { id: null, event: null }
  const data = []
  // A line that starts with «:» has an empty field name, so a ping matches none of these.
  for (const line of block.split('\n')) {
    const colon = line.indexOf(':')
    const field = line.slice(0, colon)
    const value = line.slice(colon + 1).replace(/^ /, '')
    if (field === 'data') data.push(value)
    else if (field === 'id' || field === 'event') frame[field] = value
  }
  return data.length ? { ...frame, data: data.join('\n') } : null
}

/** The complete server-sent event frames of a buffer, and the unfinished tail that waits for the next chunk. */
export function splitFrames(text) {
  const blocks = text.split('\n\n')
  const rest = blocks.pop()
  return { frames: blocks.map(frameOf).filter(Boolean), rest }
}

// A refusal stays a refusal however often it is asked again; only «too many requests» passes with time.
export const isRefusal = (err) => err.status >= 400 && err.status < 500 && err.status !== 429

/** What the page says of a fault of its own while it reads a run (troubleOf() gave `fault`). */
export const FAULT_LINE = 'Trang gặp lỗi khi đọc lượt chạy.'

/**
 * What a failed read of a run tells the page: `error`, the words of a refusal; `lost`, a connection that dropped for good;
 * or `fault`, a fault of the page itself (a bad event, a fault of the reducer), logged here so it is never silent.
 */
export function troubleOf(err) {
  if (isRefusal(err)) return { error: err.message }
  if (err.code === 'lost') return { lost: true }
  console.error('The events of the assistant run could not be followed', err)
  return { fault: true }
}

const pause = (ms, signal) => new Promise((resolve, reject) => {
  const stop = () => {
    clearTimeout(timer)
    reject(signal.reason)
  }
  const timer = setTimeout(() => {
    signal?.removeEventListener('abort', stop)
    resolve()
  }, ms)
  signal?.addEventListener('abort', stop, { once: true })
})

/**
 * Follows the events of a run from after the seq `after` until the server has nothing more to send, opening the stream
 * again when it drops. `open(after, onFrame)` reads one stream; `onEvent` sees every newer event once, in order.
 * `lastType` is the type of the event at `after`. `wake` says a command was just accepted, so that event is an old one and
 * a stream that brings nothing newer is opened again a few times. Resolves { last, end }; rejects with code 'lost' when
 * the delays are used up, at once on a refusal or on an error from reading an event or from `onEvent`, and with the
 * signal's reason once it is aborted.
 */
export async function followRun({ open, after = 0, lastType = null, wake = false, onEvent, signal, delays = DELAYS }) {
  let last = after
  let type = lastType
  let fails = 0
  let wakes = 0
  // A bad frame or a fault in onEvent would only happen again on a stream opened again, so it is kept apart from a drop.
  let broken = null
  const take = (frame) => {
    try {
      const event = JSON.parse(frame.data)
      if (event.seq <= last) return
      onEvent(event)
      last = event.seq
      type = event.type
    } catch (err) {
      broken = err
      throw err
    }
  }
  for (;;) {
    signal?.throwIfAborted()
    const before = last
    let failure = null
    try {
      await open(last, take)
    } catch (err) {
      failure = err
    }
    if (broken) throw broken
    if (failure && (signal?.aborted || isRefusal(failure))) throw failure
    signal?.throwIfAborted()
    const fresh = last > before
    if (fresh) fails = 0
    if (!failure) {
      // The command's own events may not be written yet when the stream opens.
      if (wake && last === after) {
        if (wakes === WAKE_TRIES) return { last, end: type }
        await pause(delays[Math.min(wakes, delays.length - 1)], signal)
        wakes += 1
        continue
      }
      if (QUIET_TYPES.includes(type)) return { last, end: type }
      if (fresh) continue
    }
    if (fails === delays.length) throw Object.assign(new Error('Mất kết nối', { cause: failure }), { code: 'lost' })
    await pause(delays[fails], signal)
    fails += 1
  }
}
