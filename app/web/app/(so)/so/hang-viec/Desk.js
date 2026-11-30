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
import { useEffect, useMemo, useRef, useState } from 'react'
import { Warning } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { deskCards, dueGroups } from '../../../../lib/deadlineDesk.js'
import { byDue, matchesQuery } from '../../../../lib/queue.js'
import { isStacked, scrollToPane } from '../../../../components/so/reveal.js'
import ClusterCard from '../../../../components/so/ClusterCard.js'
import DeadlineStrip from '../../../../components/so/DeadlineStrip.js'
import QueueTable from '../../../../components/so/QueueTable.js'
import Skeleton from '../../../../components/ui/Skeleton.js'
import ClusterPane from './ClusterPane.js'

/** The id of the screen heading "Hàng việc", which takes the focus when the open cluster is gone. */
export const QUEUE_HEADING = 'hang-viec-title'

/** The loading placeholder in the shape of the desk: the strip, then a few cards. */
export function DeskSkeleton() {
  return (
    <div className="desk so-sk" aria-busy="true" aria-label="Đang tải hàng việc">
      <Skeleton lines={1} height={72} />
      <div className="desk-cards"><div className="cluster-grid">{[0, 1, 2].map((i) => <Skeleton key={i} lines={1} height={160} />)}</div></div>
    </div>
  )
}

/**
 * The view "Bàn thư" of Hàng việc (DESIGN.md section 5, Deadline desk): the due strip, the cluster cards and the cluster pane.
 * `rows` are the open questions the board read; the clusters are read again each time they change, so both refresh together.
 * When the clusters were never read, the rows are shown as the table with a line saying so, and onOpen opens a row there.
 * onAttached asks the board to read the queue again after a question moved on.
 */
export default function Desk({ rows, query, now, me, onOpen, onAttached }) {
  const [read, setRead] = useState(null)
  const [failed, setFailed] = useState(false)
  const [active, setActive] = useState(null)
  const [openId, setOpenId] = useState(null)
  const asked = useRef(0)
  const seen = useRef(new Set())
  const cardsRef = useRef(null)
  const paneRef = useRef(null)

  useEffect(() => {
    const call = ++asked.current
    api('/questions/clusters').then(
      (next) => { if (call === asked.current) { setRead(next); setFailed(false) } },
      // A failed refresh keeps the clusters read before; the next refresh tries again.
      (e) => { if (call === asked.current && !e.superseded) setFailed(true) },
    )
  }, [rows])

  const groups = useMemo(() => dueGroups(rows, now), [rows, now])
  const group = groups.find((g) => g.key === active) ?? null
  // Only the clusters whose questions the board holds: a filtered board (?status=) keeps its own.
  const clusters = useMemo(() => {
    const held = new Set(rows.map((r) => r.id))
    return (read?.clusters ?? []).filter((c) => c.rows.some((id) => held.has(id)))
  }, [read, rows])
  const cards = useMemo(() => deskCards(clusters, rows, { group, query }), [clusters, rows, group, query])
  const open = clusters.find((c) => c.id === openId) ?? null
  const openRows = useMemo(() => {
    if (!open) return []
    const byId = new Map(rows.map((r) => [r.id, r]))
    return open.rows.map((id) => byId.get(id)).filter(Boolean)
  }, [open, rows])

  // A card is revealed the first time it is drawn, never again on a refresh or a change of filter.
  useEffect(() => { for (const c of cards) seen.current.add(c.id) }, [cards])

  // The open cluster is gone (its questions answered or moved elsewhere): the pane closes, and when the focus was in it the
  // screen heading takes it.
  useEffect(() => {
    if (!openId || !read || open) return
    setOpenId(null)
    if (!document.activeElement || document.activeElement === document.body) document.getElementById(QUEUE_HEADING)?.focus()
  }, [openId, read, open])

  // Under the cards (a narrow screen) the pane is brought into view, or opening it would seem to do nothing.
  useEffect(() => {
    if (openId && isStacked(cardsRef.current, paneRef.current)) scrollToPane(paneRef.current)
  }, [openId])

  const close = () => {
    const id = openId
    setOpenId(null)
    const button = document.querySelector(`[data-cluster="${CSS.escape(id)}"] .cluster-open`)
    if (button) button.focus()
    else document.getElementById(QUEUE_HEADING)?.focus()
  }

  if (!read && failed) {
    const shown = byDue(rows.filter((r) => matchesQuery(r, query)))
    return (
      <div className="desk">
        <p className="so-note" role="status"><span className="chip" data-tone="warn"><Warning aria-hidden="true" />Chưa có bàn thư</span>Không đọc được các cụm câu hỏi, nên hàng việc hiện ở dạng Bảng.</p>
        <QueueTable rows={shown} now={now} me={me.username} onOpen={onOpen} empty={query.trim() ? 'Không có câu hỏi nào khớp với từ đang tìm.' : 'Không có câu hỏi nào.'} />
      </div>
    )
  }
  if (!read) return <DeskSkeleton />

  const empty = query.trim() ? 'Không có câu hỏi nào khớp với từ đang tìm.' : 'Không có cụm nào trong nhóm này.'
  return (
    <div className="desk">
      <DeadlineStrip groups={groups} active={active} onPick={setActive} />
      {!read.grouped && <p className="so-note" role="status"><span className="chip" data-tone="warn"><Warning aria-hidden="true" />Chưa gom được câu giống nhau</span>Mỗi câu hỏi đứng một thẻ.</p>}
      {read.capped && <p className="so-note">Chỉ gom 100 câu có hạn sớm nhất.</p>}
      <div className="desk-board">
        <div className="desk-cards" ref={cardsRef}>
          {cards.length === 0
            ? <p className="so-empty">{empty}</p>
            : (
              <ul className="cluster-grid" aria-label="Các cụm câu hỏi">
                {cards.map((card) => (
                  <ClusterCard key={card.id} card={{ ...card, fresh: !seen.current.has(card.id), selected: card.id === openId }} now={now}
                    canAttach={me.isCv} onOpen={(c) => setOpenId(c.id)} />
                ))}
              </ul>
            )}
        </div>
        {open && (
          <div className="desk-pane" ref={paneRef}>
            <ClusterPane key={open.id} card={open} rows={openRows} me={me} onClose={close} onDone={onAttached} />
          </div>
        )}
      </div>
    </div>
  )
}
