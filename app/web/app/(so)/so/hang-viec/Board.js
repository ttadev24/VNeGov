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
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { MagnifyingGlass, X } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { LANES, lanesOf, STATUS_FILTER } from '../../../../lib/queue.js'
import { useNow } from '../../../../lib/useNow.js'
import { staffMe } from '../../../../lib/staffMe.js'
import { refreshSoCounts } from '../../../../lib/soCounts.js'
import QueueCard from '../../../../components/so/QueueCard.js'
import ClassifyPane from './ClassifyPane.js'
import Skeleton from '../../../../components/ui/Skeleton.js'
import ErrorBlock from '../../../../components/ui/ErrorBlock.js'
import EmptyBlock from '../../../../components/ui/EmptyBlock.js'

const matches = (row, query) => !query || `${row.question} ${row.code}`.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi'))

// On a phone the three lanes are one column: the filter picks the lane shown (DESIGN.md section 5, Queue card).
function LaneFilter({ lanes, shown, onShow }) {
  return (
    <div className="so-filters so-lane-filter" role="group" aria-label="Lọc theo trạng thái">
      {lanes.map((lane) => (
        <button key={lane.key} type="button" className="so-filter" aria-pressed={shown === lane.key} onClick={() => onShow(lane.key)}>{lane.title} ({lane.rows.length})</button>
      ))}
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

/** Screen 8: three columns by status, the clock on each card, and a pane that opens on a new question with its ways to deal with it. */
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

  const load = useCallback(async () => {
    setError('')
    try {
      setRows(await api(status ? `/questions?status=${status}` : '/questions'))
    } catch (e) {
      if (!e.superseded) setError(e.message)
    }
  }, [status])
  useEffect(() => { load() }, [load])

  const lanes = useMemo(() => lanesOf((rows ?? []).filter((r) => matches(r, query))), [rows, query])
  const open = (row) => (row.status === 'moi' ? setSelected(row) : router.push(`/so/hang-viec?id=${row.id}`))
  // A question that has gone (classified by someone else, or answered) leaves the pane with it.
  const pane = selected && rows?.find((r) => r.id === selected.id && r.status === 'moi')

  function classified(action) {
    setSelected(null)
    if (action === 'draft') router.push(`/so/hang-viec?id=${selected.id}`)
    else load()
  }

  return (
    <div className="so-page">
      <header className="so-head">
        <div>
          <h1>Hàng việc</h1>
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
      {!rows && !error && (
        <div className="so-lanes" aria-busy="true" aria-label="Đang tải hàng việc">
          {LANES.map((l) => <div key={l.key} className="so-lane" data-shown={l.key === shown ? '' : undefined}><Skeleton lines={2} height={84} /></div>)}
        </div>
      )}
      {rows && rows.length === 0 && (
        <EmptyBlock text="Chưa có câu hỏi nào cần Sở xử lý. Câu hỏi người dân gửi sẽ hiện ở đây." action={{ label: 'Tải lại', onClick: () => { load(); refreshSoCounts() } }} />
      )}
      {rows && rows.length > 0 && (
        <div className="so-cq">
          <div className="so-board">
            {pane && <ClassifyPane key={pane.id} row={pane} canAct={me.isCv} onDone={classified} />}
            <div className="so-lanes-wrap">
              <LaneFilter lanes={lanes} shown={shown} onShow={setShown} />
              <Lanes lanes={lanes} now={now} me={me.username} shown={shown} selectedId={pane?.id} onOpen={open} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
