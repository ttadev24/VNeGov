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
import { CheckCircle, Hourglass, MagnifyingGlass, PencilSimple, ArrowUUpLeft } from '@phosphor-icons/react'
import { fmtDate } from '../../../lib/helpers.js'
import { filterRows, LIST_STATES } from '../../../lib/board.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import { Question } from './desk/Question.js'

const STATE_VIEW = {
  nhap: { Icon: PencilSimple, tone: 'muted' },
  'cho-duyet': { Icon: Hourglass, tone: 'info' },
  'tra-ve': { Icon: ArrowUUpLeft, tone: 'warn' },
  'xuat-ban': { Icon: CheckCircle, tone: 'ok' },
}
const FILTERS = [['all', 'Tất cả'], ...Object.entries(LIST_STATES)]
const SAMPLES = [
  { path: '/mau/xuong-to-khai-mau.docx', name: 'xuong-to-khai-mau.docx', label: 'to-khai' },
  { path: '/mau/xuong-qt-cap-ban-sao.docx', name: 'xuong-qt-cap-ban-sao.docx', label: 'quy-trinh' },
]

// The two sample documents served from /mau, labelled as the chat's file chips are: [{ file, name, label }].
export async function sampleFiles() {
  return Promise.all(SAMPLES.map(async ({ path, name, label }) => {
    const res = await fetch(path)
    if (!res.ok) throw new Error(`Không tải được tài liệu mẫu ${name} (${res.status})`)
    return { file: new File([await res.blob()], name), name, label }
  }))
}

/** `sampleAsk` is the question «Thử với tài liệu mẫu» asks about a sample already drafted, shown in place of the buttons. */
export default function ServiceList({ rows, readOnly, busy, error, onOpen, onNew, onSample, sampleAsk }) {
  const [query, setQuery] = useState('')
  const [state, setState] = useState('all')
  const shown = filterRows(rows, { query, state })
  const clear = () => { setQuery(''); setState('all') }

  return (
    <>
      <div className="xw-intro">
        <h2 className="xw-intro-title">Xưởng làm gì</h2>
        <p><strong>Xưởng thủ tục</strong> dựng một thủ tục hành chính từ tài liệu bạn có.</p>
        <p>Thả mẫu tờ khai và quy trình nội bộ, AI trên máy chủ phác thông tin, tờ khai, quy tắc và quy trình.</p>
        <p>Bạn rà từng phần rồi trình Lãnh đạo Sở duyệt. Chưa có tài liệu? Thử với bộ tài liệu mẫu.</p>
        {!readOnly && sampleAsk && <Question question={sampleAsk} busy={busy} />}
        {!readOnly && !sampleAsk && (
          <div className="xw-intro-actions">
            <button type="button" className="btn btn-primary" disabled={!!busy} onClick={onNew}>Thêm thủ tục</button>
            <button id="xw-sample" type="button" className="btn" disabled={!!busy} onClick={onSample}>Thử với tài liệu mẫu</button>
          </div>
        )}
      </div>
      {busy && rows.length === 0 && <div aria-busy="true"><Skeleton lines={3} height={88} /></div>}
      {!busy && !error && rows.length === 0 && (
        <div className="empty-block">
          <p>{readOnly ? 'Chưa có thủ tục nào. Chuyên viên Sở thêm thủ tục đầu tiên.' : 'Chưa có thủ tục nào. Thêm thủ tục đầu tiên.'}</p>
        </div>
      )}
      {rows.length > 0 && (
        <>
          <div className="xw-filter">
            <div className="field">
              <label htmlFor="xw-search">Tìm theo mã hoặc tên</label>
              <div className="xw-search">
                <MagnifyingGlass aria-hidden="true" />
                <input id="xw-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
              </div>
            </div>
            <div role="radiogroup" aria-label="Lọc theo trạng thái" className="xw-states">
              {FILTERS.map(([id, text]) => (
                <label key={id} className="xw-state" data-on={state === id ? '' : undefined}>
                  <input type="radio" name="xw-state" value={id} checked={state === id} onChange={() => setState(id)} />
                  {text}
                </label>
              ))}
            </div>
          </div>
          <p className="xw-count" role="status">{shown.length} thủ tục</p>
        </>
      )}
      {rows.length > 0 && shown.length === 0 && (
        <div className="empty-block">
          <p>Không có thủ tục nào khớp</p>
          <button type="button" className="btn" onClick={clear}>Xoá bộ lọc</button>
        </div>
      )}
      {shown.length > 0 && (
        <ul className="xw-list" aria-label="Các thủ tục">
          {shown.map((r) => {
            const name = (r.draft ?? r.jsonld)?.name ?? r.name
            const { Icon, tone } = STATE_VIEW[r.state] ?? STATE_VIEW.nhap
            return (
              <li key={r.code} className="card xw-row">
                <div className="xw-row-body">
                  <p className="doc-meta">{r.code} · sửa ngày {fmtDate(r.updated_at)}</p>
                  <h3 className="xw-row-name">{name}</h3>
                  <ul className="chips">
                    <li className="chip" data-tone={tone}><Icon aria-hidden="true" />{LIST_STATES[r.state] ?? r.state}</li>
                  </ul>
                </div>
                <button id={`d-row-${r.code}`} type="button" className="btn btn-sm" aria-label={`Mở ${name}`} disabled={!!busy} onClick={() => onOpen(r)}>Mở</button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
