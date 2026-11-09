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
import { ROLES } from '../../../lib/helpers.js'
import { BO_NO_FLOW } from '../../../lib/roles.js'
import { branchChoice } from '../../../lib/workshopFlow.js'
import { addProblem, addStep, errorsByStep, focusTarget, moveStep, removeStep, setStepName, setStepRole, stepKeys, stepNameProblem, MAX_NAME } from '../../../lib/flowOps.js'
import { Order, numberOf, useSortable } from './FormParts.js'

const GLYPH = { ok: '✓', bad: '✕' }
const SAID = { ok: 'Đạt: ', bad: 'Chưa đạt: ' }
const NEW_BRANCH = { vai: 'cong-chuc', so_gio: 0 }
const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)

// The two hours lines. Not a live region: the footer's barrier line is the one that speaks.
function Budget({ lines }) {
  return (
    <div className="budget">
      {lines.map((l) => (
        <div key={l.id} className="budget-line" data-tone={l.tone}>
          <p>
            {GLYPH[l.tone] && <span aria-hidden="true">{GLYPH[l.tone]} </span>}
            {SAID[l.tone] && <span className="sr-only">{SAID[l.tone]}</span>}
            {l.text}
          </p>
          {l.share !== null && <span className="budget-bar" aria-hidden="true"><span style={{ width: `${l.share}%` }} /></span>}
        </div>
      ))}
    </div>
  )
}

/**
 * The branch is optional. Unticking it takes it out of the draft but keeps it here until the draft is saved or the
 * screen closed, so ticking it again gives back the same hours and step.
 */
function BranchRow({ flow, branch, setBranch, saved }) {
  const removed = useRef(null)
  useEffect(() => { removed.current = null }, [saved])
  const on = branch !== undefined && branch !== null
  const { options, stale } = branchChoice(flow, branch)
  const numbered = (ma) => flow.findIndex((step) => step.ma === ma) + 1
  // A stale step may still be in the flow, only after signing or with another role: then it keeps its number and name.
  const staleName = stale && (numbered(stale) ? `Bước ${numbered(stale)}: ${flow[numbered(stale) - 1].ten || stale}` : stale)
  function toggle(checked) {
    if (checked) return setBranch(removed.current ?? NEW_BRANCH)
    removed.current = branch
    setBranch(undefined)
  }
  const patch = (change) => setBranch({ ...branch, ...change })
  function pick(ma) {
    if (ma) return patch({ buoc: ma })
    const { buoc: _, ...rest } = branch
    setBranch(rest)
  }
  return (
    <div className="branch-row">
      <label className="check"><input type="checkbox" checked={on} onChange={(e) => toggle(e.target.checked)} /> Có nhánh xác minh</label>
      {isRecord(branch) && (
        <div className="grid">
          <div className="field wide">
            <label htmlFor="flow-branch-step">Gắn vào bước</label>
            <select id="flow-branch-step" value={branch.buoc ?? ''} aria-describedby={stale ? 'flow-branch-stale' : undefined} onChange={(e) => pick(e.target.value)}>
              <option value="">Bước Công chức đầu tiên (mặc định)</option>
              {options.map((o) => <option key={o.ma} value={o.ma}>Bước {numbered(o.ma)}: {o.ten || o.ma}</option>)}
              {stale && <option value={stale}>{staleName} (không còn dùng được)</option>}
            </select>
            {stale && (
              <p id="flow-branch-stale" className="comment warn">
                {numbered(stale) ? `${staleName} không còn là bước Công chức trước bước ký.` : `Bước «${stale}» không còn trong luồng.`} Nhánh vẫn ghi bước này cho tới khi bạn chọn bước khác; để nguyên thì không xuất bản được.
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor="flow-branch-hours">Số giờ xác minh</label>
            <input id="flow-branch-hours" value={branch.so_gio ?? ''} type="number" min="0" step="0.5" inputMode="decimal" required
              onChange={(e) => patch({ so_gio: numberOf(e.target.value) })} />
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * The steps as editable rows. Mounted only for a flow that is a list: useSortable binds to the list once, on mount.
 * A row is keyed by its step code, so typing a name or hours keeps the row and its focus.
 */
function FlowSteps({ flow, stepErrors, edit, setHours, undo, onUndo, said }) {
  const keys = stepKeys(flow)
  const full = addProblem(flow)
  // { field, at }: where focus goes once the edited list has rendered. React moves a keyed row with insertBefore,
  // which blurs a focused button inside it, and a button that becomes disabled loses focus too.
  const [focusNext, setFocusNext] = useState(null)
  useEffect(() => {
    if (!focusNext) return
    const { field, at } = focusTarget(focusNext, flow.length)
    const target = field === 'add' ? document.getElementById('flow-add')
      : field === 'name' ? document.getElementById(`flow-name-${keys[at]}`)
        : document.getElementById(`flow-step-${keys[at]}`)?.querySelectorAll('.order button')[field === 'up' ? 0 : 1]
    target?.focus()
    setFocusNext(null)
  }, [focusNext])

  // A change that leaves the flow as it is (the only step, a move past the end) moves no focus.
  const act = (kind, change, at, focus) => {
    if (change(flow) !== flow) setFocusNext(focus)
    edit(kind, change, at)
  }
  const move = (i, to) => act('move', (f) => moveStep(f, i, to), i, { field: to < i ? 'up' : 'down', at: to })
  const remove = (i) => act('remove', (f) => removeStep(f, i), i, { field: 'name', at: i })
  // The handle takes no focus, so a mouse drag would leave focus on the page: it goes to the moved row's name.
  const list = useSortable((from, to) => act('move', (f) => moveStep(f, from, to), from, { field: 'name', at: to }))
  function add() {
    // aria-disabled keeps the button focusable with its reason, but does not stop the click.
    if (full) return
    const next = addStep(flow)
    edit('add', (f) => addStep(f))
    setFocusNext({ field: 'name', at: next.findIndex((step) => !flow.includes(step)) })
  }
  function undoNow() {
    onUndo()
    // «Hoàn tác» goes away with the undo; the button beside it takes focus.
    setFocusNext({ field: 'add' })
  }

  return (
    <>
      <ol ref={list} className="flow-steps reorder">
        {flow.map((raw, i) => {
          const key = keys[i]
          const step = isRecord(raw) ? raw : {}
          const errs = stepErrors[i]
          const problem = stepNameProblem(step.ten)
          const errId = errs.length > 0 ? `flow-err-${key}` : undefined
          const known = Object.hasOwn(ROLES, step.vai)
          return (
            <li key={key} id={`flow-step-${key}`} className="flow-step" data-error={errId ? '' : undefined}>
              <span className="drag" aria-hidden="true" title="Kéo để sắp xếp">⠿</span>
              <div className="flow-step-body">
                <div className="field wide">
                  <label htmlFor={`flow-name-${key}`}>Bước {i + 1}<span className="sr-only">, tên bước</span></label>
                  <input id={`flow-name-${key}`} value={typeof step.ten === 'string' ? step.ten : ''} maxLength={MAX_NAME} aria-invalid={problem ? true : undefined}
                    aria-describedby={[problem && `flow-warn-${key}`, errId].filter(Boolean).join(' ') || undefined}
                    onChange={(e) => { const ten = e.target.value; edit('name', (f) => setStepName(f, i, ten), i) }} />
                  {problem && <p id={`flow-warn-${key}`} className="comment warn">{problem}</p>}
                </div>
                <div className="field">
                  <label htmlFor={`flow-role-${key}`}>Vai<span className="sr-only"> của bước {i + 1}</span></label>
                  {/* A role the select does not know is shown as it is, never replaced quietly by the first option. */}
                  <select id={`flow-role-${key}`} value={known ? step.vai : ''} aria-describedby={errId}
                    onChange={(e) => { const vai = e.target.value; edit('role', (f) => setStepRole(f, i, vai), i) }}>
                    {!known && <option value="" disabled>{typeof step.vai === 'string' && step.vai ? `${step.vai} (không hợp lệ)` : 'Chưa có vai'}</option>}
                    {Object.entries(ROLES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor={`flow-hours-${key}`}>Số giờ<span className="sr-only"> của bước {i + 1}</span></label>
                  <input id={`flow-hours-${key}`} value={step.so_gio ?? ''} type="number" min="0" step="0.5" inputMode="decimal" required aria-describedby={errId}
                    onChange={(e) => setHours(i, numberOf(e.target.value))} />
                </div>
              </div>
              <Order what="bước" i={i} last={flow.length - 1} move={move} remove={remove} />
              {/* Inside the row: SortableJS counts every child of the list, so nothing else may sit between rows. */}
              {errId && <ul id={errId} className="flow-step-errors">{errs.map((e, j) => <li key={j}>{e}</li>)}</ul>}
            </li>
          )
        })}
      </ol>
      <div className="flow-actions">
        <button id="flow-add" type="button" className="secondary" aria-disabled={full ? true : undefined} aria-describedby={full ? 'flow-add-why' : undefined} onClick={add}>Thêm bước</button>
        {full && <span id="flow-add-why" className="comment">{full}</span>}
        {undo && <button type="button" className="link" aria-describedby="flow-said" onClick={undoNow}>Hoàn tác</button>}
      </div>
      {/* Always mounted, so a screen reader hears the first change too. */}
      <p id="flow-said" className="flow-said" role="status">{said}</p>
    </>
  )
}

/**
 * The steps, the branch and the hours budget, checked live with the server. `lines` and `errors` come from the check of
 * this very draft only; `checkError` says why there is none. `edit(kind, change, at)` applies `change` (flow -> flow)
 * to the draft; `at` is the row the edit started from, for the sentence that says what it did.
 */
export function FlowList({ flow, branch, saved, lines, errors, checkError, checkAgain, setBranch, setHours, edit, undo, onUndo, said, readOnly }) {
  const checkBox = useRef(null)
  if (!flow) return (
    <fieldset>
      <legend>Luồng xử lý</legend>
      <p className="comment">{readOnly ? `${BO_NO_FLOW}.` : 'Lưu nháp để có các bước xử lý chia theo thời hạn giải quyết.'}</p>
    </fieldset>
  )
  const steps = Array.isArray(flow)
  const { steps: stepErrors, rest } = errorsByStep(errors, steps ? flow.length : 0)
  return (
    <fieldset>
      <legend>Luồng xử lý</legend>
      {steps && <FlowSteps flow={flow} stepErrors={stepErrors} edit={edit} setHours={setHours} undo={undo} onUndo={onUndo} said={said} />}
      {steps && <BranchRow flow={flow} branch={branch} setBranch={setBranch} saved={saved} />}
      {/* Without an answer the lines would say «Đang kiểm…» for a check that has already failed. «Kiểm lại» goes away
          with the error, so focus waits on the box that holds both, where the new lines or the new error appear. */}
      <div ref={checkBox} className="flow-check" tabIndex={-1}>
        {checkError ? (
          <div className="flow-errors">
            <p>Chưa kiểm được luồng: {checkError}</p>
            <button type="button" className="secondary" onClick={() => { checkBox.current.focus(); checkAgain() }}>Kiểm lại</button>
          </div>
        ) : <Budget lines={lines} />}
      </div>
      {rest.length > 0 && <ul className="flow-errors">{rest.map((e, i) => <li key={i}>{e}</li>)}</ul>}
    </fieldset>
  )
}
