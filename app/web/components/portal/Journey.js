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
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowCounterClockwise, Books, MapPin, Package, PenNib, SealCheck } from '@phosphor-icons/react'
import Seal from '../ui/Seal.js'
import { wardDots } from '../../lib/wardMap.js'
import { journeyPlayed, markJourneyPlayed } from '../../lib/portal.js'

const ICONS = { nguon: Books, xuong: PenNib, 'ky-so': SealCheck, kho: Package, 'xa-phuong': MapPin }

/**
 * The journey strip of the portal (D25, DESIGN.md "Journey strip"): the path of the newest package from the national
 * source to the wards of this instance. At rest it shows the final state; data-play replays the lighting from the start,
 * so with reduced motion (animations off) the final state is all there is. It plays once per session (D42).
 */
export default function Journey({ pkg, stations, areas }) {
  const [run, setRun] = useState(() => (journeyPlayed() ? 0 : 1))
  useEffect(() => { if (run) markJourneyPlayed() }, [run])
  const map = Array.isArray(areas) && areas.length ? wardDots(areas, { width: 200, pad: 6 }) : null
  const dest = stations.at(-1)
  return (
    <section className="card journey" aria-labelledby="h-journey" data-play={run ? '' : undefined}>
      <div className="journey-head">
        <h2 id="h-journey">{pkg ? 'Hành trình của gói mới nhất' : 'Hành trình của một gói thủ tục'}</h2>
        {pkg && <><span className="mono">{pkg.code}</span>{pkg.version && <span className="ver-chip">bản {pkg.version}</span>}</>}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRun((n) => n + 1)}>
          <ArrowCounterClockwise aria-hidden="true" />Xem lại
        </button>
      </div>
      {/* key restarts every CSS animation of the stations when "Xem lại" is pressed */}
      <ol className="stations" key={run}>
        {stations.map((s, i) => {
          const Icon = ICONS[s.id]
          return (
            <li key={s.id} className={`station station-${s.id}`} style={{ '--i': i }}>
              <span className="node" aria-hidden="true">
                <span><Icon /></span>
                {s.seal && <Seal size={56} className="node-seal" />}
              </span>
              <strong>{s.name}</strong>
              {s.lines.length > 0 && <span className="station-lines">{s.lines.map((l) => <span key={l}>{l}</span>)}</span>}
              {s === dest && map && map.dots.length > 0 && (
                <svg className="journey-map" viewBox={`0 0 ${map.width} ${map.height}`} aria-hidden="true" focusable="false">
                  {map.dots.map((d) => <circle key={d.code} cx={d.x} cy={d.y} r={2.2} style={{ '--d': `${d.delayMs}ms` }} />)}
                  {map.inset && <rect className="journey-map-inset" x={map.inset.x} y={map.inset.y} width={map.inset.w} height={map.inset.h} />}
                </svg>
              )}
            </li>
          )
        })}
      </ol>
      <div className="journey-foot">
        <p>Tỉnh khác cài được {pkg ? 'gói này' : 'mỗi gói'} qua liên thông, sau khi kiểm chữ ký.</p>
        {pkg && <Link href="/kho">Kiểm chữ ký gói</Link>}
      </div>
      <p className="caption">Đọc từ /packages/catalog.jsonld và /public/areas.</p>
      <p className="sr-text" role="status">{run ? `Gói ${pkg ? pkg.code : ''} đi từ nguồn quốc gia tới ${dest.lines[0] ?? 'các xã, phường'}.` : ''}</p>
    </section>
  )
}
