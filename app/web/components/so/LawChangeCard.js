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
import Link from 'next/link'
import { useState } from 'react'
import { Scales } from '@phosphor-icons/react'
import { fmtDate } from '../../lib/helpers.js'
import { citeLabel } from '../../lib/checklistView.js'
import { useLawLabels } from '../../lib/useLawLabels.js'

const KIND = { service: 'Thủ tục', rule: 'Quy tắc', item: 'Mục tri thức' }
// Above this many rows the table starts folded, so a long one does not push the charts off the screen.
const OPEN_ROWS = 10
// Inside the Department only: a procedure or a rule opens in the Xưởng under its procedure code; a knowledge item opens the
// flagged list of the knowledge base, which has no link to one item.
const FLAGGED = '/so/tri-thuc?status=gan-co'
const hrefOf = (r) => (r.kind === 'item' ? FLAGGED : `/thiet-ke?ma=${encodeURIComponent((r.code ?? '').split('/')[0])}`)

/**
 * One law that replaces another: days left and what it touches, then the table of the rows behind the counts. The
 * knowledge count opens the flagged list; the Xưởng lists every procedure, so the procedure and rule counts are plain and
 * each row of the table links to its own procedure.
 */
export default function LawChangeCard({ change }) {
  const [open, setOpen] = useState(change.rows.length <= OPEN_ROWS)
  const labels = useLawLabels()
  const counts = [
    ['thủ tục', change.services.length],
    ['quy tắc', change.rules.length],
    ['mục tri thức', change.items.length, FLAGGED],
  ]
  return (
    <div className="card so-law">
      <div className="so-law-head">
        <Scales size={22} aria-hidden="true" />
        <b>{citeLabel(change.toLaw, labels)} có hiệu lực {fmtDate(change.effectiveFrom)}</b>
        <span className="chip" data-tone="warn">còn {change.daysLeft} ngày</span>
      </div>
      <p className="so-law-sub">Thay {citeLabel(change.fromLaw, labels)}</p>
      <dl className="so-law-counts">
        {counts.map(([name, n, href]) => (
          <div key={name}><dd>{href && n > 0 ? <Link href={href}>{n}</Link> : n}</dd><dt>{name}</dt></div>
        ))}
      </dl>
      <button type="button" className="btn btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Ẩn bảng tác động' : 'Xem bảng tác động'}</button>
      {open && (
        change.rows.length === 0 ? <p className="so-empty">Chưa có thủ tục, quy tắc hay mục tri thức nào trích luật cũ.</p> : (
          <div className="queue-table-wrap so-law-table">
            {/* Explicit roles: below 800px the cells are blocks, and Chromium drops the table semantics of a table drawn that way. */}
            <table className="queue-table" role="table" aria-label={`Bảng tác động khi ${citeLabel(change.toLaw, labels)} thay ${citeLabel(change.fromLaw, labels)}`}>
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col">Mã</th>
                  <th role="columnheader" scope="col">Loại</th>
                  <th role="columnheader" scope="col">Điều cũ</th>
                  <th role="columnheader" scope="col">Điều mới</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {change.rows.map((r) => (
                  <tr key={`${r.kind}-${r.code ?? r.id}-${r.article}`} role="row">
                    <td role="cell" data-label="Mã"><Link className="queue-table-open" href={hrefOf(r)}>{r.code ?? r.id}</Link></td>
                    <td role="cell" data-label="Loại">{KIND[r.kind]}</td>
                    <td role="cell" data-label="Điều cũ" className="queue-table-num">Điều {r.article}</td>
                    <td role="cell" data-label="Điều mới" className="queue-table-num">{r.to.length ? r.to.map((a) => `Điều ${a}`).join(', ') : <span className="queue-table-none">Chưa có trong bảng đối chiếu</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  )
}
