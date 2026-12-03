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
import { ArrowUUpLeft, CaretRight, CheckCircle, FileArrowUp, FileText, Hourglass, ListChecks, MagnifyingGlass, PencilSimple, Plus } from '@phosphor-icons/react'
import { fmtDate } from '../../../lib/helpers.js'
import { filterRows, LIST_STATES } from '../../../lib/board.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import { Question } from './desk/Question.js'
import StatCards from '../../../components/so/StatCards.js'

const STATE_VIEW = {
  nhap: { Icon: PencilSimple, tone: 'muted' },
  'cho-duyet': { Icon: Hourglass, tone: 'info' },
  'tra-ve': { Icon: ArrowUUpLeft, tone: 'warn' },
  'xuat-ban': { Icon: CheckCircle, tone: 'ok' },
}
const FILTERS = [['all', 'Tất cả'], ...Object.entries(LIST_STATES)]
// The figure cards over the list (DESIGN.md section 5, Figure filters), one per state filter.
const CARD_LOOK = {
  all: { Icon: ListChecks, tone: 'pink', note: 'thủ tục trong Xưởng' },
  nhap: { Icon: PencilSimple, tone: 'blue', note: 'đang soạn' },
  'cho-duyet': { Icon: Hourglass, tone: 'amber', note: 'chờ Lãnh đạo Sở' },
  'tra-ve': { Icon: ArrowUUpLeft, tone: 'pink', note: 'cần sửa theo góp ý' },
  'xuat-ban': { Icon: CheckCircle, tone: 'green', note: 'người dân đang dùng' },
}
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

  const count = (key) => (key === 'all' ? rows.length : rows.filter((r) => r.state === key).length)

  return (
    <>
      {rows.length > 0 && (
        <StatCards
          label="Số thủ tục theo trạng thái"
          cards={FILTERS.map(([key, label]) => ({ key, label, count: count(key), ...CARD_LOOK[key], noteTone: key === 'tra-ve' && count(key) ? 'warn' : undefined }))}
          shown={state}
          onShow={setState}
        />
      )}
      <div className="xw-grid">
        <section className="so-list so-panel xw-main" aria-labelledby="h-xw-list">
          <div className="so-list-head">
            <h2 id="h-xw-list" className="sec-title">Danh sách thủ tục</h2>
            {!readOnly && !sampleAsk && (
              <div className="xw-intro-actions">
                <button id="xw-sample" type="button" className="btn" disabled={!!busy} onClick={onSample}><FileArrowUp aria-hidden="true" />Thử với tài liệu mẫu</button>
                <button type="button" className="btn btn-primary" disabled={!!busy} onClick={onNew}><Plus aria-hidden="true" />Thêm thủ tục</button>
              </div>
            )}
          </div>
          {!readOnly && sampleAsk && <Question question={sampleAsk} busy={busy} />}
          {busy && rows.length === 0 && <div aria-busy="true"><Skeleton lines={3} height={72} /></div>}
          {!busy && !error && rows.length === 0 && (
            <div className="empty-block">
              <p>{readOnly ? 'Chưa có thủ tục nào. Chuyên viên Sở thêm thủ tục đầu tiên.' : 'Chưa có thủ tục nào. Thêm thủ tục đầu tiên.'}</p>
            </div>
          )}
          {rows.length > 0 && (
            <div className="xw-filter">
              <div className="xw-search">
                <MagnifyingGlass aria-hidden="true" />
                <label htmlFor="xw-search" className="visually-hidden">Tìm theo mã hoặc tên</label>
                <input id="xw-search" type="search" placeholder="Tìm theo mã hoặc tên" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
              </div>
              <div role="radiogroup" aria-label="Lọc theo trạng thái" className="xw-states">
                {FILTERS.map(([id, text]) => (
                  <label key={id} className="xw-state" data-on={state === id ? '' : undefined}>
                    <input type="radio" name="xw-state" value={id} checked={state === id} onChange={() => setState(id)} />
                    {text} <span className="xw-state-n">{count(id)}</span>
                  </label>
                ))}
              </div>
              <p className="xw-count" role="status">{shown.length} thủ tục</p>
            </div>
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
                  <li key={r.code} className="xw-row">
                    <span className="xw-row-tile" data-tone={CARD_LOOK[r.state]?.tone ?? 'pink'} aria-hidden="true"><FileText weight="duotone" /></span>
                    <div className="xw-row-body">
                      <h3 className="xw-row-name">{name}</h3>
                      <p className="doc-meta">{r.code} · sửa ngày {fmtDate(r.updated_at)}</p>
                    </div>
                    <span className="chip" data-tone={tone}><Icon aria-hidden="true" />{LIST_STATES[r.state] ?? r.state}</span>
                    <button id={`d-row-${r.code}`} type="button" className="btn btn-sm" aria-label={`Mở ${name}`} disabled={!!busy} onClick={() => onOpen(r)}>Mở<CaretRight aria-hidden="true" /></button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
        <aside className="so-panel xw-intro" aria-labelledby="h-xw-intro">
          <h2 id="h-xw-intro" className="xw-intro-title">Xưởng làm gì</h2>
          <p><strong>Xưởng thủ tục</strong> dựng một thủ tục hành chính từ tài liệu bạn có.</p>
          <ol className="xw-steps">
            <li><span className="xw-step-n" aria-hidden="true">1</span><span><b>Thả tài liệu</b> mẫu tờ khai và quy trình nội bộ của Sở.</span></li>
            <li><span className="xw-step-n" aria-hidden="true">2</span><span><b>AI phác</b> thông tin, tờ khai, quy tắc và quy trình trên máy chủ.</span></li>
            <li><span className="xw-step-n" aria-hidden="true">3</span><span><b>Rà từng phần</b> rồi trình Lãnh đạo Sở duyệt.</span></li>
          </ol>
          <p className="doc-meta">Chưa có tài liệu? Thử với bộ tài liệu mẫu.</p>
        </aside>
      </div>
    </>
  )
}
