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
const inputType = (f) => ({ long: 'number', date: 'date' })[f.type] ?? 'text'
// A number box hands back a number when it can, as the form and the server have always received it.
export const typed = (f, text) => (f.type === 'long' && !Number.isNaN(parseFloat(text)) ? parseFloat(text) : text)

/** The writable fields of a form; setValues takes an updater, like a useState setter. */
export default function Fields({ fields, fileFields = [], values, setValues }) {
  const set = (id, value) => setValues((current) => ({ ...current, [id]: value }))

  const isFile = (f) => fileFields.includes(f.id)
  return fields.filter((x) => x.writable).map((f) => (
    <div key={f.id} className={`field${f.type === 'string' && !isFile(f) ? ' wide' : ''}`}>
      <label htmlFor={`f-${f.id}`}>{f.name}{f.required && <span className="req" aria-label="bắt buộc">*</span>}</label>
      {f.type === 'enum' ? (
        <select id={`f-${f.id}`} value={values[f.id] ?? ''} required={f.required} onChange={(e) => set(f.id, e.target.value)}>
          <option value="" disabled>Chọn…</option>
          {(f.enumValues ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      ) : isFile(f) ? (
        // The preview draws the field only: a file is never sent or kept.
        <input id={`f-${f.id}`} type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" disabled />
      ) : (
        <input id={`f-${f.id}`} value={values[f.id] ?? ''} type={inputType(f)} inputMode={f.type === 'long' ? 'numeric' : undefined} required={f.required}
          onChange={(e) => set(f.id, typed(f, e.target.value))} />
      )}
    </div>
  ))
}
