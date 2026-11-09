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
import { useEffect, useRef, useState } from 'react'
import Fields from '../../../components/Fields.js'
import { BAD_HOURS, DECISION_TEXT, current, hoursFrom, options, runHours, outcomeLine, runKey, sampleValues, start, step, summary, whoText } from '../../../lib/flowSim.js'
import { vnNumber } from '../../../lib/reader.js'
import { fieldsAsForm } from '../../../lib/workshop.js'
import { hoursUnchecked, shownFlowErrors, tryStrip } from '../../../lib/workshopFlow.js'
import { CertificateSample } from './CertificateSample.js'

// The Preview column renders the same form, with ids f-<id>, and stays mounted while hidden: a label here must not
// point at an input there.
const ID = 'chay-thu:'
const RESTARTED = 'Luồng đã đổi; chạy thử bắt đầu lại từ bước đầu.'

const hoursOf = (state) => String(current(state)?.so_gio ?? '')
function fresh(s, readOnly) {
  const state = start(s, { readOnly })
  return { key: runKey(s), state, hours: hoursOf(state) }
}
const stepName = (here) => here.ten || here.ma

function movedText(next, decision, barrier) {
  const chose = `Đã chọn «${DECISION_TEXT[decision]}».`
  const here = current(next)
  if (here) return `${chose} Bước hiện tại: ${stepName(here)}, ${whoText(here)}.`
  const end = outcomeLine(summary(next), barrier.passed, barrier)
  return [chose, end && `Kết cục: ${end.text}.`, next.problem].filter(Boolean).join(' ')
}

/**
 * A sample case walked through the draft's flow, entirely in the browser: no case is created and nothing is sent,
 * apart from the sample certificate the person asks for. The run starts again whenever the flow it walks changes, and
 * its outcome is a success only for an approved case of a flow that has passed the barrier (`gate`, the footer's own).
 */
export function TryRun({ s, check, gate, readOnly, onClose }) {
  const [run, setRun] = useState(() => fresh(s, readOnly)) // { key, state, hours }: hours is the box's text, read on a decision
  const [said, setSaid] = useState('') // the area's one polite line
  const [moves, setMoves] = useState(0) // counts accepted moves, so focus follows each one
  const [typed, setTyped] = useState({}) // what was typed over the sample values
  const area = useRef(null)
  const stepHeading = useRef(null)
  const outcomeBox = useRef(null)
  const key = runKey(s)
  // Set during render, not in an effect, so a step of the old flow is never drawn against the new one.
  if (run.key !== key) {
    setRun(fresh(s, readOnly))
    setSaid(RESTARTED)
  }
  const { state } = run
  // The footer's own verdict: green only for a fresh check with nothing left to fix.
  const barrier = { passed: gate?.tone === 'ok', hoursUnchecked: hoursUnchecked({ check, gate }) }

  // The decision pressed usually goes with its step, and focus with it: it moves to the new step, or to the outcome
  // once the run has stopped. A decision the next step offers too keeps focus, so «Chuyển bước tiếp theo» can be pressed again.
  useEffect(() => {
    if (!moves) return
    if (outcomeBox.current) return outcomeBox.current.focus()
    const at = document.activeElement
    if (at && at !== document.body && area.current?.contains(at)) return
    stepHeading.current?.focus()
  }, [moves])

  function decide(decision) {
    const next = step(state, decision, hoursFrom(run.hours))
    // A refused move keeps the run and the box as they were, so the person can fix the hours and try again.
    if (next.turns === state.turns) {
      setRun((r) => ({ ...r, state: next }))
      setSaid(next.problem ?? '')
      return
    }
    setRun((r) => ({ ...r, state: next, hours: hoursOf(next) }))
    setSaid(movedText(next, decision, barrier))
    setMoves((n) => n + 1)
  }
  function restart() {
    setRun(fresh(s, readOnly))
    setSaid('Đã chạy lại từ bước đầu.')
    setMoves((n) => n + 1)
  }

  const refused = state.status === 'refused'
  const refusedErrors = refused ? shownFlowErrors(check?.errors) : []
  const here = current(state)
  // The hours box is what the refusal is about, so it is marked and points at the sentence until a move is accepted.
  const hoursBad = Boolean(here) && state.problem === BAD_HOURS
  const strip = tryStrip({ check, gate })
  const { form, fileFields } = fieldsAsForm(s['x:fields'])
  const fields = form.map((f) => ({ ...f, id: ID + f.id }))
  // A field added while the run is open gets its sample too; a value typed over a sample stays.
  const values = { ...Object.fromEntries(Object.entries(sampleValues(form, fileFields)).map(([id, v]) => [ID + id, v])), ...typed }
  const sum = summary(state)
  const end = outcomeLine(sum, barrier.passed, barrier)
  return (
    <div ref={area} className="try-run">
      <div className="try-head">
        <h3 id="h-try" tabIndex={-1}>Chạy thử</h3>
        <button type="button" className="secondary" onClick={onClose}>Đóng chạy thử</button>
      </div>
      <p className="doc-meta">Chạy thử trong trình duyệt. Không tạo hồ sơ thật và không lưu gì; chỉ nút Xem giấy mẫu gửi tên, mã thủ tục và số tháng tới máy chủ để dựng PDF.</p>
      {refused ? (
        <div className="flow-errors try-refused">
          <p>{state.problem}</p>
          {refusedErrors.length > 0 && <ul>{refusedErrors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
        </div>
      ) : (
        <>
          {strip && (
            <div className={`try-strip${strip.tone === 'bad' ? ' flow-errors' : ''}`} data-tone={strip.tone}>
              <p><strong>{strip.title}</strong></p>
              {strip.reason && <p>{strip.reason}</p>}
              {strip.items.length > 0 && <ul>{strip.items.map((e, i) => <li key={i}>{e}</li>)}</ul>}
            </div>
          )}
          <fieldset className="try-form">
            <legend>Tờ khai mẫu</legend>
            {fields.length === 0 ? (
              <p className="comment">Tờ khai chưa có ô nào</p>
            ) : (
              <div className="grid"><Fields fields={fields} fileFields={[]} values={values} setValues={setTyped} /></div>
            )}
          </fieldset>
          <div className="try-step">
            <h4 ref={here ? stepHeading : null} tabIndex={-1}>{here ? `Bước hiện tại: ${stepName(here)}` : 'Chạy thử đã dừng'}</h4>
            {here && <p>Người xử lý: {whoText(here)}</p>}
            {/* The citizen's supplement and the issuing take no clerk's time, so they have no hours box. */}
            {here && here.vai !== null && (
              <div className="field">
                <label htmlFor="try-hours">Giờ đã dùng</label>
                <div className="ask-line">
                  <input id="try-hours" type="number" min="0" step="0.5" inputMode="decimal" value={run.hours} aria-invalid={hoursBad || undefined} aria-describedby={hoursBad ? 'try-hours-hint try-problem' : 'try-hours-hint'}
                    onChange={(e) => { const text = e.target.value; setRun((r) => ({ ...r, hours: text })) }} />
                  <button type="button" className="secondary" onClick={() => setRun((r) => ({ ...r, hours: String(here.so_gio) }))}>Dùng hết giờ</button>
                </div>
                <small id="try-hours-hint" className="comment">Bước này khai {vnNumber(here.so_gio)} giờ; nhập theo bước 0,5.</small>
              </div>
            )}
            {here && state.problem && <p id="try-problem" className="flow-errors">{state.problem}</p>}
            {state.at === 'issue' && <CertificateSample s={s} hint="Giấy hồ sơ mẫu này sẽ nhận, ghi rõ BẢN XEM TRƯỚC." onStatus={setSaid} />}
            {here && (
              <div className="choices">
                {options(state).map((d) => <button key={d} type="button" className="secondary" onClick={() => decide(d)}>{DECISION_TEXT[d]}</button>)}
              </div>
            )}
          </div>
        </>
      )}
      {/* The same slot whether or not the run was refused, so the live region keeps its node. */}
      <p className="try-said" role="status">{said}</p>
      {!refused && (
        <>
          <h4>Các bước đã đi</h4>
          {state.log.length === 0 ? (
            <p className="comment">Chưa đi bước nào.</p>
          ) : (
            <ol className="try-log">
              {state.log.map((e, i) => (
                <li key={i}>
                  {stepName(e)} ({whoText(e)}): {DECISION_TEXT[e.decision]}{e.hours !== null && `, ${vnNumber(e.hours)} giờ`}
                  {e.over && <span className="try-over">, quá giờ bước</span>}
                </li>
              ))}
            </ol>
          )}
          {runHours(state, check, { failed: !check && gate?.tone === 'bad' }).map((l) => <p key={l.id} className="try-hours" data-tone={l.tone}>{l.text}</p>)}
          {end && (
            <p ref={outcomeBox} className="try-outcome" data-tone={end.tone} tabIndex={-1}>
              <span aria-hidden="true">{end.tone === 'ok' ? '✓' : '!'} </span>Kết cục: {end.text}
            </p>
          )}
          {state.status === 'done' && state.problem && <p className="comment">{state.problem}</p>}
          <p><button type="button" className="secondary" onClick={restart}>Chạy lại từ đầu</button></p>
        </>
      )}
    </div>
  )
}
