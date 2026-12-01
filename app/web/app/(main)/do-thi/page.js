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
import { useEffect, useMemo, useState } from 'react'
import { ArrowSquareOut, CaretDown, CaretRight, MagnifyingGlassMinus, MagnifyingGlassPlus, X } from '@phosphor-icons/react'
import { linkedGraph } from '../../../lib/api.js'
import { wardView } from '../../../lib/helpers.js'
import { graphLayout, related, METRICS, LARGE_METRICS } from '../../../lib/graphLayout.js'
import { useLargeText } from '../../../components/LargeTextContext.js'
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

function Box({ n, focus, lit, pinned, onPin, onHover, onToggleDoc }) {
  const style = { left: n.x, top: n.y, width: n.w, height: n.h }
  const hover = {
    onPointerEnter: (e) => e.pointerType === 'mouse' && onHover(n.key),
    onPointerLeave: (e) => e.pointerType === 'mouse' && onHover(null),
    onFocus: () => onHover(n.key),
    onBlur: () => onHover(null),
  }
  return (
    <li className="graph-box" data-kind={n.kind} data-hit={n.hit || undefined} data-lit={(focus && lit.has(n.key)) || undefined} data-focus={focus === n.key || undefined} style={style}>
      <button type="button" className="graph-pick" aria-pressed={pinned === n.key} aria-label={n.aria} title={n.aria} onClick={() => onPin(n.key)} {...hover}>
        <span className="graph-name">{n.name}</span>
        {n.note && <span className="graph-note">{n.note}</span>}
        {n.split > 0 && <span className="graph-split" aria-hidden="true">Tách {n.split}</span>}
      </button>
      {n.kind === 'doc'
        ? (
          <button type="button" className="graph-side" aria-expanded={n.open} aria-label={`${n.open ? 'Gấp' : 'Xem'} ${n.count} điều của ${n.name}`} onClick={() => onToggleDoc(n.key)}>
            <span className="graph-count">{n.count}</span>
            {n.open ? <CaretDown aria-hidden="true" weight="bold" /> : <CaretRight aria-hidden="true" weight="bold" />}
          </button>
        )
        : n.href && <a className="graph-side" href={n.href} aria-label={`Mở trang ${n.name}`} title={`Mở trang ${n.name}`}><ArrowSquareOut aria-hidden="true" weight="bold" /></a>}
    </li>
  )
}

function Graph({ view }) {
  const large = useLargeText()
  const [open, setOpen] = useState(() => new Set())
  const [docsOpen, setDocsOpen] = useState(() => new Set())
  const [zoom, setZoom] = useState(1)
  const [pinned, setPinned] = useState(null)
  const [hover, setHover] = useState(null)
  const g = useMemo(() => graphLayout(view, { open, docsOpen, metrics: large ? LARGE_METRICS : METRICS }), [view, open, docsOpen, large])
  const focus = hover ?? pinned
  const lit = useMemo(() => related(g.links, focus), [g, focus])
  const on = (from, to) => Boolean(focus) && lit.has(from) && lit.has(to)
  const docs = g.nodes.filter((n) => n.kind === 'doc')
  const allDocs = docs.length > 0 && docs.every((d) => d.open)
  const step = ZOOMS.indexOf(zoom)
  const trunkOn = Boolean(focus) && g.trunk.areas.some((k) => lit.has(k)) && g.trunk.services.some((k) => lit.has(k))
  const byColumn = KINDS.map((kind, c) => g.nodes.filter((n) => (c === 0 ? n.kind === 'old' || n.kind === 'group' : c === 3 ? n.kind === 'doc' || n.kind === 'article' : n.kind === kind)))

  return (
    <>
      <div className="graph-tools" role="group" aria-label="Điều khiển đồ thị">
        <button type="button" className="btn" disabled={step <= 0} onClick={() => setZoom(ZOOMS[step - 1])}><MagnifyingGlassMinus aria-hidden="true" weight="bold" />Thu nhỏ</button>
        <span className="graph-zoom" aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" className="btn" disabled={step >= ZOOMS.length - 1} onClick={() => setZoom(ZOOMS[step + 1])}><MagnifyingGlassPlus aria-hidden="true" weight="bold" />Phóng to</button>
        {docs.length > 0 && (
          <button type="button" className="btn btn-ghost" onClick={() => setDocsOpen(allDocs ? new Set() : new Set(docs.map((d) => d.key)))}>
            {allDocs ? 'Gấp hết điều luật' : 'Mở hết điều luật'}
          </button>
        )}
        {pinned && <button type="button" className="btn btn-ghost" onClick={() => setPinned(null)}><X aria-hidden="true" weight="bold" />Bỏ chọn</button>}
      </div>
      <p className="help-line graph-help">Chạm vào một ô để tô đường đi của nó; chạm lần nữa để bỏ. Kéo ngang để xem hết đồ thị.</p>
      <div className="graph-scroll" role="region" aria-label="Đồ thị từ phường cũ đến văn bản pháp lý" tabIndex={0} onKeyDown={(e) => e.key === 'Escape' && setPinned(null)}>
        <div className="graph-stage" style={{ width: g.width * zoom, height: g.height * zoom }}>
          <div className="graph-canvas" data-focus={focus ? '' : undefined} style={{ width: g.width, height: g.height, transform: `scale(${zoom})` }}>
            <svg className="graph-lines" width={g.width} height={g.height} aria-hidden="true" focusable="false">
              {g.edges.map((e) => <path key={`${e.from}>${e.to}`} d={e.d} data-on={on(e.from, e.to) || undefined} />)}
              {g.trunk.stubs.map((s) => <path key={`t-${s.key}`} d={s.d} data-on={(trunkOn && lit.has(s.key)) || undefined} />)}
              {g.trunk.y2 > g.trunk.y1 && <path d={`M${g.trunk.x},${g.trunk.y1} V${g.trunk.y2}`} data-on={trunkOn || undefined} />}
            </svg>
            {g.heads.map((h, c) => <p key={h.label} className="graph-head" id={`graph-head-${c}`} style={{ left: h.x, width: h.w }}>{h.label}</p>)}
            {g.heads.map((h, c) => (
              <ul key={h.label} className="graph-col" aria-labelledby={`graph-head-${c}`}>
                {byColumn[c].map((n) => {
                  if (n.kind === 'group') {
                    return (
                      <li key={n.key} className="graph-box" data-kind="group" style={{ left: n.x, top: n.y, width: n.w, height: n.h }}>
                        <button type="button" className="graph-pick" aria-expanded={n.open} onClick={() => setOpen((s) => flip(s, n.area))}>
                          <span className="graph-name">{n.label}</span>
                          <span className="graph-note">{n.note}</span>
                        </button>
                      </li>
                    )
                  }
                  if (n.kind === 'article') {
                    return <li key={n.key} className="graph-article" style={{ left: n.x, top: n.y, width: n.w, height: n.h }}><a href={n.href ?? undefined} title={n.name}>{n.name}</a></li>
                  }
                  return <Box key={n.key} n={n} focus={focus} lit={lit} pinned={pinned} onPin={(k) => setPinned((p) => (p === k ? null : k))} onHover={setHover} onToggleDoc={(k) => setDocsOpen((s) => flip(s, k))} />
                })}
              </ul>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

export default function GraphPage() {
  const [query, setQuery] = useState('Phú Cường')
  const [shown, setShown] = useState('')
  const [graph, setGraph] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function show(name = query) {
    setError('')
    setBusy(true)
    try {
      setGraph(await linkedGraph())
      setQuery(name)
      setShown(name)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => { show() }, []) // the prefilled example is shown on open

  const view = useMemo(() => (graph && shown ? wardView(graph, shown) : null), [graph, shown])
  const empty = view && !view.merges.length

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
        <div className="graph-result">
          <p className="graph-status" role="status">
            {view.total > view.shown
              ? `Có ${view.total} tên khớp “${shown}”, đồ thị lấy ${view.shown} tên đầu. Gõ tên đầy đủ hơn để thu hẹp.`
              : `Đồ thị của “${shown}”.`}
          </p>
          <Graph key={shown} view={view} />
        </div>
      )}
      <p className="graph-download-line"><a className="graph-download" href="/id/graph.jsonld" download="graph.jsonld">Tải JSON-LD</a> (toàn bộ đồ thị, dùng lại được theo schema.org)</p>
    </section>
  )
}
