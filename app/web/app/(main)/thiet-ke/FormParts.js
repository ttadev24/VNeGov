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
import Sortable from 'sortablejs'
import { FIELD_TYPES, withCertificate } from '../../../lib/helpers.js'
import { CertificateSample } from './CertificateSample.js'

export const JURISDICTIONS = { 'noi-cu-tru': 'Phường/xã nơi cư trú', 'bat-ky': 'Bất kỳ phường/xã nào' }
// What a number box hands back: a number when it can, the raw text while it cannot.
export const numberOf = (text) => (Number.isNaN(parseFloat(text)) ? text : parseFloat(text))

// Stable keys for list items that have no id of their own, so moving one keeps its DOM and focus. Edits replace
// an item with a copy, so the copy takes over the key.
const keys = new WeakMap()
let nextKey = 0
const keyOf = (o) => keys.get(o) ?? (keys.set(o, ++nextKey), nextKey)
export const edited = (o, next) => (keys.set(next, keyOf(o)), next)

// SortableJS moves the DOM node itself; put it back and let React render the reordered array instead.
export function useSortable(onMove) {
  const list = useRef(null)
  const latest = useRef(onMove)
  latest.current = onMove
  useEffect(() => {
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
  }, [])
  return list
}

export function Order({ what, i, last, move, remove }) {
  return (
    <span className="order">
      <button type="button" className="secondary" disabled={i === 0} aria-label={`Đưa ${what} ${i + 1} lên`} onClick={() => move(i, i - 1)}>↑</button>
      <button type="button" className="secondary" disabled={i === last} aria-label={`Đưa ${what} ${i + 1} xuống`} onClick={() => move(i, i + 1)}>↓</button>
      <button type="button" className="link danger" aria-label={`Xóa ${what} ${i + 1}`} onClick={() => remove(i)}>Xóa</button>
    </span>
  )
}

const LOCKED_NOTE = 'Do lớp quốc gia quyết định'
const LOCKED_LABELS = {
  identifier: 'Mã thủ tục', name: 'Tên thủ tục', serviceType: 'Lĩnh vực', provider: 'Cơ quan thực hiện', documentsRequired: 'Giấy tờ phải nộp',
  processingTime: 'Thời hạn giải quyết', 'x:processingTimeNote': 'Ghi chú thời hạn', 'x:verificationTime': 'Thời hạn khi xác minh', 'x:jurisdiction': 'Nơi nộp hồ sơ', 'dcterms:source': 'Nguồn',
}
// Locked fields with an input on this form; any other one that differs is reset from the warning above the form.
export const ON_FORM = ['name', 'serviceType', 'processingTime', 'x:verificationTime', 'x:processingTimeNote', 'x:jurisdiction', 'documentsRequired']
export const labelOf = (field) => LOCKED_LABELS[field] ?? field

// Deep equality of JSON values, as the server compares a draft with the national layer; key order does not count.
export function same(a, b) {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false
  const keysA = Object.keys(a)
  return keysA.length === Object.keys(b).length && keysA.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]))
}

export function shown(field, value) {
  if (value === undefined || value === '') return '(để trống)'
  if (field === 'x:jurisdiction') return JURISDICTIONS[value] ?? value
  if (field === 'documentsRequired' && Array.isArray(value)) return value.map((d) => `${d.name}${d.required ? '' : ' (không bắt buộc)'}`).join('; ')
  return typeof value === 'string' ? value : JSON.stringify(value)
}

// What a locked input points to with aria-describedby. When the draft differs from the national layer, it shows the
// national value and a button that puts it back, since the release is refused until then.
export function Locked({ id, field, offer }) {
  return (
    <div id={id}>
      <p className="comment">{LOCKED_NOTE}</p>
      {offer && (
        <p className="comment warn">
          Giá trị quốc gia: {shown(field, offer.value)}{' '}
          <button type="button" className="secondary" aria-label={`Dùng giá trị quốc gia cho ${labelOf(field)}`} onClick={offer.reset}>Dùng giá trị quốc gia</button>
        </p>
      )}
    </div>
  )
}

// A disabled fieldset disables every control inside it, so the note and its button sit after it. The drag handle is
// left out so the list cannot be reordered either.
export function DocumentList({ s, locked, offer, move, remove, patch, add }) {
  const list = useSortable(move)
  return (
    <>
      <fieldset disabled={locked} aria-describedby={locked ? 'docs-locked' : undefined}>
        <legend>Giấy tờ phải nộp</legend>
        <ol ref={list} className="reorder">
          {s.documentsRequired.map((d, i) => (
            <li key={keyOf(d)}>
              {!locked && <span className="drag" aria-hidden="true" title="Kéo để sắp xếp">⠿</span>}
              <div className="field grow">
                <label htmlFor={`doc-${keyOf(d)}`}>Giấy tờ {i + 1}</label>
                <input id={`doc-${keyOf(d)}`} value={d.name} maxLength={1000} onChange={(e) => patch(i, { name: e.target.value })} />
              </div>
              <label className="check"><input type="checkbox" checked={d.required} onChange={(e) => patch(i, { required: e.target.checked })} /> Bắt buộc</label>
              <Order what="giấy tờ" i={i} last={s.documentsRequired.length - 1} move={move} remove={remove} />
            </li>
          ))}
        </ol>
        <button type="button" className="secondary" onClick={add}>Thêm giấy tờ</button>
      </fieldset>
      {locked && <Locked id="docs-locked" field="documentsRequired" offer={offer} />}
    </>
  )
}

export function FieldList({ s, setS, move, remove, patch, add }) {
  const list = useSortable(move)
  const certificate = s['x:issuesCertificate'] === true
  // Applied when the box is left, not on every key, so a space typed inside an option is not trimmed away.
  function setOptions(i, box) {
    const options = box.value.split('\n').map((o) => o.trim()).filter(Boolean)
    box.value = options.join('\n')
    patch(i, { options })
  }
  const setType = (i, type) => patch(i, (f) => {
    const { options, ...rest } = f
    return type === 'choice' ? { ...rest, type, options: options ?? [] } : { ...rest, type }
  })

  return (
    <fieldset>
      <legend>Thông tin người dân khai</legend>
      <label className="check"><input type="checkbox" checked={certificate} onChange={(e) => { const on = e.target.checked; setS((cur) => withCertificate(cur, on)) }} /> Cấp giấy có mã QR (thêm trường họ tên và ngày sinh người được cấp)</label>
      {certificate && (
        <>
          <div className="field narrow">
            <label htmlFor="d-months">Giấy có giá trị (tháng)<span className="req" aria-label="bắt buộc">*</span></label>
            <input id="d-months" value={s['x:certificateValidityMonths'] ?? ''} type="number" min="1" max="120" step="1" required
              onChange={(e) => { const months = numberOf(e.target.value); setS((cur) => ({ ...cur, 'x:certificateValidityMonths': months })) }} />
          </div>
          <CertificateSample s={s} hint="Mở bản PDF mẫu chưa ký, dựng từ tên, mã và số tháng đang nhập." />
        </>
      )}
      <ol ref={list} className="reorder">
        {s['x:fields'].map((f, i) => (
          <li key={keyOf(f)}>
            <span className="drag" aria-hidden="true" title="Kéo để sắp xếp">⠿</span>
            <div className="grid grow">
              <div className="field">
                <label htmlFor={`fl-${keyOf(f)}`}>Nhãn trường {i + 1}</label>
                <input id={`fl-${keyOf(f)}`} value={f.label} maxLength={200} onChange={(e) => patch(i, { label: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor={`fi-${keyOf(f)}`}>Mã trường</label>
                <input id={`fi-${keyOf(f)}`} value={f.id} maxLength={31} placeholder="vi_du_ma" autoCapitalize="off" onChange={(e) => patch(i, { id: e.target.value })} />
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
                  <label htmlFor={`fo-${keyOf(f)}`}>Các lựa chọn (mỗi dòng một lựa chọn, 2–20)</label>
                  <textarea id={`fo-${keyOf(f)}`} defaultValue={(f.options ?? []).join('\n')} rows={3} onBlur={(e) => setOptions(i, e.target)} />
                </div>
              )}
            </div>
            <Order what="trường" i={i} last={s['x:fields'].length - 1} move={move} remove={remove} />
          </li>
        ))}
      </ol>
      <button type="button" className="secondary" onClick={add}>Thêm trường</button>
    </fieldset>
  )
}
