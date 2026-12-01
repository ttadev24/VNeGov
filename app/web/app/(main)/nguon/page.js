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
import { ArrowRight, CaretDown, CaretRight, Warning } from '@phosphor-icons/react'
import { Chip } from '../../../components/ui/Chip.js'
import Disclosure from '../../../components/answer/Disclosure.js'
import {
  claimFilters, crosswalkFilters, evidenceView, filterClaimGroups, filterCrosswalk, pageSummary, searchProcesses, toneMark,
} from '../../../lib/evidence.js'
import ErrorBlock from '../../../components/ui/ErrorBlock.js'
import Skeleton from '../../../components/ui/Skeleton.js'

const SECTIONS = [
  { id: 'bang-chung', label: 'Bằng chứng' },
  { id: 'doi-chieu', label: 'Đối chiếu Luật 2014 và 2026' },
  { id: 'quy-trinh', label: 'Quy trình nội bộ' },
  { id: 'can-xac-minh', label: 'Cần xác minh' },
]
const MORE = [
  { href: '/do-thi', label: 'Đồ thị phường, thủ tục, luật' },
  { href: '/id/graph.jsonld', label: 'Tải JSON-LD', download: 'graph.jsonld' },
]
const ALL = 'all'
const FAILED = 'Không tải được dữ liệu của phần này. Hãy thử lại sau ít phút.'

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

// Of these elements, the last that crosses a band near the top of the window is the one being read: when the end of one part and
// the heading of the next are both in the band, the reader has moved on. An observer, not a scroll listener (DESIGN.md, Sources
// page). With `keep`, the last part read stays marked while the band falls between two of them.
function useInView(ids, keep) {
  const [active, setActive] = useState(keep ? ids[0] : null)
  const key = ids.join(' ')
  useEffect(() => {
    if (!key) return undefined
    const els = key.split(' ').map((id) => document.getElementById(id)).filter(Boolean)
    const seen = new Map()
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(e.target, e.isIntersecting)
      const last = els.findLast((el) => seen.get(el))
      if (last) setActive(last.id)
      else if (!keep) setActive(null)
    }, { rootMargin: '-96px 0px -60% 0px' })
    for (const el of els) io.observe(el)
    return () => io.disconnect()
  }, [key, keep])
  return active
}

function contentsOf(sections, groups) {
  if (!sections) return SECTIONS.map((s) => ({ ...s, count: null, children: [] }))
  const counts = { 'bang-chung': groups.reduce((n, g) => n + g.claims.length, 0), 'doi-chieu': sections.crosswalk.length, 'quy-trinh': null, 'can-xac-minh': sections.verify.length }
  const children = {
    'bang-chung': groups.map((g) => ({ id: g.anchor, label: g.label, count: g.claims.length })),
    'quy-trinh': [
      { id: 'quy-trinh-tinh', label: 'So sánh giữa các tỉnh', count: sections.provinces.length },
      { id: 'quy-trinh-hcm', label: 'Quy trình của TP.HCM', count: sections.hcm.processes.length },
    ],
  }
  return SECTIONS.map((s) => ({ ...s, count: counts[s.id], children: children[s.id] ?? [] }))
}

const Count = ({ n }) => (n == null ? null : <span className="nguon-toc-count">{n}</span>)

// The one list behind the left column and the dialog: the four sections, the groups of each (shown where there is no right
// column), then the other open-data pages.
function TocList({ items, top, sub, onPick }) {
  return (
    <>
      <p className="nguon-toc-group">Nguồn dữ liệu</p>
      <ol className="nguon-toc-list">
        {items.map((i) => {
          const here = top === i.id
          return (
            <li key={i.id}>
              <a href={`#${i.id}`} aria-current={here ? 'location' : undefined} onClick={onPick}><span>{i.label}</span><Count n={i.count} /></a>
              {i.children.length > 0 && (
                <ol className="nguon-toc-sub">
                  {i.children.map((c) => (
                    <li key={c.id}>
                      <a href={`#${c.id}`} aria-current={here && sub === c.id ? 'true' : undefined} onClick={onPick}><span>{c.label}</span><Count n={c.count} /></a>
                    </li>
                  ))}
                </ol>
              )}
            </li>
          )
        })}
      </ol>
      <div className="nguon-toc-rule" aria-hidden="true" />
      <p className="nguon-toc-group">Dữ liệu mở</p>
      <ul className="nguon-toc-list">
        {MORE.map((m) => (
          <li key={m.href}>
            {m.download
              ? <a href={m.href} download={m.download}>{m.label}</a>
              : <Link href={m.href}>{m.label}</Link>}
          </li>
        ))}
      </ul>
    </>
  )
}

function useContents(items) {
  const top = useInView(items.map((i) => i.id), true)
  const sub = useInView(items.flatMap((i) => i.children.map((c) => c.id)), false)
  return { top, sub }
}

const Left = ({ items, top, sub }) => (
  <div className="nguon-left">
    <nav aria-label="Mục lục"><TocList items={items} top={top} sub={sub} /></nav>
  </div>
)

// Below 1024px and in Chữ lớn: one button under the top bar opens the list in a modal dialog, which keeps the focus inside, closes
// on Escape and gives the focus back to the button.
function TocBar({ items, top, sub }) {
  const box = useRef(null)
  const [open, setOpen] = useState(false)
  const here = items.find((i) => i.id === top)
  const show = () => {
    box.current.showModal()
    setOpen(true)
  }
  const shut = () => box.current.close()
  return (
    <div className="nguon-bar">
      <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={show}>
        <span>Mục lục</span>
        <span className="nguon-bar-here">{here?.label}</span>
        <CaretDown aria-hidden="true" weight="bold" />
      </button>
      <dialog ref={box} className="nguon-sheet" aria-labelledby="nguon-sheet-h" onClose={() => setOpen(false)}>
        <div className="nguon-sheet-head">
          <h2 id="nguon-sheet-h">Mục lục</h2>
          <button type="button" className="btn" onClick={shut}>Đóng</button>
        </div>
        <nav aria-label="Mục lục"><TocList items={items} top={top} sub={sub} onPick={shut} /></nav>
      </dialog>
    </div>
  )
}

// From 1280px: the groups of the section being read. A section without groups leaves the column empty.
function OnPage({ items, top, sub }) {
  const here = items.find((i) => i.id === top)
  return (
    <div className="nguon-onpage">
      {here?.children.length > 0 && (
        <nav aria-label="Trên trang này">
          <p className="nguon-onpage-title">Trên trang này</p>
          <ol>
            {here.children.map((c) => (
              <li key={c.id}><a href={`#${c.id}`} aria-current={sub === c.id ? 'true' : undefined}>{c.label}</a></li>
            ))}
          </ol>
        </nav>
      )}
    </div>
  )
}

function Summary({ view }) {
  if (view.status === 'loading') return <div className="nguon-summary-wait" aria-busy="true" aria-label="Đang tải tóm tắt"><Skeleton lines={1} height={104} /></div>
  if (view.status !== 'ready') return null
  return (
    <ul className="nguon-summary" aria-label="Tóm tắt">
      {pageSummary(view.sections).map((t) => (
        <li key={t.id}>
          <a className="nguon-tile" href={`#${t.id}`}>
            <span className="nguon-tile-count">{t.count}</span>
            <span className="nguon-tile-label">{t.label}</span>
            <span className="nguon-tile-detail">{t.detail}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}

function Filters({ label, filters, value, onChange, shown, noun }) {
  const total = filters[0].count
  return (
    <div className="nguon-filters">
      <div className="nguon-filter" role="group" aria-label={label}>
        {filters.map((f) => (
          <button key={f.key} type="button" aria-pressed={value === f.key} onClick={() => onChange(f.key)}>
            {f.label}<span className="nguon-filter-count">{f.count}</span>
          </button>
        ))}
      </div>
      <p className="doc-meta" role="status">{shown === total ? `Đang hiện cả ${total} ${noun}.` : `Đang hiện ${shown} trên ${total} ${noun}.`}</p>
    </div>
  )
}

function External({ doc, children }) {
  return (
    <a href={doc.url} target="_blank" rel="noopener noreferrer">
      <span>{children ?? `${doc.title}${doc.number ? ` ${doc.number}` : ''}`}<span aria-hidden="true"> ↗</span></span>
      <span className="sr-only"> (mở tab mới)</span>
    </a>
  )
}

function Section({ id, title, lead, view, first, children }) {
  return (
    <section id={id} className="nguon-section" aria-labelledby={`h-${id}`}>
      <h2 id={`h-${id}`} tabIndex={first ? -1 : undefined}>{title}</h2>
      <p className="lead">{lead}</p>
      {view.status === 'ready' && children(view.sections)}
      {view.status === 'loading' && <div aria-busy="true" aria-label={`Đang tải ${title}`}><Skeleton lines={3} /></div>}
      {view.status === 'empty' && <p className="status">Chưa có dữ liệu để hiển thị.</p>}
      {view.status === 'error' && <p className="error">{FAILED}</p>}
    </section>
  )
}

function Claim({ c }) {
  return (
    <li className="nguon-card nguon-claim">
      <div className="nguon-card-head">
        <h4>{c.fieldLabel}</h4>
        <ul className="chips"><Chip tone={c.chip.tone} mark={toneMark(c.chip.tone)}>{c.chip.label}</Chip></ul>
      </div>
      <p className="nguon-value">{c.value}</p>
      {c.conflicts.length > 0 && (
        <div className="nguon-conflict">
          <p className="nguon-label">Các nguồn nói khác</p>
          <ul className="nguon-other">
            {c.conflicts.map((x, i) => (
              <li key={i}>
                <p className="nguon-side-title"><External doc={x} /></p>
                <p className="nguon-text">{x.value}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      {c.note && <p className="doc-meta nguon-text">{c.note}</p>}
      <Disclosure title="Nguồn" count={c.sources.length}>
        <ul className="nguon-sources">
          {c.sources.map((s, i) => (
            <li key={i}>
              <External doc={s} />
              <p className="doc-meta">{s.locator}, đọc ngày {s.retrievedAt}</p>
              {s.quote === null
                ? <p className="doc-meta">Không trích nguyên văn: khẳng định về cả văn bản.</p>
                : <blockquote className="nguon-quote">{s.quote}</blockquote>}
            </li>
          ))}
        </ul>
      </Disclosure>
    </li>
  )
}

function Evidence({ all, groups, filter, onFilter }) {
  const filters = useMemo(() => claimFilters(all), [all])
  const shown = groups.reduce((n, g) => n + g.claims.length, 0)
  return (
    <>
      <Filters label="Lọc theo mức đối chiếu" filters={filters} value={filter} onChange={onFilter} shown={shown} noun="khẳng định" />
      {groups.map((g) => (
        <div key={g.subject} id={g.anchor} className="nguon-anchor">
          <h3 title={g.title}>{g.label}</h3>
          <ul className="nguon-list">{g.claims.map((c) => <Claim key={c.id} c={c} />)}</ul>
        </div>
      ))}
    </>
  )
}

const Quote = ({ title, quote }) => (
  <div>
    <p className="nguon-side-title">{title}</p>
    <blockquote className="nguon-quote">{quote}</blockquote>
  </div>
)

function CrosswalkRow({ r }) {
  return (
    <li className="nguon-card nguon-xw">
      <div className="nguon-card-head">
        <p className="nguon-xw-path">
          <span>Luật 2014, Điều <span className="nguon-mono">{r.from.article}</span></span>
          {r.to.length > 0 && (
            <>
              <ArrowRight className="nguon-xw-arrow" aria-hidden="true" weight="bold" />
              <span className="sr-only">thành</span>
              <span>Luật 2026, Điều <span className="nguon-mono">{r.to.map((t) => t.article).join(', ')}</span></span>
            </>
          )}
        </p>
        <ul className="chips">
          <Chip tone="muted" mark="↔">{r.change.label}</Chip>
          <Chip tone={r.confidence.tone} mark={toneMark(r.confidence.tone)}>{r.confidence.label}</Chip>
        </ul>
      </div>
      {r.same
        ? <Quote title="Cả hai luật" quote={r.from.quote} />
        : (
          <div className="nguon-sides">
            <div><Quote title={`Luật 2014, Điều ${r.from.article}`} quote={r.from.quote} /></div>
            <div>
              {r.to.map((t, i) => <Quote key={i} title={`Luật 2026, Điều ${t.article}`} quote={t.quote} />)}
              {!r.to.length && <p className="nguon-side-title">{r.change.key === 'bo' ? 'Luật 2026 không còn quy định này.' : 'Bảng này không chỉ ra điều tương ứng của Luật 2026.'}</p>}
            </div>
          </div>
        )}
      {r.note && <p className="doc-meta nguon-text">{r.note}</p>}
    </li>
  )
}

function Crosswalk({ rows }) {
  const [filter, setFilter] = useState(ALL)
  const filters = useMemo(() => crosswalkFilters(rows), [rows])
  const shown = filterCrosswalk(rows, filter)
  return (
    <>
      <Filters label="Lọc theo loại thay đổi" filters={filters} value={filter} onChange={setFilter} shown={shown.length} noun="điều" />
      <ul className="nguon-list">{shown.map((r) => <CrosswalkRow key={r.id} r={r} />)}</ul>
    </>
  )
}

// Long text folds into its own cell; the summary is the whole control, so it works with Enter and Space.
function StepText({ step }) {
  if (!step.clip.clipped) return <span className="nguon-text">{step.content}</span>
  return (
    <details className="nguon-clip">
      <summary>
        <span className="nguon-closed">{step.clip.short} <u>Xem đủ</u></span>
        <span className="nguon-opened"><u>Thu gọn</u></span>
      </summary>
      <span className="nguon-text">{step.content}</span>
    </details>
  )
}

// The hint shows below 1024px only, where a table can be wider than the screen; the caption inside names the table at every width.
function Scroll({ label, children }) {
  return (
    <>
      <p className="doc-meta nguon-hint">Kéo ngang để xem hết bảng.</p>
      <div className="nguon-scroll" role="region" aria-label={label} tabIndex={0}>{children}</div>
    </>
  )
}

function StepsTable({ steps, label }) {
  return (
    <Scroll label={label}>
      <table className="nguon-table">
        <caption>{label}</caption>
        <thead><tr><th scope="col">Bước</th><th scope="col">Việc</th><th scope="col">Người làm</th><th scope="col">Thời gian</th></tr></thead>
        <tbody>
          {steps.map((s, i) => (
            <tr key={i}>
              <th scope="row" className="nguon-no">{s.no}</th>
              <td><StepText step={s} /></td>
              <td className="nguon-text">{s.role}</td>
              <td className="nguon-text">{s.time}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Scroll>
  )
}

const Total = ({ total }) => <>{total.text}{total.by && <span className="doc-meta"> ({total.by})</span>}</>

// A province or a TP.HCM process opens like a folded group: the row names it, with its document and size beside the name.
function FoldRow({ title, meta }) {
  return (
    <summary>
      <CaretRight className="fold-caret" aria-hidden="true" weight="bold" />
      <span className="nguon-row-title">{title}</span>
      <span className="nguon-row-meta">{meta}</span>
    </summary>
  )
}

function Province({ p }) {
  return (
    <li>
      <details className="nguon-province" open={!p.found || undefined}>
        <FoldRow title={p.name} meta={p.found ? `${p.document.number}, ${p.stepCount} bước` : p.statusText} />
        {p.found && (
          <>
            <p className="doc-meta">
              <External doc={p.document}>{p.document.number}</External> · {p.document.issuer}, ngày {p.document.date}
            </p>
            <StepsTable steps={p.steps} label={`Các bước của ${p.name}`} />
          </>
        )}
        <p className="nguon-text">{p.note}</p>
      </details>
    </li>
  )
}

function Comparison({ rows }) {
  const label = 'So sánh quy trình nội bộ của thủ tục 2.000635 giữa các tỉnh'
  return (
    <div id="quy-trinh-tinh" className="nguon-anchor">
      <h3>So sánh giữa các tỉnh</h3>
      <p className="doc-meta">Cùng thủ tục 2.000635, mỗi tỉnh theo văn bản của mình.</p>
      <Scroll label={label}>
        <table className="nguon-table">
          <caption>{label}</caption>
          <thead><tr><th scope="col">Tỉnh</th><th scope="col">Văn bản</th><th scope="col">Thời điểm</th><th scope="col">Số bước</th><th scope="col">Tổng giờ</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row">{r.name}</th>
                <td>{r.found ? <External doc={r.document}>{r.document.number}</External> : <span className="nguon-gap">không tìm thấy văn bản</span>}</td>
                <td>
                  {r.restructure
                    ? <ul className="chips"><Chip tone={r.restructure.tone} mark={toneMark(r.restructure.tone)}>{r.restructure.label}</Chip></ul>
                    : !r.found && <span className="nguon-text">Chưa có số liệu</span>}
                </td>
                <td>{r.found ? r.stepCount : <span className="nguon-text">Chưa có số liệu</span>}</td>
                <td>{r.found ? <Total total={r.total} /> : <span className="nguon-text">Chưa có số liệu</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
      <p className="nguon-label">Các bước của từng tỉnh</p>
      <ul className="nguon-list nguon-folds">{rows.map((p) => <Province key={p.id} p={p} />)}</ul>
    </div>
  )
}

function Process({ p }) {
  // Opened on demand: 55 processes hold some five hundred step rows, which the page does not build before they are wanted.
  const [open, setOpen] = useState(false)
  return (
    <li>
      <details className="nguon-province" onToggle={(e) => setOpen(e.currentTarget.open)}>
        <FoldRow title={p.name} meta={`${p.stt}, mã ${p.code}`} />
        {open && (
          <>
            <dl className="details nguon-dl">
              <dt>Hình thức</dt><dd className="nguon-text">{p.form}</dd>
              <dt>Thời hạn</dt><dd className="nguon-text">{p.deadline}</dd>
              <dt>Phí</dt><dd className="nguon-text">{p.fee}</dd>
            </dl>
            {p.branches.map((b, i) => (
              <div key={i}>
                {b.name && <h4>{b.name}</h4>}
                <p>Tổng: <Total total={b.total} /></p>
                <StepsTable steps={b.steps} label={`Các bước${b.name ? `: ${b.name}` : ''} của ${p.code}`} />
                {b.note && <p className="doc-meta nguon-text">{b.note}</p>}
              </div>
            ))}
          </>
        )}
      </details>
    </li>
  )
}

function Hcm({ hcm }) {
  const [query, setQuery] = useState('')
  const found = useMemo(() => searchProcesses(hcm.processes, query), [hcm, query])
  return (
    <div id="quy-trinh-hcm" className="nguon-anchor">
      <h3>Quy trình của TP.HCM</h3>
      <p className="doc-meta"><External doc={hcm.source}>{hcm.source.number}</External> · {hcm.source.issuer}, ngày {hcm.source.date}</p>
      <div className="nguon-search">
        <label htmlFor="nguon-q">Tìm quy trình</label>
        <input id="nguon-q" type="search" value={query} autoComplete="off" maxLength={100} onChange={(e) => setQuery(e.target.value)} />
        <p className="doc-meta" role="status">
          {found.length ? `Tìm thấy ${found.length} trên ${hcm.processes.length} quy trình.` : `Không có quy trình nào khớp “${query.trim()}”.`}
        </p>
      </div>
      {found.length > 0 && <ul className="nguon-list nguon-folds">{found.map((p) => <Process key={`${p.stt}-${p.code}`} p={p} />)}</ul>}
    </div>
  )
}

function Verify({ items }) {
  return (
    <ol className="nguon-list nguon-verify">
      {items.map((v, i) => (
        <li key={v.id} className="nguon-card">
          <span className="nguon-verify-no" aria-hidden="true">{i + 1}</span>
          <div>
            <h3>{v.question}</h3>
            <p className="nguon-text"><strong>Vì sao:</strong> {v.why}</p>
            <p className="nguon-label">Nguồn</p>
            <ul className="nguon-sources">{v.sources.map((d, j) => <li key={j}><External doc={d} /></li>)}</ul>
          </div>
        </li>
      ))}
    </ol>
  )
}

export default function SourcesPage() {
  const [view, retry] = useEvidence()
  const [claimFilter, setClaimFilter] = useState(ALL)
  const sections = view.status === 'ready' ? view.sections : null
  const groups = useMemo(() => (sections ? filterClaimGroups(sections.claimGroups, claimFilter) : []), [sections, claimFilter])
  const shared = { view }
  const items = contentsOf(sections, groups)
  const spy = useContents(items)
  return (
    <div className="nguon-page">
      <div className="nguon-main">
        <div className="nguon-head">
          <h1 id="h-nguon">Nguồn dữ liệu</h1>
          <p className="nguon-banner"><Warning aria-hidden="true" weight="bold" /> Chưa có người có chuyên môn pháp lý rà dữ liệu này.</p>
          <p className="lead">Dữ liệu pháp lý của VNeGov lấy từ đâu và đã đối chiếu đến đâu. Mỗi khẳng định đi kèm văn bản gốc để bạn tự kiểm tra.</p>
          {view.status === 'error' && <ErrorBlock message="Không tải được dữ liệu nguồn." kept={null} onRetry={() => { document.getElementById('h-bang-chung')?.focus(); retry() }} />}
          <Summary view={view} />
        </div>
        <TocBar items={items} {...spy} />
        <div className="nguon-body">
          <Section id="bang-chung" title="Bằng chứng" lead="Từng khẳng định về thủ tục và luật, mức đã đối chiếu và văn bản nguyên văn làm căn cứ." first {...shared}>
            {(s) => <Evidence all={s.claimGroups} groups={groups} filter={claimFilter} onFilter={setClaimFilter} />}
          </Section>
          <Section id="doi-chieu" title="Đối chiếu Luật 2014 và 2026" lead="Điều của Luật Hộ tịch 2014 và điều tương ứng của Luật Hộ tịch 2026, kèm loại thay đổi." {...shared}>
            {(s) => <Crosswalk rows={s.crosswalk} />}
          </Section>
          <Section id="quy-trinh" title="Quy trình nội bộ" lead="Quy trình nội bộ giải quyết thủ tục 2.000635 ở các tỉnh, và các quy trình của TP.HCM." {...shared}>
            {(s) => (
              <>
                <Comparison rows={s.provinces} />
                <Hcm hcm={s.hcm} />
              </>
            )}
          </Section>
          <Section id="can-xac-minh" title="Cần xác minh" lead="Những điểm chỉ người có chuyên môn pháp lý mới kết luận được." {...shared}>
            {(s) => <Verify items={s.verify} />}
          </Section>
        </div>
        <OnPage items={items} {...spy} />
      </div>
      <Left items={items} {...spy} />
    </div>
  )
}
