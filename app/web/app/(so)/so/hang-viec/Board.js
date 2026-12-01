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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Desk as DeskIcon, Kanban, MagnifyingGlass, Table, X } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { startPolling } from '../../../../lib/polling.js'
import { mayTakeFocus } from '../../../../lib/deskPane.js'
import { byDue, LANES, lanesOf, matchesQuery, queueView, saveQueueView, STATUS_FILTER } from '../../../../lib/queue.js'
import { useNow } from '../../../../lib/useNow.js'
import { staffMe } from '../../../../lib/staffMe.js'
import { refreshSoCounts } from '../../../../lib/soCounts.js'
import QueueCard from '../../../../components/so/QueueCard.js'
import QueueTable from '../../../../components/so/QueueTable.js'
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

/**
 * Screen 8: the queue as the desk sorted by deadline (the default), one table sorted by deadline, or four columns by status, the
 * clock on each card, and a pane that opens on a new question with its ways to deal with it. A link that filters by status opens
 * the table.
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
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(LANES[0].key)
  const [filter, setFilter] = useState('all')
  // Text typed in the desk's slip and not saved: a view switch asks first, and the desk stays while it is there.
  const [deskDirty, setDeskDirty] = useState(false)
  // An attach sheet is open over the desk. The desk stays under it even when the queue empties: the sheet and the reasons it
  // shows would go with it, and the attach would look done.
  const [sheetOpen, setSheetOpen] = useState(false)
  // The saved view is read after the first paint, so the prerendered page and the browser agree. A status filter is a list of
  // one status, so it opens the table without changing what is saved. A filter that comes or goes drops the picked question,
  // whose pane would otherwise stand beside the desk, and leaves a desk with unsaved text or an open attach sheet where it is.
  const [view, setView] = useState(null)
  useEffect(() => {
    setSelected(null)
    setView((current) => (current === 'ban' && (deskDirty || sheetOpen) ? current : status ? 'bang' : queueView()))
  }, [status])
  const [askView, setAskView] = useState(null)
  const showView = (next) => {
    setView(next)
    setSelected(null)
    saveQueueView(next)
  }
  const pickView = (next) => (view === 'ban' && next !== 'ban' && deskDirty ? setAskView(next) : showView(next))
  const answerView = (discard) => {
    const next = askView
    setAskView(null)
    if (!discard) document.querySelector('.so-view button[aria-pressed="true"]')?.focus()
    else {
      setDeskDirty(false)
      showView(next)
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

  const lanes = useMemo(() => lanesOf((rows ?? []).filter((r) => matchesQuery(r, query))), [rows, query])
  const tableRows = useMemo(() => byDue(filter === 'all' ? lanes.flatMap((l) => l.rows) : lanes.find((l) => l.key === filter).rows), [lanes, filter])
  const tableEmpty = query.trim() ? 'Không có câu hỏi nào khớp với từ đang tìm.' : (LANES.find((l) => l.key === filter)?.empty ?? 'Không có câu hỏi nào.')
  const open = (row) => (row.status === 'moi' ? setSelected(row) : router.push(`/so/hang-viec?id=${row.id}`))
  // A question that has gone (classified by someone else, or answered) leaves the pane with it.
  const pane = selected && rows?.find((r) => r.id === selected.id && r.status === 'moi')

  function classified(action) {
    setSelected(null)
    if (action === 'draft' || action === 'clarify') router.push(`/so/hang-viec?id=${selected.id}`)
    else load()
  }

  return (
    <div className="so-page">
      <header className="so-head">
        <div>
          <h1 id={QUEUE_HEADING} tabIndex={-1}>Hàng việc</h1>
          <p className="so-sub">Câu hỏi người dân gửi cho Sở, theo hạn trả lời.</p>
        </div>
        <div className="so-search">
          <MagnifyingGlass aria-hidden="true" />
          <input type="search" aria-label="Tìm câu hỏi hoặc mã theo dõi" placeholder="Tìm câu hỏi, mã theo dõi" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </header>
      {status && (
        <p className="so-filter-note" role="status">
          Đang lọc: {STATUS_FILTER[status]}
          <Link className="btn btn-sm btn-ghost" href="/so/hang-viec"><X aria-hidden="true" />Bỏ lọc</Link>
        </p>
      )}
      {error && <ErrorBlock message="Không tải được hàng việc." onRetry={load} />}
      {!rows && !error && (view === 'ban' || !view) && <DeskSkeleton />}
      {!rows && !error && view === 'bang' && (
        <div className="queue-table-wrap" aria-busy="true" aria-label="Đang tải hàng việc"><Skeleton lines={4} height={56} /></div>
      )}
      {!rows && !error && view === 'cot' && (
        <div className="so-lanes" aria-busy="true" aria-label="Đang tải hàng việc">
          {LANES.map((l) => <div key={l.key} className="so-lane" data-shown={l.key === shown ? '' : undefined}><Skeleton lines={2} height={84} /></div>)}
        </div>
      )}
      {rows && rows.length === 0 && !deskDirty && !sheetOpen && (
        <EmptyBlock text="Chưa có câu hỏi nào cần Sở xử lý. Câu hỏi người dân gửi sẽ hiện ở đây." action={{ label: 'Tải lại', onClick: () => { load(); refreshSoCounts() } }} />
      )}
      {rows && (rows.length > 0 || deskDirty || sheetOpen) && view && (
        <div className="so-cq">
          <div className="so-toolbar">
            {view === 'bang' && <StatusFilter lanes={lanes} shown={filter} onShow={setFilter} />}
            {view === 'cot' && <LaneFilter lanes={lanes} shown={shown} onShow={setShown} />}
            <ViewSwitch view={view} onView={pickView} />
          </div>
          {askView && <UnsavedConfirm onDiscard={() => answerView(true)} onKeep={() => answerView(false)} />}
          <div className="so-board">
            {pane && <ClassifyPane key={pane.id} row={pane} canAct={me.isCv} onDone={classified} />}
            <div className="so-lanes-wrap">
              {view === 'ban' && <Desk rows={rows} query={query} now={now} me={me} onAttached={load} dirty={deskDirty} onDirty={setDeskDirty} onSheet={setSheetOpen} />}
              {view === 'bang' && <QueueTable rows={tableRows} now={now} me={me.username} selectedId={pane?.id} onOpen={open} empty={tableEmpty} />}
              {view === 'cot' && <Lanes lanes={lanes} now={now} me={me.username} shown={shown} selectedId={pane?.id} onOpen={open} />}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
