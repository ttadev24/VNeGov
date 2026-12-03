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
import { Plus, Power } from '@phosphor-icons/react'

/**
 * The top of the chat of Hỏi đáp: the assistant's mascot, the page title with the count of the session and the status chip (`status`:
 * true once the server answered, false when it did not, null before), and the buttons "Cuộc hỏi
 * mới", "Kết thúc phiên" and the `options` slot. Where the session column shows (and is open) it holds those two buttons, so here
 * they hide (ask.css). Below 640px the buttons show a short label and keep the full name in `aria-label`.
 */
export default function SessionBar({ status = null, count, canNew, canEnd, onNew, onEnd, options }) {
  return (
    <div className="ask-session">
      <div className="ask-session-title">
        <span className="ask-avatar ask-avatar-bot" aria-hidden="true"><img src="/giao-dien/tro-ly.webp" alt="" /></span>
        <div>
          <div className="ask-session-name">
            <h1 id="h-ask">Trợ lý VNeGov</h1>
            {status !== null && (
              <span className="chip ask-status" data-tone={status ? 'ok' : 'warn'}><span className="ask-status-dot" aria-hidden="true" />{status ? 'Trực tuyến' : 'Chưa kết nối'}</span>
            )}
          </div>
          {count && <p className="ask-session-count">{count}</p>}
        </div>
      </div>
      <div className="ask-session-tools">
        <button type="button" className="btn ask-session-move" aria-label="Cuộc hỏi mới" disabled={!canNew} onClick={onNew}>
          <Plus aria-hidden="true" /><span className="ask-session-full">Cuộc hỏi mới</span><span className="ask-session-short">Hỏi mới</span>
        </button>
        <button type="button" className="btn btn-danger ask-session-move" aria-label="Kết thúc phiên" disabled={!canEnd} onClick={onEnd}>
          <Power aria-hidden="true" /><span className="ask-session-full">Kết thúc phiên</span><span className="ask-session-short">Kết thúc</span>
        </button>
        {options}
      </div>
    </div>
  )
}
