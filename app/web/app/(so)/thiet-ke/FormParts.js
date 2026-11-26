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
import { ArrowDown, ArrowUp, DotsSixVertical, Warning } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import Sortable from 'sortablejs'
import { FIELD_TYPES, durationText } from '../../../lib/helpers.js'
import { isNote } from '../../../lib/paperProcedures.js'
import { DURATION_UNITS, durationIso, durationParts, fieldIdFromLabel, renameDocument } from '../../../lib/workshop.js'

export const JURISDICTIONS = { 'noi-cu-tru': 'Phường/xã nơi cư trú', 'bat-ky': 'Bất kỳ phường/xã nào' }
/** The required mark: seen as a star, heard as words in the label's name. */
export const Req = () => <><span className="req" aria-hidden="true">*</span><span className="sr-only"> (bắt buộc)</span></>
// What a number box hands back: a number when it can, the raw text while it cannot.
export const numberOf = (text) => (Number.isNaN(parseFloat(text)) ? text : parseFloat(text))

// Stable keys for list items that have no id of their own, so moving one keeps its DOM and focus. Edits replace
// an item with a copy, so the copy takes over the key.
const keys = new WeakMap()
let nextKey = 0
const keyOf = (o) => keys.get(o) ?? (keys.set(o, ++nextKey), nextKey)
export const edited = (o, next) => (keys.set(next, keyOf(o)), next)
// The fields added on this screen: only their id follows the label. A field that came saved keeps its id, which filed
// applications and the form template already use.
const fresh = new Set()
export function newField() {
  const field = { id: '', label: '', type: 'text', required: true }
  fresh.add(keyOf(field))
  return field
}

// SortableJS moves the DOM node itself; put it back and let React render the reordered array instead.
export function useSortable(onMove, locked = false) {
  const list = useRef(null)
  const latest = useRef(onMove)
  latest.current = onMove
  useEffect(() => {
    if (locked) return undefined
    const sortable = Sortable.create(list.current, {
      handle: '.drag',
      animation: 150,
      onEnd: ({ oldIndex, newIndex, item, from }) => {
        if (oldIndex === newIndex) return
        item.remove()
        const after = from.children[oldIndex]
        if (after) from.insertBefore(item, after)
        else from.children[oldIndex - 1].after(item)
        latest.current(oldIndex, newIndex)
      },
    })
    return () => sortable.destroy()
  }, [locked])
  return list
}

// The names say which item, and each one holds its visible word, so speech control finds the button by what it shows.
export function Order({ what, i, last, move, remove }) {
  return (
    <span className="order">
      <button type="button" className="btn btn-sm" disabled={i === 0} aria-label={`Đưa ${what} ${i + 1} lên`} onClick={() => move(i, i - 1)}><ArrowUp aria-hidden="true" />Lên</button>
      <button type="button" className="btn btn-sm" disabled={i === last} aria-label={`Đưa ${what} ${i + 1} xuống`} onClick={() => move(i, i + 1)}><ArrowDown aria-hidden="true" />Xuống</button>
      <button type="button" className="btn btn-sm btn-danger" aria-label={`Xoá ${what} ${i + 1}`} onClick={() => remove(i)}>Xoá</button>
    </span>
  )
}

/**
 * A deadline as a whole number and a unit, written to the draft as the ISO duration the server reads ('' while the number
 * is not a positive whole one). A value of several units, from a data file, is kept until a number is typed over it.
 */
export function DurationField({ id, label, required, value, onChange }) {
  const parts = durationParts(value)
  const [amount, setAmount] = useState(parts ? String(parts.amount) : '')
  const [unit, setUnit] = useState(parts?.unit ?? 'D')
  // A fill from «Tra mã» or a reading replaces the value: the boxes follow it, unless it is the value they already make.
  useEffect(() => {
    if ((value ?? '') === durationIso(amount, unit)) return
    const next = durationParts(value)
    if (next) {
      setAmount(String(next.amount))
      setUnit(next.unit)
    } else if (!value) setAmount('')
  }, [value])
  const change = (nextAmount, nextUnit) => {
    setAmount(nextAmount)
    setUnit(nextUnit)
    onChange(durationIso(nextAmount, nextUnit))
  }
  const kept = !parts && value ? `${id}-kept` : undefined
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="duration">
        <input id={id} type="number" min="1" step="1" inputMode="numeric" value={amount} required={required} aria-describedby={kept}
          onChange={(e) => change(e.target.value, unit)} />
        <label className="sr-only" htmlFor={`${id}-unit`}>Đơn vị</label>
        <select id={`${id}-unit`} value={unit} onChange={(e) => change(amount, e.target.value)}>
          {Object.entries(DURATION_UNITS).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
      </div>
      {kept && <p id={kept} className="help-line">Đang lưu: {durationText(value)}. Nhập số để thay.</p>}
    </div>
  )
}

// A document keeps its key for good: rules refer to it, so renaming the document must not change it.
export function newDocument(list) {
  const taken = list.map((d) => d.key)
  let n = list.length + 1
  while (taken.includes(`giay-to-${n}`)) n++
  return { key: `giay-to-${n}`, name: '', docType: null, required: true }
}

export function DocumentList({ s, docTypes, move, remove, patch, add, locked }) {
  const list = useSortable(move, locked)
  return (
    <>
      <fieldset>
        <legend>Giấy tờ phải nộp</legend>
        <ol ref={list} className="reorder">
          {s.documentsRequired.map((d, i) => (
            <li key={keyOf(d)}>
              {!locked && <span className="drag" aria-hidden="true" title="Kéo để sắp xếp"><DotsSixVertical /></span>}
              <div className="field grow">
                <label htmlFor={`doc-${keyOf(d)}`}>{isNote(d) ? `Lưu ý (dòng ${i + 1})` : `Giấy tờ ${i + 1}`}</label>
                <input id={`doc-${keyOf(d)}`} value={d.name} maxLength={1000} onChange={(e) => patch(i, (x) => renameDocument(x, e.target.value))} aria-describedby={isNote(d) ? `note-${keyOf(d)}` : undefined} />
                {isNote(d) && <p id={`note-${keyOf(d)}`} className="help-line">Dòng này là lưu ý, không phải giấy tờ: phiếu chuẩn bị hiện nó ở mục Lưu ý.</p>}
              </div>
              {!isNote(d) && <div className="field">
                <label htmlFor={`dt-${keyOf(d)}`}>Loại giấy để nhận ảnh</label>
                {/* Without a type the paper cannot be ticked off from a photo; the checklist then waits for the citizen. */}
                <select id={`dt-${keyOf(d)}`} value={d.docType ?? ''} onChange={(e) => patch(i, ({ docType: _, ...rest }) => (e.target.value ? { ...rest, docType: e.target.value } : rest))}>
                  <option value="">Không gắn loại giấy</option>
                  {docTypes.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
                </select>
              </div>}
              {!isNote(d) && <label className="check"><input type="checkbox" checked={d.required} onChange={(e) => patch(i, { required: e.target.checked })} /> Bắt buộc</label>}
              {!locked && <Order what="giấy tờ" i={i} last={s.documentsRequired.length - 1} move={move} remove={remove} />}
            </li>
          ))}
        </ol>
        {!locked && <button type="button" className="btn" onClick={add}>Thêm giấy tờ</button>}
      </fieldset>
    </>
  )
}

export function FieldList({ s, move, remove, patch, add, locked }) {
  const list = useSortable(move, locked)
  // Applied when the box is left, not on every key, so a space typed inside an option is not trimmed away.
  function setOptions(i, box) {
    const options = box.value.split('\n').map((o) => o.trim()).filter(Boolean)
    box.value = options.join('\n')
    patch(i, { options })
  }
  // The id follows the label only on a field added here (see newField).
  const setLabel = (i, label) => patch(i, (f) => {
    if (!fresh.has(keyOf(f))) return { ...f, label }
    const others = s['x:fields'].filter((_, j) => j !== i).map((x) => x.id)
    return { ...f, label, id: fieldIdFromLabel(label, others) }
  })
  const setType = (i, type) => patch(i, (f) => {
    const { options, ...rest } = f
    return type === 'choice' ? { ...rest, type, options: options ?? [] } : { ...rest, type }
  })

  return (
    <fieldset>
      <legend>Thông tin người dân khai</legend>
      <ol ref={list} className="reorder">
        {s['x:fields'].map((f, i) => (
          <li key={keyOf(f)}>
            {!locked && <span className="drag" aria-hidden="true" title="Kéo để sắp xếp"><DotsSixVertical /></span>}
            <div className="grid grow">
              <div className="field">
                <label htmlFor={`fl-${keyOf(f)}`}>Nhãn trường {i + 1}</label>
                <input id={`fl-${keyOf(f)}`} value={f.label} maxLength={200} onChange={(e) => setLabel(i, e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor={`ft-${keyOf(f)}`}>Kiểu</label>
                <select id={`ft-${keyOf(f)}`} value={f.type} onChange={(e) => setType(i, e.target.value)}>
                  {Object.entries(FIELD_TYPES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </div>
              <label className="check"><input type="checkbox" checked={f.required} onChange={(e) => patch(i, { required: e.target.checked })} /> Bắt buộc</label>
              {f.type === 'choice' && (
                <div className="field wide">
                  <label htmlFor={`fo-${keyOf(f)}`}>Các lựa chọn (mỗi dòng một lựa chọn, 2 đến 20)</label>
                  <textarea id={`fo-${keyOf(f)}`} defaultValue={(f.options ?? []).join('\n')} rows={3} onBlur={(e) => setOptions(i, e.target)} />
                </div>
              )}
              {/* Made from the label; a data file or a reading may bring its own, which stays until changed here. */}
              <details className="field-more wide">
                <summary>Nâng cao</summary>
                <div className="field">
                  <label htmlFor={`fi-${keyOf(f)}`}>Mã trường</label>
                  <input id={`fi-${keyOf(f)}`} value={f.id} maxLength={31} autoCapitalize="off" spellCheck={false} aria-describedby={`fih-${keyOf(f)}`}
                    onChange={(e) => { fresh.delete(keyOf(f)); patch(i, { id: e.target.value }) }} />
                  <p id={`fih-${keyOf(f)}`} className="help-line">Tự đặt theo nhãn. Chữ cái đầu, rồi chữ, số hoặc dấu gạch dưới, tối đa 31 ký tự.</p>
                </div>
              </details>
            </div>
            {!locked && <Order what="trường" i={i} last={s['x:fields'].length - 1} move={move} remove={remove} />}
          </li>
        ))}
      </ol>
      {!locked && <button type="button" className="btn" onClick={add}>Thêm trường</button>}
    </fieldset>
  )
}

/** The steps a citizen reads on the procedure page: a title and an optional note each, one to ten of them. */
export function StepList({ s, move, remove, patch, add, locked }) {
  const list = useSortable(move, locked)
  const steps = s['x:steps'] ?? []
  // An emptied note leaves the key out: the server reads a note as text of 0 to 300 characters, and the page shows none then.
  const setNote = (i, note) => patch(i, ({ note: _, ...rest }) => (note === '' ? rest : { ...rest, note }))
  return (
    <fieldset>
      <legend>Các bước người dân thấy</legend>
      <p className="comment">Các bước người dân đọc trên trang thủ tục; sơ đồ ở phần Quy trình là việc của cán bộ. Bước nào cũng cần tiêu đề; ghi chú là tuỳ chọn.</p>
      <ol ref={list} className="reorder">
        {steps.map((st, i) => (
          <li key={keyOf(st)}>
            {!locked && <span className="drag" aria-hidden="true" title="Kéo để sắp xếp"><DotsSixVertical /></span>}
            <div className="grid grow">
              <div className="field wide">
                <label htmlFor={`st-${keyOf(st)}`}>Tiêu đề bước {i + 1}</label>
                <input id={`st-${keyOf(st)}`} value={st.title} maxLength={120} onChange={(e) => patch(i, { title: e.target.value })} />
              </div>
              <div className="field wide">
                <label htmlFor={`sn-${keyOf(st)}`}>Ghi chú bước {i + 1} (không bắt buộc)</label>
                <input id={`sn-${keyOf(st)}`} value={st.note ?? ''} maxLength={300} onChange={(e) => setNote(i, e.target.value)} />
              </div>
            </div>
            {!locked && <Order what="bước" i={i} last={steps.length - 1} move={move} remove={remove} />}
          </li>
        ))}
      </ol>
      {steps.length === 0 && <p className="comment">Chưa có bước nào. Cần từ 1 đến 10 bước trước khi trình duyệt.</p>}
      {!locked && <button type="button" className="btn" disabled={steps.length >= 10} onClick={add}>Thêm bước</button>}
    </fieldset>
  )
}

/** The sentences of citationWarnings as a list: "!" and words in the warning colour, so the colour is not the only signal. */
export function CitationWarnings({ lines }) {
  if (lines.length === 0) return null
  return <ul className="citation-warning">{lines.map((text) => <li key={text}><Warning aria-hidden="true" /> {text}</li>)}</ul>
}
