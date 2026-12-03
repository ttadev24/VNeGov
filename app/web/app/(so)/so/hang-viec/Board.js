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
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowsDownUp, Clock, Desk as DeskIcon, Kanban, MagnifyingGlass, Table, UserCircle, X } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { startPolling } from '../../../../lib/polling.js'
import { mayTakeFocus } from '../../../../lib/deskPane.js'
import { LANES, lanesOf, matchesQuery, queueView, saveQueueView, STATUS_FILTER } from '../../../../lib/queue.js'
import { ATTENTION_SHOW, attention, byDueGroup, byNote, DEFAULT_LIST, DUE_FILTERS, NOTES, pageOf, readListState, rowAction, saveListState, saveOrder, SORTS, sortRows } from '../../../../lib/queueList.js'
import { dueGroups } from '../../../../lib/deadlineDesk.js'
import { useNow } from '../../../../lib/useNow.js'
import { staffMe } from '../../../../lib/staffMe.js'
import { refreshSoCounts } from '../../../../lib/soCounts.js'
import QueueCard from '../../../../components/so/QueueCard.js'
import QueueTable from '../../../../components/so/QueueTable.js'
import QueueKpis from '../../../../components/so/QueueKpis.js'
import SoPageHead from '../../../../components/so/SoPageHead.js'
import { QueueAttention, QueueFlow } from '../../../../components/so/QueueAside.js'
import Pager from '../../../../components/so/Pager.js'
import UnsavedConfirm from '../../../../components/so/UnsavedConfirm.js'
import ClassifyPane from './ClassifyPane.js'
import Desk, { DeskSkeleton, focusQueueHeading, QUEUE_HEADING } from './Desk.js'
import Skeleton from '../../../../components/ui/Skeleton.js'
import ErrorBlock from '../../../../components/ui/ErrorBlock.js'
import EmptyBlock from '../../../../components/ui/EmptyBlock.js'

const REFRESH_MS = 15_000

// On a phone the four lanes are one column: the filter picks the lane shown (DESIGN.md section 5, Queue card).
function LaneFilter({ lanes, shown, onShow }) {
  return (
    <div className="so-filters so-lane-filter" role="group" aria-label="Lọc theo trạng thái">
      {lanes.map((lane) => (
        <button key={lane.key} type="button" className="so-filter" aria-pressed={shown === lane.key} onClick={() => onShow(lane.key)}>{lane.title} ({lane.rows.length})</button>
      ))}
    </div>
  )
}

// The table shows every lane at once, or the one the officer picked (DESIGN.md section 5, Queue table).
function StatusFilter({ lanes, shown, onShow }) {
  const options = [{ key: 'all', title: 'Tất cả', count: lanes.reduce((n, l) => n + l.rows.length, 0) }, ...lanes.map((l) => ({ key: l.key, title: l.title, count: l.rows.length }))]
  return (
    <div className="so-filters" role="group" aria-label="Lọc theo trạng thái">
      {options.map((o) => (
        <button key={o.key} type="button" className="so-filter" aria-pressed={shown === o.key} onClick={() => onShow(o.key)}>{o.title} ({o.count})</button>
      ))}
    </div>
  )
}

function ViewSwitch({ view, onView }) {
  return (
    <div className="so-view" role="group" aria-label="Cách hiển thị">
      <button type="button" aria-pressed={view === 'ban'} onClick={() => onView('ban')}><DeskIcon aria-hidden="true" />Bàn thư</button>
      <button type="button" aria-pressed={view === 'bang'} onClick={() => onView('bang')}><Table aria-hidden="true" />Bảng</button>
      <button type="button" aria-pressed={view === 'cot'} onClick={() => onView('cot')}><Kanban aria-hidden="true" />Cột</button>
    </div>
  )
}

function Lanes({ lanes, now, me, shown, selectedId, onOpen }) {
  return (
    <div className="so-lanes">
      {lanes.map((lane) => (
        <section key={lane.key} className="so-lane" data-shown={shown === lane.key ? '' : undefined} aria-labelledby={`lane-${lane.key}`}>
          <h2 id={`lane-${lane.key}`}>{lane.title} <span>{lane.rows.length}</span></h2>
          {lane.rows.length === 0 && <p className="so-empty">{lane.empty}</p>}
          {lane.rows.map((row) => <QueueCard key={row.id} row={row} now={now} me={me} selected={row.id === selectedId} onOpen={onOpen} />)}
        </section>
      ))}
    </div>
  )
}

/** The head of Hàng việc (DESIGN.md section 5, Page head): what is open now, and how much of it is late. */
function QueueHero({ open, overdue }) {
  return (
    <SoPageHead id={QUEUE_HEADING} title="Hàng việc" lede="Tiếp nhận, soạn thảo và theo dõi câu hỏi cần xác minh.">
      {open !== null && (
        <>
          <span className="so-live"><span className="so-live-dot" aria-hidden="true" />{open} câu đang mở</span>
          {overdue > 0 && <span className="chip" data-tone="late">{overdue} câu quá hạn</span>}
        </>
      )}
    </SoPageHead>
  )
}

/**
 * Screen 8: the queue after the design team's mockup: the hero, the four lanes as figures, then the list (by default one table
 * sorted by deadline, with its status tabs, deadline filter, order and pages; or the desk, or four columns), with the answer cycle
 * and what needs attention beside the table. A new question opens its classify pane; a link that filters by status opens the table.
 */
export default function Board() {
  const router = useRouter()
  const params = useSearchParams()
  const asked = params.get('status')
  const status = STATUS_FILTER[asked] ? asked : null
  const now = useNow()
  const me = staffMe()
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [shown, setShown] = useState(LANES[0].key)
  // The list's own state (DESIGN.md section 5, Queue list): the lane tab, the deadline group, only the officer's drafts, a line
  // of "Cần chú ý" that no other filter names (NOTES), the order, the search, the page and its size. It is kept in this tab, so
  // opening a question and coming back finds the list as it was. Any change but the page starts at page 1.
  const [list, setList] = useState(DEFAULT_LIST)
  const { filter, due, mine, note, sort, query, page, per } = list
  const patch = (change) => setList((current) => ({ ...current, page: 1, ...change }))
  const setFilter = (value) => patch({ filter: value })
  const setQuery = (value) => patch({ query: value })
  const searchRef = useRef(null)
  const listRef = useRef(null)
  // Text typed in the desk's slip and not saved: a view switch asks first, and the desk stays while it is there.
  const [deskDirty, setDeskDirty] = useState(false)
  // An attach sheet is open over the desk. The desk stays under it even when the queue empties: the sheet and the reasons it
  // shows would go with it, and the attach would look done.
  const [sheetOpen, setSheetOpen] = useState(false)
  const deskHeld = deskDirty || sheetOpen
  // The saved view is read after the first paint, so the prerendered page and the browser agree. A status filter is a list of
  // one status, so it opens the table without changing what is saved. A filter that comes or goes drops the picked question,
  // whose pane would otherwise stand beside the desk, and leaves a desk with unsaved text or an open attach sheet where it is.
  const [view, setView] = useState(null)
  useEffect(() => {
    setSelected(null)
    setView((current) => (current === 'ban' && deskHeld ? current : status ? 'bang' : queueView()))
    // A status link reads one status, so the list's own filters start again (a filter left from before could hide all of it);
    // without one, the list comes back as this tab left it.
    setList(status ? (current) => ({ ...current, filter: 'all', due: 'all', mine: false, note: null, page: 1 }) : readListState())
  }, [status])
  // The top bar's search opens this page with ?q=; the list's search takes it over.
  const askedQuery = params.get('q')
  useEffect(() => { if (askedQuery !== null) patch({ query: askedQuery }) }, [askedQuery])
  // A line of "Cần chú ý" elsewhere (Bảng điều hành) opens this page with ?xem=<key>: the table with exactly those questions.
  const askedNote = params.get('xem')
  useEffect(() => {
    // Only a key of its own: ?xem=constructor names nothing.
    const show = Object.hasOwn(ATTENTION_SHOW, askedNote ?? '') ? ATTENTION_SHOW[askedNote] : undefined
    if (!show) return
    patch({ query: '', filter: show.status ?? 'all', due: show.due ?? 'all', mine: Boolean(show.mine), note: show.note ?? null })
    setView('bang')
  }, [askedNote])
  // A lane named elsewhere (the ring of Bảng điều hành) opens with ?lan=<key>: the table with that lane alone.
  const askedLane = params.get('lan')
  useEffect(() => {
    if (!LANES.some((l) => l.key === askedLane)) return
    patch({ query: '', filter: askedLane, due: 'all', mine: false, note: null })
    setView('bang')
  }, [askedLane])
  // The untouched first state is never written: it would cover what this tab kept before it is read (React runs the effects of
  // a page twice when developing). Every change makes a new object, so a list set back to the defaults is still saved.
  useEffect(() => { if (list !== DEFAULT_LIST) saveListState(list) }, [list])
  // "/" takes the officer to the search from anywhere on the page but a field, as in many work tools.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return
      if (e.target.closest?.('input, textarea, select, [contenteditable="true"], dialog[open]')) return
      if (!searchRef.current) return
      e.preventDefault()
      searchRef.current.focus()
      searchRef.current.select()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
  const [askView, setAskView] = useState(null)
  const showView = (next) => {
    setView(next)
    setSelected(null)
    saveQueueView(next)
  }
  const pickView = (next) => (view === 'ban' && next !== 'ban' && deskDirty ? setAskView(next) : showView(next))
  // askView is the view waiting for "Bỏ phần đang gõ": a name from the view switch, or { apply } from a figure or a line of
  // "Cần chú ý", whose filters are applied only then and whose table is not saved as the officer's view.
  const answerView = (discard) => {
    const next = askView
    setAskView(null)
    if (!discard) document.querySelector('.so-view button[aria-pressed="true"]')?.focus()
    else {
      setDeskDirty(false)
      if (typeof next === 'string') showView(next)
      else {
        next.apply()
        setView('bang')
        setSelected(null)
        toList()
      }
    }
  }

  const path = status ? `/questions?status=${status}` : '/questions'
  const load = useCallback(async () => {
    setError('')
    try {
      setRows(await api(path))
    } catch (e) {
      if (!e.superseded) setError(e.message)
    }
  }, [path])
  useEffect(() => { load() }, [load])
  // The queue reads itself again while the tab is in view, so a citizen's answer shows without a reload. It replaces only the
  // rows: the open classify pane keeps what it loaded, and a failed read leaves the rows shown for the next tick to retry.
  useEffect(() => startPolling(async () => {
    if (document.visibilityState !== 'visible') return
    setRows(await api(path))
    setError('')
  }, REFRESH_MS, { immediate: false }), [path])

  // The last open question left while the officer was in the list: the focus it held goes to the screen heading, under an open
  // attach sheet only once that has closed.
  const hadRows = useRef(false)
  useEffect(() => {
    if (!rows || sheetOpen) return
    if (rows.length === 0 && hadRows.current && mayTakeFocus(document.activeElement, document.body)) focusQueueHeading()
    hadRows.current = rows.length > 0
  }, [rows, sheetOpen])


  const allLanes = useMemo(() => lanesOf(rows ?? []), [rows])
  const lanes = useMemo(() => lanesOf((rows ?? []).filter((r) => matchesQuery(r, query))), [rows, query])
  const listed = useMemo(() => {
    const inLane = filter === 'all' ? lanes.flatMap((l) => l.rows) : lanes.find((l) => l.key === filter).rows
    const inDue = byNote(byDueGroup(inLane, due, now), note)
    return sortRows(mine ? inDue.filter((r) => r.draftedBy && r.draftedBy === me.username) : inDue, sort)
  }, [lanes, filter, due, mine, note, sort, now, me.username])
  // A refresh keeps the page (pageOf keeps it in range). The drafting screen's "Câu trước" and "Câu sau" follow this order.
  const at = pageOf(listed, page, per)
  useEffect(() => { if (view === 'bang') saveOrder(listed.map((r) => r.id)) }, [listed, view])
  const narrowed = due !== 'all' || mine || Boolean(note)
  const tableEmpty = query.trim() ? 'Không có câu hỏi nào khớp với từ đang tìm.'
    : narrowed ? 'Không có câu hỏi nào trong bộ lọc này.'
      : (LANES.find((l) => l.key === filter)?.empty ?? 'Không có câu hỏi nào.')
  const open = (row) => (row.status === 'moi' ? setSelected(row) : router.push(`/so/hang-viec?id=${row.id}`))
  // A question that has gone (classified by someone else, or answered) leaves the pane with it.
  const pane = selected && rows?.find((r) => r.id === selected.id && r.status === 'moi')
  const overdue = useMemo(() => (rows ? dueGroups(rows, now).find((g) => g.key === 'qua-han').rows.length : 0), [rows, now])
  const notes = useMemo(() => attention(rows ?? [], now, me.username), [rows, now, me.username])
  const steps = { moi: allLanes[0].rows.length, soan: allLanes[1].rows.length + allLanes[2].rows.length, duyet: allLanes[3].rows.length }
  // A status link (?status=) reads only that status, so the figures, the steps and "Cần chú ý", which count every open question,
  // are left out while it holds; "Bỏ lọc" brings them back.
  const whole = !status

  function classified(action) {
    setSelected(null)
    if (action === 'draft' || action === 'clarify') router.push(`/so/hang-viec?id=${selected.id}`)
    else load()
  }

  // A figure, a line of "Cần chú ý" or a page button show the table with what they name, at the top of the list. A figure or a
  // line names every question it counts, so the search is cleared; from another view the table is shown without being saved as
  // the officer's view, and over unsaved text in the desk the filters wait for "Bỏ phần đang gõ".
  const toList = () => requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }))
  const jumpToList = (apply) => {
    if (view === 'ban' && deskDirty) return setAskView({ apply })
    apply()
    if (view !== 'bang') {
      setView('bang')
      setSelected(null)
    }
    toList()
  }
  const showList = ({ status: lane = 'all', due: group = 'all', mine: own = false, note: line = null }) => () =>
    patch({ query: '', filter: lane, due: group, mine: own, note: line })
  const showLane = (key) => jumpToList(showList({ status: view === 'bang' && filter === key && due === 'all' && !mine && !note ? 'all' : key }))
  const showNote = (show) => jumpToList(showList(show))

  return (
    <div className="so-page so-queue so-page-wide">
      <QueueHero open={rows && whole ? rows.length : null} overdue={overdue} />
      {status && (
        <p className="so-filter-note" role="status">
          Đang lọc: {STATUS_FILTER[status]}
          <Link className="btn btn-sm btn-ghost" href="/so/hang-viec"><X aria-hidden="true" />Bỏ lọc</Link>
        </p>
      )}
      {whole && rows && rows.length > 0 && <QueueKpis lanes={allLanes} now={now} shown={view === 'bang' ? filter : null} onShow={showLane} />}
      {error && <ErrorBlock message="Không tải được hàng việc." onRetry={load} />}
      {whole && !rows && !error && <div className="so-kpis" aria-hidden="true">{LANES.map((l) => <Skeleton key={l.key} lines={1} height={96} />)}</div>}
      {!rows && !error && (view === 'ban' || !view) && <DeskSkeleton />}
      {!rows && !error && view === 'bang' && (
        <div className="queue-table-wrap" aria-busy="true" aria-label="Đang tải hàng việc"><Skeleton lines={5} height={56} /></div>
      )}
      {!rows && !error && view === 'cot' && (
        <div className="so-lanes" aria-busy="true" aria-label="Đang tải hàng việc">
          {LANES.map((l) => <div key={l.key} className="so-lane" data-shown={l.key === shown ? '' : undefined}><Skeleton lines={2} height={84} /></div>)}
        </div>
      )}
      {rows && rows.length === 0 && !deskHeld && (
        <EmptyBlock text="Chưa có câu hỏi nào cần Sở xử lý. Câu hỏi người dân gửi sẽ hiện ở đây." action={{ label: 'Tải lại', onClick: () => { load(); refreshSoCounts() } }} />
      )}
      {rows && (rows.length > 0 || deskHeld) && view && (
        <div className="so-queue-grid" data-side={whole && view === 'bang' && !pane ? '' : undefined}>
          <section className="so-list so-panel so-cq" ref={listRef} aria-labelledby="h-list">
            <div className="so-list-head">
              <h2 id="h-list" className="sec-title">Danh sách hàng việc</h2>
              <ViewSwitch view={view} onView={pickView} />
            </div>
            {view === 'bang' && <StatusFilter lanes={lanes} shown={filter} onShow={setFilter} />}
            {view === 'cot' && <LaneFilter lanes={lanes} shown={shown} onShow={setShown} />}
            <div className="so-toolbar">
              <label className="so-search">
                <MagnifyingGlass aria-hidden="true" />
                <span className="visually-hidden">Tìm câu hỏi hoặc mã theo dõi</span>
                <input ref={searchRef} type="search" placeholder="Tìm mã hoặc câu hỏi" aria-keyshortcuts="/" value={query} onChange={(e) => setQuery(e.target.value)} />
                <kbd className="so-key" aria-hidden="true">/</kbd>
              </label>
              {view === 'bang' && (
                <>
                  <label className="so-select">
                    <Clock aria-hidden="true" /><span>Hạn trả lời</span>
                    <select value={due} onChange={(e) => patch({ due: e.target.value })}>
                      {DUE_FILTERS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                    </select>
                  </label>
                  <label className="so-select">
                    <ArrowsDownUp aria-hidden="true" /><span>Sắp xếp</span>
                    <select value={sort} onChange={(e) => patch({ sort: e.target.value })}>
                      {SORTS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                    </select>
                  </label>
                  {me.username && (
                    <button type="button" className="so-filter so-mine" aria-pressed={mine} onClick={() => patch({ mine: !mine })}><UserCircle aria-hidden="true" />Câu tôi soạn</button>
                  )}
                  {note && (
                    <button type="button" className="so-filter so-note-chip" aria-pressed="true" onClick={() => patch({ note: null })}>
                      {NOTES[note].label}<X aria-hidden="true" /><span className="visually-hidden">, bỏ lọc này</span>
                    </button>
                  )}
                </>
              )}
            </div>
            {askView && <UnsavedConfirm onDiscard={() => answerView(true)} onKeep={() => answerView(false)} />}
            <div className="so-board">
              {pane && <ClassifyPane key={pane.id} row={pane} canAct={me.isCv} onDone={classified} />}
              <div className="so-lanes-wrap">
                {view === 'ban' && <Desk rows={rows} query={query} now={now} me={me} onAttached={load} dirty={deskDirty} onDirty={setDeskDirty} onSheet={setSheetOpen} />}
                {view === 'bang' && (
                  <>
                    <QueueTable rows={at.rows} now={now} me={me.username} selectedId={pane?.id} onOpen={open} empty={tableEmpty} act={(row) => rowAction(row, me)} />
                    <Pager at={at} noun="câu hỏi" per={per} onPage={(p) => { setList((current) => ({ ...current, page: p })); toList() }} onPer={(n) => patch({ per: n })} />
                  </>
                )}
                {view === 'cot' && <Lanes lanes={lanes} now={now} me={me.username} shown={shown} selectedId={pane?.id} onOpen={open} />}
              </div>
            </div>
          </section>
          {whole && view === 'bang' && !pane && (
            <aside className="so-queue-side" aria-label="Quy trình và việc cần chú ý">
              <QueueFlow counts={steps} />
              <QueueAttention items={notes} onShow={showNote} />
            </aside>
          )}
        </div>
      )}
    </div>
  )
}
