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
import { ArrowsOut, CaretRight, MagnifyingGlassMinus, MagnifyingGlassPlus } from '@phosphor-icons/react'
import { linkedGraph } from '../../../lib/api.js'
import { wardView } from '../../../lib/helpers.js'
import { graphLayout, related, METRICS, LARGE_METRICS } from '../../../lib/graphLayout.js'
import { graphDetail, graphSummary } from '../../../lib/graphDetail.js'
import { useLargeText } from '../../../components/LargeTextContext.js'
import GraphDetail from '../../../components/graph/GraphDetail.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import ErrorBlock from '../../../components/ui/ErrorBlock.js'

// Names from the data: an old ward, an old ward split in two, a new ward, and a name many old wards share.
const EXAMPLES = ['Phú Cường', 'An Lập', 'Thủ Dầu Một', 'Phường 1']
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5]
const KINDS = ['old', 'area', 'service', 'doc']

const flip = (set, key) => {
  const next = new Set(set)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  return next
}

/** The button of the box `key` inside `root`; ids are compared as data, never pasted into a selector. */
const boxButton = (root, key) => [...(root?.querySelectorAll('li[data-key]') ?? [])].find((li) => li.dataset.key === key)?.querySelector('.graph-pick')

function Box({ n, focus, lit, pinned, onPin, onHover }) {
  const hover = {
    onPointerEnter: (e) => e.pointerType === 'mouse' && onHover(n.key),
    onPointerLeave: (e) => e.pointerType === 'mouse' && onHover(null),
    onFocus: (e) => e.currentTarget.matches(':focus-visible') && onHover(n.key), // a focus put back by code after "Bỏ chọn" must not keep the path lit
    onBlur: () => onHover(null),
  }
  return (
    <li className="graph-box" data-key={n.key} data-kind={n.kind} data-hit={n.hit || undefined} data-lit={(focus && lit.has(n.key)) || undefined} data-focus={focus === n.key || undefined} data-pinned={pinned === n.key || undefined} style={{ left: n.x, top: n.y, width: n.w, height: n.h }}>
      <button type="button" className="graph-pick" aria-pressed={pinned === n.key} aria-label={n.aria} title={n.aria} onClick={() => onPin(n.key)} {...hover}>
        <span className="graph-text">
          <span className={n.kind === 'doc' ? 'graph-name graph-code' : 'graph-name'}>{n.name}</span>
          {n.kind === 'old' && (
            <span className="graph-noterow">
              {n.note && <span className="graph-note">{n.note}</span>}
              {n.split > 0 && <span className="graph-split">Tách {n.split}</span>}
            </span>
          )}
          {n.kind === 'doc' && n.note && <span className="graph-note">{n.note}</span>}
        </span>
        {n.kind === 'doc' && <span className="graph-count" aria-hidden="true">{n.count}</span>}
      </button>
    </li>
  )
}

/**
 * The tools and the drawing. `pinned` lives in the page, which shows its detail; `jump` is a box chosen from the detail panel,
 * which gets the focus and is scrolled into view once it is drawn (a folded old ward is unfolded first).
 */
function Graph({ view, pinned, onPin, onUnpin, jump, onJumped }) {
  const large = useLargeText()
  const [open, setOpen] = useState(() => new Set())
  const [zoom, setZoom] = useState(1) // a step of ZOOMS, or 'fit': the whole drawing as wide as its box
  const [room, setRoom] = useState(0)
  const [hover, setHover] = useState(null)
  const scrollRef = useRef(null)
  const g = useMemo(() => graphLayout(view, { open, metrics: large ? LARGE_METRICS : METRICS }), [view, open, large])
  const focus = hover ?? pinned
  const lit = useMemo(() => related(g.links, focus), [g, focus])
  const on = (from, to) => Boolean(focus) && lit.has(from) && lit.has(to)
  const trunkOn = Boolean(focus) && g.trunk.areas.some((k) => lit.has(k)) && g.trunk.services.some((k) => lit.has(k))
  const byColumn = KINDS.map((kind, c) => g.nodes.filter((n) => (c === 0 ? n.kind === 'old' || n.kind === 'group' : n.kind === kind)))

  // The inner width of the scroll box, for "Toàn cảnh".
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return undefined
    const watch = new ResizeObserver(([entry]) => setRoom(entry.contentRect.width))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    if (!jump) return
    if (!g.nodes.some((n) => n.key === jump)) {
      const folded = (view.merges ?? []).find((m) => !open.has(m.area.id) && m.olds.some((o) => o.id === jump))
      if (folded) setOpen((s) => new Set(s).add(folded.area.id))
      else onJumped()
      return
    }
    const button = boxButton(scrollRef.current, jump)
    button?.focus({ preventScroll: true })
    button?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    onJumped()
  }, [jump, g, view, open, onJumped])

  // Folding the group of the pinned old ward takes that box out of the drawing, so the choice goes with it.
  function toggleGroup(n) {
    const holdsPinned = n.open && (view.merges ?? []).some((m) => m.area.id === n.area && m.olds.some((o) => o.id === pinned))
    if (holdsPinned) onUnpin()
    setOpen((s) => flip(s, n.area))
  }

  const fit = room > 0 ? room / g.width : 1
  const scale = zoom === 'fit' ? fit : zoom
  const larger = ZOOMS.find((z) => z > scale + 0.001)
  const smaller = [...ZOOMS].reverse().find((z) => z < scale - 0.001)

  return (
    <>
      <div className="graph-tools" role="group" aria-label="Điều khiển đồ thị">
        <button type="button" className="btn" disabled={smaller === undefined} onClick={() => setZoom(smaller)}><MagnifyingGlassMinus aria-hidden="true" weight="bold" />Thu nhỏ</button>
        <span className="graph-zoom" aria-live="polite">{zoom === 'fit' ? 'Toàn cảnh' : `${Math.round(zoom * 100)}%`}</span>
        <button type="button" className="btn" disabled={larger === undefined} onClick={() => setZoom(larger)}><MagnifyingGlassPlus aria-hidden="true" weight="bold" />Phóng to</button>
        <button type="button" className="btn" aria-pressed={zoom === 'fit'} onClick={() => setZoom('fit')}><ArrowsOut aria-hidden="true" weight="bold" />Toàn cảnh</button>
      </div>
      <a className="skip-detail" href="#graph-detail">Đến chi tiết ô đang chọn</a>
      <p className="help-line graph-help">Chạm vào một ô để xem chi tiết và tô đường đi của nó; chạm lần nữa để bỏ. Kéo ngang để xem hết đồ thị.</p>
      <div ref={scrollRef} className="graph-scroll" role="region" aria-label="Đồ thị từ phường cũ đến văn bản pháp lý" tabIndex={0}>
        <div className="graph-stage" style={{ width: g.width * scale, height: g.height * scale }}>
          <div className="graph-canvas" data-focus={focus ? '' : undefined} style={{ width: g.width, height: g.height, transform: `scale(${scale})` }}>
            <svg className="graph-lines" width={g.width} height={g.height} aria-hidden="true" focusable="false">
              {g.edges.map((e) => <path key={`${e.from}>${e.to}`} d={e.d} data-on={on(e.from, e.to) || undefined} />)}
              {g.trunk.stubs.map((s) => <path key={`t-${s.key}`} d={s.d} data-on={(trunkOn && lit.has(s.key)) || undefined} />)}
              {g.trunk.y2 > g.trunk.y1 && <path d={`M${g.trunk.x},${g.trunk.y1} V${g.trunk.y2}`} data-on={trunkOn || undefined} />}
            </svg>
            {g.heads.map((h, c) => <p key={h.label} className="graph-head" id={`graph-head-${c}`} style={{ left: h.x, width: h.w }}>{h.label}</p>)}
            {g.heads.map((h, c) => (
              <ul key={h.label} className="graph-col" aria-labelledby={`graph-head-${c}`}>
                {byColumn[c].map((n) => (n.kind === 'group'
                  ? (
                    <li key={n.key} className="graph-box" data-kind="group" style={{ left: n.x, top: n.y, width: n.w, height: n.h }}>
                      <button type="button" className="graph-pick" aria-expanded={n.open} aria-label={`${n.label} ${n.note}`} title={`${n.label} ${n.note}`} onClick={() => toggleGroup(n)}>
                        <span className="graph-name">{n.label}</span>
                      </button>
                    </li>
                  )
                  : <Box key={n.key} n={n} focus={focus} lit={lit} pinned={pinned} onPin={onPin} onHover={setHover} />))}
              </ul>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

export default function GraphPage() {
  const large = useLargeText()
  const [query, setQuery] = useState('Phú Cường')
  const [shown, setShown] = useState('')
  const [graph, setGraph] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [pinned, setPinned] = useState(null)
  const [jump, setJump] = useState(null)
  const bodyRef = useRef(null)
  const detailRef = useRef(null)

  async function show(name = query) {
    setError('')
    setBusy(true)
    try {
      setGraph(await linkedGraph())
      setQuery(name)
      setShown(name)
      setPinned(null) // a new search draws a new graph: no box of the old one stays chosen
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => { show() }, []) // the prefilled example is shown on open

  const view = useMemo(() => (graph && shown ? wardView(graph, shown) : null), [graph, shown])
  const empty = view && !view.merges.length
  const summary = useMemo(() => (view ? graphSummary(view) : null), [view])
  const detail = useMemo(() => (view && pinned ? graphDetail(view, pinned) : null), [view, pinned])
  const picked = detail ? (detail.kind === 'doc' ? detail.title || detail.code : detail.name) : ''

  // A box pressed in the graph keeps the focus; in Chữ lớn the detail sits under the graph, so the page scrolls to it.
  function pinFromGraph(key) {
    const next = pinned === key ? null : key
    setPinned(next)
    if (next && large) detailRef.current?.scrollIntoView({ block: 'start' })
  }

  // The focus goes back to the box that was pinned: the panel's own buttons disappear with the choice (or the sheet closes).
  function clear() {
    const button = boxButton(bodyRef.current, pinned)
    setPinned(null)
    button?.focus()
  }

  function onKeyDown(e) {
    if (e.key !== 'Escape' || !pinned) return
    if (detailRef.current?.contains(e.target)) clear()
    else setPinned(null)
  }

  return (
    <section className="graph-page" aria-labelledby="h-graph">
      <h1 id="h-graph">Đồ thị: từ phường cũ đến căn cứ pháp lý</h1>
      <p className="lead">Nhập tên phường/xã cũ hoặc mới. Đồ thị đi từ phường/xã cũ, qua phường/xã mới, tới các thủ tục áp dụng và văn bản làm căn cứ.</p>
      <form className="ask-form graph-search" onSubmit={(e) => { e.preventDefault(); show() }}>
        <label htmlFor="ward-name">Tên phường/xã</label>
        <div className="ask-line">
          <input id="ward-name" value={query} maxLength={100} required autoComplete="off" aria-describedby="ward-help" onChange={(e) => setQuery(e.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={busy || !query.trim()}>Xem</button>
        </div>
        <p className="help-line" id="ward-help">Gõ có dấu hay không dấu đều được.</p>
        <div className="graph-try">
          <span id="graph-try-label">Thử:</span>
          <ul className="suggest-chips" aria-labelledby="graph-try-label">
            {EXAMPLES.map((name) => <li key={name}><button type="button" className="chip suggest-chip" disabled={busy} onClick={() => show(name)}>{name}</button></li>)}
          </ul>
        </div>
      </form>
      {error && <ErrorBlock message={error} kept="Tên bạn nhập vẫn còn trong ô." onRetry={() => show()} />}
      {busy && !view && <div aria-busy="true" aria-label="Đang tải đồ thị"><Skeleton lines={1} height={360} /></div>}
      {empty && <p className="graph-status" role="status">Không tìm thấy phường/xã nào tên “{shown}”. Thử viết khác đi, hoặc chọn một tên ở mục “Thử”.</p>}
      {view && !empty && (
        <>
          <ol className="graph-summary" aria-label="Tóm tắt đồ thị">
            {[
              [summary.olds, 'phường/xã cũ'],
              [summary.areas, 'phường/xã mới'],
              [summary.services, 'thủ tục áp dụng'],
              [summary.docs, `văn bản, ${summary.articles} điều luật`],
            ].map(([count, label], i) => (
              <li key={label}>
                <b>{count}</b>
                <span>{label}</span>
                {i < 3 && <span className="graph-summary-arrow" aria-hidden="true"><CaretRight weight="bold" /></span>}
              </li>
            ))}
          </ol>
          {/* Outside the sheet, which is hidden while nothing is pinned: a hidden region would not announce the first choice. */}
          <p className="sr-only" aria-live="polite">{picked && `Đã chọn: ${picked}`}</p>
          <div ref={bodyRef} className="graph-body" onKeyDown={onKeyDown}>
            <section className="graph-panel">
              <p className="graph-status" role="status">
                {view.total > view.shown
                  ? `Có ${view.total} tên khớp “${shown}”, đồ thị lấy ${view.shown} tên đầu. Gõ tên đầy đủ hơn để thu hẹp.`
                  : `Đồ thị của “${shown}”.`}
              </p>
              <Graph key={shown} view={view} pinned={pinned} onPin={pinFromGraph} onUnpin={() => setPinned(null)} jump={jump} onJumped={() => setJump(null)} />
            </section>
            <div ref={detailRef} id="graph-detail" className="graph-detail-wrap" tabIndex={-1}>
              <GraphDetail detail={detail} summary={summary} headingId="graph-detail-title" onPick={(key) => { setPinned(key); setJump(key) }} onClear={clear} />
            </div>
          </div>
        </>
      )}
      <p className="graph-download-line"><a className="graph-download" href="/id/graph.jsonld" download="graph.jsonld">Tải JSON-LD</a> (toàn bộ đồ thị, dùng lại được theo schema.org)</p>
    </section>
  )
}
