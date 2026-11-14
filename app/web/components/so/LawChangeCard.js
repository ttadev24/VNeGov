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
import Link from 'next/link'
import { useState } from 'react'
import { Scales } from '@phosphor-icons/react'
import { fmtDate } from '../../lib/helpers.js'
import { citeLabel } from '../../lib/checklistView.js'
import { useLawLabels } from '../../lib/useLawLabels.js'

const KIND = { service: 'Thủ tục', rule: 'Quy tắc', item: 'Mục tri thức' }
const hrefOf = (r) => (r.kind === 'item' ? '/so/tri-thuc?status=gan-co' : `/thu-tuc?ma=${encodeURIComponent((r.code ?? '').split('/')[0])}`)

/** One law that replaces another: days left and what it touches. Every count opens the rows behind it. */
export default function LawChangeCard({ change }) {
  const [open, setOpen] = useState(false)
  const labels = useLawLabels()
  const counts = [
    ['thủ tục', change.services.length, '/thu-tuc'],
    ['quy tắc', change.rules.length, '/thu-tuc'],
    ['mục tri thức', change.items.length, '/so/tri-thuc?status=gan-co'],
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
          <div key={name}><dd><Link href={href}>{n}</Link></dd><dt>{name}</dt></div>
        ))}
      </dl>
      <button type="button" className="btn btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Ẩn bảng tác động' : 'Xem bảng tác động'}</button>
      {open && (
        change.rows.length === 0 ? <p className="so-empty">Chưa có thủ tục, quy tắc hay mục tri thức nào trích luật cũ.</p> : (
          <table className="so-law-rows">
            <caption className="sr-only">Bảng tác động khi {citeLabel(change.toLaw, labels)} thay {citeLabel(change.fromLaw, labels)}</caption>
            <thead><tr><th scope="col">Loại</th><th scope="col">Mã</th><th scope="col">Điều cũ</th><th scope="col">Điều mới</th></tr></thead>
            <tbody>
              {change.rows.map((r) => (
                <tr key={`${r.kind}-${r.code ?? r.id}-${r.article}`}>
                  <td>{KIND[r.kind]}</td>
                  <td><Link href={hrefOf(r)}>{r.code ?? r.id}</Link></td>
                  <td>Điều {r.article}</td>
                  <td>{r.to.length ? r.to.map((a) => `Điều ${a}`).join(', ') : 'chưa có trong bảng đối chiếu'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      )}
    </div>
  )
}
