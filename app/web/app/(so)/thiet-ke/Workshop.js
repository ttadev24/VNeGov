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
import { Warning, X } from '@phosphor-icons/react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { shownTab, tabAfter } from '../../../lib/workshop.js'

const COLUMNS = [
  { part: 'ingredients', id: 'nguyen-lieu', label: 'Nguyên liệu', title: 'Nguyên liệu' },
  { part: 'build', id: 'thu-tuc', label: 'Thủ tục', title: 'Thủ tục' },
]

const WIDE = '(min-width: 1024px)'
function watchWide(change) {
  const query = matchMedia(WIDE)
  query.addEventListener('change', change)
  return () => query.removeEventListener('change', change)
}

/** True from 1024px, where the two columns show side by side instead of as tabs. */
export function useWide() {
  return useSyncExternalStore(watchWide, () => matchMedia(WIDE).matches, () => false)
}

/**
 * The two columns stay mounted while a document is read and while another tab is shown: they are only hidden, so the
 * lists keep their drag and drop, the half-typed options box and the open history, and the reader's opener is still
 * there to take focus back. A new procedure starts from its raw material, an existing one from the procedure itself.
 */
export function Workshop({ isNew, reading, reader, reveal, marked, ingredients, build, footer }) {
  const parts = { ingredients, build }
  const wide = useWide()
  const tabIds = COLUMNS.map((c) => c.id)
  const [picked, setTab] = useState(() => (isNew ? 'nguyen-lieu' : 'thu-tuc'))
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
  // Narrowing the window hides one column: the one holding focus stays shown, so focus is not dropped to the page.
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
        <div className="workshop-tabs" role="tablist" aria-label="Nguyên liệu và thủ tục" hidden={reading !== null} onKeyDown={move}>
          {COLUMNS.map(({ id, label }) => (
            <button key={id} id={`ws-tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls={`ws-panel-${id}`}
              tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>
              {label}
              {/* A tab whose content holds an error the person did not see: the mark stays until the error goes. */}
              {marked === id && <span className="tab-mark"> <X aria-hidden="true" /><span className="sr-only"> có lỗi</span></span>}
            </button>
          ))}
        </div>
      )}
      <div className="workshop" data-reading={reading ?? undefined}>
        {COLUMNS.map(({ part, id, title }) => (
          <section key={id} id={`ws-panel-${id}`} className="workshop-col" {...(wide ? { 'aria-labelledby': `ws-${id}` } : { role: 'tabpanel', 'aria-labelledby': `ws-tab-${id}` })}
            hidden={reading !== null || (!wide && tab !== id)}>
            <h3 id={`ws-${id}`}>{title}</h3>
            {parts[part]}
          </section>
        ))}
        {reading !== null && <div className="workshop-reader">{reader}</div>}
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

// The code slot's title is the code field's own label, so "Mã thủ tục" is neither shown nor read twice. A null `form`
// (the Bộ role, who has no reading) drops the whole card rather than leave a heading over nothing.
export function IngredientsColumn({ codeLabel, codeState, code, form, documents, locked }) {
  return (
    <>
      <Slot title={codeLabel} state={codeState}>{code}</Slot>
      {form && <Slot title="Mẫu tờ khai">{form}</Slot>}
      <Locked locked={locked}>{documents}</Locked>
    </>
  )
}

// The Bộ role reads only: every box of the draft is disabled at once, since the server refuses what it would save.
const Locked = ({ locked, children }) => <fieldset className="edit-lock" disabled={locked}>{children}</fieldset>

// The order DESIGN.md gives the Thủ tục column.
export function BuildColumn({ warning, general, place, form, steps, legislation, locked }) {
  return <>{warning}<Locked locked={locked}>{general}{place}{form}{steps}{legislation}</Locked></>
}

/** The sentences of citationWarnings as a list: "!" and words in the warning colour, so the colour is not the only signal. */
export function CitationWarnings({ lines }) {
  if (lines.length === 0) return null
  return <ul className="citation-warning">{lines.map((text) => <li key={text}><Warning aria-hidden="true" /> {text}</li>)}</ul>
}
