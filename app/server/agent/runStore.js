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
const enc = encodeURIComponent
const EVENT_COLUMNS = 'seq,at,type,data'
const ENDED = new Set(['xong', 'loi', 'huy'])
const LIST_DEFAULT = 5
const LIST_MAX = 50

// A database error or an event can quote a document, so a log line keeps only the kind of an error.
const errorOf = (err) => ({ errName: err?.name, status: err?.status })

/** A whole number from min up, or the fallback: both values come from a request and go into a query. */
const wholeFrom = (value, min, fallback) => {
  const n = Number(value)
  return Number.isSafeInteger(n) && n >= min ? n : fallback
}

/**
 * The runs of the agent and their events. One process only writes a run, so it hands out the seq of each event itself;
 * listeners are in memory and hear an event only once it is in the database.
 */
export function createRunStore({ gw, bffToken, log = console, now = () => new Date() }) {
  const lastSeq = new Map()
  const queues = new Map()
  const listeners = new Map()
  // The token is asked for right before each request, since a cached one may have little time left.
  const call = async (path, options) => gw(await bffToken(), path, options)

  function notify(runId, event) {
    const failed = (err) => log.error({ runId, ...errorOf(err) }, 'agent run listener failed')
    for (const listener of [...(listeners.get(runId) ?? [])]) {
      try {
        listener(event)?.catch?.(failed)
      } catch (err) {
        failed(err)
      }
    }
  }

  async function write(runId, type, data) {
    if (!lastSeq.has(runId)) {
      const [last] = await call(`/data/agent_events?run_id=eq.${enc(runId)}&select=seq&order=seq.desc&limit=1`)
      lastSeq.set(runId, last?.seq ?? 0)
    }
    const seq = lastSeq.get(runId) + 1
    let event
    try {
      ;[event] = await call(`/data/agent_events?select=${EVENT_COLUMNS}`, {
        method: 'POST', prefer: 'return=representation', body: { run_id: runId, seq, type, data },
      })
    } catch (err) {
      // The row may be in although the answer was lost, so the next append asks the database again.
      lastSeq.delete(runId)
      throw err
    }
    lastSeq.set(runId, seq)
    notify(runId, event)
    return event
  }

  /** Appends of one run go one after the other, as steps running side by side write to the same trace. */
  async function append(runId, type, data = {}) {
    // Copied now, so a caller who goes on changing the object does not change what is written later.
    const copy = JSON.parse(JSON.stringify(data))
    const done = (queues.get(runId) ?? Promise.resolve()).then(() => write(runId, type, copy))
    // The queue goes on after a failure; the caller of that append gets the error from `done`.
    const tail = done.catch(() => {}).then(() => {
      if (queues.get(runId) === tail) queues.delete(runId)
    })
    queues.set(runId, tail)
    return done
  }

  async function setStatus(runId, status) {
    await call(`/data/agent_runs?id=eq.${enc(runId)}`, {
      method: 'PATCH', prefer: 'return=minimal', body: { status, ended_at: ENDED.has(status) ? now().toISOString() : null },
    })
  }

  async function list(code, limit) {
    const most = Math.min(wholeFrom(limit, 1, LIST_DEFAULT), LIST_MAX)
    return call(`/data/agent_runs?service_code=eq.${enc(code)}&order=started_at.desc&limit=${most}`)
  }

  return {
    append,
    setStatus,
    list,
    latest: async (code) => (await list(code, 1))[0] ?? null,

    async create({ code, agent, user, files = [], prompt, model, provider }) {
      const [run] = await call('/data/agent_runs', {
        method: 'POST',
        prefer: 'return=representation',
        body: {
          service_code: code, agent, created_by: user.username, status: 'chay', model, provider, prompt,
          // The trace names its files and never holds what is in them.
          files: files.map(({ name, sha256, label }) => ({ name, sha256, label })),
        },
      })
      lastSeq.set(run.id, 0)
      return run
    },

    async events(runId, afterSeq = 0) {
      return call(`/data/agent_events?run_id=eq.${enc(runId)}&seq=gt.${wholeFrom(afterSeq, 0, 0)}&select=${EVENT_COLUMNS}&order=seq.asc`)
    },

    subscribe(runId, onEvent) {
      const set = listeners.get(runId) ?? new Set()
      listeners.set(runId, set.add(onEvent))
      return () => {
        set.delete(onEvent)
        if (!set.size && listeners.get(runId) === set) listeners.delete(runId)
      }
    },

    /** For the start of the process only: it takes every run still running or waiting as lost with the previous one. */
    async recoverOnBoot() {
      const lost = await call('/data/agent_runs?status=in.(chay,cho)&select=id')
      let recovered = 0
      for (const { id } of lost) {
        try {
          // The event goes first: if the status then fails, the run is still found at the next start.
          await append(id, 'run.error', { code: 'bff-restart' })
          await setStatus(id, 'loi')
          recovered++
        } catch (err) {
          log.error({ runId: id, ...errorOf(err) }, 'agent run not recovered')
        }
      }
      return recovered
    },
  }
}

/**
 * Sends the events of a run after `lastSeq`, then each new one, every seq once and in order. It listens before it reads,
 * holding what arrives meanwhile, so nothing falls between the two. A send that returns a promise is waited for before
 * the next one. A send that fails ends the following: before the returned promise settles it rejects it, later the error
 * goes to the store's listener handling. Resolves to a function that stops following.
 */
export async function replayAndFollow(store, runId, lastSeq, send) {
  let sent = wholeFrom(lastSeq, 0, 0)
  let held = []
  let sending = null
  let stopped = false
  const stop = () => {
    stopped = true
    unsubscribe()
  }
  const fail = (err) => {
    stop()
    throw err
  }
  const pass = (event) => {
    if (stopped || event.seq <= sent) return
    sent = event.seq
    return send(event)
  }
  // Gives back a promise only when there is one to wait for, so a plain send goes out as the event arrives.
  const forward = (event) => {
    let result
    try {
      result = sending ? sending.then(() => pass(event)) : pass(event)
    } catch (err) {
      fail(err)
    }
    if (typeof result?.then !== 'function') return
    const mine = Promise.resolve(result).then(() => {
      if (sending === mine) sending = null
    }, fail)
    sending = mine
    return mine
  }
  const unsubscribe = store.subscribe(runId, (event) => (held ? void held.push(event) : forward(event)))
  try {
    for (const event of await store.events(runId, sent)) await forward(event)
    // Events that arrive while these are sent join the end of the list and are sent by the same loop.
    for (const event of held) await forward(event)
    held = null
  } catch (err) {
    stop()
    throw err
  }
  return stop
}
