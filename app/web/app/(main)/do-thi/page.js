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
import { linkedGraph } from '../../../lib/api.js'
import { citationHref, wardChain } from '../../../lib/helpers.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import ErrorBlock from '../../../components/ui/ErrorBlock.js'

const HEADINGS = ['Phường/xã cũ', 'Phường/xã mới', 'Thủ tục', 'Điều luật']
const COL_W = 210
const GAP = 60
// A node is a 44px target (DESIGN.md section 7): the drawing is never shrunk below its own width, it scrolls sideways instead.
const ROW_H = 56
const NODE_H = 44
const TOP = 30
const MAX_CHARS = 26
const short = (s) => (s.length > MAX_CHARS ? `${s.slice(0, MAX_CHARS - 1)}…` : s)

function layoutOf(chain) {
  if (!chain) return null
  const rows = Math.max(1, ...chain.columns.map((c) => c.length))
  const height = TOP + rows * ROW_H
  const at = new Map()
  const columns = chain.columns.map((col, c) => {
    return col.map((n, r) => {
      const node = { ...n, x: c * (COL_W + GAP), y: TOP + r * ROW_H, href: citationHref(n.id) }
      at.set(n.id, node)
      return node
    })
  })
  const edges = chain.edges.map(([a, b]) => [at.get(a), at.get(b)]).filter(([a, b]) => a && b).map(([a, b]) => {
    const [x1, y1, x2, y2] = [a.x + COL_W, a.y + NODE_H / 2, b.x, b.y + NODE_H / 2]
    return `M${x1},${y1} C${x1 + GAP / 2},${y1} ${x2 - GAP / 2},${y2} ${x2},${y2}`
  })
  return { width: 4 * COL_W + 3 * GAP, height, columns, edges }
}

export default function GraphPage() {
  const [query, setQuery] = useState('Phú Cường')
  const [shown, setShown] = useState('')
  const [chain, setChain] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function show(e) {
    e?.preventDefault()
    setError('')
    setBusy(true)
    try {
      setChain(wardChain(await linkedGraph(), query))
      setShown(query)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => { show() }, []) // the prefilled example is shown on open

  const layout = useMemo(() => layoutOf(chain), [chain])
  const empty = chain && !chain.columns[1].length

  return (
    <section className="graph-page" aria-labelledby="h-graph">
      <h1 id="h-graph">Đồ thị: từ phường cũ đến căn cứ pháp lý</h1>
      <p className="lead">Nhập tên phường/xã cũ hoặc mới. Sơ đồ đi từ đơn vị cũ, qua phường/xã mới, đến các thủ tục áp dụng và Điều luật làm căn cứ.</p>
      <form className="ask-form" onSubmit={show}>
        <label htmlFor="ward-name">Tên phường/xã</label>
        <div className="ask-line">
          <input id="ward-name" value={query} maxLength={100} required autoComplete="off" onChange={(e) => setQuery(e.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={busy || !query.trim()}>Xem</button>
        </div>
      </form>
      <p><a className="graph-download" href="/id/graph.jsonld" download="graph.jsonld">Tải JSON-LD</a> (toàn bộ đồ thị, dùng lại được theo schema.org)</p>
      {error && <ErrorBlock message={error} kept="Tên bạn nhập vẫn còn trong ô." onRetry={show} />}
      {busy && <div aria-busy="true" aria-label="Đang tải đồ thị"><Skeleton lines={1} height={320} /></div>}
      {empty ? (
        <p role="status">Không tìm thấy phường/xã nào tên “{shown}”.</p>
      ) : layout && (
        <div className="graph-scroll">
          <svg viewBox={`0 0 ${layout.width} ${layout.height}`} className="graph" style={{ minWidth: layout.width }} role="group" aria-label="Sơ đồ liên kết">
            {HEADINGS.map((h, c) => <text key={h} className="graph-heading" x={c * (COL_W + GAP)} y="16">{h}</text>)}
            {layout.edges.map((d, i) => <path key={i} d={d} className="graph-edge" />)}
            {layout.columns.map((col, c) => col.map((n) => (
              <a key={n.id} href={n.href ?? undefined} className="graph-node" data-col={c}>
                <title>{`${n.name}${n.note ? ` (${n.note})` : ''}`}</title>
                <rect x={n.x} y={n.y} width={COL_W} height={NODE_H} rx="10" />
                <text x={n.x + 8} y={n.y + (n.note ? 18 : 27)}>{short(n.name)}</text>
                {n.note && <text className="graph-note" x={n.x + 8} y={n.y + 35}>{short(n.note)}</text>}
              </a>
            )))}
          </svg>
        </div>
      )}
    </section>
  )
}
