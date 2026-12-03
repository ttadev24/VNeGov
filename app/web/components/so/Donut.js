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
import { shares } from '../../lib/chartScale.js'

const R = 60
const C = 2 * Math.PI * R
// The gap between two parts, along the ring: the 2px surface gap of the chart rules, at the ring's scale.
const GAP = 3

/**
 * A whole in parts (DESIGN.md section 5, Charts): a ring with the total in its middle and, beside it, each part with its colour,
 * its words, its number and its share, so nothing depends on telling the colours apart. parts: [{ key, label, value, href }] in
 * the order of the ring (`.so-part-N` colours them). With a total of 0 the ring is empty and `empty` says so.
 */
export default function Donut({ title, total, totalLabel, parts, empty }) {
  const pcts = shares(parts.map((p) => p.value))
  let start = 0
  const arcs = parts.map((p, k) => {
    const length = total ? (p.value / total) * C : 0
    const arc = { key: p.key, k, length: Math.max(0, length - (length > GAP * 2 ? GAP : 0)), offset: -start }
    start += length
    return arc
  })
  const summary = total ? `${title}: ${parts.map((p, k) => `${p.label} ${p.value} (${pcts[k]}%)`).join(', ')}.` : `${title}: ${empty}`
  return (
    <figure className="so-donut">
      <div className="so-donut-ring">
        <svg viewBox="0 0 160 160" role="img" aria-label={summary}>
          <circle cx="80" cy="80" r={R} className="so-donut-track" />
          {total > 0 && arcs.filter((a) => a.length > 0).map((a) => (
            <circle key={a.key} cx="80" cy="80" r={R} className={`so-donut-part so-part-${a.k}`} strokeDasharray={`${a.length} ${C - a.length}`} strokeDashoffset={a.offset} transform="rotate(-90 80 80)" />
          ))}
        </svg>
        <p className="so-donut-total" aria-hidden="true"><b>{total.toLocaleString('vi-VN')}</b>{totalLabel}</p>
      </div>
      {total > 0
        ? (
          <ul className="so-donut-legend">
            {parts.map((p, k) => (
              <li key={p.key}>
                {(() => {
                  const inner = (
                    <>
                      <i className={`so-donut-mark so-part-${k}`} aria-hidden="true" />
                      <span className="so-donut-name">{p.label}</span>
                      <span className="so-donut-num"><b>{p.value.toLocaleString('vi-VN')}</b> ({pcts[k]}%)</span>
                    </>
                  )
                  return p.href ? <Link className="so-donut-item" href={p.href}>{inner}</Link> : <span className="so-donut-item">{inner}</span>
                })()}
              </li>
            ))}
          </ul>
        )
        : <p className="so-empty">{empty}</p>}
    </figure>
  )
}
