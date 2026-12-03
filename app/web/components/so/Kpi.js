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
import { ArrowDown, ArrowRight as Flat, ArrowUp, CaretRight } from '@phosphor-icons/react'

/**
 * One headline number in the Department look (DESIGN.md section 5, KPI): the icon on its tinted tile (`tone`: pink, blue, amber,
 * green), the label, the number and one line under it (`noteTone` 'late' or 'ok' colours it). With `href` the number is a link to
 * the list it counts, and its target covers the card. `delta` ({ text, dir } from lib/dashboard.js) says how the number moved
 * against `since` (the window before); `better` names the direction that is good news ('up' or 'down'), which colours it.
 */
const DIR_ICON = { up: ArrowUp, down: ArrowDown, flat: Flat }
export default function Kpi({ label, value, note, noteTone, tone = 'pink', Icon, href, delta, better = 'up', since }) {
  const Arrow = delta && DIR_ICON[delta.dir]
  const good = delta && (delta.dir === 'flat' ? undefined : delta.dir === better ? 'ok' : 'late')
  return (
    <div className="so-kpi so-stat" data-tone={tone}>
      {Icon && <span className="so-kpi-tile" aria-hidden="true"><Icon weight="duotone" /></span>}
      <span className="so-kpi-text">
        <span className="so-kpi-label">{label}</span>
        {href ? <Link className="so-kpi-count so-kpi-link" href={href}>{value}</Link> : <span className="so-kpi-count">{value}</span>}
        {delta && (
          <span className="so-kpi-delta" data-tone={good}>
            <Arrow aria-hidden="true" weight="bold" /><b>{delta.text}</b>{since && <small>so với {since}</small>}
          </span>
        )}
        {note && <span className="so-kpi-note" data-tone={noteTone}>{note}</span>}
      </span>
      {href && <CaretRight className="so-kpi-go" aria-hidden="true" />}
    </div>
  )
}
