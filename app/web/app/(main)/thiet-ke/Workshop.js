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
import { useEffect, useState, useSyncExternalStore } from 'react'
import { shownTab, tabAfter } from '../../../lib/workshop.js'

const COLUMNS = [
  { part: 'ingredients', id: 'nguyen-lieu', label: 'Nguyên liệu', title: 'Nguyên liệu' },
  { part: 'build', id: 'thu-tuc', label: 'Thủ tục', title: 'Thủ tục' },
  { part: 'preview', id: 'xem-truoc', label: 'Xem trước', title: 'Người dân sẽ thấy' },
]
// The trial run's tab exists only while the run is open.
const TRY_TAB = { id: 'chay-thu', label: 'Chạy thử' }

const WIDE = '(min-width: 1024px)'
function watchWide(change) {
  const query = matchMedia(WIDE)
  query.addEventListener('change', change)
  return () => query.removeEventListener('change', change)
}

/** True from 1024px, where the three columns show side by side instead of as tabs. */
export function useWide() {
  return useSyncExternalStore(watchWide, () => matchMedia(WIDE).matches, () => false)
}

/**
 * The three columns stay mounted while a document is read and while another tab is shown: they are only hidden, so the
 * lists keep their drag and drop, the half-typed options box and the open history, and the reader's opener is still
 * there to take focus back. A new procedure starts from its raw material, an existing one from the procedure itself.
 * The trial run takes the place of the columns from 1024px and is a fourth tab below it; it is mounted in one place
 * only, so crossing 1024px keeps the run.
 */
export function Workshop({ isNew, reading, reader, reveal, marked, ingredients, build, preview, footer, trying, tryRun }) {
  const parts = { ingredients, build, preview }
  const wide = useWide()
  const tabs = trying ? [...COLUMNS, TRY_TAB] : COLUMNS
  const tabIds = tabs.map((c) => c.id)
  const [picked, setTab] = useState(() => (isNew ? 'nguyen-lieu' : 'thu-tuc'))
  // Worked out rather than reset by an effect, so closing the run never fights a tab another change has just picked.
  const tab = shownTab(tabIds, picked)
  // The readers open from the Nguyên liệu column, so closing one on a phone must find its opener shown.
  useEffect(() => { if (reading) setTab('nguyen-lieu') }, [reading])
  // `reveal` ({ tab, focus }, a new object each time) shows a tab that holds something the person must see, such as a
  // lookup's error after they moved to another tab. Focus waits for the render that unhides the panel.
  const [focusNext, setFocusNext] = useState(null)
  useEffect(() => {
    if (!reveal) return
    setTab(reveal.tab)
    setFocusNext(reveal.focus ?? null)
  }, [reveal])
  useEffect(() => {
    if (!focusNext) return
    document.getElementById(focusNext)?.focus()
    setFocusNext(null)
  }, [focusNext])
  // Narrowing the window hides two columns: the one holding focus stays shown, so focus is not dropped to the page.
  useEffect(() => {
    if (wide) return
    const holder = tabIds.find((id) => document.getElementById(`ws-panel-${id}`)?.contains(document.activeElement))
    if (holder) setTab(holder)
  }, [wide])

  const move = (e) => {
    const next = tabAfter(tabIds, tab, e.key)
    if (!next) return
    e.preventDefault()
    setTab(next)
    e.currentTarget.querySelector(`#ws-tab-${next}`).focus()
  }
  return (
    <>
      {!wide && (
        <div className="workshop-tabs" role="tablist" aria-label="Các phần của thủ tục" hidden={reading !== null} onKeyDown={move}>
          {tabs.map(({ id, label }) => (
            <button key={id} id={`ws-tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls={`ws-panel-${id}`}
              tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>
              {label}
              {/* A tab whose content holds an error the person did not see: the mark stays until the error goes. */}
              {marked === id && <span className="tab-mark"><span aria-hidden="true"> ✕</span><span className="sr-only"> có lỗi</span></span>}
            </button>
          ))}
        </div>
      )}
      <div className="workshop" data-reading={reading ?? undefined} data-trying={trying || undefined}>
        {COLUMNS.map(({ part, id, title }) => (
          <section key={id} id={`ws-panel-${id}`} className="workshop-col" {...(wide ? { 'aria-labelledby': `ws-${id}` } : { role: 'tabpanel', 'aria-labelledby': `ws-tab-${id}` })}
            hidden={reading !== null || (wide && trying) || (!wide && tab !== id)}>
            <h3 id={`ws-${id}`}>{title}</h3>
            {parts[part]}
          </section>
        ))}
        {reading !== null && <div className="workshop-reader">{reader}</div>}
        {trying && (
          <section id="ws-panel-chay-thu" className="workshop-try" {...(wide ? { 'aria-labelledby': 'h-try' } : { role: 'tabpanel', 'aria-labelledby': 'ws-tab-chay-thu' })}
            hidden={!wide && tab !== 'chay-thu'}>
            {tryRun}
          </section>
        )}
      </div>
      {footer}
    </>
  )
}

function Slot({ title, state, children }) {
  return (
    <div className="workshop-slot" data-state={state}>
      <h4>{title}</h4>
      {children}
    </div>
  )
}

// The code slot's title is the code field's own label, so "Mã thủ tục" is neither shown nor read twice. A null `flow`
// or `form` (the Bộ role, who has no reading) drops the whole card rather than leave a heading over nothing.
export function IngredientsColumn({ codeLabel, codeState, code, flow, form, documents }) {
  return (
    <>
      <Slot title={codeLabel} state={codeState}>{code}</Slot>
      {flow && <Slot title="Quy trình nội bộ">{flow}</Slot>}
      {form && <Slot title="Mẫu tờ khai">{form}</Slot>}
      {documents}
    </>
  )
}

// The order DESIGN.md gives the Thủ tục column.
export function BuildColumn({ warning, general, place, form, flow, legislation }) {
  return <>{warning}{general}{place}{form}{flow}{legislation}</>
}

/** The sentences of citationWarnings as a list: "!" and words in the warning colour, so the colour is not the only signal. */
export function CitationWarnings({ lines }) {
  if (lines.length === 0) return null
  return <ul className="citation-warning">{lines.map((text) => <li key={text}><span aria-hidden="true">! </span>{text}</li>)}</ul>
}
