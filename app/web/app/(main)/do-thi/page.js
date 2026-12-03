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
import Link from 'next/link'
import {
  ArrowRight, ArrowsCounterClockwise, ArrowsOut, ChartBar, DownloadSimple, FileText, FlowArrow, Graph, House, Lightbulb,
  MagnifyingGlass, MapPin, TreeStructure,
} from '@phosphor-icons/react'
import { linkedGraph } from '../../../lib/api.js'
import { wardView } from '../../../lib/helpers.js'
import { TYPE_LABEL, centerOf, clusterName, entityGraph, graphTotals } from '../../../lib/graphEntities.js'
import { ringOf } from '../../../lib/radialLayout.js'
import ColumnGraph from '../../../components/graph/ColumnGraph.js'
import RadialGraph from '../../../components/graph/RadialGraph.js'
import { TYPE_TONE, iconOf } from '../../../components/graph/look.js'
import EntityPanel from '../../../components/graph/EntityPanel.js'
import GraphTree from '../../../components/graph/GraphTree.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import ErrorBlock from '../../../components/ui/ErrorBlock.js'

// Names from the data: an old ward, an old ward split in two, a new ward, and a name many old wards share.
const EXAMPLES = ['Phú Cường', 'An Lập', 'Thủ Dầu Một', 'Phường 1']
const FILTERS = ['area', 'service', 'agency', 'doc', 'paper']
// The icon of a kind on the filters and counts: a ward is drawn as an old one's pin.
const kindIcon = (type) => iconOf({ type, sub: 'old' })
const MODES = [
  ['radial', 'Khám phá đồ thị', Graph],
  ['flow', 'Luồng xử lý', FlowArrow],
  ['tree', 'Cây phân cấp', TreeStructure],
]

export default function GraphPage() {
  const [query, setQuery] = useState('Phú Cường')
  const [shown, setShown] = useState('')
  const [graph, setGraph] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState('radial')
  const [cluster, setCluster] = useState(false)
  const [kinds, setKinds] = useState(() => new Set(FILTERS))
  const [articles, setArticles] = useState(false)
  const [depth, setDepth] = useState(2)
  const [center, setCenter] = useState(null)
  const [selected, setSelected] = useState(null)
  const [jump, setJump] = useState(null)
  const [find, setFind] = useState('')
  const cardRef = useRef(null)

  async function show(name = query) {
    setError('')
    setBusy(true)
    try {
      setGraph(await linkedGraph())
      setQuery(name)
      setShown(name)
      setCenter(null) // a new search opens on its own centre, with nothing chosen
      setSelected(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => { show() }, []) // the prefilled example is shown on open

  const view = useMemo(() => (graph && shown ? wardView(graph, shown) : null), [graph, shown])
  const empty = view && !view.merges.length
  const eg = useMemo(() => (view && !empty ? entityGraph(graph, view, { articles }) : null), [graph, view, empty, articles])
  const types = useMemo(() => new Set([...kinds, ...(articles ? ['article'] : [])]), [kinds, articles])
  const totals = useMemo(() => (graph ? graphTotals(graph) : null), [graph])
  const home = view ? centerOf(view) : null
  const c = eg && center && eg.nodes.has(center) ? center : home
  const ring = useMemo(() => (eg && c ? ringOf(eg, c, { cluster, types }) : []), [eg, c, cluster, types])

  // What the panel shows: the chosen bubble, a held kind, or else the centre.
  const held = selected?.startsWith('cluster:') ? ring.find((b) => b.key === selected) : null
  const target = !eg ? null : held ? { cluster: held.cluster, name: clusterName(held.cluster, eg.nodes) } : { id: selected && eg.nodes.has(selected) ? selected : c }
  const picked = target?.id ? eg.nodes.get(target.id)?.name : target?.name

  // Moving to an entity: in the flow its box is pinned and brought into view; elsewhere it becomes the centre.
  function goTo(id) {
    setSelected(id)
    if (mode === 'flow') setJump(id)
    else setCenter(id)
  }
  const pickBubble = (b) => (b.id ? goTo(b.id) : setSelected(b.key))
  const flip = (t) => setKinds((s) => { const next = new Set(s); if (next.has(t)) next.delete(t); else next.add(t); return next })
  const reset = () => { setKinds(new Set(FILTERS)); setArticles(false); setDepth(2); setCluster(false); setCenter(null); setSelected(null); setFind('') }

  const { degree, kindsNear } = useMemo(() => {
    if (!eg || !c) return { degree: 0, kindsNear: 0 }
    const near = [...eg.adj.get(c)]
    return {
      degree: near.filter((id) => types.has(eg.nodes.get(id).type)).length,
      kindsNear: new Set(near.flatMap((id) => [id, ...(depth > 1 ? eg.adj.get(id) : [])]).map((id) => eg.nodes.get(id).type).filter((t) => types.has(t))).size,
    }
  }, [eg, c, types, depth])
  const firstService = useMemo(() => (eg ? [...eg.nodes.values()].find((n) => n.type === 'service') : null), [eg])
  // Every name the search found, so a search matching several wards reaches each one, not only the centre.
  const hits = useMemo(() => (eg ? [...eg.nodes.values()].filter((n) => n.hit) : []), [eg])

  return (
    <div className="graph-page wide-page gx" onKeyDown={(e) => { if (e.key === 'Escape' && selected) setSelected(null) }}>
      <section className="hero-band" aria-labelledby="h-graph">
        <div className="page-in hero-in">
          <div className="hero-copy">
            <ol className="crumbs" aria-label="Vị trí">
              <li><Link href="/"><House aria-hidden="true" weight="fill" />Trang chủ</Link></li>
              <li><Link href="/nguon">Nguồn dữ liệu</Link></li>
              <li><span aria-current="page">Đồ thị</span></li>
            </ol>
            <h1 id="h-graph">Đồ thị dữ liệu liên kết</h1>
            <p className="hero-lede">Khám phá mối liên hệ giữa địa giới, thủ tục hành chính, cơ quan, giấy tờ và căn cứ pháp lý.</p>
          </div>
        </div>
      </section>

      <div className="page-in page-body gx-layout">
        <aside className="gx-left" aria-label="Chế độ xem, bộ lọc và thống kê">
          <section className="ge-card gx-side">
            <ul className="gx-modes" aria-label="Chế độ xem">
              {MODES.map(([m2, label, Icon]) => (
                <li key={m2}><button type="button" aria-pressed={mode === m2} onClick={() => setMode(m2)}><Icon aria-hidden="true" weight={mode === m2 ? 'fill' : 'regular'} />{label}</button></li>
              ))}
              <li><a href="#gx-analysis"><ChartBar aria-hidden="true" />Thống kê và phân tích</a></li>
            </ul>
            <fieldset className="gx-fields" disabled={mode === 'flow'}>
            <div className="gx-side-head">
              <h2 className="ge-title" id="gx-filter-h">Bộ lọc dữ liệu</h2>
              <button type="button" className="gx-reset" onClick={reset}><ArrowsCounterClockwise aria-hidden="true" />Đặt lại</button>
            </div>
            <ul className="gx-filters" aria-labelledby="gx-filter-h">
              {FILTERS.map((t) => {
                const Icon = kindIcon(t)
                return (
                  <li key={t}>
                    <label>
                      <span className="tile" data-tone={TYPE_TONE[t]} aria-hidden="true"><Icon weight="fill" /></span>
                      <span>{TYPE_LABEL[t]}</span>
                      <input type="checkbox" checked={kinds.has(t)} onChange={() => flip(t)} />
                    </label>
                  </li>
                )
              })}
              <li><label className="gx-check"><span>Hiện các điều luật</span><input type="checkbox" checked={articles} onChange={(e) => setArticles(e.target.checked)} /></label></li>
            </ul>
            <div className="gx-depth">
              <label htmlFor="gx-depth"><Graph aria-hidden="true" />Độ sâu liên kết <output htmlFor="gx-depth">{depth}</output></label>
              <input id="gx-depth" type="range" min={1} max={2} step={1} value={depth} aria-valuetext={depth === 1 ? 'Chỉ liên kết trực tiếp' : 'Thêm một bậc'} onChange={(e) => setDepth(Number(e.target.value))} />
              <p className="gx-depth-marks" aria-hidden="true"><span>1</span><span>2</span></p>
            </div>
            {mode === 'flow' && <p className="help-line gx-off">Bộ lọc và độ sâu dùng cho Khám phá đồ thị và Cây phân cấp.</p>}
            </fieldset>
          </section>
          {totals && (
            <section className="ge-card gx-quick" aria-labelledby="gx-quick-h">
              <h2 id="gx-quick-h" className="ge-title"><ChartBar aria-hidden="true" />Thống kê nhanh</h2>
              <ul>
                {[
                  ['area', totals.olds + totals.areas, 'Địa giới hành chính', `${totals.olds} cũ, ${totals.areas} mới`],
                  ['service', totals.services, 'Thủ tục hành chính', 'thủ tục mẫu'],
                  ['doc', totals.docs, 'Căn cứ pháp lý', `văn bản, ${totals.articles} điều`],
                  ['paper', totals.papers, 'Giấy tờ, biểu mẫu', 'loại giấy tờ'],
                ].map(([t, n, label, note]) => {
                  const Icon = kindIcon(t)
                  return (
                    <li key={t} data-tone={TYPE_TONE[t]}>
                      <Icon aria-hidden="true" weight="fill" />
                      <b>{n.toLocaleString('vi-VN')}</b>
                      <span>{label}</span>
                      <small>{note}</small>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </aside>

        <div className="gx-center">
          <div className="ge-card gx-toolbar">
            <form className="gx-search" role="search" onSubmit={(e) => { e.preventDefault(); show() }}>
              <label htmlFor="ward-name" className="visually-hidden">Tên phường/xã</label>
              <div className="find-bar graph-find">
                <MagnifyingGlass aria-hidden="true" />
                <input id="ward-name" value={query} maxLength={100} required autoComplete="off" placeholder="Tên phường/xã cũ hoặc mới" aria-describedby="ward-help" onChange={(e) => setQuery(e.target.value)} />
                <button type="submit" className="btn btn-primary" disabled={busy}>Xem</button>
              </div>
            </form>
            <a className="btn btn-line gx-ld" href="/id/graph.jsonld" download="graph.jsonld"><DownloadSimple aria-hidden="true" />Tải JSON-LD</a>
            <button type="button" className="btn btn-line gx-full" aria-label="Toàn màn hình" title="Toàn màn hình" onClick={() => cardRef.current?.requestFullscreen?.()}><ArrowsOut aria-hidden="true" /></button>
            <div className="gx-try">
              <span id="graph-try-label">Thử:</span>
              <ul className="suggest-chips" aria-labelledby="graph-try-label">
                {EXAMPLES.map((name) => <li key={name}><button type="button" className="chip suggest-chip" aria-pressed={shown === name} disabled={busy} onClick={() => show(name)}>{name}</button></li>)}
              </ul>
              <p className="help-line" id="ward-help">Gõ có dấu hay không dấu đều được.</p>
            </div>
          </div>

          {error && <ErrorBlock message={error} kept="Tên bạn nhập vẫn còn trong ô." onRetry={() => show()} />}
          {busy && !view && <div aria-busy="true" aria-label="Đang tải đồ thị"><Skeleton lines={1} height={480} /></div>}
          {empty && <p className="graph-status notice-card" role="status">Không tìm thấy phường/xã nào tên “{shown}”. Thử viết khác đi, hoặc chọn một tên ở mục “Thử”.</p>}
          {eg && (
            <section ref={cardRef} className="ge-card gx-graph" aria-labelledby="gx-graph-h">
              <p className="sr-only" aria-live="polite">{picked && `Đã chọn: ${picked}`}</p>
              <div className="gx-graph-head">
                <div>
                  <h2 id="gx-graph-h" className="ge-title">Đồ thị của “{shown}”</h2>
                  <p className="graph-status" role="status">
                    {view.total > view.shown
                      ? `Có ${view.total} tên khớp “${shown}”, đồ thị lấy ${view.shown} tên đầu. Gõ tên đầy đủ hơn để thu hẹp.`
                      : mode === 'flow' ? 'Các cột: phường/xã cũ, phường/xã mới, thủ tục, văn bản.'
                        : mode === 'tree' ? 'Chạm vào một dòng để xem cây của nó và chi tiết.' : 'Chạm vào một ô để đưa nó vào giữa và xem chi tiết.'}
                  </p>
                </div>
                {mode !== 'tree' && (
                  <div className="gx-segs" role="group" aria-label="Cách xếp">
                    <button type="button" aria-pressed={mode === 'radial' && !cluster} onClick={() => { setMode('radial'); setCluster(false) }}>Tổng quan</button>
                    <button type="button" aria-pressed={mode === 'radial' && cluster} onClick={() => { setMode('radial'); setCluster(true) }}>Theo cụm</button>
                    <button type="button" aria-pressed={mode === 'flow'} onClick={() => setMode('flow')}>Theo loại</button>
                  </div>
                )}
              </div>
              {hits.length > 1 && mode !== 'flow' && (
                <div className="gx-hits">
                  <span id="gx-hits-label">Các tên khớp ({hits.length}):</span>
                  <ul aria-labelledby="gx-hits-label">
                    {hits.map((n) => <li key={n.id}><button type="button" className="chip suggest-chip" aria-pressed={c === n.id} onClick={() => goTo(n.id)}>{n.district ? `${n.name}, ${n.district}` : n.name}</button></li>)}
                  </ul>
                </div>
              )}
              {mode === 'radial' && (
                <>
                  <label className="gx-find">
                    <MagnifyingGlass aria-hidden="true" />
                    <span className="visually-hidden">Tìm ô trong đồ thị</span>
                    <input type="search" value={find} maxLength={60} autoComplete="off" placeholder="Tìm ô trong đồ thị" onChange={(e) => setFind(e.target.value)} />
                  </label>
                  <RadialGraph eg={eg} center={c} ring={ring} depth={depth} cluster={cluster} types={types} selected={selected} onPick={pickBubble} onHome={() => { setCenter(null); setSelected(null) }} query={find} />
                </>
              )}
              {mode === 'flow' && (
                <div className="graph-panel">
                  <ColumnGraph key={shown} view={view} pinned={selected} onPin={(key) => setSelected((s) => (s === key ? null : key))} onUnpin={() => setSelected(null)} jump={jump} onJumped={() => setJump(null)} />
                </div>
              )}
              {mode === 'tree' && <GraphTree eg={eg} root={c} depth={depth} types={types} selected={selected} onPick={goTo} />}
            </section>
          )}
        </div>

        <aside className="gx-right" id="graph-detail" tabIndex={-1} aria-label="Chi tiết thực thể">
          {eg && <EntityPanel key={target?.id ?? selected} eg={eg} target={target} onPick={goTo} headingId="graph-detail-title" />}
        </aside>

        {eg && (
          <div className="gx-bottom">
            <section className="ge-card gx-analysis" id="gx-analysis" aria-labelledby="gx-analysis-h">
              <h2 id="gx-analysis-h" className="ge-title"><ChartBar aria-hidden="true" />Phân tích đồ thị</h2>
              <ul>
                <li data-tone="blue"><Graph aria-hidden="true" /><b>{degree}</b><span>Liên kết trực tiếp của tâm</span></li>
                <li data-tone="purple"><TreeStructure aria-hidden="true" /><b>{kindsNear}</b><span>Loại thực thể quanh tâm</span></li>
                <li data-tone="pink"><FlowArrow aria-hidden="true" /><b>{depth}</b><span>Bậc sâu đang xem</span></li>
                <li data-tone="amber"><MapPin aria-hidden="true" /><b>{eg.nodes.size}</b><span>Thực thể trong kết quả tìm</span></li>
              </ul>
            </section>
            <section className="ge-card gx-tips" aria-labelledby="gx-tips-h">
              <h2 id="gx-tips-h" className="ge-title"><Lightbulb aria-hidden="true" weight="fill" />Gợi ý khám phá</h2>
              <ul>
                <li><button type="button" data-tone="pink" onClick={() => setMode('flow')}><FlowArrow aria-hidden="true" /><span><b>Xem luồng xử lý</b> từ phường cũ tới văn bản</span><ArrowRight aria-hidden="true" /></button></li>
                <li><button type="button" data-tone="blue" onClick={() => setMode('tree')}><TreeStructure aria-hidden="true" /><span><b>Xem cây phân cấp</b> của {eg.nodes.get(c).name}</span><ArrowRight aria-hidden="true" /></button></li>
                {firstService && <li><button type="button" data-tone="purple" onClick={() => { setMode('radial'); setSelected(firstService.id); setCenter(firstService.id) }}><FileText aria-hidden="true" /><span><b>Khám phá thủ tục</b> {firstService.name}</span><ArrowRight aria-hidden="true" /></button></li>}
              </ul>
            </section>
          </div>
        )}
      </div>
    </div>
  )
}
