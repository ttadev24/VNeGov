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
import { useId } from 'react'
import { formatDay } from '../../../../lib/asOf.js'
import { stepBack, stopIndex } from '../../../../lib/basisMap.js'

// The day the 2026 civil status law starts, the change the map is about.
const NEXT_LAW_DAY = '2027-03-01'

/**
 * The day of the basis map by month (DESIGN.md section 5, Basis map). `stops` are the days the slider stops at, `changes` the days
 * a law changes; `day` may lie between two stops, and its own words are then read out. `onDay(null)` goes back to today.
 */
export default function DayScrubber({ day, today, stops, changes, onDay }) {
  const id = useId()
  const last = stops.length - 1
  const onKeyDown = (e) => {
    const back = ['ArrowLeft', 'ArrowDown'].includes(e.key) ? stepBack(stops, day) : null
    if (!back) return
    e.preventDefault()
    onDay(back)
  }
  return (
    <div className="bm-days" role="group" aria-label="Ngày xem trên bản đồ">
      <div className="bm-track">
        <label htmlFor={id}>Kéo theo tháng: <strong>{formatDay(day)}</strong></label>
        <input id={id} type="range" min={0} max={last} step={1} value={stopIndex(stops, day)} aria-valuetext={formatDay(day)} aria-describedby={changes.length ? `${id}-changes` : undefined} onChange={(e) => onDay(stops[Number(e.target.value)])} onKeyDown={onKeyDown} />
        <div className="bm-marks" aria-hidden="true">
          {changes.map((change) => <span key={change} style={{ '--at': stopIndex(stops, change) / Math.max(1, last) }} />)}
        </div>
        <p className="bm-ends" aria-hidden="true"><span>{formatDay(today)}</span><span>{formatDay(stops[last])}</span></p>
        {changes.length > 0 && <p id={`${id}-changes`} className="bm-changes">{`Ngày luật đổi: ${changes.map(formatDay).join(', ')}`}</p>}
      </div>
      <button type="button" className="btn" onClick={() => onDay(null)}>Về hôm nay</button>
      <button type="button" className="btn" onClick={() => onDay(NEXT_LAW_DAY)}>{`Tới ${formatDay(NEXT_LAW_DAY)}`}</button>
    </div>
  )
}
