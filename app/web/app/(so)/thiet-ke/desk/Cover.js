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
import { PaperPlaneTilt, PencilSimple, Plus, Warning } from '@phosphor-icons/react'
import NoteSheet from '../../../../components/paper/NoteSheet.js'
import { DESK_TABS, coverFacts } from '../../../../lib/desk.js'
import { foldFrames, trayMove } from '../../../../lib/foldTray.js'
import { nothingChanged } from '../../../../lib/wizard.js'
import { CitationWarnings } from '../FormParts.js'
import { Question, SaveLine } from './Question.js'
import { layoutRect, pageZoom } from '../../../../lib/zoom.js'

// Where a submitted bundle goes, the first one in the window: «Chờ duyệt» in the side bar, else the way back to the list.
const TRAYS = ['a[href="/so/duyet"]', '#xs-back']
const FOLD_MS = 400

/**
 * «Fold and tray» (DESIGN.md, Motion): a copy of the cover head flies to the tray, or fades where it is when none is in the
 * window. The copy is hidden from assistive technology, doubles no id and takes no pointer, so the page under it never waits.
 * Called while the head is on screen; returns what removes the copy at once, or null when nothing moves (reduced motion).
 */
export function foldCover() {
  const head = document.querySelector('.cover-head .cover-top')
  if (!head?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null
  const from = head.getBoundingClientRect()
  // Measured on screen, written into a style under the page zoom (DESIGN.md section 4, Scale): the lengths are divided by it.
  const zoom = pageZoom()
  const seen = TRAYS.flatMap((selector) => [...document.querySelectorAll(selector)])
    .map((tray) => trayMove(from, tray.getBoundingClientRect()))
    .find(Boolean) ?? null
  const move = seen && { ...seen, x: seen.x / zoom, y: seen.y / zoom }
  const at = layoutRect(from, zoom)
  const copy = head.cloneNode(true)
  for (const el of [copy, ...copy.querySelectorAll('[id]')]) el.removeAttribute('id')
  copy.classList.add('cover-fly')
  copy.setAttribute('aria-hidden', 'true')
  copy.inert = true
  Object.assign(copy.style, { left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px`, height: `${at.height}px` })
  document.body.append(copy)
  const drop = () => copy.remove()
  const easing = getComputedStyle(copy).getPropertyValue('--ease').trim() || 'ease-out'
  copy.animate(foldFrames(move), { duration: FOLD_MS, easing, fill: 'forwards' }).finished.then(drop, drop)
  return drop
}

/**
 * The head of the cover of a procedure, the one place it is submitted from: its name, code and state, the save status, the
 * reason of a return, what it costs, how long it takes and where it is filed, the legal basis, then «Trình duyệt» with the line
 * under it that says what is left (`todo` things: «Còn N việc» opens the first of them, `onTodo`). `cannotSubmit` is the sentence
 * that says why the button is shut when nothing is left to do, or null; while the bundle is `waiting` for approval it is said
 * whatever is left. A procedure still `empty` is never said to have nothing left. `reasons` are the lines of the check that
 * name no part. The part Thông tin opens in place (`infoOpen`, `onEditInfo`) and is `children`. `readOnly` draws no submit;
 * `locked` (read only, or waiting) only reads the part. A question (the submit, or leaving with unsaved work) opens in place
 * of the button. `warnings` are { citations, untried, pending, parts }.
 */
export default function Cover({ service, code, state, savedLine, returnReason, returnPart, onTab, readOnly, locked, busy, waiting, cannotSubmit, todo, empty, reasons, warnings, question, places, basisLabel, infoOpen, onEditInfo, onAddBasis, onSubmit, onTodo, onList, children }) {
  const shut = Boolean(busy || cannotSubmit || todo > 0)
  const said = todo > 0 && !waiting ? null : cannotSubmit ?? (empty ? '' : 'Không còn việc nào trước khi trình')
  const quiet = !(warnings.citations.length > 0 || nothingChanged(warnings.parts) || warnings.pending > 0 || warnings.untried)
  const tab = returnPart ? DESK_TABS.find((t) => t.id === returnPart) : null
  const facts = coverFacts(service, places)
  return (
    <div className="xb-head cover-head">
      <div className="xb-bar">
        <button id="xs-back" type="button" className="btn btn-ghost" aria-disabled={busy || undefined} onClick={() => { if (!busy) onList() }}>Quay lại danh sách</button>
        <SaveLine status={savedLine} />
      </div>
      <div className="cover-top">
        <div className="cover-id">
          <h2 id="h-procedure" tabIndex={-1}>{service.name || 'Thủ tục mới'}</h2>
          <p className="xb-meta">{code ? `${code} · ${state}` : state}</p>
          {facts && <p className="cover-facts">{facts}</p>}
          <div className="cover-basis">
            <span>Căn cứ:</span>
            {service.legislation?.length > 0 ? (
              <ul className="chips" tabIndex={0} aria-label="Căn cứ pháp lý">{service.legislation.map((id) => <li key={id} className="chip">{basisLabel(id)}</li>)}</ul>
            ) : <span className="cover-none">chưa có</span>}
            {!locked && <button type="button" className="btn btn-sm" aria-label="Thêm căn cứ" onClick={onAddBasis}><Plus aria-hidden="true" /></button>}
          </div>
          <button type="button" className="btn btn-sm cover-edit" aria-expanded={infoOpen} aria-controls="xs-panel-thong-tin" onClick={onEditInfo}>
            <PencilSimple aria-hidden="true" />{locked ? 'Xem thông tin' : 'Sửa thông tin'}
          </button>
        </div>
        <div className="xb-go cover-go">
          {!readOnly && !question && (
            <button id="d-submit" type="button" className="btn btn-primary" aria-describedby="xb-todo" {...(shut ? { 'aria-disabled': true } : {})}
              onClick={() => { if (!shut) onSubmit() }}><PaperPlaneTilt aria-hidden="true" /> Trình duyệt</button>
          )}
          {!readOnly && (
            <p id="xb-todo" className="xb-todo">
              {said === null ? <button type="button" className="btn btn-ghost" onClick={onTodo}>Còn {todo} việc<span className="sr-only"> trước khi trình</span></button> : said}
            </p>
          )}
        </div>
      </div>
      {returnReason && (tab
        ? <button type="button" className="btn btn-ghost cover-returned" onClick={() => onTab(tab.id)}>Lãnh đạo Sở trả về, ghi chú ở tab «{tab.label}»</button>
        : <NoteSheet reason={returnReason} />)}
      {!readOnly && question && <Question question={question} busy={busy} />}
      {reasons.length > 0 && (
        <ul className="cover-reasons">
          {reasons.map((b, i) => <li key={i}><Warning aria-hidden="true" />{b.message}</li>)}
        </ul>
      )}
      {!quiet && (
        <div className="xb-warn">
          <CitationWarnings lines={warnings.citations} />
          {warnings.untried && <p className="citation-warning"><Warning aria-hidden="true" /> {warnings.untried}</p>}
          {warnings.pending > 0 && <p className="citation-warning"><Warning aria-hidden="true" /> Còn đề xuất AI chưa xử lý ở phần Quy tắc</p>}
          {nothingChanged(warnings.parts) && <p className="citation-warning"><Warning aria-hidden="true" /> Chưa có thay đổi nào để trình.</p>}
        </div>
      )}
      {infoOpen && <section id="xs-panel-thong-tin" className="xb-info" aria-label="Thông tin chung">{children}</section>}
    </div>
  )
}
