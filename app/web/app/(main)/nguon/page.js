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
import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowRight, Bank, ClipboardText, Copy, DownloadSimple, FileText, GearSix, Graph, House, MapTrifold, Scales, ShieldCheck, Warning } from '@phosphor-icons/react'
import { evidenceView, pageSummary } from '../../../lib/evidence.js'
import ErrorBlock from '../../../components/ui/ErrorBlock.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import SourceDetail from '../../../components/nguon/SourceDetail.js'
import { SOURCES, SUMMARY_HREF, movedAnchor, sourceById, sourceHref, tabOf } from '../../../lib/sources.js'

// A request that failed, answered with something else than JSON, or answered in a shape the page cannot show, all end as
// status 'error'. Only aborting (the page was left) is not an outcome.
async function fetchView(signal) {
  const res = await fetch('/public/evidence', { signal, headers: { Accept: 'application/json' } })
  if (!res.ok) return { status: 'error', reason: `HTTP ${res.status}` }
  if (!res.headers.get('content-type')?.includes('json')) return { status: 'error', reason: 'the answer is not JSON' }
  let body
  try {
    body = await res.json()
  } catch (e) {
    return { status: 'error', reason: `the answer is not valid JSON: ${e.message}` }
  }
  return evidenceView(body)
}

function useEvidence() {
  const [view, setView] = useState({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const ctl = new AbortController()
    setView({ status: 'loading' })
    fetchView(ctl.signal).then(
      (v) => {
        if (ctl.signal.aborted) return
        if (v.status === 'error') console.error('nguon:', v.reason)
        setView(v)
      },
      (e) => {
        if (ctl.signal.aborted) return
        console.error('nguon:', e)
        setView({ status: 'error', reason: e.message })
      },
    )
    return () => ctl.abort()
  }, [attempt])
  return [view, () => setAttempt((n) => n + 1)]
}


const TILE_LOOK = {
  'bang-chung': { Icon: ShieldCheck, tone: 'blue' },
  'doi-chieu': { Icon: Scales, tone: 'amber' },
  'quy-trinh': { Icon: GearSix, tone: 'purple' },
  'can-xac-minh': { Icon: Warning, tone: 'pink' },
}

function TileIcon({ id }) {
  const { Icon, tone } = TILE_LOOK[id] ?? { Icon: FileText, tone: 'blue' }
  return <span className="tile nguon-tile-icon" data-tone={tone} aria-hidden="true"><Icon /></span>
}

const SOURCE_ICONS = { 'dia-gioi': MapTrifold, 'van-ban': Scales, 'thu-tuc': ClipboardText, 'quy-trinh': GearSix }

function CatalogRow({ row }) {
  const Icon = SOURCE_ICONS[row.id]
  return (
    <tr>
      <th scope="row">
        <span className="nguon-cat-name">
          <span className="tile" data-tone={row.tone} aria-hidden="true"><Icon /></span>
          <span><b>{row.title}</b><span>{row.text}</span></span>
        </span>
      </th>
      <td>{row.scope}</td>
      <td><span className="chip" data-tone={row.chip.tone}>{row.chip.label}</span><span className="nguon-cat-note">{row.note}</span></td>
      <td className="nguon-cat-go"><Link href={sourceHref(row.id)} title="Xem chi tiết"><span className="visually-hidden">Chi tiết {row.title}</span><ArrowRight aria-hidden="true" /></Link></td>
    </tr>
  )
}

function Catalog() {
  return (
    <section className="nguon-catalog" aria-labelledby="h-catalog">
      <h2 id="h-catalog" className="sec-title">Danh mục nguồn dữ liệu</h2>
      <div className="nguon-cat-card">
        <table className="nguon-cat">
          <caption className="visually-hidden">Các nguồn dữ liệu của VNeGov</caption>
          <thead><tr><th scope="col">Nguồn dữ liệu</th><th scope="col">Phạm vi</th><th scope="col">Giấy phép, trạng thái</th><th scope="col">Chi tiết</th></tr></thead>
          <tbody>{SOURCES.map((row) => <CatalogRow key={row.id} row={row} />)}</tbody>
        </table>
      </div>
    </section>
  )
}

const GRAPH_PATH = '/id/graph.jsonld'

function OpenData() {
  const [copied, setCopied] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(GRAPH_PATH, location.href).href)
      setCopied('Đã chép đường dẫn.')
    } catch (e) {
      console.error('nguon: copy failed', e)
      setCopied('Không chép được, hãy chép tay.')
    }
  }
  return (
    <section className="nguon-side-card" aria-labelledby="h-open">
      <h2 id="h-open">Dữ liệu mở liên kết</h2>
      <p>Dữ liệu có cấu trúc (JSON-LD) mô tả thủ tục, văn bản, phường, xã và mối liên kết giữa chúng.</p>
      <div className="nguon-net" aria-hidden="true">
        <span className="tile" data-tone="purple"><FileText /></span>
        <span className="tile" data-tone="amber"><Scales /></span>
        <span className="tile nguon-net-hub" data-tone="pink"><Bank /></span>
        <span className="tile" data-tone="green"><ClipboardText /></span>
        <span className="tile" data-tone="blue"><MapTrifold /></span>
      </div>
      <div className="nguon-path">
        <code>{GRAPH_PATH}</code>
        <button type="button" className="btn btn-sm btn-ghost" onClick={copy}><Copy aria-hidden="true" /><span className="visually-hidden">Chép đường dẫn</span></button>
      </div>
      <p className="doc-meta" role="status">{copied}</p>
      <div className="nguon-side-actions">
        <Link className="btn btn-primary" href="/do-thi"><Graph aria-hidden="true" />Khám phá đồ thị</Link>
        <a className="btn btn-line" href={GRAPH_PATH} download="graph.jsonld"><DownloadSimple aria-hidden="true" />Tải JSON-LD</a>
      </div>
    </section>
  )
}

function Trust() {
  return (
    <section className="nguon-side-card" aria-labelledby="h-trust">
      <h2 id="h-trust">Minh bạch và kiểm chứng</h2>
      <p className="nguon-banner"><Warning aria-hidden="true" weight="bold" /> Chưa có người có chuyên môn pháp lý rà dữ liệu này.</p>
      <p>Mỗi khẳng định đi kèm văn bản gốc để bạn tự kiểm tra.</p>
      <Link className="nguon-side-link" href={SUMMARY_HREF['can-xac-minh']}>Xem các điểm cần xác minh<ArrowRight aria-hidden="true" /></Link>
    </section>
  )
}

function Summary({ view }) {
  if (view.status === 'loading') return <div className="nguon-summary-wait" aria-busy="true" aria-label="Đang tải tóm tắt"><Skeleton lines={1} height={104} /></div>
  if (view.status !== 'ready') return null
  return (
    <ul className="nguon-summary" aria-label="Tóm tắt">
      {pageSummary(view.sections).map((t) => (
        <li key={t.id}>
          <Link className="nguon-tile" href={SUMMARY_HREF[t.id]}>
            <TileIcon id={t.id} />
            <span className="nguon-tile-count">{t.count}</span>
            <span className="nguon-tile-label">{t.label}</span>
            <span className="nguon-tile-detail">{t.detail}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export default function SourcesPage() {
  return (
    <Suspense fallback={null}>
      <Sources />
    </Suspense>
  )
}


function Sources() {
  const params = useSearchParams()
  const router = useRouter()
  const source = sourceById(params.get('id'))
  const [view, retry] = useEvidence()
  // A link to a part of this page from before the evidence moved to the source pages lands on the tab that holds it now.
  useEffect(() => {
    const moved = source ? null : movedAnchor(window.location.hash)
    if (moved) router.replace(moved)
  }, [source, router])
  if (source) return <SourceDetail source={source} tab={tabOf(source.id, params.get('tab'))} view={view} retry={retry} icons={SOURCE_ICONS} />
  return (
    <div className="wide-page nguon-wide">
      <div className="hero-band">
        <div className="page-in hero-in">
          <div className="hero-copy">
            <ol className="crumbs" aria-label="Vị trí">
              <li><Link href="/"><House aria-hidden="true" weight="fill" />Trang chủ</Link></li>
              <li><span aria-current="page">Nguồn dữ liệu</span></li>
            </ol>
            <h1 id="h-nguon" tabIndex={-1}>Nguồn dữ liệu minh bạch</h1>
            <p className="hero-lede">Dữ liệu pháp lý của VNeGov lấy từ đâu và đã đối chiếu đến đâu. Mỗi khẳng định đi kèm văn bản gốc để bạn tự kiểm tra.</p>
          </div>
        </div>
      </div>
      <div className="page-in page-body nguon-top">
        {view.status === 'error' && <ErrorBlock message="Không tải được dữ liệu nguồn." kept={null} onRetry={() => { document.getElementById('h-nguon')?.focus(); retry() }} />}
        <Summary view={view} />
        <div className="nguon-split">
          <Catalog />
          <div className="nguon-side">
            <OpenData />
            <Trust />
          </div>
        </div>
      </div>
    </div>
  )
}
