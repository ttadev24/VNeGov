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
import { useMemo, useState } from 'react'
import { ArrowRight, CaretRight } from '@phosphor-icons/react'
import { Chip } from '../ui/Chip.js'
import Disclosure from '../answer/Disclosure.js'
import { claimFilters, crosswalkFilters, filterClaimGroups, filterCrosswalk, searchProcesses, toneMark } from '../../lib/evidence.js'
import Skeleton from '../ui/Skeleton.js'

// The parts of the evidence a source page shows in its tabs (DESIGN.md section 5, Sources page): the claims with their filter, the
// crosswalk of Luật Hộ tịch 2014 and 2026, the internal processes and the open points.
const ALL = 'all'
const FAILED = 'Không tải được dữ liệu của phần này. Hãy thử lại sau ít phút.'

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

export function Section({ id, title, lead, view, first, children }) {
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

export function Evidence({ all }) {
  const [filter, setFilter] = useState(ALL)
  const filters = useMemo(() => claimFilters(all), [all])
  const groups = useMemo(() => filterClaimGroups(all, filter), [all, filter])
  const shown = groups.reduce((n, g) => n + g.claims.length, 0)
  return (
    <>
      <Filters label="Lọc theo mức đối chiếu" filters={filters} value={filter} onChange={setFilter} shown={shown} noun="khẳng định" />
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

export function Crosswalk({ rows }) {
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

export function Comparison({ rows }) {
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

export function Hcm({ hcm }) {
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

// `start` numbers the points on from an earlier list of the same tab.
export function Verify({ items, start = 0 }) {
  return (
    <ol className="nguon-list nguon-verify" start={start + 1}>
      {items.map((v, i) => (
        <li key={v.id} className="nguon-card">
          <span className="nguon-verify-no" aria-hidden="true">{start + i + 1}</span>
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
