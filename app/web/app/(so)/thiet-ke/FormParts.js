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
import { ArrowDown, ArrowUp, Check, DotsSixVertical, Warning } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import Sortable from 'sortablejs'
import { durationText } from '../../../lib/helpers.js'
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
export const keyOf = (o) => keys.get(o) ?? (keys.set(o, ++nextKey), nextKey)
export const edited = (o, next) => (keys.set(next, keyOf(o)), next)
// The fields added on this screen: only their id follows the label. A field that came saved keeps its id, which filed
// applications and the form template already use.
const fresh = new Set()
// A field whose id was typed by hand stops following its label.
export const ownId = (f) => fresh.delete(keyOf(f))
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
export function Order({ what, i, last, move, remove, drop = 'Xoá', name }) {
  const [asking, setAsking] = useState(false)
  const [said, setSaid] = useState('')
  const up = useRef(null)
  const down = useRef(null)
  const ask = useRef(null)
  const refocus = useRef(null)
  const drops = useRef(null)
  const wasAsking = useRef(false)
  const label = name?.trim() || `${what} ${i + 1}`
  // The button that was pressed may be disabled once the item sits at an end; the focus then goes to the other move button.
  useEffect(() => {
    const want = refocus.current
    if (!want) return
    refocus.current = null
    const first = want === 'up' ? up.current : down.current
    const other = want === 'up' ? down.current : up.current
    ;(first && !first.disabled ? first : other)?.focus()
  }, [i, last])
  // Asking moves the focus to the confirm button; leaving it (kept, or Escape) puts it back on the button that opened it.
  useEffect(() => {
    if (asking) ask.current?.focus()
    else if (wasAsking.current) drops.current?.focus()
    wasAsking.current = asking
  }, [asking])
  const go = (to, way) => {
    refocus.current = way
    setSaid(`Đã chuyển ${label} ${way === 'up' ? 'lên' : 'xuống'} vị trí ${to + 1}`)
    move(i, to)
  }
  if (asking) {
    return (
      <span className="order" role="group" aria-label={`${drop} ${label}?`} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setAsking(false) } }}>
        <span className="order-ask">{drop} {label}?</span>
        <button ref={ask} type="button" className="btn btn-sm btn-danger" onClick={() => remove(i)}>{drop}</button>
        <button type="button" className="btn btn-sm" onClick={() => setAsking(false)}>Giữ lại</button>
      </span>
    )
  }
  return (
    <span className="order">
      <button ref={up} type="button" className="btn btn-sm" disabled={i === 0} aria-label={`Đưa ${what} ${i + 1} lên`} onClick={() => go(i - 1, 'up')}><ArrowUp aria-hidden="true" />Lên</button>
      <button ref={down} type="button" className="btn btn-sm" disabled={i === last} aria-label={`Đưa ${what} ${i + 1} xuống`} onClick={() => go(i + 1, 'down')}><ArrowDown aria-hidden="true" />Xuống</button>
      <button ref={drops} type="button" className="btn btn-sm btn-danger" aria-label={`${drop} ${what} ${i + 1}`} onClick={() => setAsking(true)}>{drop}</button>
      <span className="sr-only" role="status">{said}</span>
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

export function DocumentList({ s, docTypes, move, remove, patch, add, locked, review }) {
  const list = useSortable(move, locked || Boolean(review))
  const docs = s.documentsRequired
  return (
    <fieldset>
      <legend>Giấy tờ phải nộp</legend>
      {review}
      <ol ref={list} role="list" aria-label="Giấy tờ phải nộp" className="reorder pile">
        {docs.map((d, i) => (
          <li key={keyOf(d)} className={isNote(d) ? 'pile-card pile-note' : 'pile-card'}>
            {!locked && <span className="drag" aria-hidden="true" title="Kéo để sắp xếp"><DotsSixVertical /></span>}
            <div className="field grow pile-title">
              <label htmlFor={`doc-${keyOf(d)}`}>{isNote(d) ? `Lưu ý (dòng ${i + 1})` : `Giấy tờ ${i + 1}`}</label>
              {/* Two lines so a long name shows whole; a name is one line of text, so Enter does nothing. */}
              <textarea id={`doc-${keyOf(d)}`} rows={2} value={d.name} maxLength={1000} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }}
                onChange={(e) => patch(i, (x) => renameDocument(x, e.target.value.replace(/\s*[\r\n]+\s*/g, ' ')))} aria-describedby={isNote(d) ? `note-${keyOf(d)}` : undefined} />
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
            {!isNote(d) && (
              <label className="check pile-chip" data-required={d.required ? 'yes' : 'no'}>
                <input type="checkbox" aria-label="Bắt buộc" checked={d.required} onChange={(e) => patch(i, { required: e.target.checked })} />
                <span className="pile-state" aria-hidden="true">{d.required ? <><Check />Bắt buộc</> : 'Tuỳ trường hợp'}</span>
              </label>
            )}
            {!locked && !review && <Order what="giấy tờ" i={i} last={docs.length - 1} move={move} remove={remove} drop="Bỏ" name={d.name} />}
          </li>
        ))}
      </ol>
      {docs.length === 0 && <p className="comment">Chưa có giấy tờ nào.{!locked && !review && ' Thêm giấy tờ người dân cần mang theo.'}</p>}
      {!locked && !review && <button type="button" className="btn" onClick={add}>Thêm giấy tờ</button>}
    </fieldset>
  )
}

// The id follows the label only on a field added here; the change to apply to field `i` of `fields` when its label is typed.
export const relabeled = (fields, i, label) => (f) => {
  if (!fresh.has(keyOf(f))) return { ...f, label }
  const others = fields.filter((_, j) => j !== i).map((x) => x.id)
  return { ...f, label, id: fieldIdFromLabel(label, others) }
}
export const retyped = (f, type) => {
  const { options, ...rest } = f
  return type === 'choice' ? { ...rest, type, options: options ?? [] } : { ...rest, type }
}

/** The steps a citizen reads on the procedure page: a title and an optional note each, one to ten of them. */
export function StepList({ s, move, remove, patch, add, locked, review }) {
  const list = useSortable(move, locked || Boolean(review))
  const steps = s['x:steps'] ?? []
  // An emptied note leaves the key out: the server reads a note as text of 0 to 300 characters, and the page shows none then.
  const setNote = (i, note) => patch(i, ({ note: _, ...rest }) => (note === '' ? rest : { ...rest, note }))
  return (
    <fieldset>
      <legend>Các bước người dân thấy</legend>
      <p className="comment">Các bước người dân đọc trên trang thủ tục; sơ đồ ở phần Quy trình là việc của cán bộ. Bước nào cũng cần tiêu đề; ghi chú là tuỳ chọn.</p>
      {review && steps.length > 0 && <p className="comment">Áp dụng xong, các bước đã giữ sẽ thay {steps.length} bước hiện có.</p>}
      {review ?? <>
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
      </>}
    </fieldset>
  )
}

/** The sentences of citationWarnings as a list: "!" and words in the warning colour, so the colour is not the only signal. */
export function CitationWarnings({ lines }) {
  if (lines.length === 0) return null
  return <ul className="citation-warning">{lines.map((text) => <li key={text}><Warning aria-hidden="true" /> {text}</li>)}</ul>
}
