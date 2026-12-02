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
import { Warning } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { cardAfterAttach, deskCards, dueGroups, rowCard } from '../../../../lib/deadlineDesk.js'
import { cardKeys, mayTakeFocus, settlePane } from '../../../../lib/deskPane.js'
import { byDue, matchesQuery } from '../../../../lib/queue.js'
import { refreshSoCounts } from '../../../../lib/soCounts.js'
import { isStacked, scrollToPane } from '../../../../components/so/reveal.js'
import ClusterCard from '../../../../components/so/ClusterCard.js'
import DeadlineStrip from '../../../../components/so/DeadlineStrip.js'
import QueueTable from '../../../../components/so/QueueTable.js'
import Skeleton from '../../../../components/ui/Skeleton.js'
import AttachSheet from './AttachSheet.js'
import ClusterPane from './ClusterPane.js'

/** The id of the screen heading "Hàng việc", which takes the focus when the open cluster is gone. */
export const QUEUE_HEADING = 'hang-viec-title'
export const focusQueueHeading = () => document.getElementById(QUEUE_HEADING)?.focus()

// "Xem cụm" of the card of this cluster takes the focus, or the screen heading when no such card is drawn.
function focusCard(clusterId) {
  const button = clusterId && document.querySelector(`[data-cluster="${CSS.escape(clusterId)}"] .cluster-open`)
  if (button) button.focus()
  else focusQueueHeading()
}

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
 * When the clusters cannot be read, the rows are shown as the table with a line saying so; an open pane stays, and a row of the
 * table opens its question in the pane's slip, never on another page or in a second pane. A specialist's "Phân phát" opens the
 * attach sheet, which onSheet reports open or closed so the board keeps the desk under it. onAttached asks the board to read
 * the queue again after a question moved on, or may have. `dirty` says the slip holds text that is not saved, which no refresh
 * and no single click may take away; the board keeps it, and onDirty sets it.
 */
export default function Desk({ rows, query, now, me, onAttached, dirty, onDirty, onSheet }) {
  const [read, setRead] = useState(null)
  const [failed, setFailed] = useState(false)
  const [active, setActive] = useState(null)
  // The open pane: the picked question, its last card (whose rows are the questions it held at the last read), and how many
  // times it was opened.
  const [pane, setPane] = useState(null)
  // What waits for the officer's answer to "the text will be lost".
  const [asking, setAsking] = useState(null)
  // The open attach sheet, held as it was at the click, so a regrouping behind it never changes what it asks for: the cluster,
  // the entry, the cluster's questions, the button that opened it and `done`, the ids it reports attached.
  const [sheet, setSheet] = useState(null)
  // The closed sheet whose focus still has to be put back.
  const [back, setBack] = useState(null)
  const asked = useRef(0)
  const settled = useRef(0)
  const seen = useRef(new Set())
  // The key of each card at the last read, by question, so a card that lost its oldest question stays the same card.
  const held = useRef(new Map())
  const cardsRef = useRef(null)
  const paneRef = useRef(null)

  useEffect(() => {
    const call = ++asked.current
    // Any answer newer than the last one applied counts, so reads slower than the refresh still land.
    api('/questions/clusters').then(
      (next) => { if (call > settled.current) { settled.current = call; setRead(next); setFailed(false) } },
      (e) => { if (!e.superseded && call > settled.current) { settled.current = call; setFailed(true) } },
    )
  }, [rows])

  const groups = useMemo(() => dueGroups(rows, now), [rows, now])
  const group = groups.find((g) => g.key === active) ?? null
  const openIds = useMemo(() => new Set(rows.map((r) => r.id)), [rows])
  // Only the clusters whose questions the board holds: a filtered board (?status=) keeps its own.
  const clusters = useMemo(() => (read?.clusters ?? []).filter((c) => c.rows.some((id) => openIds.has(id))), [read, openIds])
  const cards = useMemo(() => deskCards(clusters, rows, { group, query }), [clusters, rows, group, query])
  // Keyed over every cluster, not only the cards shown, so a card hidden by a filter comes back as the same card.
  const { keys, next: nextHeld } = useMemo(() => cardKeys(clusters, held.current), [clusters])
  useEffect(() => { held.current = nextHeld }, [nextHeld])
  const place = pane && settlePane({ picked: pane.picked, members: pane.card.rows }, clusters, openIds, dirty)
  const shown = place && !place.close ? place : null
  const paneCard = shown ? (shown.cluster ?? pane.card) : null
  const paneRows = shown ? shown.members.map((id) => rows.find((r) => r.id === id)).filter(Boolean) : []

  // A card is revealed the first time it is drawn, never again on a refresh or a change of filter.
  useEffect(() => { for (const c of cards) seen.current.add(keys.get(c.id)) }, [cards, keys])

  // Each read settles the pane: it follows its question, and closes only when none of its questions is open and nothing is
  // unsaved; the screen heading then takes the focus that the pane held. It runs after every render and writes only a change.
  useEffect(() => {
    if (!place) return
    if (place.close) {
      setPane(null)
      if (mayTakeFocus(document.activeElement, document.body)) focusQueueHeading()
      return
    }
    const card = place.cluster ?? pane.card
    if (place.picked !== pane.picked || card !== pane.card) setPane((p) => p && { ...p, picked: place.picked, card })
  })

  // Under the cards (a narrow screen) the pane is brought into view, or opening it would seem to do nothing.
  useEffect(() => {
    if (pane?.opened && isStacked(cardsRef.current, paneRef.current)) scrollToPane(paneRef.current)
  }, [pane?.opened])

  const attach = (card) => {
    setBack(null)
    setSheet({ clusterId: card.id, knowledgeId: card.knowledge.id, members: card.rows, opener: document.activeElement, done: new Set() })
  }
  const sheetOpen = Boolean(sheet)
  useEffect(() => {
    onSheet(sheetOpen)
    return () => onSheet(false)
  }, [sheetOpen, onSheet])
  const sheetDone = (ids) => {
    // Added to the set the state already holds: the sheet may close before the desk has drawn again.
    for (const id of ids) sheet.done.add(id)
    refreshSoCounts()
    onAttached()
  }
  const sheetClosed = () => {
    setSheet(null)
    // A browser that does not focus a clicked button leaves the page body as the opener; the card then takes the focus.
    if (!sheet.done.size && sheet.opener !== document.body && sheet.opener?.isConnected) sheet.opener.focus()
    else setBack(sheet)
  }
  // Once the desk no longer holds an attached question, the focus goes to the card of those left, or to the screen heading. It
  // waits for that read, so the card cannot move or go from under it, and leaves a focus the officer has put elsewhere.
  useEffect(() => {
    if (!back) return
    const card = failed ? null : cardAfterAttach(read.clusters, cards, back.members, back.done)
    if (card === undefined) return
    setBack(null)
    const held = document.activeElement
    if (held !== back.opener && held?.id !== QUEUE_HEADING && !mayTakeFocus(held, document.body, cardsRef.current)) return
    focusCard(card?.id)
  })

  // A click that would take away unsaved text asks first.
  const guard = (go) => (dirty ? setAsking(() => go) : go())
  const answer = (discard) => {
    const go = asking
    setAsking(null)
    if (discard) {
      onDirty(false)
      go()
    } else document.querySelector('.cluster-pane h2')?.focus()
  }
  // Opening what is already open brings the pane back to the officer instead: its title takes the focus and, under the cards, it
  // scrolls into view. Nothing in the slip changes, so nothing is asked.
  const again = () => setPane((p) => ({ ...p, opened: p.opened + 1 }))
  const openCard = (card) => {
    if (shown && card.rows.includes(shown.picked)) again()
    else guard(() => setPane((p) => ({ picked: card.representative.id, card, opened: (p?.opened ?? 0) + 1 })))
  }
  const openRow = (row) => openCard(rowCard(row))
  const pick = (id) => {
    if (id !== shown?.picked) guard(() => setPane((p) => ({ ...p, picked: id })))
  }
  const close = () => guard(() => {
    const id = shown?.cluster?.id
    setPane(null)
    focusCard(id)
  })

  if (!read && !failed) return <DeskSkeleton />

  const empty = query.trim() ? 'Không có câu hỏi nào khớp với từ đang tìm.' : 'Không có cụm nào trong nhóm này.'
  return (
    <div className="desk">
      {failed
        ? <p className="so-note" role="status"><span className="chip" data-tone="warn"><Warning aria-hidden="true" />Chưa có bàn thư</span>Không đọc được các cụm câu hỏi, nên hàng việc hiện ở dạng Bảng.</p>
        : (
          <>
            <DeadlineStrip groups={groups} active={active} onPick={setActive} />
            {!read.grouped && <p className="so-note" role="status"><span className="chip" data-tone="warn"><Warning aria-hidden="true" />Chưa gom được câu giống nhau</span>Mỗi câu hỏi đứng một thẻ.</p>}
            {read.capped && <p className="so-note">Chỉ gom 100 câu có hạn sớm nhất.</p>}
          </>
        )}
      <div className="desk-board">
        <div className="desk-cards" ref={cardsRef}>
          {failed && <QueueTable rows={byDue(rows.filter((r) => matchesQuery(r, query)))} now={now} me={me.username} selectedId={shown?.picked} onOpen={openRow} empty={query.trim() ? empty : 'Không có câu hỏi nào.'} />}
          {!failed && cards.length === 0 && <p className="so-empty">{empty}</p>}
          {!failed && cards.length > 0 && (
            <>
              {/* The cards' titles are h3: this keeps the outline whole under the screen's h1. */}
              <h2 className="visually-hidden">Các cụm câu hỏi</h2>
              <ul className="cluster-grid" aria-label="Các cụm câu hỏi">
                {cards.map((card) => (
                  <ClusterCard key={keys.get(card.id)} card={{ ...card, fresh: !seen.current.has(keys.get(card.id)), selected: card.id === shown?.cluster?.id }}
                    now={now} canAttach={me.isCv} onOpen={openCard} onAttach={attach} />
                ))}
              </ul>
            </>
          )}
        </div>
        {shown && (
          <div className="desk-pane" ref={paneRef}>
            <ClusterPane card={paneCard} rows={paneRows} me={me} picked={shown.picked} left={shown.left} opened={pane.opened}
              asking={Boolean(asking)} onAnswer={answer} onPick={pick} onDirty={onDirty} onClose={close} onDone={onAttached} onAttach={attach} />
          </div>
        )}
      </div>
      {sheet && <AttachSheet clusterId={sheet.clusterId} knowledgeId={sheet.knowledgeId} onCard={sheet.members.length} onDone={sheetDone} onClose={sheetClosed} />}
    </div>
  )
}
