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
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowsOut, Crosshair, Minus, Plus } from '@phosphor-icons/react'
import { TYPES, TYPE_LABEL, clusterName, kindOf } from '../../lib/graphEntities.js'
import { fold } from '../../lib/procedureLook.js'
import { radialLayout } from '../../lib/radialLayout.js'
import { TYPE_TONE, iconOf } from './look.js'

const ZOOMS = [0.6, 0.8, 1, 1.2, 1.4]
const MIN_FIT = 0.75
const MIN_WIDTH = 720
// Room kept clear on each side of the drawing for the zoom buttons.
const SIDE = 56

/** The size of the stage for a box `room` pixels wide: as wide as the box, never under MIN_WIDTH, nearly as high as wide. */
const stageOf = (room) => {
  const width = Math.max(MIN_WIDTH, Math.round(room))
  return { width, height: Math.round(Math.min(900, Math.max(720, width * 0.9))) }
}

function Bubble({ b, nodes, lit, matched, selected, onPick }) {
  const n = b.id ? nodes.get(b.id) : null
  const Icon = iconOf(n ?? { type: b.type, sub: 'old' })
  const name = n ? n.name : clusterName(b.cluster, nodes)
  const kind = n ? kindOf(n) : `Cụm ${TYPE_LABEL[b.type].toLowerCase()}`
  const more = b.more > 0 ? `, và ${b.more} liên kết khác` : ''
  return (
    <button type="button" className="rg-node" data-tone={TYPE_TONE[b.type]} data-cluster={b.cluster ? '' : undefined} data-hit={n?.hit || undefined}
      data-match={matched === null ? undefined : matched.has(b.key) ? 'yes' : 'no'} data-on={lit === b.key || undefined} aria-pressed={selected === b.key}
      aria-label={`${name}, ${kind}, ${b.links} liên kết${more}`} style={{ left: b.x, top: b.y, width: b.r * 2, height: b.r * 2 }} onClick={() => onPick(b)}>
      <span className="rg-ico" aria-hidden="true"><Icon weight="fill" /></span>
      <span className="rg-name">{name}</span>
      <span className="rg-kind" aria-hidden="true">{kind}</span>
    </button>
  )
}

/**
 * The explorer of /do-thi (DESIGN.md section 5, Graph page): `center` in the middle, what links to it around it, one step further
 * as dots. Pressing a bubble calls `onPick` with it (the page moves the centre to an entity, or shows a held kind's members);
 * `home` brings back the centre the search opened on. `query` marks the bubbles whose name holds it, with or without accents.
 * `ring` is `ringOf` of the same entity, kinds and grouping, which the page has already worked out.
 */
export default function RadialGraph({ eg, center, ring, depth, cluster, types, selected, onPick, onHome, query }) {
  const boxRef = useRef(null)
  const scrollRef = useRef(null)
  const [room, setRoom] = useState(0)
  const [zoom, setZoom] = useState('fit')
  const [hover, setHover] = useState(null)
  useEffect(() => {
    const el = boxRef.current
    const watch = new ResizeObserver(([entry]) => setRoom(Math.round(entry.contentRect.width)))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const size = stageOf(room)
  const g = useMemo(() => (room ? radialLayout(eg, center, { ...stageOf(room), depth, cluster, types, ring, inset: SIDE }) : null), [eg, center, room, depth, cluster, types, ring])
  // Fitting never shrinks the drawing under MIN_FIT, where its names stop being readable; a narrow box scrolls instead.
  const fit = room ? Math.max(MIN_FIT, Math.min(1, room / size.width)) : 1
  const scale = zoom === 'fit' ? fit : zoom
  const pans = room > 0 && size.width * scale > room + 1
  const larger = ZOOMS.find((z) => z > scale + 0.001)
  const smaller = [...ZOOMS].reverse().find((z) => z < scale - 0.001)

  // A new centre, or a stage wider than its box, starts scrolled to the middle, where the centre is.
  useEffect(() => {
    const el = scrollRef.current
    if (!el || !g) return
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
    el.scrollTop = (el.scrollHeight - el.clientHeight) / 2
  }, [center, scale, g])

  const matched = useMemo(() => {
    const q = fold(query)
    if (!q || !g) return null
    const holds = (name) => fold(name).includes(q)
    return new Set(g.bubbles.filter((b) => holds(b.id ? eg.nodes.get(b.id).name : clusterName(b.cluster, eg.nodes))
      || b.cluster?.members.some((id) => holds(eg.nodes.get(id).name))).map((b) => b.key))
  }, [query, g, eg])

  if (!g) return <div ref={boxRef} className="rg-box" />
  const c = eg.nodes.get(center)
  const CenterIcon = iconOf(c)
  const lit = hover ?? selected
  return (
    <div ref={boxRef} className="rg-box">
      <div ref={scrollRef} className="rg-scroll" role="region" aria-label={`Đồ thị quanh ${c.name}`} tabIndex={0}
        onPointerOver={(e) => setHover(e.target.closest?.('.rg-slot')?.dataset.key ?? null)} onPointerLeave={() => setHover(null)}>
        <div className="rg-stage" style={{ width: g.width * scale, height: g.height * scale }}>
          <div className="rg-plane" style={{ width: g.width, height: g.height, transform: `scale(${scale})` }}>
            <svg className="rg-lines" width={g.width} height={g.height} aria-hidden="true" focusable="false">
              {[1, 0.62].map((k) => <ellipse key={k} className="rg-orbit" cx={g.center.x} cy={g.center.y} rx={g.rings[0] * k} ry={g.rings[1] * k} />)}
              {g.edges.map((e) => <path key={e.key} className="rg-edge" data-tone={TYPE_TONE[e.type]} data-on={lit === e.key || undefined} d={e.d} />)}
              {g.spokes.map((s) => <path key={s.key} className="rg-spoke" data-tone={TYPE_TONE[s.type]} data-on={lit === s.from || undefined} d={s.d} />)}
              {g.bubbles.flatMap((b) => b.dots.map((d) => (
                <circle key={`${b.key}>${d.id}`} className="rg-dot" data-tone={TYPE_TONE[d.type]} cx={d.x} cy={d.y} r={11}>
                  <title>{eg.nodes.get(d.id).name}</title>
                </circle>
              )))}
            </svg>
            <button type="button" className="rg-node rg-center" data-tone={TYPE_TONE[c.type]} aria-pressed={selected === center}
              aria-label={`${c.name}, ${kindOf(c)}, ở giữa đồ thị`} style={{ left: g.center.x, top: g.center.y, width: g.center.r * 2, height: g.center.r * 2 }}
              onClick={() => onPick({ key: center, id: center })}>
              <span className="rg-ico" aria-hidden="true"><CenterIcon weight="fill" /></span>
              <span className="rg-name">{c.name}</span>
              <span className="rg-kind" aria-hidden="true">{kindOf(c)}</span>
            </button>
            {g.bubbles.map((b) => (
              <span key={b.key} className="rg-slot" data-key={b.key}>
                <Bubble b={b} nodes={eg.nodes} lit={lit} matched={matched} selected={selected} onPick={onPick} />
              </span>
            ))}
            {g.bubbles.filter((b) => b.badge).map((b) => (
              <span key={`more-${b.key}`} className="rg-more" data-tone={TYPE_TONE[b.type]} aria-hidden="true" style={{ left: b.badge.x, top: b.badge.y }}>+{b.badge.n}</span>
            ))}
            {!g.bubbles.length && <p className="rg-alone" style={{ top: g.center.y + g.center.r + 16 }}>Không có liên kết nào với các loại đang chọn.</p>}
          </div>
        </div>
      </div>
      {pans && <p className="rg-cue">Kéo hoặc cuộn trong khung để xem hết đồ thị.</p>}
      <div className="rg-zoom" role="group" aria-label="Phóng to, thu nhỏ">
        <button type="button" aria-label="Về tâm ban đầu" title="Về tâm ban đầu" onClick={onHome}><Crosshair aria-hidden="true" /></button>
        <button type="button" aria-label="Phóng to" title="Phóng to" disabled={larger === undefined} onClick={() => setZoom(larger)}><Plus aria-hidden="true" weight="bold" /></button>
        <button type="button" aria-label="Thu nhỏ" title="Thu nhỏ" disabled={smaller === undefined} onClick={() => setZoom(smaller)}><Minus aria-hidden="true" weight="bold" /></button>
        <button type="button" aria-label="Vừa khung" title="Vừa khung" aria-pressed={zoom === 'fit'} onClick={() => setZoom('fit')}><ArrowsOut aria-hidden="true" /></button>
        <span className="rg-zoom-value" aria-live="polite">{Math.round(scale * 100)}%</span>
      </div>
      <ul className="rg-legend" aria-label="Chú giải">
        {TYPES.filter((t) => types.has(t)).map((t) => <li key={t} data-tone={TYPE_TONE[t]}>{TYPE_LABEL[t]}</li>)}
      </ul>
    </div>
  )
}
