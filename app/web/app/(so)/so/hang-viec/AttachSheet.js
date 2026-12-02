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
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ShareNetwork, Warning } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { attachInBatches, deadRead, failureLine, fewerRowsLine, keepTicks, rowsAfterAttach, sheetWords, startTicks } from '../../../../lib/deadlineDesk.js'
import ErrorBlock from '../../../../components/ui/ErrorBlock.js'
import Skeleton from '../../../../components/ui/Skeleton.js'

function Row({ row, ticked, locked, failure, onTick }) {
  const words = (
    <span className="attach-text">
      <span className="attach-question">{row.question}</span>
      {sheetWords(row).map((line) => <span key={line} className="attach-words">{line}</span>)}
    </span>
  )
  return (
    <li className="attach-row">
      {row.attachable
        ? <label className="attach-pick"><input type="checkbox" checked={ticked} disabled={locked} onChange={() => onTick(row.id)} />{words}</label>
        : <div className="attach-pick"><span className="attach-dash" aria-hidden="true">–</span>{words}</div>}
      {failure && <p className="error" role="alert"><Warning aria-hidden="true" />{failureLine(failure)}</p>}
    </li>
  )
}

function Sheet({ clusterId, knowledgeId, onCard, onClose, onDone }) {
  const titleId = useId()
  const box = useRef(null)
  const cancel = useRef(null)
  // Set before the first await, so the second click of a double click sends nothing.
  const sendingNow = useRef(false)
  const [read, setRead] = useState({ phase: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [rows, setRows] = useState([])
  const [ticks, setTicks] = useState(() => new Set())
  // The result of each row that was not reported attached, by question.
  const [failures, setFailures] = useState(() => new Map())
  // The ids of the send under way, or null. Their rows drop their reason until the result comes.
  const [pending, setPending] = useState(null)
  const sending = pending !== null
  const ready = read.phase === 'ready'

  useEffect(() => {
    if (!box.current.open) box.current.showModal()
    cancel.current.focus()
  }, [])

  // The list is read once for each opening, and again only by "Thử lại" after a failed read: what the officer reviews and ticks
  // never changes under their hands.
  useEffect(() => {
    let stale = false
    setRead({ phase: 'loading' })
    api(`/questions/clusters/${encodeURIComponent(clusterId)}/attach?knowledge=${encodeURIComponent(knowledgeId)}`).then(
      (res) => {
        if (stale) return
        setRows(res.rows)
        setTicks(startTicks(res.rows))
        setRead({ phase: 'ready', knowledge: res.knowledge, fewer: fewerRowsLine(res.rows.length, onCard) })
      },
      (e) => {
        if (stale) return
        const dead = deadRead(e)
        if (!dead) {
          setRead({ phase: 'error', message: e.message })
          return
        }
        // The same read can never work, so the desk is read again for the cards as they are now.
        setRead({ phase: 'dead', lines: dead })
        onDone([])
      },
    )
    return () => { stale = true }
  }, [attempt])

  // The button pressed may be gone, or off, with the rows it sent; "Thôi" then takes the focus.
  useEffect(() => {
    const held = document.activeElement
    if (!sending && box.current.open && (held.disabled || !box.current.contains(held))) cancel.current.focus()
  }, [sending])

  const toggle = (id) => setTicks((before) => {
    const next = new Set(before)
    if (!next.delete(id)) next.add(id)
    return next
  })
  const shut = () => { if (!sendingNow.current) box.current.close() }
  const retryIds = rows.filter((row) => failures.has(row.id) && ticks.has(row.id)).map((row) => row.id)

  async function send(ids) {
    if (sendingNow.current || !ids.length) return
    sendingNow.current = true
    setPending(ids)
    const results = await attachInBatches(ids, async (batch) => (await api('/questions/attach', { method: 'POST', body: { knowledgeId, ids: batch } })).results)
    sendingNow.current = false
    const done = results.filter((r) => r.ok).map((r) => r.id)
    const left = rowsAfterAttach(rows, results)
    const stillTicked = keepTicks(ticks, left)
    const stillFailed = new Map(failures)
    for (const result of results) {
      if (result.ok) stillFailed.delete(result.id)
      else stillFailed.set(result.id, result)
    }
    setRows(left)
    setTicks(stillTicked)
    setFailures(stillFailed)
    setPending(null)
    // Also when nothing was reported attached: a question without a result may have moved on.
    onDone(done)
    if (!stillFailed.size && !stillTicked.size) box.current?.close()
  }

  return (
    <dialog ref={box} className="officer-dialog attach-sheet" aria-labelledby={titleId}
      onCancel={(e) => { if (sendingNow.current) e.preventDefault() }}
      onClose={() => {
        // Some closes cannot be refused (a phone's back gesture): while a send is under way the dialog opens again.
        if (sendingNow.current && box.current?.isConnected) box.current.showModal()
        else onClose()
      }}>
      <div className="officer-dialog-head">
        <h2 id={titleId}>{ready ? `Gắn ${knowledgeId} cho ${ticks.size} câu` : `Phân phát ${knowledgeId}`}</h2>
      </div>
      {read.phase === 'loading' && <div aria-busy="true"><p role="status">Đang đọc các câu trong cụm…</p><Skeleton lines={3} height={56} /></div>}
      {read.phase === 'dead' && (
        <div className="error-block" role="alert">
          {read.lines.map((line) => <p key={line}>{line}</p>)}
        </div>
      )}
      {read.phase === 'error' && (
        <ErrorBlock message={`Chưa đọc được phiếu phân phát: ${read.message}`} kept="Chưa câu nào được gắn."
          onRetry={() => { cancel.current.focus(); setAttempt((n) => n + 1) }} />
      )}
      {ready && (
        <>
          <section className="attach-answer" aria-label="Câu trả lời đã duyệt">
            <h3>{read.knowledge.title}</h3>
            <p>{read.knowledge.answer}</p>
          </section>
          {read.fewer && <p className="so-note" role="status">{read.fewer}</p>}
          <ul className="attach-rows" aria-label="Câu hỏi trong cụm">
            {rows.map((row) => (
              <Row key={row.id} row={row} ticked={ticks.has(row.id)} locked={sending} failure={pending?.includes(row.id) ? undefined : failures.get(row.id)} onTick={toggle} />
            ))}
          </ul>
        </>
      )}
      <div className="attach-foot">
        {ready && <p className="attach-left">{rows.length - ticks.size} câu để lại hàng việc</p>}
        <div className="officer-dialog-actions">
          <button ref={cancel} type="button" className="btn btn-ghost" disabled={sending} onClick={shut}>Thôi</button>
          {retryIds.length > 0 && <button type="button" className="btn" aria-disabled={sending || undefined} onClick={() => send(retryIds)}>Thử lại</button>}
          {/* Not disabled while sending: the focus stays on it. */}
          {ready && (
            <button type="button" className="btn btn-primary" disabled={!ticks.size && !sending} aria-disabled={sending || undefined} aria-busy={sending}
              onClick={() => send([...ticks])}>
              <ShareNetwork aria-hidden="true" />{sending ? 'Đang gắn…' : `Gắn cho ${ticks.size} câu`}
            </button>
          )}
        </div>
      </div>
    </dialog>
  )
}

/**
 * The attach sheet (DESIGN.md section 5, Deadline desk): the approved entry `knowledgeId` on top, and one row for each question
 * of the cluster `clusterId`, as the server compares its case with the one the entry was approved for. Only the same case is
 * ticked at the start, and nothing is attached without the press on "Gắn cho N câu". `onCard` is how many questions the card
 * held at the click; a shorter list says so. onDone(ids) runs when the desk should be
 * read again, after each send and after a list that can never be read, with the ids reported attached (maybe none);
 * onClose() runs after the dialog has closed. It is drawn in the page body, so nothing the desk redraws behind it moves it.
 */
export default function AttachSheet(props) {
  return createPortal(<Sheet {...props} />, document.body)
}
