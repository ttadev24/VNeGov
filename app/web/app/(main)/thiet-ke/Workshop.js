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

const COLUMNS = [
  ['ingredients', 'Nguyên liệu'],
  ['build', 'Thủ tục'],
  ['preview', 'Người dân sẽ thấy'],
]

/**
 * The three columns stay mounted while a document is read: they are only hidden, so the lists keep their drag and
 * drop, the half-typed options box and the open history, and the reader's opener is still there to take focus back.
 */
export function Workshop({ reading, reader, ingredients, build, preview, footer }) {
  const parts = { ingredients, build, preview }
  return (
    <>
      <div className="workshop" data-reading={reading ?? undefined}>
        {COLUMNS.map(([id, title]) => (
          <section key={id} className="workshop-col" aria-labelledby={`ws-${id}`} hidden={reading !== null}>
            <h3 id={`ws-${id}`}>{title}</h3>
            {parts[id]}
          </section>
        ))}
        {reading !== null && <div className="workshop-reader">{reader}</div>}
      </div>
      {footer}
    </>
  )
}

function Slot({ title, children }) {
  return (
    <div className="workshop-slot">
      <h4>{title}</h4>
      {children}
    </div>
  )
}

// The code slot's title is the code field's own label, so "Mã thủ tục" is neither shown nor read twice.
export function IngredientsColumn({ codeLabel, code, flow, form, documents }) {
  return (
    <>
      <Slot title={codeLabel}>{code}</Slot>
      <Slot title="Quy trình nội bộ">{flow}</Slot>
      <Slot title="Mẫu tờ khai">{form}</Slot>
      {documents}
    </>
  )
}

// The order DESIGN.md gives the Thủ tục column.
export function BuildColumn({ warning, general, place, form, flow, legislation }) {
  return <>{warning}{general}{place}{form}{flow}{legislation}</>
}

// shortcut: the frame shows only the name, until the citizen's view of the draft (M05 Đợt 2 Task 6) fills it.
export function PreviewColumn({ s }) {
  return (
    <div className="phone-frame" inert>
      <p>{s.name || 'Thủ tục chưa có tên'}</p>
    </div>
  )
}
