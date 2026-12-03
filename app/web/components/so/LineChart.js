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
import { useEffect, useId, useRef, useState } from 'react'
import { axisDays, niceMax } from '../../lib/chartScale.js'

// The plot is drawn at its own width in CSS pixels (measured), so a wide card gets a longer chart, not a taller one, and the
// dots stay round. W is the width before the first measure.
const W0 = 560
const PAD_X = 10
const PAD_Y = 12
const TICKS = 4

const label = (day) => `${day.slice(8, 10)}/${day.slice(5, 7)}`
const num = (n) => n.toLocaleString('vi-VN')

/**
 * Daily counts as lines on one axis (DESIGN.md section 5, Charts). series: [{ name, values, dashed }]; days: ['YYYY-MM-DD']. Each
 * series has its own colour (`.so-line-N`) and a light area; the second is dashed, so a colour-blind reader tells them apart. A
 * pointer or a tap on the plot shows the day's numbers beside a guide line; a table of the same numbers follows the chart.
 */
export default function LineChart({ title, days, series, height = 200 }) {
  const uid = useId()
  const [at, setAt] = useState(null)
  const plot = useRef(null)
  const [W, setW] = useState(W0)
  const H = height
  useEffect(() => {
    const el = plot.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const seen = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width)
      if (width > 0) setW(width)
    })
    seen.observe(el)
    return () => seen.disconnect()
  }, [])
  const top = niceMax(Math.max(0, ...series.flatMap((s) => s.values)))
  const x = (i) => (days.length < 2 ? W / 2 : PAD_X + (i * (W - 2 * PAD_X)) / (days.length - 1))
  const y = (v) => H - PAD_Y - (v / top) * (H - 2 * PAD_Y)
  const points = (values) => values.map((v, i) => `${x(i)},${y(v)}`).join(' ')
  const ticks = Array.from({ length: TICKS + 1 }, (_, k) => (top / TICKS) * k)
  const step = days.length < 2 ? W : (W - 2 * PAD_X) / (days.length - 1)
  const pct = (px, total) => `${(px / total) * 100}%`
  return (
    <figure className="so-chart">
      {/* One series needs no legend: the card's title names it. */}
      {series.length > 1 && <figcaption className="so-legend">
        {series.map((s, k) => (
          <span key={s.name}><svg width="22" height="8" aria-hidden="true"><line x1="0" y1="4" x2="22" y2="4" className={`so-line so-line-${k}`} strokeDasharray={s.dashed ? '5 4' : undefined} /></svg>{s.name}</span>
        ))}
      </figcaption>}
      <div className="so-plot" onPointerLeave={() => setAt(null)}>
        <div className="so-plot-box" ref={plot}>
        {/* The labels are HTML, not SVG text: the SVG scales with the card, and a label inside it shrank below 12px. */}
        <div className="so-yticks" aria-hidden="true">
          {ticks.map((v) => <span key={v} style={{ top: pct(y(v), H) }}>{num(v)}</span>)}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
          <title id={`${uid}-t`}>{title}</title>
          <desc id={`${uid}-d`}>{`${days.length} ngày từ ${label(days[0])} đến ${label(days.at(-1))}, giá trị cao nhất ${num(Math.max(0, ...series.flatMap((s) => s.values)))}. ${series.map((s) => s.name).join(', ')}.`}</desc>
          {ticks.map((v) => <line key={v} x1="0" y1={y(v)} x2={W} y2={y(v)} className={v === 0 ? 'so-axis' : 'so-gridline'} />)}
          {series.map((s, k) => (
            <polygon key={`a-${s.name}`} points={`${x(0)},${y(0)} ${points(s.values)} ${x(days.length - 1)},${y(0)}`} className={`so-area so-area-${k}`} />
          ))}
          {series.map((s, k) => (
            <polyline key={s.name} points={points(s.values)} fill="none" className={`so-line so-line-${k}`} strokeDasharray={s.dashed ? '6 5' : undefined} />
          ))}
          {/* The last day, today, is marked on each line. */}
          {series.map((s, k) => <circle key={`e-${s.name}`} cx={x(days.length - 1)} cy={y(s.values.at(-1) ?? 0)} r="4.5" className={`so-dot so-dot-${k} so-end`} aria-hidden="true" />)}
          {at !== null && (
            <g aria-hidden="true">
              <line x1={x(at)} y1={PAD_Y} x2={x(at)} y2={y(0)} className="so-guide" />
              {series.map((s, k) => <circle key={s.name} cx={x(at)} cy={y(s.values[at])} r="5" className={`so-dot so-dot-${k}`} />)}
            </g>
          )}
          {days.map((d, i) => (
            <rect key={d} x={x(i) - step / 2} y="0" width={step} height={H} className="so-hit" onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} />
          ))}
        </svg>
        {at !== null && (
          <div className="so-tip" aria-hidden="true" data-side={at > days.length / 2 ? 'left' : 'right'} style={{ left: pct(x(at), W) }}>
            <b>{label(days[at])}</b>
            {series.map((s, k) => <span key={s.name}><i className={`so-tip-mark so-tip-mark-${k}`} />{s.name}: <b>{num(s.values[at])}</b></span>)}
          </div>
        )}
        </div>
      </div>
      <div className="so-xticks" aria-hidden="true">
        {axisDays(days.length, Math.max(2, Math.floor(W / 64))).map((i) => <span key={days[i]} style={{ left: pct(x(i), W) }}>{label(days[i])}</span>)}
      </div>
      <details className="so-table">
        <summary>Xem dạng bảng</summary>
        <table>
          <thead><tr><th scope="col">Ngày</th>{series.map((s) => <th key={s.name} scope="col">{s.name}</th>)}</tr></thead>
          <tbody>{days.map((d, i) => <tr key={d}><th scope="row">{label(d)}</th>{series.map((s) => <td key={s.name}>{num(s.values[i])}</td>)}</tr>)}</tbody>
        </table>
      </details>
    </figure>
  )
}
