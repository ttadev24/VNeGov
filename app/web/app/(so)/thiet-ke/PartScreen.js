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
import { ArrowLeft } from '@phosphor-icons/react'
import { SaveLine } from './BoardHeader.js'

/**
 * The screen of one part: a compact head with «← Bảng rà», the part's h2 and how many things are left before the submit,
 * then the part itself. It has no submit button; the save status stays in sight, so a failed save is never hidden. A procedure
 * still `empty` is not said to have nothing left.
 */
export default function PartScreen({ id, label, todo, empty, savedLine, onBack, children }) {
  return (
    <>
      <div className="xb-part-head">
        <div className="xb-bar">
          <button type="button" className="btn btn-ghost" onClick={onBack}><ArrowLeft aria-hidden="true" />Bảng rà</button>
          <SaveLine status={savedLine} />
        </div>
        <h2 id={`xs-h-${id}`} tabIndex={-1}>{label}</h2>
        {(todo > 0 || !empty) && <p className="xb-todo">{todo > 0 ? `Còn ${todo} việc trước khi trình` : 'Không còn việc nào trước khi trình'}</p>}
      </div>
      {children}
    </>
  )
}
