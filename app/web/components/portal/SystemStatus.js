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
import { useEffect, useState } from 'react'
import { CheckCircle, Database, FlowArrow, HardDrives, Key, Microphone, MinusCircle, Robot, SignIn, SpeakerHigh, XCircle } from '@phosphor-icons/react'
import { publicApi } from '../../lib/api.js'
import { startPolling } from '../../lib/polling.js'
import { readTime, statusView } from '../../lib/portal.js'

const SERVICE_ICONS = { database: Database, login: SignIn, signing: Key, workflow: FlowArrow, files: HardDrives, assistant: Robot, asr: Microphone, tts: SpeakerHigh }
// Every state has a word and an icon, never colour alone (DESIGN.md "Status").
const STATES = { up: ['Đang chạy', CheckCircle], off: ['Không bật', MinusCircle], down: ['Ngừng', XCircle] }

function State({ state }) {
  const [word, Icon] = STATES[state] ?? STATES.down
  return <span className={`sys-state sys-${state in STATES ? state : 'down'}`}><Icon aria-hidden="true" />{word}</span>
}

/** "Hệ thống đang chạy" (D34): read from /public/status every 30 seconds while the portal is open. */
export default function SystemStatus({ place }) {
  const [view, setView] = useState(undefined) // undefined: loading, null: unreadable
  useEffect(() => startPolling(() => publicApi('/status').then((s) => setView(statusView(s)), () => setView((v) => v ?? null)), 30_000), [])

  return (
    <section className="sys-status" aria-labelledby="h-status">
      <div className="sys-head">
        <h2 id="h-status" className="section-title">Hệ thống đang chạy</h2>
        <p className="caption">Đọc từ /public/status, làm mới mỗi 30 giây.</p>
      </div>
      {view === null ? <p>Chưa đọc được trạng thái hệ thống.</p> : (
        <div className="sys-grid">
          <div className="card sys-card">
            <h3>{place ? `Dịch vụ của ${place}` : 'Dịch vụ'}</h3>
            {view === undefined ? <div className="sys-skeleton" aria-busy="true" aria-label="Đang đọc trạng thái dịch vụ" /> : (
              <ul className="sys-services">
                {view.services.map((s) => {
                  const Icon = SERVICE_ICONS[s.id] ?? HardDrives
                  return <li key={s.id}><span><Icon aria-hidden="true" />{s.name}</span><State state={s.state} /></li>
                })}
              </ul>
            )}
          </div>
          <div className="card sys-card">
            <h3>Liên thông</h3>
            {view === undefined ? <div className="sys-skeleton" aria-busy="true" aria-label="Đang đọc trạng thái liên thông" />
              : view.sources.kind === 'none' ? <p className="sys-empty">Instance này chưa bật nguồn liên thông nào.</p>
              : view.sources.kind === 'unread' ? <p className="sys-empty">Chưa đọc được trạng thái liên thông.</p>
              : (
                <ul className="sys-peers">
                  {view.sources.rows.map((p) => (
                    <li key={p.publisherId ?? p.name}>
                      <span className="sys-code" aria-hidden="true">{(p.publisherId ?? '?').slice(0, 3).toUpperCase()}</span>
                      <span><strong>{p.name}</strong><small>Đọc lúc {readTime(p.lastReadAt)}, {p.signed ? 'đã kiểm chữ ký' : 'danh mục chưa ký'}</small></span>
                      {p.state === 'up'
                        ? <span className="sys-state sys-up"><CheckCircle aria-hidden="true" />Đọc được</span>
                        : <span className="sys-state sys-down"><XCircle aria-hidden="true" />Không đọc được</span>}
                    </li>
                  ))}
                </ul>
              )}
          </div>
        </div>
      )}
    </section>
  )
}
