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
import { useEffect, useRef } from 'react'
import { ROLES } from '../../../lib/helpers.js'
import { branchChoice } from '../../../lib/workshopFlow.js'
import { numberOf } from './FormParts.js'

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
 * The steps, the branch and the hours budget, checked live with the server. `lines` and `errors` come from the check of
 * this very draft only; `checkError` says why there is none.
 */
export function FlowList({ flow, branch, setHours, setBranch, saved, lines, errors, checkError, checkAgain }) {
  const checkBox = useRef(null)
  if (!flow) return (
    <fieldset>
      <legend>Luồng xử lý</legend>
      <p className="comment">Lưu nháp để có các bước xử lý chia theo thời hạn giải quyết.</p>
    </fieldset>
  )
  return (
    <fieldset>
      <legend>Luồng xử lý</legend>
      <ol className="flow-chips">
        {flow.map((step, i) => (
          <li key={i} className="flow-chip">
            <label htmlFor={`flow-${i}`}>Bước {i + 1}: {step.ten} <small>({ROLES[step.vai] ?? step.vai})</small>, số giờ</label>
            <input id={`flow-${i}`} value={step.so_gio ?? ''} type="number" min="0" step="0.5" inputMode="decimal" required
              onChange={(e) => setHours(i, numberOf(e.target.value))} />
            {i < flow.length - 1 && <span className="flow-arrow" aria-hidden="true">→</span>}
          </li>
        ))}
      </ol>
      <BranchRow flow={flow} branch={branch} setBranch={setBranch} saved={saved} />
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
      {errors.length > 0 && <ul className="flow-errors">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
    </fieldset>
  )
}
