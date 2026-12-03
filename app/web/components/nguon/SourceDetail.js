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
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, ArrowSquareOut, DownloadSimple, FileText, GearSix, House, LinkSimple, Scales, ShieldCheck, Warning } from '@phosphor-icons/react'
import { SOURCES, TAB_LABELS, claimSourceOf, documentsFor, sourceById, sourceHref, tabsOf, verifyFor } from '../../lib/sources.js'
import { publicApi } from '../../lib/api.js'
import ErrorBlock from '../ui/ErrorBlock.js'
import Skeleton from '../ui/Skeleton.js'
import { Comparison, Crosswalk, Evidence, Hcm, Section, Verify } from './EvidenceParts.js'

// One source of /nguon (?id=), after the design team's detail mockup, with only what the project holds: under "Tổng quan" what the
// data is, its licence, who provides it, the documents it cites and where the site shows it; under the other tabs (?tab=) the part
// of the evidence that is this source's. Icons come from the page, which owns the catalogue look.
function Documents({ list }) {
  return (
    <ul className="src-docs">
      {list.map((d) => (
        <li key={d.id}>
          <a href={d.url} target="_blank" rel="noopener noreferrer">
            {d.title}{d.number ? ` ${d.number}` : ''}<ArrowSquareOut aria-hidden="true" /><span className="sr-only"> (mở tab mới)</span>
          </a>
          <span className="doc-meta">{d.issuer}{d.issuer ? ', ' : ''}đọc ngày {d.retrievedAt}</span>
        </li>
      ))}
    </ul>
  )
}

function Procedures() {
  const [list, setList] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    publicApi('/services').then(setList, (e) => { console.error('nguon: services', e); setFailed(true) })
  }, [])
  if (failed) return <p className="error">Không tải được danh sách thủ tục.</p>
  if (!list) return <div aria-busy="true" aria-label="Đang tải thủ tục"><Skeleton lines={3} /></div>
  return (
    <ul className="src-docs">
      {list.map((s) => (
        <li key={s.code}>
          <Link href={`/thu-tuc?ma=${encodeURIComponent(s.code)}`}>{s.name}</Link>
          <span className="doc-meta mono">{s.code}</span>
        </li>
      ))}
    </ul>
  )
}

const TAB_ICONS = { 'tong-quan': FileText, 'bang-chung': ShieldCheck, 'doi-chieu': Scales, 'quy-trinh': GearSix, 'can-xac-minh': Warning }

// The tabs of a source, after CoverTabs: one tab stop, the arrows, Home and End move between them, and each tab is its own link.
function SourceTabs({ tabs, tab, onTab }) {
  const row = useRef(null)
  const move = (e) => {
    const at = tabs.indexOf(tab)
    const next = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: tabs.length - 1 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    const to = tabs[(next + tabs.length) % tabs.length]
    onTab(to)
    row.current.querySelector(`#src-tab-${to}`).focus()
  }
  return (
    <div ref={row} className="src-tabs" role="tablist" aria-label="Các phần của nguồn này" onKeyDown={move}>
      {tabs.map((t) => {
        const Icon = TAB_ICONS[t]
        return (
          <button key={t} id={`src-tab-${t}`} type="button" role="tab" aria-selected={tab === t} aria-controls="src-panel" tabIndex={tab === t ? 0 : -1}
            onClick={() => onTab(t)}>
            <Icon aria-hidden="true" weight={tab === t ? 'fill' : 'regular'} /><span>{TAB_LABELS[t]}</span>
          </button>
        )
      })}
    </div>
  )
}

const LEADS = {
  'bang-chung': {
    'van-ban': 'Từng khẳng định về luật và thông tư, mức đã đối chiếu và văn bản nguyên văn làm căn cứ.',
    'thu-tuc': 'Từng khẳng định về thủ tục mẫu, mức đã đối chiếu và văn bản nguyên văn làm căn cứ.',
  },
  'doi-chieu': 'Điều của Luật Hộ tịch 2014 và điều tương ứng của Luật Hộ tịch 2026, kèm loại thay đổi.',
  'quy-trinh': 'Quy trình nội bộ giải quyết thủ tục 2.000635 ở các tỉnh, và các quy trình của TP.HCM.',
  'can-xac-minh': 'Những điểm chỉ người có chuyên môn pháp lý mới kết luận được. Các điểm dựa trên tài liệu của nguồn này đứng trước.',
}

// Claims are split between the two sources by their subject; the tab of one says how many the other holds and links to it.
function Claims({ source, groups }) {
  const mine = groups.filter((g) => claimSourceOf(g.subject) === source.id)
  const other = sourceById(source.id === 'thu-tuc' ? 'van-ban' : 'thu-tuc')
  const elsewhere = groups.filter((g) => claimSourceOf(g.subject) === other.id).reduce((n, g) => n + g.claims.length, 0)
  return (
    <>
      <Evidence key={source.id} all={mine} />
      {elsewhere > 0 && <p className="src-more">Còn {elsewhere} khẳng định thuộc nguồn <Link href={sourceHref(other.id, 'bang-chung')}>{other.title}</Link>.</p>}
    </>
  )
}

function OpenPoints({ source, items }) {
  const { mine, rest } = verifyFor(source.id, items)
  return (
    <>
      {mine.length > 0 && <h3>Dựa trên tài liệu của nguồn này ({mine.length})</h3>}
      <Verify items={mine} />
      {rest.length > 0 && <h3>Các điểm khác ({rest.length})</h3>}
      <Verify items={rest} start={mine.length} />
    </>
  )
}

function EvidenceTab({ source, tab, view }) {
  const lead = typeof LEADS[tab] === 'string' ? LEADS[tab] : LEADS[tab][source.id]
  return (
    <Section id={tab} title={TAB_LABELS[tab]} lead={lead} view={view}>
      {(s) => (
        <>
          {tab === 'bang-chung' && <Claims source={source} groups={s.claimGroups} />}
          {tab === 'doi-chieu' && <Crosswalk rows={s.crosswalk} />}
          {tab === 'quy-trinh' && <><Comparison rows={s.provinces} /><Hcm hcm={s.hcm} /></>}
          {tab === 'can-xac-minh' && <OpenPoints source={source} items={s.verify} />}
        </>
      )}
    </Section>
  )
}

export default function SourceDetail({ source, tab, view, retry, icons }) {
  const router = useRouter()
  const tabs = tabsOf(source.id)
  const docs = view.status === 'ready' ? documentsFor(source.id, view.sections.documents) : []
  const others = SOURCES.filter((s) => s.id !== source.id)
  const overview = tab === 'tong-quan'
  const panel = overview ? (
    <>
      <section className="nguon-side-card" aria-labelledby="h-src-about">
        <h2 id="h-src-about">Thông tin chung</h2>
        <p>{source.about}</p>
        <dl className="src-facts">
          <div><dt>Loại dữ liệu</dt><dd>{source.kind}</dd></div>
          <div><dt>Phạm vi</dt><dd>{source.scope}</dd></div>
          <div><dt>Định dạng</dt><dd>{source.format}</dd></div>
          <div><dt>Giấy phép</dt><dd><span className="chip" data-tone={source.chip.tone}>{source.chip.label}</span> {source.licence !== source.chip.label && source.licence}</dd></div>
        </dl>
      </section>
      {source.id === 'thu-tuc' && (
        <section className="nguon-side-card" aria-labelledby="h-src-list">
          <h2 id="h-src-list">Các thủ tục</h2>
          <Procedures />
        </section>
      )}
      {source.id !== 'dia-gioi' && (
        <section className="nguon-side-card" aria-labelledby="h-src-docs">
          <h2 id="h-src-docs">Văn bản và trang gốc</h2>
          {view.status === 'loading' && <div aria-busy="true" aria-label="Đang tải văn bản"><Skeleton lines={3} /></div>}
          {view.status === 'error' && <p className="error">Không tải được danh sách văn bản.</p>}
          {view.status === 'ready' && <Documents list={docs} />}
        </section>
      )}
    </>
  ) : <EvidenceTab source={source} tab={tab} view={view} />
  return (
    <div className="wide-page nguon-wide">
      <div className="hero-band">
        <div className="page-in hero-in">
          <div className="hero-copy">
            <ol className="crumbs" aria-label="Vị trí">
              <li><Link href="/"><House aria-hidden="true" weight="fill" />Trang chủ</Link></li>
              <li><Link href="/nguon">Nguồn dữ liệu</Link></li>
              <li><span aria-current="page">{source.title}</span></li>
            </ol>
            <h1 id="h-nguon" tabIndex={-1}>{source.title}</h1>
            <p className="hero-lede">{source.text}</p>
            <div className="src-actions">
              <Link className="btn btn-primary" href={source.site.href}><ArrowRight aria-hidden="true" />{source.site.label}</Link>
              <a className="btn btn-line" href="/id/graph.jsonld" download="graph.jsonld"><DownloadSimple aria-hidden="true" />Tải JSON-LD</a>
            </div>
          </div>
        </div>
      </div>
      <div className="page-in page-body src-page">
        {view.status === 'error' && <ErrorBlock message="Không tải được dữ liệu nguồn." kept={null} onRetry={() => { document.getElementById('h-nguon')?.focus(); retry() }} />}
        {tabs.length > 1 && <SourceTabs tabs={tabs} tab={tab} onTab={(t) => router.replace(sourceHref(source.id, t), { scroll: false })} />}
        <div className={overview ? 'src-split' : 'src-split src-split--full'} {...(tabs.length > 1 && { id: 'src-panel', role: 'tabpanel', 'aria-labelledby': `src-tab-${tab}` })}>
        <div className="src-main">
          {panel}
          {overview && (
            <section className="nguon-related" aria-labelledby="h-src-related">
              <h2 id="h-src-related" className="sec-title">Nguồn dữ liệu liên quan</h2>
              <ul>
                {others.map((s) => {
                  const OtherIcon = icons[s.id]
                  return (
                    <li key={s.id}>
                      <Link className="src-other" href={sourceHref(s.id)}>
                        <span className="tile" data-tone={s.tone} aria-hidden="true"><OtherIcon /></span>
                        <span><b>{s.title}</b><span>{s.text}</span></span>
                        <ArrowRight aria-hidden="true" />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>
        {overview && (
          <aside className="src-aside" aria-label="Về nguồn này">
            <section className="nguon-side-card" aria-labelledby="h-src-state">
              <h2 id="h-src-state">Trạng thái</h2>
              <p className="nguon-banner"><Warning aria-hidden="true" weight="bold" /> Chưa có người có chuyên môn pháp lý rà dữ liệu này.</p>
              <p>{source.note}</p>
            </section>
            <section className="nguon-side-card" aria-labelledby="h-src-links">
              <h2 id="h-src-links">Liên kết và tài nguyên</h2>
              <ul className="src-links">
                {source.provider.url && <li><a href={source.provider.url} target="_blank" rel="noopener noreferrer"><LinkSimple aria-hidden="true" />Nguồn gốc dữ liệu<span className="sr-only"> (mở tab mới)</span></a></li>}
                <li><a href="/id/graph.jsonld" download="graph.jsonld"><DownloadSimple aria-hidden="true" />Tải dữ liệu (JSON-LD)</a></li>
                <li><Link href="/do-thi"><LinkSimple aria-hidden="true" />Khám phá đồ thị</Link></li>
              </ul>
            </section>
            <section className="nguon-side-card" aria-labelledby="h-src-provider">
              <h2 id="h-src-provider">Nguồn cung cấp</h2>
              <p className="src-provider">{source.provider.name}</p>
            </section>
          </aside>
        )}
        </div>
      </div>
    </div>
  )
}
