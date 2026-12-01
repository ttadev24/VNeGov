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
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, CaretDown, CaretRight, MagnifyingGlassMinus, MagnifyingGlassPlus, X } from '@phosphor-icons/react'
import { formatDay } from '../../../../lib/asOf.js'
import { basisMap, nextKey, standIn } from '../../../../lib/basisMap.js'
import { related } from '../../../../lib/graphLines.js'
import { useLargeText } from '../../../../components/LargeTextContext.js'

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5]
const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
const WARN = ['het-hieu-luc', 'sap-het']

const without = (set, key) => new Set([...set].filter((k) => k !== key))
// The focus fell to the page because the element that held it left the screen.
const focusLost = () => !document.activeElement || document.activeElement === document.body

function Node({ n, told, selected, focus, lit, onPress, onHover, onKey, onHold }) {
  const group = n.kind === 'group'
  const flags = [told?.removed && 'Đã bỏ', told?.missing && 'Chưa có đối chiếu', n.unsure && 'Cần xác minh'].filter(Boolean)
  return (
    <li className="bm-box" data-kind={n.kind} data-state={n.state} data-lit={lit.has(n.key) || undefined} data-focus={focus === n.key || undefined} style={{ left: n.x, top: n.y, width: n.w, height: n.h }}>
      <button
        type="button" className="bm-pick" data-key={n.key} aria-label={n.aria} title={n.aria}
        aria-pressed={group ? undefined : selected === n.key} aria-expanded={group ? n.open : undefined}
        onClick={() => onPress(n)} onKeyDown={(e) => onKey(e, n.key)}
        onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(n.key)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && onHover(null)}
        onFocus={() => { onHold(n.key); onHover(n.key) }}
        // With nowhere named to go, the focus may be leaving with the node itself: the map keeps it in mind.
        onBlur={(e) => { if (e.relatedTarget) onHold(null); onHover(null) }}
      >
        <span className="bm-name">
          {group && (n.open ? <CaretDown aria-hidden="true" weight="bold" /> : <CaretRight aria-hidden="true" weight="bold" />)}
          {n.title}
        </span>
        <span className="bm-meta">
          {n.note && <span>{n.note}</span>}
          {n.chip && (
            <span className="bm-chip" data-tone={WARN.includes(n.state) ? 'warn' : undefined}>
              {n.state === 'da-thay' && <ArrowRight aria-hidden="true" weight="bold" />}
              {n.chip}
            </span>
          )}
          {flags.map((flag) => <span key={flag} className="bm-chip" data-tone="warn">{flag}</span>)}
        </span>
      </button>
    </li>
  )
}

/**
 * The basis map of one day (DESIGN.md section 5, Basis map), drawn from a graph of GET /api/knowledge/graph. `selected` is the key
 * of the chosen node, `onSelect` hears a new one (null: none), `day` is the day on view. Folding and zoom live here.
 */
export default function BasisMap({ graph, selected, onSelect, day }) {
  const large = useLargeText()
  // An entry chosen before the map is drawn (a link names it) starts with its group open.
  const [open, setOpen] = useState(() => {
    const standing = standIn(graph, basisMap(graph), selected)
    return new Set(standing && standing !== selected ? [standing] : [])
  })
  const [closed, setClosed] = useState(() => new Set())
  const [zoom, setZoom] = useState(1)
  const [hover, setHover] = useState(null)
  const map = useMemo(() => basisMap(graph, { open, closed, large }), [graph, open, closed, large])
  const focus = standIn(graph, map, hover ?? selected)
  const lit = useMemo(() => related(map.links, focus), [map, focus])
  const boxRef = useRef(null)
  // The node that last held the focus, and the node chosen at the last drawing.
  const held = useRef(null)
  const chosen = useRef(selected)
  const step = ZOOMS.indexOf(zoom)

  const focusNode = (key) => {
    const el = key ? boxRef.current?.querySelector(`[data-key="${CSS.escape(key)}"]`) : null
    el?.focus()
    return Boolean(el)
  }
  // A node folded away, or gone with a new reading, takes the focus with it: its group gets it, else the map.
  useLayoutEffect(() => {
    const key = held.current
    if (!key || !focusLost() || map.nodes.some((n) => n.key === key)) return
    held.current = null
    if (!focusNode(standIn(graph, map, key))) boxRef.current?.focus()
  }, [map])
  // Closing what was chosen (the detail, "Bỏ chọn") takes its button away: the focus goes back to the node.
  useLayoutEffect(() => {
    const before = chosen.current
    chosen.current = selected
    if (before && !selected && focusLost()) focusNode(standIn(graph, map, before))
  }, [selected])

  const press = (n) => {
    if (n.kind !== 'group') return onSelect(selected === n.key ? null : n.key)
    const [add, drop] = n.open ? [setClosed, setOpen] : [setOpen, setClosed]
    add((set) => new Set([...set, n.key]))
    drop((set) => without(set, n.key))
  }
  const walk = (e, key) => {
    if (!ARROWS.includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    focusNode(nextKey(map, key, e.key))
  }

  return (
    <>
      <div className="bm-tools" role="group" aria-label="Điều khiển bản đồ">
        <button type="button" className="btn" disabled={step <= 0} onClick={() => setZoom(ZOOMS[step - 1])}><MagnifyingGlassMinus aria-hidden="true" weight="bold" />Thu nhỏ</button>
        <span className="bm-zoom" aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" className="btn" disabled={step >= ZOOMS.length - 1} onClick={() => setZoom(ZOOMS[step + 1])}><MagnifyingGlassPlus aria-hidden="true" weight="bold" />Phóng to</button>
        {selected && <button type="button" className="btn btn-ghost" onClick={() => onSelect(null)}><X aria-hidden="true" weight="bold" />Bỏ chọn</button>}
        {day !== graph.today && <p className="bm-viewing">{`Đang xem như ngày ${formatDay(day)}, việc soạn vẫn theo hôm nay`}</p>}
      </div>
      {graph.crosswalkFailed && <p className="bm-failed">Không đọc được bảng đối chiếu nên chưa có cột «Nay là».</p>}
      <div ref={boxRef} className="bm-scroll" role="region" aria-label="Bản đồ căn cứ" tabIndex={0}>
        <div className="bm-stage" style={{ width: map.width * zoom, height: map.height * zoom }}>
          <div className="bm-canvas" style={{ width: map.width, height: map.height, transform: `scale(${zoom})` }}>
            <svg className="bm-lines" width={map.width} height={map.height} aria-hidden="true" focusable="false">
              <defs>
                <marker id="bm-arrow" viewBox="0 0 8 8" refX="8" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">
                  <path d="M0,0 L8,4 L0,8 z" />
                </marker>
              </defs>
              {map.edges.map((e) => <path key={`${e.from}>${e.to}`} className="bm-line" d={e.d} data-next={e.next || undefined} markerEnd={e.next ? 'url(#bm-arrow)' : undefined} data-on={(lit.has(e.from) && lit.has(e.to)) || undefined} />)}
            </svg>
            {map.heads.map((h, c) => <p key={h.label} className="bm-head" id={`bm-head-${c}`} style={{ left: h.x, width: h.w }}>{h.label}</p>)}
            {map.heads.map((h, c) => (
              <ul key={h.label} className="bm-col" aria-labelledby={`bm-head-${c}`}>
                {map.nodes.filter((n) => n.x === h.x).map((n) => (
                  <Node key={n.key} n={n} told={map.nowIs[n.key]} selected={selected} focus={focus} lit={lit} onPress={press} onHover={setHover} onKey={walk} onHold={(key) => { held.current = key }} />
                ))}
              </ul>
            ))}
          </div>
        </div>
      </div>
      <p className="bm-counts">{`${graph.counts.review} mục cần rà lại · ${graph.counts.soon} mục sắp hết`}</p>
    </>
  )
}
