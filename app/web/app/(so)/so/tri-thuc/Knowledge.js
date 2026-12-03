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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowsClockwise, BookBookmark, CheckCircle, Flag, ListBullets, MagnifyingGlass, PencilSimpleLine, TreeStructure, X } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { todayVN } from '../../../../lib/asOf.js'
import { changeDays, itemKey, monthStops } from '../../../../lib/basisMap.js'
import { deviceStorage, readView, startView, writeView } from '../../../../lib/knowledgeView.js'
import { mappedArticles, revisionPath } from '../../../../lib/mappedArticles.js'
import { chooseDay } from '../../../../lib/viewDay.js'
import { useViewDay } from '../../../../lib/useViewDay.js'
import { fmtDate } from '../../../../lib/helpers.js'
import { staffMe } from '../../../../lib/staffMe.js'
import { useBusy } from '../../../../lib/useBusy.js'
import { citeLabel } from '../../../../lib/checklistView.js'
import { useLawLabels } from '../../../../lib/useLawLabels.js'
import { Bar } from '../../../../components/so/DraftSkeleton.js'
import { isStacked, scrollToPane } from '../../../../components/so/reveal.js'
import CiteLink from '../../../../components/ui/CiteLink.js'
import ErrorBlock from '../../../../components/ui/ErrorBlock.js'
import SoPageHead from '../../../../components/so/SoPageHead.js'
import StatCards from '../../../../components/so/StatCards.js'
import EmptyBlock from '../../../../components/ui/EmptyBlock.js'
import BasisMap from './BasisMap.js'
import DayScrubber from './DayScrubber.js'

const FILTERS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'dang-dung', label: 'Đang dùng' },
  { key: 'gan-co', label: 'Gắn cờ' },
  { key: 'da-thay', label: 'Đã thay' },
]

// The figure cards over the list (DESIGN.md section 5, Figure filters): one per filter, in the order of the filter row.
const CARD_LOOK = {
  all: { Icon: BookBookmark, tone: 'pink', note: 'mục đã duyệt' },
  'dang-dung': { Icon: CheckCircle, tone: 'green', note: 'trả lời người dân' },
  'gan-co': { Icon: Flag, tone: 'amber', note: 'cần rà lại theo luật mới' },
  'da-thay': { Icon: ArrowsClockwise, tone: 'blue', note: 'có bản thay' },
}

const VIEWS = [
  { key: 'map', label: 'Bản đồ', Icon: TreeStructure },
  { key: 'list', label: 'Danh sách', Icon: ListBullets },
]
// How long the day must rest before the map asks for it.
const SCRUB_PAUSE_MS = 300
// Under this width of the window the list opens first.
const NARROW = '(max-width: 899px)'

const time = (iso) => {
  const t = Date.parse(iso ?? '')
  return Number.isNaN(t) ? -Infinity : t
}
const asc = (x, y) => (x === y ? 0 : x - y)

/**
 * Flagged items first, the one whose law ends soonest first, since they stop being cited on that day; then every other item,
 * the newest approval first.
 */
const byAttention = (a, b) => {
  const fa = a.status === 'gan-co'
  const fb = b.status === 'gan-co'
  if (fa !== fb) return fa ? -1 : 1
  if (fa) return asc(time(a.flag?.effectiveTo), time(b.flag?.effectiveTo))
  return asc(time(b.approvedAt), time(a.approvedAt))
}

function StatusChip({ item }) {
  if (item.status === 'gan-co') return <span className="chip" data-tone="warn"><Flag aria-hidden="true" />Luật hết hiệu lực {fmtDate(item.flag?.effectiveTo)}</span>
  if (item.status === 'da-thay') return <span className="chip">Đã thay bằng {item.replacedBy}</span>
  return <span className="chip" data-tone="ok">Đang dùng</span>
}

// The list row knows only the procedure an item answers for and the law that flags it; the detail lists every source.
function BasisCell({ item, labels }) {
  if (item.status === 'gan-co' && item.flag?.lawSlug) return citeLabel(item.flag.lawSlug, labels)
  if (item.serviceCode) return <span>Thủ tục <span className="so-code">{item.serviceCode}</span></span>
  return <span className="queue-table-none">Xem trong mục</span>
}

// A knowledge item keeps law citations (kind "law", an article slug) and procedure citations (kind "service", a code).
function Citation({ c, labels }) {
  if (c.kind === 'law' || c.kind === 'article') return <CiteLink slug={c.id} labels={labels} />
  if (c.kind === 'service') return <Link className="cite-link" href={`/thu-tuc?ma=${encodeURIComponent(c.id)}`} prefetch={false}>Thủ tục {c.id}</Link>
  return <span className="chip">{c.id}</span>
}

/** The list as a table (DESIGN.md section 5, Queue table): the title is the row's one button, the code under it. */
function KnowledgeTable({ rows, selectedId, labels, onOpen }) {
  if (rows.length === 0) return <div className="queue-table-wrap"><p className="queue-table-empty">Không có mục nào khớp.</p></div>
  return (
    <div className="queue-table-wrap">
      {/* Explicit roles: when the table is narrow its cells are blocks, and Chromium drops the table semantics then. */}
      <table className="queue-table" role="table" aria-label="Danh sách mục tri thức">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">Mục</th>
            <th role="columnheader" scope="col">Trạng thái</th>
            <th role="columnheader" scope="col">Căn cứ</th>
            <th role="columnheader" scope="col">Duyệt ngày</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((i) => {
            const selected = i.id === selectedId
            return (
              <tr key={i.id} role="row" data-selected={selected ? '' : undefined}>
                <td role="cell" data-label="Mục">
                  <button type="button" className="queue-table-open" aria-current={selected ? 'true' : undefined} onClick={() => onOpen(i.id)}>{i.title}</button>
                  <span className="queue-table-line"><span className="queue-card-code">{i.id}</span></span>
                </td>
                <td role="cell" data-label="Trạng thái"><StatusChip item={i} /></td>
                <td role="cell" data-label="Căn cứ"><BasisCell item={i} labels={labels} /></td>
                <td role="cell" data-label="Duyệt ngày" className="queue-table-num">{fmtDate(i.approvedAt) || <span className="queue-table-none">Không rõ</span>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// `mapped`: the articles the entry's ended ones became, as the map on screen shows them; the draft sets them beside the text.
function Detail({ id, mapped = [], canRevise, reveal, listRef, onClose }) {
  const router = useRouter()
  const labels = useLawLabels()
  // A conflict (another officer's revision, an entry already replaced) cannot be got past by asking again.
  const [conflict, setConflict] = useState(false)
  const { busy, error, run } = useBusy((e) => setConflict(e.status === 409))
  const [item, setItem] = useState(null)
  const [loadError, setLoadError] = useState('')
  const paneRef = useRef(null)
  const headingRef = useRef(null)
  // Set when the pane opened under the list, so its title takes the focus once the item has loaded.
  const stacked = useRef(false)

  const load = useCallback(async () => {
    setLoadError('')
    setItem(null)
    try {
      setItem(await api(`/knowledge/${id}`))
    } catch (e) {
      if (!e.superseded) setLoadError(e.message)
    }
  }, [id])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (!reveal || !isStacked(listRef.current, paneRef.current)) return
    stacked.current = true
    scrollToPane(paneRef.current)
  }, [reveal, listRef])
  useEffect(() => {
    if (item && stacked.current) headingRef.current?.focus({ preventScroll: true })
  }, [item])

  const revise = () => run('Đang tạo bản cập nhật…', async () => {
    setConflict(false)
    const draft = await api(`/knowledge/${id}/revise`, { method: 'POST' })
    router.push(revisionPath(draft.id, mapped))
  })

  if (loadError) return <section ref={paneRef} className="card so-pane" aria-label="Mục tri thức"><ErrorBlock message="Không tải được mục này." kept="Mục tri thức vẫn còn nguyên." onRetry={load} /></section>
  if (!item) {
    return (
      <section ref={paneRef} className="card so-pane so-sk" aria-busy="true" aria-label="Đang tải mục tri thức">
        <Bar h={13} w="25%" />
        <Bar h={24} w="85%" />
        <Bar h={24} w="30%" />
        <Bar h={160} />
        <Bar h={44} w="60%" />
      </section>
    )
  }
  return (
    <section ref={paneRef} className="card so-pane" aria-labelledby="h-item">
      <div className="so-pane-head">
        <p className="so-code">{item.id}</p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}><X aria-hidden="true" />Đóng</button>
      </div>
      <h2 id="h-item" ref={headingRef} tabIndex={-1} className="so-question">{item.title}</h2>
      <p><StatusChip item={item} /></p>
      {item.status === 'gan-co' && (
        <p className="so-banner">Mục này trích {citeLabel(item.flag.lawSlug, labels)}, hết hiệu lực {fmtDate(item.flag.effectiveTo)}. Từ ngày đó trợ lý không trích mục này cho tới khi có bản cập nhật.</p>
      )}
      <p className="so-answer-text">{item.answer}</p>
      <ul className="chips" aria-label="Căn cứ">
        {(item.citations ?? []).map((c) => <li key={`${c.kind}:${c.id}`}><Citation c={c} labels={labels} /></li>)}
      </ul>
      <p className="so-note">Soạn: {item.draftedBy ?? 'chưa rõ'}. Duyệt: {item.approvedBy ?? 'chưa rõ'}, {fmtDate(item.approvedAt)}.</p>
      <p className="so-note">Địa chỉ cố định: <a className="so-link" href={`/id/hoi-dap/${item.id}`}>/id/hoi-dap/{item.id}</a></p>
      <details className="so-details">
        <summary>JSON-LD của mục này</summary>
        <pre className="so-pre" tabIndex={0}>{JSON.stringify(item.jsonld, null, 2)}</pre>
      </details>
      {error && conflict && <div className="error-block" role="alert"><p>{`Chưa tạo được bản cập nhật: ${error}`}</p><p>Mục tri thức vẫn như cũ.</p></div>}
      {error && !conflict && <ErrorBlock message={`Chưa tạo được bản cập nhật: ${error}`} kept="Mục tri thức vẫn như cũ." onRetry={revise} />}
      <div role="status" className="so-note">{busy}</div>
      {item.status === 'da-thay' && <p className="so-note">Mục đã được thay bằng {item.replacedBy}; hãy soạn bản cập nhật từ mục mới.</p>}
      {canRevise && (
        <div className="so-actions-row">
          <button type="button" className="btn btn-primary" disabled={Boolean(busy) || item.status === 'da-thay'} onClick={revise}><PencilSimpleLine aria-hidden="true" />Soạn bản cập nhật</button>
        </div>
      )}
    </section>
  )
}

/**
 * The graph of the day on view (`day`, null for today). Each read has its own AbortController and only the read still wanted is
 * taken, so a slow answer of an old day never replaces a newer one; the drawing on screen stays while the next day is read.
 */
function useBasisGraph(day) {
  // What the last finished read gave, and the day it was for.
  const [read, setRead] = useState(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const mine = new AbortController()
    const timer = setTimeout(async () => {
      try {
        // api() puts the day on view on this path (asOf.js, DATED_GETS).
        const graph = await api('/knowledge/graph', { signal: mine.signal })
        if (!mine.signal.aborted) setRead({ day, graph, failed: false })
      } catch (e) {
        if (!mine.signal.aborted && !e.superseded) setRead({ day, graph: null, failed: true })
      }
    }, read ? SCRUB_PAUSE_MS : 0)
    return () => {
      clearTimeout(timer)
      mine.abort()
    }
  }, [day, attempt])
  const busy = !read || read.day !== day
  const retry = () => {
    setRead(null)
    setAttempt((n) => n + 1)
  }
  return { graph: read?.graph ?? null, busy, failed: !busy && read.failed, retry }
}

// The map with its scrubber, and the detail of the entry chosen on it. Escape anywhere in them drops the choice.
function MapView({ items, selected, onSelect, canRevise, reveal }) {
  const viewing = useViewDay()
  const { graph, busy, failed, retry } = useBasisGraph(viewing)
  const mainRef = useRef(null)
  const today = graph?.today ?? todayVN()
  const stops = monthStops(today)
  // As in the list, a code that names no entry (a stale ?ma=) opens nothing.
  const entry = [...items, ...(graph?.items ?? [])].find((i) => itemKey(i.id) === selected)
  return (
    <div className="bm-kb" onKeyDown={(e) => e.key === 'Escape' && onSelect(null)}>
      <div className="bm-main" ref={mainRef}>
        {failed && <ErrorBlock message="Không vẽ được bản đồ của ngày này." kept="Các mục đã duyệt vẫn còn nguyên." onRetry={retry} />}
        {!failed && !graph && <div aria-busy="true" aria-label="Đang tải bản đồ căn cứ"><Bar h={480} /></div>}
        {!failed && graph && (
          <div className="bm-wrap" aria-busy={busy || undefined}>
            <BasisMap graph={graph} selected={selected} onSelect={onSelect} day={viewing ?? graph.today} />
          </div>
        )}
        <DayScrubber day={viewing ?? today} today={today} stops={stops} changes={changeDays(graph?.articles ?? [], today, stops.at(-1))} onDay={chooseDay} />
      </div>
      {entry && <Detail key={entry.id} id={entry.id} mapped={mappedArticles(graph, entry.id)} canRevise={canRevise} reveal={reveal} listRef={mainRef} onClose={() => onSelect(null)} />}
    </div>
  )
}

// The shape the loaded screen has before an item is opened (DESIGN.md section 6): the map's height, or the filters and the table.
function Loading({ view }) {
  if (view !== 'list') {
    return (
      <div className="so-cq" aria-busy="true" aria-label="Đang tải kho tri thức">
        <Bar h={480} />
      </div>
    )
  }
  return (
    <div className="so-cq" aria-busy="true" aria-label="Đang tải kho tri thức">
      <div className="so-toolbar so-filters">{[72, 104, 88, 80].map((w, i) => <Bar key={i} h={44} w={`${w}px`} />)}</div>
      <div className="queue-table-wrap so-sk-list">{[0, 1, 2, 3].map((i) => <Bar key={i} h={56} />)}</div>
    </div>
  )
}

/**
 * Screen 11: every approved answer with its address and JSON-LD, as the basis map or as the list; an item that cites a law about to
 * end is flagged by the server. `status` and `itemId` come from the link (?status=, ?ma=) and only set where the screen starts.
 */
export default function Knowledge({ status, itemId }) {
  const me = staffMe()
  const labels = useLawLabels()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState(() => (FILTERS.some((f) => f.key === status) ? status : 'all'))
  const [query, setQuery] = useState('')
  // The key of what is chosen: an entry (itemKey) in either view, or another node of the map.
  const [chosen, setChosen] = useState(itemId ? itemKey(itemId) : null)
  // Only an item picked on the screen scrolls into view; one named by the link opens where it is.
  const [picked, setPicked] = useState(false)
  const listRef = useRef(null)
  // Decided after the first drawing: the choice kept on the device and the width of the window are the browser's to tell.
  const [view, setView] = useState(null)
  useEffect(() => {
    setView(startView({ status, stored: readView(deviceStorage()), narrow: window.matchMedia(NARROW).matches }))
  }, [status])
  const showAs = (next) => {
    setView(next)
    writeView(deviceStorage(), next)
  }

  const load = useCallback(async () => {
    setError('')
    try {
      setItems(await api('/knowledge'))
    } catch (e) {
      if (!e.superseded) setError(e.message)
    }
  }, [])
  useEffect(() => { load() }, [load])

  const count = (key) => (items ?? []).filter((i) => key === 'all' || i.status === key).length
  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('vi')
    return (items ?? []).filter((i) => (filter === 'all' || i.status === filter) && (!q || `${i.id} ${i.title}`.toLocaleLowerCase('vi').includes(q))).sort(byAttention)
  }, [items, filter, query])
  const selected = shown.find((i) => itemKey(i.id) === chosen)
  const choose = (key) => {
    setChosen(key)
    setPicked(true)
  }

  return (
    <div className="so-page so-page-wide">
      <SoPageHead id="h-kb" title="Kho tri thức" lede="Mọi câu trả lời đã duyệt, mỗi mục có địa chỉ cố định và JSON-LD.">
        {items && <span className="so-live"><span className="so-live-dot" aria-hidden="true" />{items.length} mục</span>}
        {items && count('gan-co') > 0 && <span className="chip" data-tone="warn">{count('gan-co')} mục gắn cờ</span>}
      </SoPageHead>
      {items && items.length > 0 && view && (
        <StatCards
          label="Số mục theo trạng thái"
          cards={FILTERS.map((f) => ({ key: f.key, label: f.label, count: count(f.key), ...CARD_LOOK[f.key], noteTone: f.key === 'gan-co' && count('gan-co') ? 'warn' : undefined }))}
          shown={view === 'list' ? filter : null}
          onShow={(key) => { setFilter(key); if (view !== 'list') showAs('list') }}
        />
      )}
      {error && (
        <ErrorBlock message="Không tải được kho tri thức." kept="Các mục đã duyệt vẫn còn nguyên." onRetry={load} />
      )}
      {(!items || !view) && !error && <Loading view={view} />}
      {items && items.length === 0 && <EmptyBlock text="Kho chưa có mục nào. Mục đầu tiên xuất hiện khi Lãnh đạo Sở duyệt một câu trả lời." action={{ href: '/so/hang-viec', label: 'Mở hàng việc' }} />}
      {items && items.length > 0 && view && (
        <section className="so-list so-panel so-cq" aria-labelledby="h-kb-list">
          <div className="so-list-head">
            <h2 id="h-kb-list" className="sec-title">{view === 'map' ? 'Bản đồ căn cứ' : 'Danh sách mục tri thức'}</h2>
            <div className="so-view" role="group" aria-label="Cách xem kho tri thức">
              {VIEWS.map(({ key, label, Icon }) => <button key={key} type="button" aria-pressed={view === key} onClick={() => showAs(key)}><Icon aria-hidden="true" />{label}</button>)}
            </div>
          </div>
          {view === 'list' && (
          <div className="so-toolbar">
            {view === 'list' && (
              <div className="so-filters" role="group" aria-label="Trạng thái mục tri thức">
                {FILTERS.map((f) => <button key={f.key} type="button" className="so-filter" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>{f.label} {count(f.key)}</button>)}
              </div>
            )}
            <label className="so-search">
              <MagnifyingGlass aria-hidden="true" />
              <span className="visually-hidden">Tìm mục tri thức</span>
              <input type="search" aria-label="Tìm mục tri thức" placeholder="Tìm tiêu đề hoặc mã KT" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
          </div>
          )}
          {view === 'map' && <MapView items={items} selected={chosen} onSelect={choose} canRevise={me.isCv} reveal={picked} />}
          {view === 'list' && (
            // Until an item is opened the table takes the whole width; the pane then takes the right column (so.css, .so-kb).
            <div className="so-kb">
              <div className="so-approve-list" ref={listRef}>
                <KnowledgeTable rows={shown} selectedId={selected?.id} labels={labels} onOpen={(id) => choose(itemKey(id))} />
              </div>
              {selected && <Detail key={selected.id} id={selected.id} canRevise={me.isCv} reveal={picked} listRef={listRef} onClose={() => setChosen(null)} />}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
