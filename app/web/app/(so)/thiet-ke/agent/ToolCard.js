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
import { useState } from 'react'
import { ArrowRight, ArrowClockwise, CheckCircle, CircleDashed, CircleNotch, MinusCircle, StopCircle, Wrench, XCircle } from '@phosphor-icons/react'
import { errorHint, fmtMs, reviewPart, skipText, stepTitle, toolName } from '../../../../lib/agentRun.js'
import { CARDS } from '../../../../lib/board.js'
import StepDetail from './StepDetail.js'

export const STATES = {
  chay: { Icon: CircleNotch, text: 'Đang chạy…' },
  xong: { Icon: CheckCircle, text: 'Xong' },
  'bo-qua': { Icon: MinusCircle, text: 'Bỏ qua' },
  loi: { Icon: XCircle, text: 'Lỗi' },
  dung: { Icon: StopCircle, text: 'Đã dừng' },
  // A run read again passes through running steps that ended long ago.
  doc: { Icon: CircleDashed, text: 'Đang đọc lại…' },
}

function Details({ run, said, changes, compared, retry }) {
  if (run.state === 'chay') return run.progress && <p>{run.progress}</p>
  if (run.state === 'bo-qua') {
    const why = skipText(run.id, run.because)
    return why && <p>{why}</p>
  }
  if (run.state === 'loi') {
    return (
      <>
        <p className="ag-tool-error">{run.error?.message}</p>
        {errorHint(run.error, retry) && <p>{errorHint(run.error, retry)}</p>}
      </>
    )
  }
  const fixes = run.data?.fixes ?? (run.fix ? [run.fix] : [])
  const errors = run.id === 'kiem_lai_cau_truc' ? run.data?.errors ?? [] : []
  return (
    <>
      {run.summary && <p>{run.summary}</p>}
      {errors.length > 0 && <ul className="ag-changes" aria-label="Lỗi cấu trúc còn lại">{errors.map((error, i) => <li key={`${i}-${error}`}>{error}</li>)}</ul>}
      {changes && (
        <>
          <ul className="ag-changes" aria-label="Thay đổi của quy trình">{changes.map((line, i) => <li key={`${i}-${line}`}>{line}</li>)}</ul>
          {compared && <p className="ag-note">Thấy chưa đúng ý? Nhắn lại, mỗi lần một yêu cầu.</p>}
        </>
      )}
      {fixes.length > 0 && <p>Luật đã áp: <span className="mono">{fixes.map((fix) => fix.rule).join(', ')}</span></p>}
      {said.map((sentence) => <p key={sentence}>{sentence}</p>)}
    </>
  )
}

/**
 * One step of a run: the row opens its details (through onSelect when a trace shows them, else in place), and the buttons
 * under it are drawn only when onRetry or onOpenPart can do something. `said` are the sentences about an auto-fix,
 * `changes` the lines of what a revise did (null for another step, or when nothing tells it), `compared` says they come
 * from steps it was compared with, and `agent` is the declaration of the assistant, for the details.
 */
export default function ToolCard({ run, live, inline, said, changes, compared, agent, busy, onSelect, onRetry, onOpenPart }) {
  const [open, setOpen] = useState(false)
  const state = run.state === 'chay' && !live ? 'doc' : run.state
  const { Icon, text } = STATES[state]
  const part = onOpenPart && run.state === 'xong' ? reviewPart(run.id, run.data) : null
  const here = inline || !onSelect
  return (
    <div className="ag-tool" data-state={state}>
      <button type="button" className="ag-tool-row" aria-expanded={here ? open : undefined} onClick={() => (here ? setOpen(!open) : onSelect(run.id))}>
        <Wrench aria-hidden="true" />
        <span className="ag-tool-title">{stepTitle(run, agent?.tools)}</span>
        {/* A skipped step never started, so no event names its tool. */}
        {toolName(run, agent?.tools) && <span className="ag-tool-name mono">{toolName(run, agent?.tools)}</span>}
        {run.skills.map((skill) => <span key={skill.name} className="ag-tool-skill">{skill.name}</span>)}
        <span className="ag-tool-state"><Icon aria-hidden="true" />{text}</span>
        {Number.isFinite(run.ms) && <span className="ag-tool-time">{fmtMs(run.ms)}</span>}
      </button>
      <div className="ag-tool-body">
        {here && open
          ? <StepDetail step={run} agent={agent} said={said} retry={Boolean(onRetry)} />
          : <Details run={run} said={said} changes={changes} compared={compared} retry={Boolean(onRetry)} />}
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
