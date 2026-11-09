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
import { DOT_MS, wardDots, wardMapLines } from '../../../lib/wardMap.js'

/**
 * The wards that receive a package, as dots and in words. It draws only from its props: the page reads the instance's
 * ward list once, and that list is the same for every procedure, so no answer can belong to another one. It is no live
 * region; the picture is aria-hidden and the count line and the table carry the same facts.
 */
export function WardMap({ areas, phase, animate }) {
  const lines = wardMapLines(areas, phase)
  // An unreadable or empty list has no count to confirm, so it gets its one sentence and never the ✓.
  if (lines.table === null) return <div className="ward-map"><p className="ward-map-count">{lines.count}</p></div>
  const map = wardDots(areas)
  // The same filter as wardMapLines, so the table has as many rows as the count line says.
  const wards = areas.filter((a) => a !== null && typeof a === 'object')
  return (
    <div className="ward-map" data-animate={animate ? '' : undefined} style={{ '--dot-ms': `${DOT_MS}ms` }}>
      {map.dots.length > 0 && (
        <svg viewBox={`0 0 ${map.width} ${map.height}`} aria-hidden="true" focusable="false">
          {map.inset && (
            <g className="ward-map-inset">
              <rect x={map.inset.x} y={map.inset.y} width={map.inset.w} height={map.inset.h} />
              {/* Beside the frame, not in it: «Đặc khu Côn Đảo» at 0.75rem is wider than the 96-unit frame. */}
              <text x={map.inset.x + map.inset.w + 6} y={map.inset.y + map.inset.h / 2} dominantBaseline="middle">{map.inset.label}</text>
            </g>
          )}
          {map.dots.map((d) => <circle key={d.code} cx={d.x} cy={d.y} r={3} style={{ '--d': `${d.delayMs}ms` }} />)}
        </svg>
      )}
      <p className="ward-map-count"><span aria-hidden="true">{phase === 'sap-nhan' ? '● ' : '✓ '}</span>{lines.count}</p>
      <p className="doc-meta">{lines.scope}</p>
      {lines.missing && <p className="doc-meta">{lines.missing}</p>}
      <details>
        <summary>{lines.table}</summary>
        <table>
          <thead><tr><th scope="col">Mã</th><th scope="col">Tên</th></tr></thead>
          <tbody>{wards.map((a) => <tr key={a.code}><td>{a.code}</td><td>{a.name}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  )
}
