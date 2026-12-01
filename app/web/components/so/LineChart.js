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
const W = 520
const H = 150
const PAD = 8

const label = (day) => `${day.slice(8, 10)}/${day.slice(5, 7)}`

/**
 * Daily counts as lines on one axis. series: [{ name, values, dashed }]; days: ['YYYY-MM-DD']. The first series is also an area.
 * A table of the same numbers follows the chart, so nothing depends on seeing the lines.
 */
export default function LineChart({ title, days, series }) {
  const max = Math.max(1, ...series.flatMap((s) => s.values))
  const x = (i) => (days.length < 2 ? W / 2 : PAD + (i * (W - 2 * PAD)) / (days.length - 1))
  const y = (v) => H - PAD - (v / max) * (H - 2 * PAD)
  const points = (values) => values.map((v, i) => `${x(i)},${y(v)}`).join(' ')
  const first = series[0]
  return (
    <figure className="so-chart">
      {/* The labels are HTML, not SVG text: the SVG scales with the card, and a label inside it shrank below 12px and was clipped. */}
      <div className="so-ticks" aria-hidden="true"><span>{max.toLocaleString('vi-VN')}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby="so-chart-t so-chart-d">
        <title id="so-chart-t">{title}</title>
        <desc id="so-chart-d">{`${days.length} ngày từ ${label(days[0])} đến ${label(days.at(-1))}, giá trị cao nhất ${max}. ${series.map((s) => s.name).join(', ')}.`}</desc>
        <line x1="0" y1={H - PAD} x2={W} y2={H - PAD} className="so-axis" />
        <line x1="0" y1={y(max)} x2={W} y2={y(max)} className="so-gridline" />
        {first && <polygon points={`${x(0)},${H - PAD} ${points(first.values)} ${x(days.length - 1)},${H - PAD}`} className="so-area" />}
        {series.map((s, k) => (
          <polyline key={s.name} points={points(s.values)} fill="none" className={`so-line so-line-${k}`} strokeDasharray={s.dashed ? '5 5' : undefined} />
        ))}
        {series.map((s, k) => s.values.map((v, i) => (
          <circle key={`${s.name}-${i}`} cx={x(i)} cy={y(v)} r="4" className={`so-dot so-dot-${k}`}><title>{`${s.name}, ${label(days[i])}: ${v.toLocaleString('vi-VN')}`}</title></circle>
        )))}
      </svg>
      <div className="so-ticks" aria-hidden="true"><span>{label(days[0])}</span><span>{label(days.at(-1))}</span></div>
      <figcaption className="so-legend">
        {series.map((s, k) => (
          <span key={s.name}><svg width="22" height="8" aria-hidden="true"><line x1="0" y1="4" x2="22" y2="4" className={`so-line so-line-${k}`} strokeDasharray={s.dashed ? '5 5' : undefined} /></svg>{s.name}</span>
        ))}
      </figcaption>
      <details className="so-table">
        <summary>Xem dạng bảng</summary>
        <table>
          <thead><tr><th scope="col">Ngày</th>{series.map((s) => <th key={s.name} scope="col">{s.name}</th>)}</tr></thead>
          <tbody>{days.map((d, i) => <tr key={d}><th scope="row">{label(d)}</th>{series.map((s) => <td key={s.name}>{s.values[i]}</td>)}</tr>)}</tbody>
        </table>
      </details>
    </figure>
  )
}
