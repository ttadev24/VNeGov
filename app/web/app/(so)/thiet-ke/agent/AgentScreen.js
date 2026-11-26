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
import { cloneElement, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, Robot, X } from '@phosphor-icons/react'
import { BOARD_SCREEN } from '../../../../lib/board.js'

// The content width from which the chat and the cards stand side by side (DESIGN.md, Breakpoints).
const TWO_FROM = 1100
// A reload of a running run brings its finished steps in one burst, of which only the last is told.
const TELL_MS = 300
const TABS = [['thu-tuc', 'Thủ tục'], ['dau-vet', 'Dấu vết']]

// Read from the box itself, as the container query does, so the sidebar and «Chữ lớn» count.
function useTwoColumns(box) {
  const [two, setTwo] = useState(false)
  useLayoutEffect(() => {
    const el = box.current
    const measure = () => setTwo(el.clientWidth >= TWO_FROM && !el.closest('.large-text'))
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  return two
}

function Tabs({ tab, setTab }) {
  const move = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const next = tab === 'thu-tuc' ? 'dau-vet' : 'thu-tuc'
    setTab(next)
    e.currentTarget.querySelector(`#ag-tab-${next}`).focus()
  }
  return (
    <div className="ag-tabs" role="tablist" aria-label="Thủ tục và dấu vết" onKeyDown={move}>
      {TABS.map(([id, label]) => (
        <button key={id} id={`ag-tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls={`ag-pane-${id}`}
          tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>{label}</button>
      ))}
    </div>
  )
}

// The status region of the run on show. It stays mounted whatever column is hidden, so a part on screen still hears that the
// run waits for an answer or failed. A new node each time: the same words again would not be told.
function RunNews({ news }) {
  const [told, setTold] = useState(null)
  useEffect(() => {
    if (!news) return undefined
    const timer = setTimeout(() => setTold(news), TELL_MS)
    return () => clearTimeout(timer)
  }, [news])
  return <p className="sr-only" role="status">{told && <span key={told.seq}>{told.text}</span>}</p>
}

/**
 * The body of the screen of one procedure. From a 1100px content width: the chat left and the cards right (`right.thuTuc`,
 * with `right.dauVet` as a second tab when there is one). With a part open (`part`, its screens are `children`) the part
 * takes the width and the chat folds into a 56px strip that opens it as a drawer. Narrower: the chat alone, with
 * «Xem toàn bộ thủ tục» that opens the cards as their own screen (`onBoard(true)`; `part` is then 'bang-ra'). The chat is
 * drawn once and only hidden, so what the officer typed and the run on show stay whatever the screen. `running` and
 * `waiting` are the state of the run, told on the strip, and `mine` says the run is the reader's own; `onLayout(two)` hears whether the two columns stand. `tab` is the
 * tab of the right column, held by the page, which turns back to the cards when it sends the officer to one. While both
 * tabs stand beside the chat, a tool card opens the trace at its step; `runId` says which run that choice belongs to.
 * `news` is what the status region tells (useAgentRun().news).
 */
export default function AgentScreen({ chat, right, part, tab, onTab, runId, running, waiting, mine, news, onBoard, onLayout, children }) {
  const box = useRef(null)
  const strip = useRef(null)
  const closer = useRef(null)
  const two = useTwoColumns(box)
  useEffect(() => { onLayout(two) }, [two])
  const [drawer, setDrawer] = useState(false)
  const [pick, setPick] = useState(null) // { run, seq }: the step the trace shows; a seq means nothing in another run
  const partOpen = part !== null && part !== BOARD_SCREEN
  const boardAlone = part === BOARD_SCREEN && !two
  const folded = two && partOpen

  // Back on the board the chat is the left column again; another part starts with the drawer shut.
  useEffect(() => { setDrawer(false) }, [part])
  useEffect(() => { if (drawer) closer.current?.focus() }, [drawer])
  const shut = () => {
    setDrawer(false)
    strip.current?.focus()
  }

  const chatShown = two ? !partOpen || drawer : part === null
  const traced = two && Boolean(right.dauVet)
  const shownTab = traced ? tab : 'thu-tuc'
  const select = (seq) => setPick({ run: runId, seq })
  // With a part open the right column is not drawn, so a card then opens its details in place.
  const toTrace = traced && !partOpen ? (seq) => { select(seq); onTab('dau-vet') } : undefined
  return (
    <div ref={box} className="ag-screen">
      <RunNews news={news} />
      {!two && part === null && <p className="ag-whole"><button type="button" className="btn" onClick={() => onBoard(true)}>Xem toàn bộ thủ tục</button></p>}
      {boardAlone && <p className="ag-whole"><button type="button" className="btn btn-ghost" onClick={() => onBoard(false)}><ArrowLeft aria-hidden="true" />Về khung trợ lý</button></p>}
      <div className="ag-body" data-two={two || undefined} data-part={folded || undefined}>
        {folded && (
          <div className="ag-strip">
            <button ref={strip} type="button" className="icon-btn" aria-label="Mở khung trợ lý" aria-expanded={drawer} aria-controls="ag-chat-col" onClick={() => setDrawer(!drawer)}>
              <Robot aria-hidden="true" />
              {(running || waiting) && <span className="ag-dot" data-wait={waiting || undefined} aria-hidden="true" />}
            </button>
            {(running || waiting) && <span className="sr-only">{waiting ? (mine ? 'Trợ lý đang chờ bạn' : 'Trợ lý đang chờ câu trả lời') : 'Trợ lý đang chạy'}</span>}
          </div>
        )}
        <div id="ag-chat-col" className="ag-col" data-drawer={(folded && drawer) || undefined} hidden={!chatShown}
          onKeyDown={(e) => { if (folded && e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); shut() } }}>
          {folded && (
            <p className="ag-drawer-head">
              <button ref={closer} type="button" className="icon-btn" aria-label="Đóng khung trợ lý" onClick={shut}><X aria-hidden="true" /></button>
            </p>
          )}
          {cloneElement(chat, { inline: !two, onSelectStep: toTrace })}
        </div>
        <div className="ag-right" hidden={!(two ? !partOpen : boardAlone)}>
          {traced && <Tabs tab={tab} setTab={onTab} />}
          <div id="ag-pane-thu-tuc" role={traced ? 'tabpanel' : undefined} aria-labelledby={traced ? 'ag-tab-thu-tuc' : undefined} hidden={shownTab !== 'thu-tuc'}>{right.thuTuc}</div>
          {traced && (
            <div id="ag-pane-dau-vet" role="tabpanel" aria-labelledby="ag-tab-dau-vet" hidden={shownTab !== 'dau-vet'}>
              {cloneElement(right.dauVet, { selected: pick && pick.run === runId ? pick.seq : null, onSelect: select })}
            </div>
          )}
        </div>
        <div className="ag-part" hidden={!partOpen}>{children}</div>
      </div>
    </div>
  )
}
