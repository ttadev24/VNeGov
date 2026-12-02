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
import { fmtDate } from '../../lib/helpers.js'

/**
 * "Câu hỏi gần đây trên máy này" under the code box (DESIGN.md section 5, Recent codes): each code a link that opens the question
 * in place, with the day it was sent. Not drawn when the list is empty.
 */
export default function RecentCodes({ codes, onOpen, onForget }) {
  if (!codes.length) return null
  return (
    <section className="track-recent" aria-labelledby="h-recent">
      <h2 id="h-recent">Câu hỏi gần đây trên máy này</h2>
      <ul>
        {codes.map((c) => (
          <li key={c.code}>
            <a className="mono" href={`/theo-doi?ma=${encodeURIComponent(c.code)}`} onClick={(e) => { e.preventDefault(); onOpen(c.code) }}>{c.code}</a>
            <span className="track-meta">Gửi ngày {fmtDate(c.at)}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="btn" onClick={onForget}>Xoá khỏi máy này</button>
    </section>
  )
}
