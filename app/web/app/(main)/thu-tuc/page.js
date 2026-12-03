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
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  ArrowRight, ArrowSquareOut, Buildings, CaretRight, ChatCircleText, Clock, Copy, Headset, House, Info, ListChecks,
  MagnifyingGlass, MapPin, SortAscending, SquaresFour, Sparkle, Stack, Stamp, UsersThree,
} from '@phosphor-icons/react'
import { publicApi } from '../../../lib/api.js'
import { actionHref, curlCommand, lawLinks, serviceFacts } from '../../../lib/blocks.js'
import { days, fee, serviceTail } from '../../../lib/serviceRow.js'
import { notesOf, papersOf } from '../../../lib/paperProcedures.js'
import { GROUPS, SORTS, groupsOf, matches, sorted } from '../../../lib/procedureLook.js'
import ProcedureIcon from '../../../components/ui/ProcedureIcon.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import FactsBlock from '../../../components/answer/blocks/FactsBlock.js'
import DocsBlock from '../../../components/answer/blocks/DocsBlock.js'
import StepsBlock from '../../../components/answer/blocks/StepsBlock.js'
import ApprovedRules from './ApprovedRules.js'
import CiteLink from '../../../components/ui/CiteLink.js'
import ErrorBlock from '../../../components/ui/ErrorBlock.js'
import EmptyBlock from '../../../components/ui/EmptyBlock.js'
import Disclosure from '../../../components/answer/Disclosure.js'
import { useLawLabels } from '../../../lib/useLawLabels.js'

const ICONS = { Buildings, MapPin, SquaresFour, Stamp, UsersThree }

// The published record of one procedure, as the open-data address serves it.
async function readRecord(code) {
  const res = await fetch(`/id/service/${encodeURIComponent(code)}`, { headers: { Accept: 'application/ld+json' } })
  if (!res.ok) throw new Error(res.status === 404 ? 'Không tìm thấy thủ tục này.' : 'Chưa đọc được thủ tục này.')
  return res.json()
}

function OpenData({ code }) {
  const [copied, setCopied] = useState('')
  const command = curlCommand(location.origin, code)
  async function copy() {
    try {
      await navigator.clipboard.writeText(command)
      setCopied('Đã sao chép lệnh.')
    } catch {
      setCopied('Trình duyệt không cho sao chép; hãy chọn và chép lệnh bằng tay.')
    }
  }
  return (
    <Disclosure title="Dữ liệu mở">
      <div className="proc-open">
        <p className="proc-hint">Máy đọc được bản ghi này ở địa chỉ riêng của thủ tục.</p>
        <pre className="code" tabIndex={0}><code>{command}</code></pre>
        <button type="button" className="btn btn-sm" onClick={copy}><Copy aria-hidden="true" />Sao chép lệnh</button>
        <p className="proc-hint" role="status">{copied}</p>
      </div>
    </Disclosure>
  )
}

// What the published record says about one procedure; its name, code and main button stand in the hero above.
function Detail({ record, code, onRetry }) {
  const { status, ld, message } = record
  const labels = useLawLabels()
  if (status === 'loading') {
    return (
      <div className="proc-detail-body" aria-busy="true" aria-label="Đang đọc thủ tục">
        <div className="skeleton" style={{ '--sk-w': '60%' }} />
        <div className="skeleton" style={{ '--sk-w': '100%', '--sk-h': '96px' }} />
        <div className="skeleton" style={{ '--sk-w': '100%', '--sk-h': '160px' }} />
      </div>
    )
  }
  if (status === 'error') return <ErrorBlock message={message} kept="Danh sách thủ tục vẫn dùng được." onRetry={onRetry} />
  const facts = serviceFacts(ld)
  const docs = papersOf(ld.documentsRequired).map((d) => ({ name: d.name, required: d.required !== false, ...(d.condition && { condition: d.condition }) }))
  const notes = notesOf(ld.documentsRequired)
  const laws = lawLinks(ld)
  const portal = actionHref({ kind: 'portal', href: ld['dcterms:source'] })
  return (
    <article className="proc-detail-body">
      {facts.length > 0 && <FactsBlock items={facts} uid="proc" />}
      {(facts.some((f) => f.note) || notes.length > 0) && (
        <ul className="proc-notes">
          {facts.filter((f) => f.note).map((f) => <li key={f.key}><b>{f.label}:</b> {f.note}</li>)}
          {notes.map((n) => <li key={n.key ?? n.name}><b>Lưu ý:</b> {n.name}</li>)}
        </ul>
      )}
      {docs.length > 0 && <DocsBlock items={docs} />}
      <ApprovedRules code={code} />
      {ld['x:steps']?.length > 0 && <StepsBlock items={ld['x:steps']} />}
      {laws.length > 0 && (
        <section className="blk" aria-labelledby="h-laws">
          <h3 id="h-laws" className="blk-title">Căn cứ pháp lý</h3>
          <ul className="law-links">{laws.map((l) => <li key={l.href}><CiteLink slug={l.href.replace('/id/law/', '')} labels={labels} /></li>)}</ul>
        </section>
      )}
      {portal && <p><a className="btn" href={portal} target="_blank" rel="noopener noreferrer"><ArrowSquareOut aria-hidden="true" />Mở trên Cổng Dịch vụ công</a></p>}
      {/* For developers, not for the person preparing papers: folded at the end. */}
      <OpenData code={code} />
    </article>
  )
}

function ProcCard({ service }) {
  return (
    <Link className="proc-card" href={`/thu-tuc?ma=${encodeURIComponent(service.code)}`}>
      <ProcedureIcon name={service.name} className="tile" />
      <span className="proc-card-text">
        <h3 className="proc-card-name">{service.name}</h3>
        <small>{serviceTail(service)}</small>
        <span className="code-tag">{service.code}</span>
      </span>
      <ArrowRight className="proc-arrow" aria-hidden="true" weight="bold" />
    </Link>
  )
}

function HelpBand() {
  return (
    <section className="help-band" aria-labelledby="h-help">
      <span className="tile" data-tone="pink" aria-hidden="true"><ChatCircleText /></span>
      <div>
        <h2 id="h-help">Bạn chưa biết cần chuẩn bị gì?</h2>
        <p>Hỏi trợ lý để biết thủ tục và giấy tờ hợp với hoàn cảnh của bạn.</p>
      </div>
      <Link className="btn btn-line" href="/hoi-dap"><ArrowRight aria-hidden="true" />Đến trang Hỏi đáp</Link>
    </section>
  )
}

// One procedure as a row of the list, after the design team's mockup: its tile, name, fee and tags, the deadline, and the main button.
function ProcRow({ service }) {
  const time = days(service.processingTime)
  return (
    <article className="proc-row">
      <ProcedureIcon name={service.name} className="tile" />
      <div className="proc-row-main">
        <h3><Link href={`/thu-tuc?ma=${encodeURIComponent(service.code)}`}>{service.name}</Link></h3>
        <p>Lệ phí: {fee(service)}</p>
        <ul className="proc-tags" aria-label="Nhóm">
          <li className="code-tag">{service.code}</li>
          {groupsOf(service).map((k) => <li key={k} className="proc-tag">{GROUPS.find((g) => g.key === k)?.label}</li>)}
        </ul>
      </div>
      <p className="proc-row-time"><Clock aria-hidden="true" /><span><small>Thời gian giải quyết</small><b>{time ? `${time} ngày làm việc` : 'Xem trong thủ tục'}</b></span></p>
      <Link className="btn btn-primary proc-row-go" href={actionHref({ kind: 'checklist' }, { serviceCode: service.code })}>Chuẩn bị hồ sơ<CaretRight aria-hidden="true" /></Link>
    </article>
  )
}

// The directory: the hero with the search and the groups, the steps, then every procedure as a card, filtered and sorted.
function Directory({ services }) {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('all')
  const [sort, setSort] = useState('mac-dinh')
  const listRef = useRef(null)
  const groups = GROUPS.map((g) => ({ ...g, count: services.filter((s) => groupsOf(s).includes(g.key)).length })).filter((g) => g.count > 0)
  const cats = [{ key: 'all', label: 'Tất cả thủ tục', short: 'Tất cả', icon: 'SquaresFour', count: services.length }, ...groups]
  const shown = useMemo(
    () => sorted(services.filter((s) => matches(s, query) && (group === 'all' || groupsOf(s).includes(group))), sort),
    [services, query, group, sort],
  )
  const toList = () => listRef.current?.scrollIntoView({ block: 'start' })
  const suggestions = services.slice(0, 3)

  return (
    <div className="proc-page wide-page">
      <section className="hero-band" aria-labelledby="h-proc">
        <div className="page-in hero-in">
          <div className="hero-copy">
            <ol className="crumbs" aria-label="Vị trí"><li><Link href="/"><House aria-hidden="true" weight="fill" />Trang chủ</Link></li><li><span aria-current="page">Thủ tục</span></li></ol>
            <h1 id="h-proc">Tra cứu thủ tục hành chính</h1>
            <p className="hero-lede">Giấy tờ cần chuẩn bị, lệ phí, thời hạn và căn cứ pháp lý, đọc từ bản ghi đã công bố của từng thủ tục.</p>
            <form className="find-bar" role="search" onSubmit={(e) => { e.preventDefault(); toList() }}>
              <MagnifyingGlass aria-hidden="true" />
              <label htmlFor="proc-find" className="visually-hidden">Tìm tên hoặc mã thủ tục</label>
              <input id="proc-find" type="search" value={query} placeholder="Nhập tên hoặc mã thủ tục" autoComplete="off" onChange={(e) => setQuery(e.target.value)} />
              <button type="submit" className="btn btn-primary"><MagnifyingGlass aria-hidden="true" />Tìm kiếm</button>
            </form>
            {suggestions.length > 0 && (
              <div className="find-hints">
                <span id="h-hints"><Sparkle aria-hidden="true" />Gợi ý:</span>
                <ul aria-labelledby="h-hints">
                  {suggestions.map((s) => <li key={s.code}><button type="button" onClick={() => { setQuery(s.name); setGroup('all'); toList() }}>{s.name}</button></li>)}
                </ul>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="page-in page-body proc-layout">
        <aside className="proc-cats" aria-labelledby="h-cats">
          <h2 id="h-cats"><Stack aria-hidden="true" />Danh mục thủ tục</h2>
          <ul>
            {cats.map((g) => {
              const Icon = ICONS[g.icon]
              return (
                <li key={g.key}>
                  <button type="button" aria-pressed={group === g.key} onClick={() => { setGroup(g.key); toList() }}>
                    <Icon aria-hidden="true" /><span>{g.label}</span><span className="proc-cat-n">{g.count}</span><CaretRight aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
          <Link className="proc-cats-help" href="/hoi-dap">
            <Headset aria-hidden="true" /><span><b>Cần hỗ trợ?</b><small>Hỏi trợ lý VNeGov về thủ tục của bạn</small></span><CaretRight aria-hidden="true" />
          </Link>
        </aside>

        <section ref={listRef} className="proc-dir" aria-labelledby="h-dir">
          <h2 id="h-dir" className="visually-hidden">Danh sách thủ tục</h2>
          <div className="proc-toolbar">
            <div className="filter-pills proc-pills" role="group" aria-label="Lọc thủ tục">
              {cats.map((g) => (
                <button key={g.key} type="button" aria-pressed={group === g.key} onClick={() => setGroup(g.key)}>{g.short ?? g.label}</button>
              ))}
            </div>
            <p className="proc-count" role="status">{shown.length} thủ tục</p>
            <label className="proc-sort">
              <span><SortAscending aria-hidden="true" />Sắp xếp:</span>
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
          </div>
          {shown.length === 0 ? (
            <div className="notice-card">
              <p className="notice-title">Không có thủ tục nào khớp</p>
              <p>{query.trim() ? `Không thủ tục nào có tên hoặc mã chứa “${query.trim()}”.` : 'Nhóm này chưa có thủ tục nào.'}</p>
              <div className="blk-actions"><button type="button" className="btn" onClick={() => { setQuery(''); setGroup('all') }}>Xoá tìm kiếm</button></div>
            </div>
          ) : (
            <ul className="proc-rows">
              {shown.map((s) => <li key={s.code}><ProcRow service={s} /></li>)}
            </ul>
          )}
          <p className="data-note"><Info aria-hidden="true" />Danh mục đọc từ dữ liệu của dự án; chưa có người có chuyên môn pháp lý rà soát.<Link href="/nguon">Xem nguồn dữ liệu</Link></p>
        </section>
      </div>
    </div>
  )
}

// One procedure: its name and main button in the hero, what its record says in the main column, the other procedures beside it.
function Procedure({ services, active, ma }) {
  const [record, setRecord] = useState({ status: 'loading' })
  const [again, setAgain] = useState(0) // bumped by "Thử lại" so the same code is read once more
  useEffect(() => {
    if (!active) return undefined
    let current = true
    setRecord({ status: 'loading' })
    readRecord(active.code).then((ld) => current && setRecord({ status: 'ready', ld }), (e) => current && setRecord({ status: 'error', message: e.message }))
    return () => { current = false }
  }, [active?.code, again])
  const others = services.filter((s) => s.code !== active?.code)

  return (
    <div className="proc-page wide-page">
      <section className="hero-band" aria-labelledby="h-proc">
        <div className="page-in hero-in">
          <div className="hero-copy">
            <ol className="crumbs" aria-label="Vị trí">
              <li><Link href="/"><House aria-hidden="true" weight="fill" />Trang chủ</Link></li>
              <li><Link href="/thu-tuc">Thủ tục</Link></li>
              <li><span aria-current="page">{active ? active.name : ma}</span></li>
            </ol>
            {active ? (
              <>
                <h1 id="h-proc">{active.name}</h1>
                <p className="proc-meta"><span className="code-tag">{active.code}</span><span>{serviceTail(active)}</span></p>
                <div className="hero-actions">
                  <Link className="btn btn-primary" href={actionHref({ kind: 'checklist' }, { serviceCode: active.code })}><ListChecks aria-hidden="true" />Chuẩn bị hồ sơ</Link>
                  <Link className="btn btn-line" href="/hoi-dap"><ChatCircleText aria-hidden="true" />Hỏi trợ lý</Link>
                </div>
              </>
            ) : <h1 id="h-proc">Không tìm thấy thủ tục này</h1>}
          </div>
        </div>
      </section>

      <div className="page-in page-body">
        {active ? (
          <div className="proc-split">
            <Detail record={record} code={active.code} onRetry={() => setAgain((n) => n + 1)} />
            <aside className="proc-aside" aria-labelledby="h-others">
              {others.length > 0 && (
                <section className="page-sec">
                  <h2 id="h-others" className="sec-title">Thủ tục khác</h2>
                  <ul className="proc-grid proc-grid-1">{others.map((s) => <li key={s.code}><ProcCard service={s} /></li>)}</ul>
                  <Link className="btn btn-ghost proc-all" href="/thu-tuc">Xem tất cả thủ tục<ArrowRight aria-hidden="true" /></Link>
                </section>
              )}
              <HelpBand />
            </aside>
          </div>
        ) : (
          <div className="notice-card">
            <p className="notice-title">Không tìm thấy thủ tục này</p>
            <p>Mã thủ tục trong địa chỉ không có trong danh sách đã công bố.</p>
            <div className="blk-actions"><Link className="btn btn-primary" href="/thu-tuc">Xem tất cả thủ tục</Link></div>
          </div>
        )}
      </div>
    </div>
  )
}

function Procedures() {
  const ma = useSearchParams().get('ma')
  const [list, setList] = useState({ status: 'loading' }) // loading | ready { services } | error { message }
  const loadList = useCallback(() => {
    setList({ status: 'loading' })
    publicApi('/services').then(
      (services) => setList({ status: 'ready', services }),
      (e) => setList({ status: 'error', message: e.message }),
    )
  }, [])
  useEffect(loadList, [loadList])

  if (list.status !== 'ready' || list.services.length === 0) {
    return (
      <div className="proc-page wide-page">
        <section className="hero-band" aria-labelledby="h-proc">
          <div className="page-in hero-in"><div className="hero-copy"><h1 id="h-proc">Tra cứu thủ tục hành chính</h1></div></div>
        </section>
        <div className="page-in page-body">
          {list.status === 'loading' && (
            <div className="proc-grid proc-grid-3" aria-busy="true" aria-label="Đang đọc danh sách thủ tục"><Skeleton lines={3} height={112} /></div>
          )}
          {list.status === 'error' && <ErrorBlock message={`Chưa đọc được danh sách thủ tục. ${list.message}`} kept="Bạn vẫn hỏi đáp được." onRetry={loadList} />}
          {list.status === 'ready' && <EmptyBlock text="Chưa có thủ tục nào được công bố. Bạn vẫn có thể hỏi đáp." action={{ href: '/hoi-dap', label: 'Hỏi đáp' }} />}
        </div>
      </div>
    )
  }
  if (!ma) return <Directory services={list.services} />
  return <Procedure services={list.services} active={list.services.find((s) => s.code === ma) ?? null} ma={ma} />
}

export default function ProceduresPage() {
  return (
    <Suspense fallback={null}>
      <Procedures />
    </Suspense>
  )
}
