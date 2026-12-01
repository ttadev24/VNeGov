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
import { useEffect, useRef, useState } from 'react'
import { AI_LANE, AI_TASKS } from '../../../lib/luongView.js'
import { loadSource, spanText } from '../../../lib/workflowSource.js'
import { ArrowUUpLeft, Check, PencilSimple, Plus, Trash, X } from '@phosphor-icons/react'

const STATUS = { ai: ['AI đề xuất, chưa xem', 'info'], unsourced: ['Chưa có câu gốc', 'warn'], kept: ['Đã giữ', 'ok'], edited: ['Đã sửa', 'ok'] }
const NEW_LANE = '__new'

// The quote cut into plain and marked parts: the words of the title and of the time are what the server matched.
function parts(quote, words) {
  const found = words.map((w) => w && [quote.toLowerCase().indexOf(w.toLowerCase()), w.length]).filter((m) => m && m[0] >= 0).sort((a, b) => a[0] - b[0])
  const out = []
  let at = 0
  for (const [i, len] of found) {
    if (i < at) continue
    if (i > at) out.push([quote.slice(at, i), false])
    out.push([quote.slice(i, i + len), true])
    at = i + len
  }
  if (at < quote.length) out.push([quote.slice(at), false])
  return out
}

function EditForm({ step, luong, edgesFirst, onSave, onCancel }) {
  const first = useRef(null)
  const edges = useRef(null)
  const others = luong.steps.filter((s) => s.id !== step.id)
  const [f, setF] = useState({ title: step.title, lane: step.lane === AI_LANE.id && step.kind !== 'ai' ? (luong.lanes.find((l) => l.id !== AI_LANE.id)?.id ?? NEW_LANE) : step.lane, newLane: '', time: step.time?.text ?? '', kind: step.kind, does: step.does ?? 'doc-giay', next: step.next.map((e) => ({ to: e.to, label: e.label ?? '' })) })
  useEffect(() => (edgesFirst ? edges.current : first.current)?.focus(), [])
  const set = (patch) => setF((cur) => ({ ...cur, ...patch }))
  const setEdge = (i, patch) => set({ next: f.next.map((e, j) => (j === i ? { ...e, ...patch } : e)) })
  const fixed = step.kind === 'start' || step.kind === 'end'
  const isAi = f.kind === 'ai'
  const save = () => onSave({
    title: f.title.trim(),
    ...(isAi ? { does: f.does } : f.lane === NEW_LANE ? { newLane: f.newLane } : { lane: f.lane }),
    ...(fixed ? {} : { kind: f.kind }),
    time: { text: f.time.trim() },
    next: f.next.filter((e) => e.to).map((e) => (e.label.trim() ? { to: e.to, label: e.label.trim() } : { to: e.to })),
  })
  const bad = !f.title.trim() || (!isAi && f.lane === NEW_LANE && !f.newLane.trim())
  const id = `wf-${step.id}`
  return (
    // Not a <form>: the whole tab already sits inside the procedure's form.
    <div className="wf-edit" role="group" aria-label="Sửa bước" onKeyDown={(e) => {
      if (e.key === 'Escape') { e.preventDefault(); onCancel() }
      if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !bad) { e.preventDefault(); save() }
    }}>
      <div className="field">
        <label htmlFor={`${id}-title`}>Tên bước</label>
        <input ref={first} id={`${id}-title`} value={f.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} />
      </div>
      {!isAi && (
        <div className="field">
          <label htmlFor={`${id}-lane`}>Vai thực hiện</label>
          <select id={`${id}-lane`} value={f.lane} onChange={(e) => set({ lane: e.target.value })}>
            {luong.lanes.filter((l) => l.id !== AI_LANE.id).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            <option value={NEW_LANE}>Thêm vai mới…</option>
          </select>
        </div>
      )}
      {!isAi && f.lane === NEW_LANE && (
        <div className="field">
          <label htmlFor={`${id}-new`}>Tên vai mới</label>
          <input id={`${id}-new`} value={f.newLane} maxLength={80} onChange={(e) => set({ newLane: e.target.value })} />
        </div>
      )}
      <div className="field">
        <label htmlFor={`${id}-time`}>Thời gian (chữ)</label>
        <input id={`${id}-time`} value={f.time} maxLength={80} aria-describedby={`${id}-time-help`} onChange={(e) => set({ time: e.target.value })} />
        <p id={`${id}-time-help`} className="help-line">Ví dụ «3 giờ làm việc». Máy chủ đọc số từ chữ này khi lưu.</p>
      </div>
      {!fixed && (
        <div className="field">
          <label htmlFor={`${id}-kind`}>Loại</label>
          <select id={`${id}-kind`} value={f.kind} onChange={(e) => set({ kind: e.target.value, ...(f.lane === AI_LANE.id ? { lane: luong.lanes.find((l) => l.id !== AI_LANE.id)?.id ?? NEW_LANE } : {}) })}>
            <option value="task">Bước</option>
            <option value="decision">Rẽ nhánh</option>
            <option value="gate">Cổng người chốt</option>
            {step.kind === 'ai' && <option value="ai">Bước AI</option>}
          </select>
        </div>
      )}
      {isAi && (
        <div className="field">
          <label htmlFor={`${id}-does`}>Việc AI làm</label>
          <select id={`${id}-does`} value={f.does} onChange={(e) => set({ does: e.target.value })}>
            {Object.entries(AI_TASKS).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
          </select>
        </div>
      )}
      <fieldset ref={edges} tabIndex={-1} className="wf-edges">
        <legend>Bước kế tiếp</legend>
        {f.next.map((e, i) => (
          <div key={i} className="wf-edge">
            <label htmlFor={`${id}-to-${i}`} className="sr-only">Bước kế {i + 1}</label>
            <select id={`${id}-to-${i}`} value={e.to} onChange={(ev) => setEdge(i, { to: ev.target.value })}>
              <option value="">Chọn bước</option>
              {others.map((s) => <option key={s.id} value={s.id}>{`Bước ${luong.steps.indexOf(s) + 1}: ${s.title}`}</option>)}
            </select>
            <label htmlFor={`${id}-lb-${i}`} className="sr-only">Nhãn nhánh {i + 1}</label>
            <input id={`${id}-lb-${i}`} value={e.label} maxLength={40} placeholder={f.kind === 'decision' ? 'Nhãn nhánh' : 'Nhãn (nếu có)'} onChange={(ev) => setEdge(i, { label: ev.target.value })} />
            <button type="button" className="icon-btn" aria-label={`Bỏ bước kế ${i + 1}`} onClick={() => set({ next: f.next.filter((_, j) => j !== i) })}><Trash aria-hidden="true" /></button>
          </div>
        ))}
        <button type="button" className="btn btn-sm" disabled={f.next.length >= 4} onClick={() => set({ next: [...f.next, { to: '', label: '' }] })}><Plus aria-hidden="true" />Thêm bước kế</button>
      </fieldset>
      <div className="wf-actions">
        <button type="button" className="btn" disabled={bad} onClick={save}><Check aria-hidden="true" />Lưu sửa</button>
        <button type="button" className="btn" onClick={onCancel}><X aria-hidden="true" />Hủy</button>
      </div>
    </div>
  )
}

/**
 * The side panel of one step: its roles, time, source sentence and Giữ / Sửa / Bỏ. `act` takes a reducer event
 * (keep, drop, undo, edit with a patch); `editing` is owned by the tab so the keys E and F2 can open the form.
 */
// The sentence shown is read from the stored document, never from the draft; the server alone judges whether the quote matches (it refuses a forged one on submit).
function useStoredQuote(step, source) {
  const sha = source?.sha256
  const [doc, setDoc] = useState({ sha, lines: null, failed: false })
  useEffect(() => {
    let live = true
    if (sha) loadSource(sha).then((d) => live && setDoc({ sha, lines: d.lines, failed: false }), () => live && setDoc({ sha, lines: null, failed: true }))
    return () => { live = false }
  }, [sha])
  const ready = doc.sha === sha && (doc.lines || doc.failed || !sha)
  if (!step?.src?.quote || step.src.from == null || step.src.to == null) return { text: '', state: 'none' }
  if (!ready) return { text: '', state: 'loading' }
  const text = spanText(doc.lines, step.src.from, step.src.to)
  return { text, state: text ? 'ok' : 'unread' }
}

export default function WorkflowPanel({ luong, step, readOnly, editing, edgesFirst = false, setEditing, canUndo, act, children }) {
  const number = step ? luong.steps.indexOf(step) + 1 : 0
  const lane = step && luong.lanes.find((l) => l.id === step.lane)
  const tone = STATUS[step?.status]
  const source = step?.src?.source && luong.sources?.find((s) => s.id === step.src.source)
  const time = step?.time?.text
  const stored = useStoredQuote(step, source)
  const lines = step?.src?.from == null ? '' : step.src.to !== step.src.from ? `dòng ${step.src.from} đến ${step.src.to}` : `dòng ${step.src.from}`
  return (
    <aside className="wf-panel" aria-label="Chi tiết bước">
      {!step ? (
        <p className="help-line">Bấm một bước trong biểu đồ để xem câu gốc trong tài liệu.</p>
      ) : (
        <>
          <h3 id="wf-step-title">Bước {number} · {step.title}</h3>
          <p className="wf-chips">
            {step.kind === 'ai' && <span className="chip">{`AI: ${AI_TASKS[step.does]?.label ?? step.title}`}</span>}
            {step.kind === 'gate' && <span className="chip">Cổng người chốt</span>}
            {lane && step.kind !== 'ai' && <span className="chip" style={{ background: `var(--lane-${(lane.color ?? 0) % 8}-soft)`, borderColor: `var(--lane-${(lane.color ?? 0) % 8})` }}>{lane.name}</span>}
            {time && <span className="chip">{time}</span>}
            {tone && <span className="chip" data-tone={tone[1]}>{tone[0]}</span>}
          </p>
          {stored.state !== 'none' ? (
            <blockquote className="wf-quote">
              <p className="wf-quote-from">Câu gốc{source ? `, ${source.name}` : ''}{lines ? `, ${lines}` : ''}:</p>
              {stored.state === 'loading' && 'Đang đọc câu gốc từ tài liệu…'}
              {stored.state === 'ok' && <>«{parts(stored.text, [step.title, time]).map(([t, hit], i) => (hit ? <mark key={i}>{t}</mark> : t))}»</>}
              {stored.state === 'unread' && 'Không đọc được tài liệu gốc'}
            </blockquote>
          ) : (
            <p className="wf-quote wf-quote-none">Bước này không có câu gốc trong tài liệu. Hãy xem lại trước khi giữ.</p>
          )}
          {editing && !readOnly ? (
            <EditForm key={step.id} step={step} luong={luong} edgesFirst={edgesFirst} onCancel={() => setEditing(false)} onSave={(patch) => { act({ t: 'edit', id: step.id, patch }); setEditing(false) }} />
          ) : !readOnly && (
            <div className="wf-actions">
              <button type="button" className="btn" disabled={step.status === 'kept' || step.status === 'edited'} onClick={() => act({ t: 'keep', id: step.id })}><Check aria-hidden="true" />Giữ</button>
              <button type="button" className="btn" onClick={() => setEditing(true)}><PencilSimple aria-hidden="true" />Sửa</button>
              <button type="button" className="btn btn-danger" onClick={() => act({ t: 'drop', id: step.id })}><Trash aria-hidden="true" />Bỏ</button>
              {canUndo && <button type="button" className="btn btn-ghost" onClick={() => act({ t: 'undo' })}><ArrowUUpLeft aria-hidden="true" />Hoàn tác</button>}
            </div>
          )}
          {step.kind === 'ai' && <p className="help-line">Thời gian là ước lượng, không tính vào giờ làm việc luật định.</p>}
          {!readOnly && !editing && (step.kind === 'task' || step.kind === 'decision') && (step.status === 'ai' || step.status === 'unsourced') && (
            <div className="wf-actions" role="group" aria-label="Giao cho AI">
              <p className="help-line">AI làm xong, máy tự thêm một cổng người chốt ngay sau để cán bộ xác nhận.</p>
              {Object.entries(AI_TASKS).map(([does, t]) => (
                <button key={does} type="button" className="btn btn-sm" onClick={() => act({ t: 'toAi', id: step.id, does })}>{`Giao cho AI: ${t.label}`}</button>
              ))}
            </div>
          )}
          {!readOnly && <p className="help-line">Vai phải có trong dòng gốc (máy chủ kiểm); thời gian do máy chủ đọc từ dòng gốc. AI chỉ đề xuất thứ tự và nhánh. Phím: mũi tên đi giữa các bước, Enter giữ, E hoặc F2 sửa, Delete bỏ.</p>}
        </>
      )}
      {children}
    </aside>
  )
}
