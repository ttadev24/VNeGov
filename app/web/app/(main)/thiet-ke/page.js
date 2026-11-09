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
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Sortable from 'sortablejs'
import { kc, api, login } from '../../../lib/api.js'
import { FIELD_TYPES, ROLES, fmtDate, fmtDateTime, moved, withCertificate, domainOf } from '../../../lib/helpers.js'
import { mergeApplied, provenanceOf, readerHttpMessage } from '../../../lib/reader.js'
import { useBusy } from '../../../lib/useBusy.js'
import DocReader from './DocReader.js'

const STATUS = { 'xuat-ban': 'Đã xuất bản', nhap: 'Bản nháp' }
const JURISDICTIONS = { 'noi-cu-tru': 'Phường/xã nơi cư trú', 'bat-ky': 'Bất kỳ phường/xã nào' }
const blank = () => ({
  '@type': 'GovernmentService', identifier: '', name: '', serviceType: '', provider: 'UBND cấp xã',
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'VND', description: '' },
  processingTime: 'P1D', 'x:processingTimeNote': '', documentsRequired: [{ name: '', required: true }], legislation: [],
  'x:jurisdiction': 'noi-cu-tru', 'x:fields': [], 'x:issuesCertificate': false,
})
// What a number box hands back: a number when it can, the raw text while it cannot.
const numberOf = (text) => (Number.isNaN(parseFloat(text)) ? text : parseFloat(text))

// Stable keys for list items that have no id of their own, so moving one keeps its DOM and focus. Edits replace
// an item with a copy, so the copy takes over the key.
const keys = new WeakMap()
let nextKey = 0
const keyOf = (o) => keys.get(o) ?? (keys.set(o, ++nextKey), nextKey)
const edited = (o, next) => (keys.set(next, keyOf(o)), next)

// SortableJS moves the DOM node itself; put it back and let React render the reordered array instead.
function useSortable(onMove) {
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

function Order({ what, i, last, move, remove }) {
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
  processingTime: 'Thời hạn giải quyết', 'x:processingTimeNote': 'Ghi chú thời hạn', 'x:jurisdiction': 'Nơi nộp hồ sơ', 'dcterms:source': 'Nguồn',
}
// Locked fields with an input on this form; any other one that differs is reset from the warning above the form.
const ON_FORM = ['name', 'serviceType', 'processingTime', 'x:processingTimeNote', 'x:jurisdiction', 'documentsRequired']
const labelOf = (field) => LOCKED_LABELS[field] ?? field

// Deep equality of JSON values, as the server compares a draft with the national layer; key order does not count.
function same(a, b) {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false
  const keysA = Object.keys(a)
  return keysA.length === Object.keys(b).length && keysA.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]))
}

function shown(field, value) {
  if (value === undefined || value === '') return '(để trống)'
  if (field === 'x:jurisdiction') return JURISDICTIONS[value] ?? value
  if (field === 'documentsRequired' && Array.isArray(value)) return value.map((d) => `${d.name}${d.required ? '' : ' (không bắt buộc)'}`).join('; ')
  return typeof value === 'string' ? value : JSON.stringify(value)
}

// What a locked input points to with aria-describedby. When the draft differs from the national layer, it shows the
// national value and a button that puts it back, since the release is refused until then.
function Locked({ id, field, offer }) {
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
function DocumentList({ s, locked, offer, move, remove, patch, add }) {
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

const CODE = /^[a-z0-9.-]{3,40}$/

// The reading is filed under the procedure code, so it waits until the code is valid.
function ReadFrom({ kind, s, open, setOpen, onApply }) {
  const opener = useRef(null)
  const wasOpen = useRef(false)
  // Closing the reader removes the focused "Đóng", so focus goes back to the button that opened it, or to the code
  // field when the code was made invalid meanwhile and the button comes back disabled.
  useEffect(() => {
    if (wasOpen.current && open !== kind) (opener.current?.disabled ? document.getElementById('d-code') : opener.current)?.focus()
    wasOpen.current = open === kind
  }, [open, kind])
  if (open === kind) {
    const flow = s['x:flow'] ?? []
    const context = {
      processingTime: s.processingTime, xacMinh: s['x:xacMinh'] ?? null, fields: s['x:fields'],
      issuesCertificate: s['x:issuesCertificate'] === true, stepCodes: flow.map((step) => step.ma), steps: flow,
    }
    return <DocReader kind={kind} code={s.identifier} context={context} onClose={() => setOpen(null)} onApply={onApply} />
  }
  const ready = CODE.test(s.identifier)
  return (
    <p className="read-from">
      <button ref={opener} type="button" className="secondary" disabled={!ready || open !== null} aria-describedby={ready ? undefined : `read-from-${kind}`}
        onClick={() => setOpen(kind)}>Đọc từ tài liệu</button>
      {!ready && <small id={`read-from-${kind}`} className="comment">Nhập mã thủ tục trước khi đọc tài liệu</small>}
    </p>
  )
}

const READ_KINDS = { flow: 'Quy trình', form: 'Tờ khai' }
const PART = { flow: 'luồng', form: 'danh sách trường' }
const UNIT = { flow: 'bước', form: 'trường' }
const appliedElsewhere = (kind) => `Màn hình đọc đã đóng trước khi áp dụng xong, nên ${PART[kind]} của bản nháp đang mở không đổi (lần đọc vẫn được ghi là đã áp dụng). Hãy đọc và áp dụng lại nếu cần.`
const FIELDS_CHANGED = 'Danh sách trường của bản nháp đã đổi trong lúc áp dụng, nên kết quả không được gộp để khỏi ghi đè thay đổi đó (lần đọc vẫn được ghi là đã áp dụng). Bấm Áp dụng lại để gộp vào danh sách mới.'
const MADE_FROM = { flow: 'Luồng', form: 'Tờ khai' }

// What the last apply did, focused once the reader closes so the result is heard once and nothing is lost from view.
function Applied({ applied, box }) {
  if (!applied) return null
  const id = `${applied.kind}-applied`
  return (
    <div ref={box} className="reader-applied" tabIndex={-1} role="group" aria-labelledby={`${id}-said`} aria-describedby={applied.notes.length ? `${id}-notes` : undefined}>
      <p id={`${id}-said`}>{applied.said}</p>
      {applied.notes.length > 0 && <ul id={`${id}-notes`}>{applied.notes.map((note, i) => <li key={i}>{note}</li>)}</ul>}
    </div>
  )
}

const appliedBy = (row) => `${row.applied_by ?? 'không rõ'} lúc ${fmtDateTime(row.applied_at)}`

function MadeFrom({ rows, kind }) {
  const last = provenanceOf(rows, kind)
  return last && <p className="comment">{MADE_FROM[kind]} do AI đọc từ «{last.file_name}», đã xác nhận bởi {appliedBy(last)}</p>
}

// The audit trail of this designer's readings; it speaks of the reading, not of whether the draft has been saved since.
function Provenance({ readings }) {
  if (readings.error) return <p className="comment">Chưa đọc được lịch sử đọc tài liệu: {readings.error}</p>
  if (!readings.rows.length) return null
  return (
    <div className="reader-provenance">
      <MadeFrom rows={readings.rows} kind="flow" />
      <details>
        <summary>Lịch sử đọc tài liệu</summary>
        <ul>
          {readings.rows.map((row) => (
            <li key={row.id}>
              {fmtDateTime(row.created_at)}: {READ_KINDS[row.kind] ?? row.kind} «{row.file_name}», {row.pages} trang, {row.applied_at ? `áp dụng bởi ${appliedBy(row)}` : 'chưa áp dụng'}
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}

// The deadline in hours comes from the server for the saved version, so an unsaved change of deadline is compared after saving.
function FlowList({ flow, deadlineHours, deadlineChanged, setHours, reader, applied, source }) {
  if (!flow) return (
    <fieldset>
      <legend>Luồng xử lý</legend>
      {reader}
      {applied}
      <p className="comment">Lưu nháp để có các bước xử lý chia theo thời hạn giải quyết.</p>
      {source}
    </fieldset>
  )
  const total = flow.reduce((sum, step) => sum + (Number.isFinite(step.so_gio) ? step.so_gio : 0), 0)
  const over = deadlineHours != null && total > deadlineHours
  return (
    <fieldset>
      <legend>Luồng xử lý</legend>
      {reader}
      {applied}
      <div className="grid">
        {flow.map((step, i) => (
          <div key={i} className="field">
            <label htmlFor={`flow-${i}`}>Bước {i + 1}: {step.ten} <small>({ROLES[step.vai] ?? step.vai})</small>, số giờ</label>
            <input id={`flow-${i}`} value={step.so_gio ?? ''} type="number" min="0" step="0.5" inputMode="decimal" required
              onChange={(e) => setHours(i, numberOf(e.target.value))} />
          </div>
        ))}
      </div>
      <p className={over ? 'comment warn' : 'comment'} role="status">
        {over ? 'Vượt thời hạn: ' : ''}Tổng {total} giờ{deadlineHours != null ? ` trên thời hạn ${deadlineHours} giờ` : ', thời hạn chưa quy ra giờ được'}.
      </p>
      {deadlineChanged && <p className="comment">Thời hạn vừa đổi: lưu nháp để so lại tổng số giờ với thời hạn mới.</p>}
      {source}
    </fieldset>
  )
}

function FieldList({ s, setS, move, remove, patch, add, reader, applied, source }) {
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
      {reader}
      {applied}
      <label className="check"><input type="checkbox" checked={certificate} onChange={(e) => { const on = e.target.checked; setS((cur) => withCertificate(cur, on)) }} /> Cấp giấy có mã QR (thêm trường họ tên và ngày sinh người được cấp)</label>
      {certificate && (
        <div className="field narrow">
          <label htmlFor="d-months">Giấy có giá trị (tháng)<span className="req" aria-label="bắt buộc">*</span></label>
          <input id="d-months" value={s['x:certificateValidityMonths'] ?? ''} type="number" min="1" max="120" step="1" required
            onChange={(e) => { const months = numberOf(e.target.value); setS((cur) => ({ ...cur, 'x:certificateValidityMonths': months })) }} />
        </div>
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
      {source}
    </fieldset>
  )
}

export default function DesignerPage() {
  const [rows, setRows] = useState([])
  const [s, setS] = useState(null) // the service being edited
  const [isNew, setIsNew] = useState(false)
  const [errors, setErrors] = useState([])
  const [notice, setNotice] = useState('')
  const [asking, setAsking] = useState(null) // 'publish' | 'discard': the in-page confirmation being shown
  const [signer, setSigner] = useState(null) // the certificate a release is signed with: null while loading, false when unreadable
  const [saved, setSaved] = useState('') // the service as last opened or saved, to tell unsaved edits
  const [query, setQuery] = useState('')
  const [found, setFound] = useState([])
  const [articleLabels, setArticleLabels] = useState(new Map())
  const [reading, setReading] = useState(null) // 'flow' | 'form': which list the document reader is open in
  const [applied, setApplied] = useState(null) // { kind, said, notes }: what the last apply of a reading did
  const [readings, setReadings] = useState({ rows: [], error: '' })
  const appliedBox = useRef(null)
  const readingsAsk = useRef(0)
  // An apply answers after an await: it merges into the draft as it is then, not as it was when the request left.
  const latest = useRef({ s, isNew })
  useLayoutEffect(() => { latest.current = { s, isNew } })
  const { busy, error, run: track } = useBusy((e) => setErrors(e.errors ?? []))

  const dirty = !!s && JSON.stringify(s) !== saved
  const row = s && !isNew ? rows.find((r) => r.code === s.identifier) : null
  const locked = new Set(row?.package?.locked ?? [])
  const lockedBy = (field, id) => (locked.has(field) ? { disabled: true, 'aria-describedby': `${id}-locked` } : {})
  const national = Boolean(row?.package?.nationalRef)
  const nationalValues = row?.package?.national ?? null
  const differs = nationalValues ? [...locked].filter((f) => !same(s[f], nationalValues[f])) : []
  const takeNational = (field) => setS((cur) => {
    const { [field]: _, ...rest } = cur
    return nationalValues[field] === undefined ? rest : { ...rest, [field]: structuredClone(nationalValues[field]) }
  })
  const offer = (field) => (differs.includes(field) ? { value: nationalValues[field], reset: () => takeNational(field) } : null)
  const lockNote = (field, id) => locked.has(field) && <Locked id={`${id}-locked`} field={field} offer={offer(field)} />
  const run = (label, fn) => {
    setNotice('')
    return track(label, fn)
  }

  const set = (key, value) => setS((cur) => ({ ...cur, [key]: value }))
  const setOffer = (key, value) => setS((cur) => ({ ...cur, offers: { ...cur.offers, [key]: value } }))
  const changeList = (name, change) => setS((cur) => ({ ...cur, [name]: change(cur[name]) }))
  // The two reorderable lists, by their key in the service.
  const listActions = (name) => ({
    move: (from, to) => changeList(name, (list) => moved(list, from, to)),
    remove: (i) => changeList(name, (list) => list.filter((_, j) => j !== i)),
    patch: (i, change) => changeList(name, (list) => list.map((x, j) => (j === i ? edited(x, typeof change === 'function' ? change(x) : { ...x, ...change }) : x))),
  })
  const addArticle = (id) => changeList('legislation', (list) => (list.includes(id) ? list : [...list, id]))

  // Each load has a number, so a slow answer for another service, or an older answer, never replaces the newer one.
  function loadReadings(code) {
    const ask = ++readingsAsk.current
    setReadings({ rows: [], error: '' })
    if (!code) return
    api(`/designer/services/${encodeURIComponent(code)}/readings`).then(
      (rows) => { if (ask === readingsAsk.current) setReadings({ rows, error: '' }) },
      (e) => { if (ask === readingsAsk.current) setReadings({ rows: [], error: readerHttpMessage(e) }) },
    )
  }

  const rememberArticles = (list) => setArticleLabels((labels) => new Map([...labels, ...list.map((a) => [a.id, `${a.law} – ${a.article}. ${a.title}`])]))

  const edit = (row) => run('Đang mở…', async () => {
    const service = row ? JSON.parse(JSON.stringify(row.draft ?? row.jsonld)) : blank() // a deep copy: the list rows stay as loaded
    // A service without its own flow gets the default one from the server, without counting as an unsaved edit.
    if (row && !service['x:flow']) service['x:flow'] = row.flow
    setS(service)
    setIsNew(!row)
    setSaved(JSON.stringify(service))
    setAsking(null)
    setErrors([])
    setQuery('')
    setFound([])
    setReading(null)
    setApplied(null)
    loadReadings(row?.code ?? null)
    if (!articleLabels.size) rememberArticles(await api('/designer/articles'))
  })

  const search = () => run('Đang tìm…', async () => {
    const list = await api(`/designer/articles?q=${encodeURIComponent(query.trim())}`)
    setFound(list)
    rememberArticles(list)
  })

  // Takes the draft to save, so a caller that has just built it never saves the state of the previous render.
  async function save(service = s) {
    const body = { ...service, identifier: service.identifier.trim() }
    setS(body)
    // Read when sent, not from the render that made this function: a save started earlier may have created the service.
    await api(`/designer/services/${encodeURIComponent(body.identifier)}${latest.current.isNew ? '?new=1' : ''}`, { method: 'PUT', body })
    setIsNew(false)
    setErrors([])
    setSaved(JSON.stringify(body))
    return body
  }

  const saveDraft = (service = s) => run('Đang lưu…', async () => {
    const body = await save(service)
    setNotice('Đã lưu bản nháp. Bản đã xuất bản (nếu có) vẫn đang được dùng.')
    await refreshRows(body)
  })

  async function refreshRows(body) {
    const list = await api('/designer/services')
    setRows(list)
    // A new service gets its default flow once its deadline is saved.
    const flow = list.find((r) => r.code === body.identifier)?.flow
    if (!body['x:flow'] && flow) {
      const next = { ...body, 'x:flow': flow }
      setS(next)
      setSaved(JSON.stringify(next))
    }
  }

  // Read each time the publish question opens, so a renewed certificate shows up without reloading the page.
  useEffect(() => {
    if (asking !== 'publish') return
    let live = true
    setSigner(null)
    api('/packages/signer').then((r) => live && setSigner(r), () => live && setSigner(false))
    return () => { live = false }
  }, [asking])

  const publishNow = () => run('Đang xuất bản…', async () => {
    setAsking(null)
    const { identifier: code } = await save()
    const { ref } = await api(`/designer/services/${encodeURIComponent(code)}/publish`, { method: 'POST' })
    setNotice(`Đã xuất bản thủ tục ${code} thành gói ${ref}. Người dân có thể hỏi và nộp hồ sơ ngay.`)
    setRows(await api('/designer/services'))
  })

  /**
   * The reader's apply runs under the page's busy state, so the list, "Quay lại danh sách" and "Lưu nháp" wait for it.
   * The answer is merged only into the service it was asked for and only while that reader is still open; a flow
   * replaces the flow and its branch, a form takes the fields /apply built. A service not saved yet waits for
   * "Lưu nháp", like any other edit to it. `count` is how many fields the form reader kept; a flow counts its own.
   */
  const applyReading = (kind) => (code, send, readerOpen, count) => run('Đang áp dụng…', async () => {
    // /apply builds the fields from the list as it is now, so a change to it while the request is out must not be overwritten.
    const sent = JSON.stringify(latest.current.s?.['x:fields'])
    const result = await send()
    if (!result) return
    const { s: current, isNew: unsaved } = latest.current
    if (!readerOpen() || current?.identifier !== code) {
      setNotice(appliedElsewhere(kind))
      return
    }
    if (result.kind !== kind) throw new Error(`Kết quả áp dụng không phải ${kind === 'flow' ? 'luồng xử lý' : 'tờ khai'}; bản nháp không đổi.`)
    if (kind === 'form' && JSON.stringify(current['x:fields']) !== sent) {
      setNotice(FIELDS_CHANGED)
      return
    }
    const next = mergeApplied(current, result)
    const notes = result.notes ?? []
    const done = `${kind === 'flow' ? result.flow.length : count} ${UNIT[kind]}`
    setS(next)
    setReading(null)
    loadReadings(next.identifier)
    if (unsaved) return setApplied({ kind, said: 'Đã áp dụng. Bấm Lưu nháp để lưu thủ tục.', notes })
    // One sentence once the save is over, instead of one for the apply and another for the save.
    try {
      await save(next)
    } catch (e) {
      setApplied({ kind, said: `Đã áp dụng ${done}; chưa lưu được bản nháp.`, notes })
      throw e
    }
    setApplied({ kind, said: `Đã áp dụng ${done} và đã lưu bản nháp.`, notes })
    await refreshRows(next)
  })
  // Runs after ReadFrom's own effect has put focus back on its button, so the result of the apply is what gets focus.
  useEffect(() => { if (applied) appliedBox.current?.focus() }, [applied])
  const openReader = (kind) => {
    setApplied(null)
    setReading(kind)
  }

  function close() {
    setS(null)
    setErrors([])
    setAsking(null)
    setReading(null)
    setApplied(null)
    loadReadings(null)
  }
  const back = () => (dirty ? setAsking('discard') : close())

  useEffect(() => {
    if (kc.authenticated) run('Đang tải…', async () => setRows(await api('/designer/services')))
  }, [])

  return (
    <section aria-labelledby="h-designer">
      <h2 id="h-designer">Thiết kế thủ tục</h2>
      {!kc.authenticated ? (
        <p>Đăng nhập bằng tài khoản quản trị quy trình. <button type="button" className="link" onClick={() => login()}>Đăng nhập</button></p>
      ) : (
        <>
          {(error || errors.length > 0) && (
            <div className="error" role="alert">
              <p>{error}</p>
              {errors.length > 0 && <ul>{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
            </div>
          )}
          {notice && <p className="status" role="status">{notice}</p>}
          {busy && <p className="status" role="status">{busy}</p>}

          {s ? (
            // Enter in a field must never publish: submit does nothing; publishing is a button plus a confirmation.
            <form className="sheet designer" onSubmit={(e) => e.preventDefault()}>
              <h3>{isNew ? 'Thủ tục mới' : s.name}</h3>
              {differs.length > 0 && (
                <div className="comment warn" role="status">
                  <p>Khác lớp quốc gia: {differs.map(labelOf).join(', ')}. Xuất bản sẽ bị từ chối cho tới khi dùng lại giá trị quốc gia cho các mục này.</p>
                  {differs.filter((f) => !ON_FORM.includes(f)).map((f) => (
                    <p key={f}>
                      {labelOf(f)}, giá trị quốc gia: {shown(f, nationalValues[f])}{' '}
                      <button type="button" className="secondary" aria-label={`Dùng giá trị quốc gia cho ${labelOf(f)}`} onClick={() => takeNational(f)}>Dùng giá trị quốc gia</button>
                    </p>
                  ))}
                </div>
              )}

              <fieldset>
                <legend>Thông tin chung</legend>
                <div className="grid">
                  <div className="field">
                    <label htmlFor="d-code">Mã thủ tục<span className="req" aria-label="bắt buộc">*</span></label>
                    {/* The open reader filed its reading under this code, so the code waits until the reader is closed. */}
                    <input id="d-code" value={s.identifier} readOnly={!isNew || reading !== null} required maxLength={40} pattern="[a-z0-9.\-]{3,40}" placeholder="ví dụ 2.000635" onChange={(e) => set('identifier', e.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor="d-type">Lĩnh vực</label>
                    <input id="d-type" value={s.serviceType ?? ''} maxLength={100} placeholder="ví dụ Hộ tịch" onChange={(e) => set('serviceType', e.target.value)} {...lockedBy('serviceType', 'd-type')} />
                    {lockNote('serviceType', 'd-type')}
                  </div>
                  <div className="field wide">
                    <label htmlFor="d-name">Tên thủ tục<span className="req" aria-label="bắt buộc">*</span></label>
                    <input id="d-name" value={s.name} required minLength={5} maxLength={200} onChange={(e) => set('name', e.target.value)} {...lockedBy('name', 'd-name')} />
                    {lockNote('name', 'd-name')}
                  </div>
                  <div className="field">
                    <label htmlFor="d-time">Thời hạn giải quyết (ISO 8601)<span className="req" aria-label="bắt buộc">*</span></label>
                    <input id="d-time" value={s.processingTime} required placeholder="P3D = 3 ngày" onChange={(e) => set('processingTime', e.target.value)} {...lockedBy('processingTime', 'd-time')} />
                    {lockNote('processingTime', 'd-time')}
                  </div>
                  <div className="field">
                    <label htmlFor="d-price">Lệ phí (đồng)<span className="req" aria-label="bắt buộc">*</span></label>
                    <input id="d-price" value={s.offers.price ?? ''} type="number" min="0" step="1" inputMode="numeric" required aria-describedby={national ? 'd-fee-rule' : undefined} onChange={(e) => setOffer('price', numberOf(e.target.value))} />
                  </div>
                  <div className="field wide">
                    <label htmlFor="d-fee">Mô tả lệ phí, kèm căn cứ<span className="req" aria-label="bắt buộc">*</span></label>
                    <textarea id="d-fee" value={s.offers.description} rows={2} maxLength={2000} required aria-describedby={national ? 'd-fee-rule' : undefined} onChange={(e) => setOffer('description', e.target.value)} />
                    {national && <p id="d-fee-rule" className="comment">Lệ phí khác lớp quốc gia thì phải thêm ít nhất một căn cứ của tỉnh ở mục Căn cứ pháp lý.</p>}
                  </div>
                  <div className="field wide">
                    <label htmlFor="d-note">Ghi chú thời hạn</label>
                    <textarea id="d-note" value={s['x:processingTimeNote'] ?? ''} rows={2} maxLength={2000} onChange={(e) => set('x:processingTimeNote', e.target.value)} {...lockedBy('x:processingTimeNote', 'd-note')} />
                    {lockNote('x:processingTimeNote', 'd-note')}
                  </div>
                </div>
              </fieldset>

              <fieldset {...lockedBy('x:jurisdiction', 'd-place')}>
                <legend>Nơi nộp hồ sơ</legend>
                {Object.entries(JURISDICTIONS).map(([id, label]) => (
                  <label key={id} className="radio">
                    <input type="radio" name="jurisdiction" value={id} checked={s['x:jurisdiction'] === id} onChange={() => set('x:jurisdiction', id)} /> {label}
                  </label>
                ))}
              </fieldset>
              {lockNote('x:jurisdiction', 'd-place')}

              <DocumentList s={s} locked={locked.has('documentsRequired')} offer={offer('documentsRequired')} {...listActions('documentsRequired')} add={() => changeList('documentsRequired', (list) => [...list, { name: '', required: true }])} />
              <FieldList s={s} setS={setS} {...listActions('x:fields')} add={() => changeList('x:fields', (list) => [...list, { id: '', label: '', type: 'text', required: true }])}
                reader={<ReadFrom kind="form" s={s} open={reading} setOpen={openReader} onApply={applyReading('form')} />}
                applied={applied?.kind === 'form' && <Applied applied={applied} box={appliedBox} />}
                source={!readings.error && provenanceOf(readings.rows, 'form') && <div className="reader-provenance"><MadeFrom rows={readings.rows} kind="form" /></div>} />
              <FlowList flow={s['x:flow']} deadlineHours={row?.deadlineHours ?? null} deadlineChanged={!!saved && s.processingTime !== JSON.parse(saved).processingTime}
                setHours={(i, hours) => changeList('x:flow', (flow) => flow.map((step, j) => (j === i ? { ...step, so_gio: hours } : step)))}
                reader={<ReadFrom kind="flow" s={s} open={reading} setOpen={openReader} onApply={applyReading('flow')} />}
                applied={applied?.kind === 'flow' && <Applied applied={applied} box={appliedBox} />} source={<Provenance readings={readings} />} />

              <fieldset>
                <legend>Căn cứ pháp lý</legend>
                <ul className="chips">
                  {s.legislation.map((id) => (
                    <li key={id} className="chip">
                      {articleLabels.get(id) ?? id}{' '}
                      <button type="button" className="link danger" aria-label={`Bỏ căn cứ ${articleLabels.get(id) ?? id}`} onClick={() => changeList('legislation', (list) => list.filter((x) => x !== id))}>×</button>
                    </li>
                  ))}
                </ul>
                <div className="field">
                  <label htmlFor="d-law">Tìm Điều luật (số văn bản, số Điều hoặc tiêu đề)</label>
                  <div className="ask-line">
                    <input id="d-law" value={query} maxLength={100} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search() } }} />
                    <button type="button" className="secondary" disabled={!!busy} onClick={search}>Tìm</button>
                  </div>
                </div>
                {found.length > 0 && (
                  <ul className="picker" aria-label="Kết quả tìm Điều luật">
                    {found.map((a) => (
                      <li key={a.id}>
                        <span>{a.law} – {a.article}. {a.title}</span>
                        <button type="button" className="secondary" disabled={s.legislation.includes(a.id)} onClick={() => addArticle(a.id)}>
                          {s.legislation.includes(a.id) ? 'Đã chọn' : 'Thêm'}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </fieldset>

              {asking ? (
                <div className="confirm" role="alertdialog" aria-labelledby="h-confirm">
                  <p id="h-confirm">{asking === 'publish' ? 'Xuất bản thủ tục cho người dân?' : 'Bỏ các thay đổi chưa lưu?'}</p>
                  {asking === 'publish' && (
                    <small>
                      {row?.package?.foreign
                        ? `Thủ tục đang chạy gói ${row.package.ref} của nhà phát hành khác. Xuất bản sẽ thay gói đó bằng gói của chính đơn vị bạn; `
                        : 'Bản này thay bản đang dùng; '}
                      người dân hỏi và nộp hồ sơ theo bản mới ngay.
                    </small>
                  )}
                  {asking === 'publish' && signer !== null && (
                    <small role="status">
                      {signer && !signer.reason
                        ? `Sẽ ký bằng: ${signer.cn}, chứng thư đến ${fmtDate(signer.notAfter)}`
                        : `Chưa đọc được chứng thư ký${signer?.reason ? `: ${signer.reason}` : ''}`}
                    </small>
                  )}
                  <div className="choices">
                    <button type="button" className="secondary" onClick={() => setAsking(null)}>{asking === 'publish' ? 'Hủy' : 'Tiếp tục sửa'}</button>
                    {asking === 'publish'
                      ? <button type="button" className="primary" disabled={!!busy} onClick={publishNow}>Xuất bản</button>
                      : <button type="button" className="primary" onClick={close}>Bỏ thay đổi</button>}
                  </div>
                </div>
              ) : (
                <div className="actions">
                  <button type="button" className="link" disabled={!!busy} onClick={back}>Quay lại danh sách</button>
                  <div className="choices">
                    <button type="button" className="secondary" disabled={!!busy} onClick={() => saveDraft()}>Lưu nháp</button>
                    <button type="button" className="primary" disabled={!!busy} onClick={() => setAsking('publish')}>Xuất bản</button>
                  </div>
                </div>
              )}
            </form>
          ) : (
            <>
              <p><button type="button" className="primary" onClick={() => edit(null)}>Thêm thủ tục mới</button></p>
              {rows.map((r) => (
                <button key={r.code} type="button" className="row as-button" data-domain={domainOf(r.code, (r.draft ?? r.jsonld)?.name ?? r.name)} disabled={!!busy} onClick={() => edit(r)}>
                  <div>
                    <p className="doc-meta">{r.code} · sửa ngày {fmtDate(r.updated_at)} bởi {r.updated_by ?? '—'}</p>
                    <h3>{(r.draft ?? r.jsonld)?.name ?? r.name}</h3>
                    {r.draft && r.status === 'xuat-ban' && <p className="comment warn">Có bản nháp chưa xuất bản</p>}
                  </div>
                  <span className="stamp" data-status={r.status === 'xuat-ban' ? 'Đã duyệt' : undefined}>{STATUS[r.status] ?? r.status}</span>
                </button>
              ))}
            </>
          )}
        </>
      )}
    </section>
  )
}
