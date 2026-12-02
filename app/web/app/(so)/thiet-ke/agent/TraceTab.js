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
'use client'
import { useEffect, useState } from 'react'
import { fixSentences, fmtMs, stepTitle, toolName } from '../../../../lib/agentRun.js'
import { traceWait, waterfall } from '../../../../lib/waterfall.js'
import { useAgentInfo } from './AgentInfo.js'
import StepDetail from './StepDetail.js'
import { STATES } from './ToolCard.js'

const TICK_MS = 500

/**
 * The milliseconds since this page saw the axis of a running run grow to `end`, counted on this machine alone: the times of
 * the events are the server's, and a browser clock set wrong must not stretch the running bars. Progress events leave `end`
 * where it is, so they never pull a bar back.
 */
function useSince(going, end) {
  const [tick, setTick] = useState({ end, since: 0 })
  useEffect(() => {
    if (!going) return undefined
    const seen = Date.now()
    const timer = setInterval(() => setTick({ end, since: Date.now() - seen }), TICK_MS)
    return () => clearInterval(timer)
  }, [going, end])
  return going && tick.end === end ? tick.since : 0
}

// Each rule stands before the first row of the pass it opens; one whose pass has no row yet stands last.
function lines({ rows, rules }) {
  let next = 0
  const out = []
  for (const row of rows) {
    while (next < rules.length && rules[next].at <= row.from) out.push({ rule: rules[next++] })
    out.push({ row })
  }
  return [...out, ...rules.slice(next).map((rule) => ({ rule }))]
}

/**
 * The trace of the run on show: its steps on one time axis, then the details of the selected one. `selected` is the seq of
 * a step item of `view`; `live` and `retried` are those of useAgentRun(). `wait` is what traceWait() reads, with
 * `trouble` the sentence of why the run cannot be read, or null.
 */
export default function TraceTab({ view, live, retried, wait = {}, selected, onSelect }) {
  const { agent } = useAgentInfo()
  const trace = waterfall(view, retried)
  const since = useSince(live && view.status === 'chay' && trace.rows.some((row) => row.to === null), trace.end)
  const now = trace.end - trace.start + since
  // A run that has only just begun has no length yet.
  const at = (ms) => (ms / Math.max(now, 1)) * 100
  const item = view.items.find((i) => i.kind === 'step' && i.seq === selected)
  const stop = item?.seq ?? trace.rows[0]?.itemSeq

  const move = (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    const buttons = [...e.currentTarget.querySelectorAll('button')]
    const next = buttons[buttons.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1)]
    if (!next) return
    next.focus()
    onSelect(Number(next.dataset.seq))
  }

  if (!trace.rows.length) {
    const shows = traceWait({ ...wait, trouble: Boolean(wait.trouble) })
    if (shows === 'reading') return <div className="ag-trace" aria-busy="true"><span className="skeleton" aria-hidden="true" /></div>
    return <div className="ag-trace"><p className="ag-note">{shows === 'trouble' ? wait.trouble : 'Chưa có việc nào của trợ lý để xem.'}</p></div>
  }
  return (
    <div className="ag-trace">
      <ol className="ag-rows" aria-label="Các việc theo thời gian" onKeyDown={move}>
        {lines(trace).map(({ rule, row }) => {
          if (rule) return <li key={`rule-${rule.at}`} className="ag-rule">{rule.label}</li>
          const state = row.state === 'chay' && !live ? 'doc' : row.state
          const from = at(row.from)
          return (
            <li key={row.itemSeq}>
              <button
                type="button" className="ag-row" data-state={state} data-seq={row.itemSeq} aria-current={row.itemSeq === item?.seq || undefined}
                tabIndex={row.itemSeq === stop ? 0 : -1} title={row.label} onClick={() => onSelect(row.itemSeq)}
              >
                {/* A skipped step that ran no tool reads by its title alone. */}
                {toolName({ id: row.step, tool: row.tool }, agent?.tools)
                  ? <span className="ag-row-name mono"><span className="sr-only">{row.label}: </span>{toolName({ id: row.step, tool: row.tool }, agent?.tools)}</span>
                  : <span className="ag-row-name">{row.label}</span>}
                <span className="ag-row-track" aria-hidden="true">
                  {row.state === 'bo-qua'
                    ? <span className="ag-row-dot" style={{ left: `${from}%` }} />
                    : <span className="ag-row-bar" style={{ left: `min(${from}%, 100% - 3px)`, width: `${at(row.to ?? now) - from}%` }} />}
                </span>
                <span className="ag-row-time">{Number.isFinite(row.ms) && fmtMs(row.ms)}</span>
                <span className="ag-row-state">{STATES[state].text}</span>
              </button>
            </li>
          )
        })}
      </ol>
      {item
        ? (
          <section className="ag-detail" aria-label="Chi tiết việc đang chọn">
            <h3>{stepTitle(item.run, agent?.tools)}</h3>
            {/* Keyed so that a skill opened for one step is shut for the next. */}
            <StepDetail
              key={`${view.startedAt}-${item.seq}`} step={item.run} agent={agent}
              said={item.step === 'tu_sua_cau_truc' ? fixSentences(view.items, item) : []}
            />
          </section>
        )
        : <p className="ag-note">Chọn một việc để xem chi tiết.</p>}
    </div>
  )
}
