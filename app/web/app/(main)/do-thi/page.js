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
'use client'
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, CaretRight } from '@phosphor-icons/react'
import { linkedGraph } from '../../../lib/api.js'
import { wardView } from '../../../lib/helpers.js'
import { Chip } from '../../../components/ui/Chip.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import ErrorBlock from '../../../components/ui/ErrorBlock.js'

// Names from the data: an old ward, an old ward split in two, a new ward, and a name many old wards share.
const EXAMPLES = ['Phú Cường', 'An Lập', 'Thủ Dầu Một', 'Phường 1']
const FIRST_CARDS = 4

function Path({ counts }) {
  const steps = [
    { href: '#graph-wards', n: counts.olds, label: 'phường/xã cũ' },
    { href: '#graph-wards', n: counts.areas, label: 'phường/xã mới' },
    { href: '#graph-services', n: counts.services, label: 'thủ tục' },
    { href: '#graph-services', n: counts.articles, label: `điều luật, ${counts.documents} văn bản` },
  ]
  return (
    <ol className="graph-flow" aria-label="Đường đi từ phường cũ đến căn cứ">
      {steps.map((s, i) => (
        <li key={s.label}>
          <a href={s.href}><span className="graph-flow-n">{s.n}</span> {s.label}</a>
          {i < steps.length - 1 && <ArrowRight className="graph-flow-arrow" aria-hidden="true" weight="bold" />}
        </li>
      ))}
    </ol>
  )
}

function Merge({ m }) {
  return (
    <li className="graph-merge">
      <div className="graph-olds">
        <p className="graph-col-label">Phường/xã cũ ({m.olds.length})</p>
        {m.olds.length
          ? (
            <ul>
              {m.olds.map((o) => (
                <li key={o.id} data-hit={o.hit || undefined}>
                  <a href={o.href ?? undefined}>{o.name}</a>
                  {o.district && <span className="graph-district">{o.district}</span>}
                  {(o.hit || o.splitInto > 1) && (
                    <ul className="chips">
                      {o.hit && <Chip tone="info" mark="✓">Tên bạn tìm</Chip>}
                      {o.splitInto > 1 && <Chip tone="warn" mark="!">{`Tách vào ${o.splitInto} phường/xã mới`}</Chip>}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )
          : <p className="graph-district">Dữ liệu không ghi phường/xã cũ nào.</p>}
      </div>
      <ArrowRight className="graph-merge-arrow" aria-hidden="true" weight="bold" />
      <div className="graph-new" data-hit={m.area.hit || undefined}>
        <p className="graph-col-label">Nay là</p>
        <a className="graph-new-name" href={m.area.href ?? undefined}>{m.area.name}</a>
        {m.area.code && <p className="graph-district">Mã <span className="graph-mono">{m.area.code}</span></p>}
        {m.area.hit && <ul className="chips"><Chip tone="info" mark="✓">Tên bạn tìm</Chip></ul>}
      </div>
    </li>
  )
}

function Wards({ merges }) {
  const [all, setAll] = useState(false)
  const shown = all ? merges : merges.slice(0, FIRST_CARDS)
  const more = merges.length - FIRST_CARDS
  return (
    <section id="graph-wards" className="graph-part" aria-labelledby="h-graph-wards">
      <h2 id="h-graph-wards">Phường/xã cũ nay thuộc đâu</h2>
      <ul className="graph-merges">{shown.map((m) => <Merge key={m.area.id} m={m} />)}</ul>
      {more > 0 && (
        <button type="button" className="btn" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? 'Thu gọn' : `Xem thêm ${more} phường/xã mới`}
        </button>
      )}
    </section>
  )
}

function Service({ s, open, onToggle }) {
  return (
    <li>
      <details className="graph-service" open={open} onToggle={(e) => onToggle(s.id, e.currentTarget.open)}>
        <summary>
          <CaretRight className="fold-caret" aria-hidden="true" weight="bold" />
          <span className="graph-service-name">{s.name}</span>
          <span className="graph-service-meta"><span className="graph-mono">{s.code}</span>, {s.articleCount} điều luật, {s.documents.length} văn bản</span>
        </summary>
        <div className="graph-service-body">
          {s.href && <p><a className="graph-link" href={s.href}>Xem thủ tục {s.code}</a></p>}
          {s.documents.map((d) => (
            <div key={d.id} className="graph-doc">
              <p className="graph-doc-head"><span className="graph-mono">{d.code}</span>{d.title && <span className="graph-doc-title">{d.title}</span>}</p>
              <ul>{d.articles.map((a) => <li key={a.id}><a className="graph-link" href={a.href ?? undefined}>{a.name}</a></li>)}</ul>
            </div>
          ))}
        </div>
      </details>
    </li>
  )
}

function Services({ services }) {
  const [open, setOpen] = useState(() => new Set())
  const allOpen = open.size === services.length
  const toggle = (id, isOpen) => setOpen((prev) => {
    if (prev.has(id) === isOpen) return prev
    const next = new Set(prev)
    if (isOpen) next.add(id)
    else next.delete(id)
    return next
  })
  return (
    <section id="graph-services" className="graph-part" aria-labelledby="h-graph-services">
      <h2 id="h-graph-services">Thủ tục và căn cứ pháp lý</h2>
      <p className="lead">{services.length} thủ tục dưới đây áp dụng ở mọi phường/xã của TP.HCM. Mở từng thủ tục để xem điều luật làm căn cứ.</p>
      <button type="button" className="btn btn-ghost graph-all" onClick={() => setOpen(allOpen ? new Set() : new Set(services.map((s) => s.id)))}>
        {allOpen ? 'Thu gọn tất cả' : 'Mở tất cả'}
      </button>
      <ul className="graph-services">{services.map((s) => <Service key={s.id} s={s} open={open.has(s.id)} onToggle={toggle} />)}</ul>
    </section>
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
      <p className="lead">Nhập tên phường/xã cũ hoặc mới để xem nay thuộc đâu, các thủ tục áp dụng và điều luật làm căn cứ.</p>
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
      {busy && !view && (
        <div className="graph-wait" aria-busy="true" aria-label="Đang tải đồ thị"><Skeleton lines={1} height={56} /><Skeleton lines={2} height={136} /></div>
      )}
      {empty && <p className="graph-status" role="status">Không tìm thấy phường/xã nào tên “{shown}”. Thử viết khác đi, hoặc chọn một tên ở mục “Thử”.</p>}
      {view && !empty && (
        <div className="graph-result">
          <p className="graph-status" role="status">
            {view.total > view.shown
              ? `Có ${view.total} tên khớp “${shown}”, trang lấy ${view.shown} tên đầu. Gõ tên đầy đủ hơn để thu hẹp.`
              : `Kết quả cho “${shown}”.`}
          </p>
          <Path counts={view.counts} />
          <Wards key={shown} merges={view.merges} />
          <Services services={view.services} />
        </div>
      )}
      <p className="graph-download-line"><a className="graph-download" href="/id/graph.jsonld" download="graph.jsonld">Tải JSON-LD</a> (toàn bộ đồ thị, dùng lại được theo schema.org)</p>
    </section>
  )
}
