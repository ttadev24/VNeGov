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
import { Chip } from '../../../components/ui/Chip.js'
import { evidenceView, searchProcesses, toneMark } from '../../../lib/evidence.js'
import Skeleton from '../../../components/ui/Skeleton.js'

const SECTIONS = [
  ['bang-chung', 'Bằng chứng'],
  ['doi-chieu', 'Đối chiếu Luật 2014 → 2026'],
  ['quy-trinh', 'Quy trình nội bộ'],
  ['can-xac-minh', 'Cần xác minh'],
]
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

const Mark = ({ tone }) => <span aria-hidden="true">{toneMark(tone)}</span>

function External({ doc, children }) {
  return (
    <a href={doc.url} target="_blank" rel="noopener noreferrer">
      <span>{children ?? `${doc.title}${doc.number ? ` ${doc.number}` : ''}`}<span aria-hidden="true"> ↗</span></span>
      <span className="sr-only"> (mở tab mới)</span>
    </a>
  )
}

function Section({ id, title, lead, view, retry, first, children }) {
  return (
    <section id={id} className="nguon-section" aria-labelledby={`h-${id}`}>
      <h3 id={`h-${id}`} tabIndex={first ? -1 : undefined}>{title}</h3>
      <p className="lead">{lead}</p>
      {view.status === 'ready' && children(view.sections)}
      {view.status === 'loading' && <div aria-busy="true" aria-label={`Đang tải ${title}`}><Skeleton lines={3} /></div>}
      {view.status === 'empty' && <p className="status">Chưa có dữ liệu để hiển thị.</p>}
      {view.status === 'error' && (
        <>
          <p className="error">{FAILED}</p>
          {first && <button type="button" className="btn" onClick={() => { document.getElementById(`h-${id}`).focus(); retry() }}>Thử lại</button>}
        </>
      )}
    </section>
  )
}

function Claim({ c }) {
  return (
    <li className="nguon-card nguon-claim">
      <h5>{c.fieldLabel}</h5>
      <ul className="chips nguon-chips"><Chip tone={c.chip.tone} mark={toneMark(c.chip.tone)}>{c.chip.label}</Chip></ul>
      <p className="nguon-text">{c.value}</p>
      <p className="nguon-label">Nguồn</p>
      <ul className="nguon-sources">
        {c.sources.map((s, i) => (
          <li key={i}>
            <External doc={s} />
            <span className="doc-meta"> · {s.locator} · đọc ngày {s.retrievedAt}</span>
            {s.quote === null
              ? <p className="doc-meta">Không trích nguyên văn: khẳng định về cả văn bản.</p>
              : <blockquote className="nguon-quote">{s.quote}</blockquote>}
          </li>
        ))}
      </ul>
      {c.conflicts.length > 0 && (
        <>
          <p className="nguon-label">Các nguồn nói khác</p>
          <div className="nguon-sides">
            <div>
              <p className="nguon-side-title">Giá trị của ta</p>
              <p className="nguon-text">{c.value}</p>
            </div>
            <ul className="nguon-other">
              {c.conflicts.map((x, i) => (
                <li key={i}>
                  <p className="nguon-side-title"><External doc={x} /></p>
                  <p className="nguon-text">{x.value}</p>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
      {c.note && <p className="doc-meta nguon-text">{c.note}</p>}
    </li>
  )
}

function Evidence({ groups }) {
  return groups.map((g) => (
    <div key={g.subject}>
      <h4 title={g.title}>{g.label}</h4>
      <ul className="nguon-list">{g.claims.map((c) => <Claim key={c.id} c={c} />)}</ul>
    </div>
  ))
}

function Crosswalk({ rows }) {
  return (
    <ul className="nguon-list">
      {rows.map((r) => (
        <li key={r.id} className="nguon-card nguon-xw">
          <ul className="chips nguon-chips">
            <Chip tone="muted" mark="↔">{r.change.label}</Chip>
            <Chip tone={r.confidence.tone} mark={toneMark(r.confidence.tone)}>{r.confidence.label}</Chip>
          </ul>
          <div className="nguon-sides">
            <div>
              <p className="nguon-side-title">Luật 2014, Điều {r.from.article}</p>
              <blockquote className="nguon-quote">{r.from.quote}</blockquote>
            </div>
            <div>
              {r.to.map((t, i) => (
                <div key={i}>
                  <p className="nguon-side-title">Luật 2026, Điều {t.article}</p>
                  <blockquote className="nguon-quote">{t.quote}</blockquote>
                </div>
              ))}
              {!r.to.length && <p className="nguon-side-title">{r.change.key === 'bo' ? 'Luật 2026 không còn quy định này.' : 'Bảng này không chỉ ra điều tương ứng của Luật 2026.'}</p>}
            </div>
          </div>
          {r.note && <p className="doc-meta nguon-text">{r.note}</p>}
        </li>
      ))}
    </ul>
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

function Province({ p }) {
  return (
    <li>
      <details className="nguon-province" open={!p.found || undefined}>
        <summary>{p.name}: {p.statusText}</summary>
        {p.found && (
          <>
            <p className="doc-meta">
              <External doc={p.document}>{p.document.number}</External> · {p.document.issuer} · ngày {p.document.date}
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
    <>
      <h4>Thủ tục 2.000635 giữa các tỉnh</h4>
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
                    ? <ul className="chips nguon-chips"><Chip tone={r.restructure.tone} mark={toneMark(r.restructure.tone)}>{r.restructure.label}</Chip></ul>
                    : !r.found && <span className="nguon-text">Chưa có số liệu</span>}
                </td>
                <td>{r.found ? r.stepCount : <span className="nguon-text">Chưa có số liệu</span>}</td>
                <td>{r.found ? <Total total={r.total} /> : <span className="nguon-text">Chưa có số liệu</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
      <ul className="nguon-list">{rows.map((p) => <Province key={p.id} p={p} />)}</ul>
    </>
  )
}

function Process({ p }) {
  // Opened on demand: 55 processes hold some five hundred step rows, which the page does not build before they are wanted.
  const [open, setOpen] = useState(false)
  return (
    <li>
      <details className="nguon-province" onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>{p.stt} · {p.code} · {p.name}</summary>
        {open && (
          <>
            <dl className="details nguon-dl">
              <dt>Hình thức</dt><dd className="nguon-text">{p.form}</dd>
              <dt>Thời hạn</dt><dd className="nguon-text">{p.deadline}</dd>
              <dt>Phí</dt><dd className="nguon-text">{p.fee}</dd>
            </dl>
            {p.branches.map((b, i) => (
              <div key={i}>
                {b.name && <h5>{b.name}</h5>}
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
    <>
      <h4>Quy trình của TP.HCM (QĐ 3424)</h4>
      <p className="doc-meta"><External doc={hcm.source}>{hcm.source.number}</External> · {hcm.source.issuer} · ngày {hcm.source.date}</p>
      <div className="nguon-search">
        <label htmlFor="nguon-q">Tìm quy trình</label>
        <input id="nguon-q" type="search" value={query} autoComplete="off" maxLength={100} onChange={(e) => setQuery(e.target.value)} />
        <p className="doc-meta" role="status">
          {found.length ? `Tìm thấy ${found.length} trên ${hcm.processes.length} quy trình.` : `Không có quy trình nào khớp “${query.trim()}”.`}
        </p>
      </div>
      {found.length > 0 && <ul className="nguon-list">{found.map((p) => <Process key={`${p.stt}-${p.code}`} p={p} />)}</ul>}
    </>
  )
}

function Verify({ items }) {
  return (
    <ul className="nguon-list">
      {items.map((v) => (
        <li key={v.id} className="nguon-card">
          <h4>{v.question}</h4>
          <p className="nguon-text"><strong>Vì sao:</strong> {v.why}</p>
          <p className="nguon-label">Nguồn</p>
          <ul className="nguon-sources">{v.sources.map((d, i) => <li key={i}><External doc={d} /></li>)}</ul>
        </li>
      ))}
    </ul>
  )
}

export default function SourcesPage() {
  const [view, retry] = useEvidence()
  const shared = { view, retry }
  return (
    <section aria-labelledby="h-nguon">
      <h2 id="h-nguon">Nguồn dữ liệu</h2>
      <p className="nguon-banner"><span aria-hidden="true">!</span> Chưa có người có chuyên môn pháp lý rà dữ liệu này.</p>
      <p className="lead">Trang này cho thấy dữ liệu pháp lý của VNeGov lấy từ đâu và đã được đối chiếu đến mức nào. Mỗi khẳng định đi kèm văn bản gốc để bạn tự kiểm tra.</p>
      {view.status === 'error' && <p className="error" role="alert">Không tải được dữ liệu nguồn. Hãy thử lại sau ít phút.</p>}
      <nav className="nguon-nav" aria-label="Các phần của trang">
        {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
      </nav>
      <Section id="bang-chung" title="Bằng chứng" lead="Từng khẳng định về thủ tục và luật, mức đã đối chiếu và văn bản nguyên văn làm căn cứ." first {...shared}>
        {(s) => <Evidence groups={s.claimGroups} />}
      </Section>
      <Section id="doi-chieu" title="Đối chiếu Luật 2014 → 2026" lead="Điều của Luật Hộ tịch 2014 và điều tương ứng của Luật Hộ tịch 2026, kèm loại thay đổi." {...shared}>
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
    </section>
  )
}
