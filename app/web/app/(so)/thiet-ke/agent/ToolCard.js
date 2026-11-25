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
'use client'
import { useState } from 'react'
import { ArrowRight, ArrowClockwise, CheckCircle, CircleDashed, CircleNotch, MinusCircle, StopCircle, Wrench, XCircle } from '@phosphor-icons/react'
import { STEP_TITLES, fmtMs, reviewPart, skipText } from '../../../../lib/agentRun.js'
import { CARDS } from '../../../../lib/board.js'
import { citeLabel } from '../../../../lib/checklistView.js'

const STATES = {
  chay: { Icon: CircleNotch, text: 'Đang chạy…' },
  xong: { Icon: CheckCircle, text: 'Xong' },
  'bo-qua': { Icon: MinusCircle, text: 'Bỏ qua' },
  loi: { Icon: XCircle, text: 'Lỗi' },
  dung: { Icon: StopCircle, text: 'Đã dừng' },
  // A run read again passes through running steps that ended long ago.
  doc: { Icon: CircleDashed, text: 'Đang đọc lại…' },
}

const sourceText = (source, lawLabels) => (
  source.article ? citeLabel(source.article, lawLabels) : `Tệp ${String(source.sha256).slice(0, 8)}${source.line === undefined ? '' : `, dòng ${source.line}`}`
)

function Details({ run, said }) {
  if (run.state === 'chay') return run.progress && <p>{run.progress}</p>
  if (run.state === 'bo-qua') {
    const why = skipText(run.id, run.because)
    return why && <p>{why}</p>
  }
  if (run.state === 'loi') {
    return (
      <>
        <p className="ag-tool-error">{run.error?.message}</p>
        {run.error?.hint && <p>{run.error.hint}</p>}
      </>
    )
  }
  const fixes = run.data?.fixes ?? (run.fix ? [run.fix] : [])
  return (
    <>
      {run.summary && <p>{run.summary}</p>}
      {fixes.length > 0 && <p>Luật đã áp: <span className="mono">{fixes.map((fix) => fix.rule).join(', ')}</span></p>}
      {said.map((sentence) => <p key={sentence}>{sentence}</p>)}
    </>
  )
}

/**
 * One step of a run: the row opens its details (through onSelect when a trace shows them, else in place), and the buttons
 * under it are drawn only when onRetry or onOpenPart can do something. `said` are the sentences about an auto-fix.
 */
export default function ToolCard({ run, live, inline, said, lawLabels, busy, onSelect, onRetry, onOpenPart }) {
  const [open, setOpen] = useState(false)
  const state = run.state === 'chay' && !live ? 'doc' : run.state
  const { Icon, text } = STATES[state]
  const part = onOpenPart && run.state === 'xong' ? reviewPart(run.id) : null
  const sources = [...new Set(run.sources.map((source) => sourceText(source, lawLabels)))]
  const here = inline || !onSelect
  return (
    <div className="ag-tool" data-state={state}>
      <button type="button" className="ag-tool-row" aria-expanded={here ? open : undefined} onClick={() => (here ? setOpen(!open) : onSelect(run.id))}>
        <Wrench aria-hidden="true" />
        <span className="ag-tool-title">{STEP_TITLES[run.id] ?? run.id}</span>
        {/* A skipped step never started, so no event names its tool. */}
        <span className="ag-tool-name mono">{run.tool ?? run.id}</span>
        {run.skills.map((skill) => <span key={skill.name} className="ag-tool-skill">{skill.name}</span>)}
        <span className="ag-tool-state"><Icon aria-hidden="true" />{text}</span>
        {Number.isFinite(run.ms) && <span className="ag-tool-time">{fmtMs(run.ms)}</span>}
      </button>
      <div className="ag-tool-body">
        <Details run={run} said={said} />
        {here && open && (sources.length > 0
          ? <ul className="ag-chips" aria-label="Nguồn">{sources.map((source) => <li key={source} className="chip">{source}</li>)}</ul>
          : <p>Việc này không ghi nguồn.</p>)}
      </div>
      {(onRetry || part) && (
        <div className="ag-tool-actions">
          {onRetry && <button type="button" className="btn" aria-disabled={busy || undefined} onClick={() => { if (!busy) onRetry(run.id) }}><ArrowClockwise aria-hidden="true" />Thử lại</button>}
          {part && <button type="button" className="btn" onClick={() => onOpenPart(part)}>Rà {CARDS.find((card) => card.id === part).label}<ArrowRight aria-hidden="true" /></button>}
        </div>
      )}
    </div>
  )
}
