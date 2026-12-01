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
import { ArrowClockwise, ChatCircleText, CheckCircle, Circle, CircleNotch, Hourglass, MinusCircle, Stop, StopCircle, XCircle } from '@phosphor-icons/react'
import { fmtMs, skipText } from '../../../../lib/agentRun.js'
import { stripSummary } from '../../../../lib/desk.js'

const STATES = {
  todo: { Icon: Circle, text: 'Chưa tới' },
  now: { Icon: CircleNotch, text: 'Đang chạy…' },
  done: { Icon: CheckCircle, text: 'Xong' },
  skip: { Icon: MinusCircle, text: 'Bỏ qua' },
  error: { Icon: XCircle, text: 'Lỗi' },
  stopped: { Icon: StopCircle, text: 'Đã dừng' },
}

/**
 * The jobs of a run as a chain along the foot of the stage. `chain` is jobChain(); a link opens the trace of its job
 * (`onOpen(id)`). `retry(id)` says whether a link has «Thử lại» (the run's own officer, once it ended); `onStop` is given only
 * to the officer whose run goes. `say` is the latest sentence of the assistant, `waiting` the line of a question that waits.
 * `collapsed` is the one line of a run that ended: its sum, «Xem dấu vết» (`onTrace`), the jobs that failed with their «Thử lại»
 * (`retry`, as above) and «Nhắn trợ lý»; with no job it says there is no run. `chat` is false where the reader may not message the assistant.
 */
export default function JobStrip({ chain, running, say, waiting, retry, onOpen, onStop, onRetry, onChat, onTrace, chat = true, busy, collapsed }) {
  if (collapsed) {
    const failed = chain.filter((link) => link.state === 'error')
    return (
      <section className="job-strip" data-collapsed="" aria-label="Các việc của trợ lý">
        <p className="job-sum">{chain.length > 0 ? stripSummary(chain) : 'Chưa có lượt nào'}</p>
        {waiting && <p className="job-say"><Hourglass aria-hidden="true" /> {waiting}</p>}
        {chain.length > 0 && <button type="button" className="btn btn-sm" onClick={onTrace}>Xem dấu vết</button>}
        {chat && <button type="button" className="btn btn-sm" onClick={onChat}><ChatCircleText aria-hidden="true" />Nhắn trợ lý</button>}
        {failed.length > 0 && (
          <ul className="job-fails">
            {failed.map((link) => (
              <li key={link.id}>
                <span className="job-state"><XCircle aria-hidden="true" />Lỗi: {link.title}</span>
                {retry(link.id) && (
                  <button type="button" className="btn btn-sm" aria-label={`Thử lại: ${link.title}`} aria-disabled={busy || undefined} onClick={() => { if (!busy) onRetry(link.id) }}>
                    <ArrowClockwise aria-hidden="true" />Thử lại
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    )
  }
  return (
    <section className="job-strip" aria-label="Các việc của trợ lý">
      {(say || waiting) && <p className="job-say">{waiting ?? say}</p>}
      <ol className="job-chain">
        {chain.map((link) => {
          const { Icon, text } = STATES[link.state]
          return (
            <li key={link.id} className="job-link" data-state={link.state}>
              <button type="button" className="job-open" onClick={() => onOpen(link.id)}>
                <span className="job-title">{link.title}</span>
                <span className="job-name mono">{link.id}</span>
                <span className="job-state"><Icon aria-hidden="true" />{text}</span>
                {link.ms !== null && <span className="job-time">{fmtMs(link.ms)}</span>}
                {link.state === 'skip' && skipText(link.id, link.because) && <span className="job-why">{skipText(link.id, link.because)}</span>}
              </button>
              {retry(link.id) && (
                <button type="button" className="btn btn-sm" aria-disabled={busy || undefined} onClick={() => { if (!busy) onRetry(link.id) }}>
                  <ArrowClockwise aria-hidden="true" />Thử lại
                </button>
              )}
            </li>
          )
        })}
      </ol>
      <div className="job-actions">
        {onStop && running && <button type="button" className="btn btn-danger" aria-disabled={busy || undefined} onClick={() => { if (!busy) onStop() }}><Stop aria-hidden="true" />Dừng</button>}
        {chat && <button type="button" className="btn" onClick={onChat}><ChatCircleText aria-hidden="true" />Nhắn trợ lý</button>}
      </div>
    </section>
  )
}
