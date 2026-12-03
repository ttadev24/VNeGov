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
import { TYPE_LABEL, kindOf } from '../../lib/graphEntities.js'
import { TYPE_TONE, groupByType, iconOf } from './look.js'

function Item({ n, onPick, selected }) {
  const Icon = iconOf(n)
  return (
    <button type="button" className="gt-item" data-tone={TYPE_TONE[n.type]} aria-pressed={selected === n.id} onClick={() => onPick(n.id)}>
      <span className="tile" data-tone={TYPE_TONE[n.type]} aria-hidden="true"><Icon weight="fill" /></span>
      <span className="gt-name">{n.name}</span>
    </button>
  )
}

/**
 * "Cây phân cấp" of /do-thi (DESIGN.md section 5, Graph page): `root` at the top, what links to it grouped by kind, and with
 * `depth` 2 what links to each of those, as an outline drawn with elbow lines. Every row moves to its entity through `onPick`.
 */
export default function GraphTree({ eg, root, depth, types, selected, onPick }) {
  const r = eg.nodes.get(root)
  const first = [...(eg.adj.get(root) ?? [])]
  const seen = new Set([root, ...first])
  return (
    <div className="gt" role="region" aria-label={`Cây phân cấp từ ${r.name}`}>
      <p className="gt-root"><Item n={r} onPick={onPick} selected={selected} /><span className="gt-kind">{kindOf(r)}</span></p>
      <ul className="gt-level">
        {groupByType(first, eg, types).map(([t, list]) => (
          <li key={t}>
            <p className="gt-group">{TYPE_LABEL[t]} <span>{list.length}</span></p>
            <ul className="gt-level">
              {list.map((n) => {
                const next = depth > 1 ? groupByType([...eg.adj.get(n.id)].filter((id) => !seen.has(id)), eg, types) : []
                return (
                  <li key={n.id}>
                    <Item n={n} onPick={onPick} selected={selected} />
                    {next.length > 0 && (
                      <ul className="gt-leaves" aria-label={`Liên kết của ${n.name}`}>
                        {next.flatMap(([, more]) => more).map((x) => <li key={x.id}><Item n={x} onPick={onPick} selected={selected} /></li>)}
                      </ul>
                    )}
                  </li>
                )
              })}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  )
}
