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
import Link from 'next/link'

/** Horizontal bars, longest first; a row with `href` opens its source list. Bar length is the value over the largest value. */
export default function BarList({ rows, empty }) {
  if (!rows.length) return <p className="so-empty">{empty}</p>
  const max = Math.max(...rows.map((r) => r.value), 1)
  return (
    <ol className="so-bars">
      {rows.map((r) => (
        <li key={r.key}>
          {r.href ? <Link href={r.href} className="so-bar-name">{r.label}</Link> : <span className="so-bar-name">{r.label}</span>}
          <svg className="so-bar-svg" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
            <rect x="0" y="0" width="100" height="8" rx="2" className="so-bar-track" />
            <rect x="0" y="0" width={Math.max((r.value / max) * 100, 1.5)} height="8" rx="2" className="so-bar-fill" />
          </svg>
          <b className="so-bar-v">{r.value.toLocaleString('vi-VN')}</b>
        </li>
      ))}
    </ol>
  )
}
