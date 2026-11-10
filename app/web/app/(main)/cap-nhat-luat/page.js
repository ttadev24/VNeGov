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
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api, kc, login, publicApi } from '../../../lib/api.js'
import { fmtDate, fmtDateTime } from '../../../lib/helpers.js'
import { useViewDay } from '../../../lib/useViewDay.js'
import { LAW_UPDATE_SO_BANNER, lawUpdateAccess } from '../../../lib/roles.js'
import { Chip } from '../../../components/SignatureBlock.js'
import {
  MAX_TARGETS, canApprove, crosswalkSuggestion, draftingProgress, editStart, impactView, isDetail, itemView, lawLabel, lawLabels,
  problemText, publishState, reasonError, scoreLabel, textError, trailView, wrongAiLine,
} from '../../../lib/lawUpdates.js'

const POLL_MS = 2000
const SOURCES = [
  ['bang-doi-chieu', 'Bảng đối chiếu', 'Dựng từ bảng đối chiếu làm tay, không cần mô hình'],
  ['ai', 'AI soạn', 'Mô hình ghép từng điều; người duyệt vẫn quyết định từng dòng'],
]
const STATUS = { nhap: 'Bản nháp', 'da-duyet': 'Đã duyệt', 'da-phat-hanh': 'Đã phát hành' }
const SOURCE_CHIP = { ai: ['warn', '!', 'Do AI soạn'], 'bang-doi-chieu': ['info', 'i', 'Từ bảng đối chiếu'] }
const LOCAL = 'Thủ tục do tỉnh quản lý: tỉnh tự cập nhật trong Xưởng'
// A request the page itself cancelled (another update, another day, leaving the page) is not a failure.
const dropped = (e) => e?.name === 'AbortError' || e?.superseded === true
const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

function CheckChip({ checked }) {
  return checked ? <Chip tone="ok" mark="✓">Đã kiểm nguyên văn</Chip> : <Chip tone="warn" mark="!">Chưa kiểm</Chip>
}

function Trail({ steps }) {
  if (!steps.length) return null
  return (
    <details className="lu-trail">
      <summary>Lịch sử ({steps.length})</summary>
      <ol>
        {steps.map((s, i) => <li key={i}>{s.label} · {s.by || 'chưa rõ người'} · {fmtDateTime(s.at) || 'chưa rõ lúc'}</li>)}
      </ol>
    </details>
  )
}

function ImpactSection({ view, loading, pair, labels, onRetry }) {
  return (
    <section className="lu-section" aria-labelledby="h-impact">
      <h3 id="h-impact">Tác động</h3>
      {pair && <p className="doc-meta">Luật cũ {lawLabel(labels, pair.from)}, luật mới {lawLabel(labels, pair.to)}</p>}
      {loading ? <p className="status">Đang tải…</p>
        : view.state === 'error' ? (
          <div className="error"><p>Không tải được bảng tác động: {view.message}</p><p><button type="button" className="secondary" onClick={onRetry}>Thử lại</button></p></div>
        ) : view.state === 'empty' ? <p>Không có thủ tục nào trích luật cũ.</p>
          : (
            <table className="lu-impact">
              <thead><tr><th scope="col">Mã</th><th scope="col">Thủ tục</th><th scope="col">Có ở</th><th scope="col">Điều cũ được trích</th><th scope="col">Bản cập nhật</th></tr></thead>
              <tbody>
                {view.rows.map((r) => (
                  <tr key={r.code}>
                    <td data-label="Mã" className="lu-code">{r.code}</td>
                    <td data-label="Thủ tục">{r.name}{!r.national && <span className="doc-meta"> · do tỉnh quản lý</span>}</td>
                    <td data-label="Có ở">{r.where.join(', ')}</td>
                    <td data-label="Điều cũ được trích">{r.cites.join(', ')}</td>
                    <td data-label="Bản cập nhật">{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      <p className="doc-meta">Một nguồn đang bật nhưng chưa đọc được danh mục thì không góp thủ tục nào vào bảng này.</p>
    </section>
  )
}

function CreateControl({ disabled, reason, onCreate }) {
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState('bang-doi-chieu')
  if (!open) return <p><button type="button" className="secondary" disabled={disabled} onClick={() => setOpen(true)}>Tạo bản cập nhật</button>{reason && <span className="doc-meta"> {reason}</span>}</p>
  return (
    <form className="lu-create" onSubmit={async (e) => { e.preventDefault(); if (await onCreate(source)) setOpen(false) }}>
      <fieldset className="reader-kinds">
        <legend>Nguồn đề xuất</legend>
        {SOURCES.map(([id, label, hint]) => (
          <label key={id} className="card-choice">
            <input type="radio" name="lu-source" value={id} checked={source === id} onChange={() => setSource(id)} />
            <span>{label}<span className="doc-meta lu-hint">{hint}</span></span>
          </label>
        ))}
      </fieldset>
      <div className="choices">
        <button type="button" className="secondary" onClick={() => setOpen(false)}>Huỷ</button>
        <button type="submit" className="primary" disabled={disabled}>Soạn bản cập nhật</button>
      </div>
    </form>
  )
}

function UpdateList({ updates, error, selected, labels, onSelect, onRetry }) {
  if (!updates) return error ? <div className="error"><p>Không tải được danh sách bản cập nhật: {error}</p><p><button type="button" className="secondary" onClick={onRetry}>Thử lại</button></p></div> : <p className="status">Đang tải…</p>
  if (!updates.length) return <p>Chưa có bản cập nhật nào.</p>
  return (
    <ul className="lu-list">
      {updates.map((u) => {
        const [tone, mark, label] = SOURCE_CHIP[u.source] ?? ['warn', '!', 'Chưa rõ nguồn']
        return (
          <li key={u.id}>
            <button type="button" aria-current={u.id === selected ? 'true' : undefined} onClick={() => onSelect(u.id)}>
              <span className="lu-list-title">{lawLabel(labels, u.from_law)} → {lawLabel(labels, u.to_law)}</span>
              <span className="doc-meta">{STATUS[u.status] ?? 'Chưa rõ trạng thái'} · tạo {fmtDateTime(u.created_at)} · áp dụng từ {fmtDate(u.effective_from)}</span>
              <span className="chip kho-chip" data-tone={tone}><span aria-hidden="true">{mark}</span>{label}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function EditForm({ item, newArticles, onSave, onCancel, busy }) {
  const id = useId()
  const [start] = useState(() => editStart(item, newArticles[0]?.number ?? ''))
  const [rows, setRows] = useState(start.rows)
  const [note, setNote] = useState(start.note)
  const [error, setError] = useState('')
  const textOf = (n) => newArticles.find((a) => a.number === Number(n))
  const change = (i, patch) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  async function save(e) {
    e.preventDefault()
    const problem = rows.some((r) => !Number.isInteger(Number(r.article)) || r.article === '') ? 'Hãy chọn điều mới cho mỗi mục.'
      : rows.some((r) => !r.quote.trim()) ? 'Hãy dán đoạn trích nguyên văn cho mỗi điều mới.'
        : rows.map((r) => textError(r.quote)).find(Boolean) ?? textError(note)
    if (problem) return setError(problem)
    setError('')
    const result = await onSave({ to: rows.map((r) => ({ article: Number(r.article), quote_new: r.quote })), note })
    // A refused edit keeps what was typed: the person fixes the quote the server could not find.
    if (result.ok) onCancel()
    else setError(result.message)
  }

  return (
    <form className="lu-editor" onSubmit={save}>
      {rows.map((r, i) => (
        <fieldset key={i}>
          <legend>Điều mới {i + 1}</legend>
          <label htmlFor={`${id}-a${i}`}>Điều trong luật mới</label>
          <select id={`${id}-a${i}`} value={r.article} onChange={(e) => change(i, { article: e.target.value })}>
            {newArticles.map((a) => <option key={a.number} value={a.number}>Điều {a.number}. {a.title}</option>)}
          </select>
          {textOf(r.article) && (
            <details className="lu-trail">
              <summary>Nguyên văn Điều {r.article} để chép đoạn trích</summary>
              <p className="nguon-quote">{textOf(r.article).text}</p>
            </details>
          )}
          <label htmlFor={`${id}-q${i}`}>Đoạn trích nguyên văn</label>
          <textarea id={`${id}-q${i}`} rows={3} value={r.quote} onChange={(e) => change(i, { quote: e.target.value })} />
          {rows.length > 1 && <button type="button" className="secondary" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>Bỏ điều này</button>}
        </fieldset>
      ))}
      {rows.length < MAX_TARGETS && <p><button type="button" className="secondary" onClick={() => setRows((rs) => [...rs, { article: newArticles[0]?.number ?? '', quote: '' }])}>Thêm điều mới</button></p>}
      <label htmlFor={`${id}-n`}>Ghi chú</label>
      <textarea id={`${id}-n`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      {error && <p className="lu-field-error" id={`${id}-e`}>{error}</p>}
      <div className="choices">
        <button type="button" className="secondary" onClick={onCancel}>Huỷ</button>
        <button type="submit" className="secondary" disabled={busy}>Lưu</button>
      </div>
    </form>
  )
}

function RefuseForm({ onSave, onCancel, busy }) {
  const id = useId()
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  async function save(e) {
    e.preventDefault()
    const problem = reasonError(reason)
    if (problem) return setError(problem)
    setError('')
    const result = await onSave({ reason })
    if (result.ok) onCancel()
    else setError(result.message)
  }
  return (
    <form className="lu-editor" onSubmit={save}>
      <label htmlFor={`${id}-r`}>Lý do bác (ít nhất 10 ký tự, ví dụ «chờ nghị định»)</label>
      <textarea id={`${id}-r`} rows={2} value={reason} aria-invalid={error ? 'true' : undefined} aria-describedby={error ? `${id}-e` : undefined} onChange={(e) => setReason(e.target.value)} />
      {error && <p className="lu-field-error" id={`${id}-e`}>{error}</p>}
      <div className="choices">
        <button type="button" className="secondary" onClick={onCancel}>Huỷ</button>
        <button type="submit" className="secondary" disabled={busy}>Lưu lý do bác</button>
      </div>
    </form>
  )
}

function Suggestion({ suggestion, crosswalkError, busy, onUse, onRecreate }) {
  if (suggestion.kind === 'use') return <p><button type="button" className="secondary" disabled={busy} onClick={onUse}>Dùng gợi ý từ bảng đối chiếu</button></p>
  if (suggestion.kind === 'none') return <p className="doc-meta">Bảng đối chiếu không ghép điều này sang điều mới nào (bỏ hoặc chờ nghị định): hãy bác dòng này kèm lý do.</p>
  if (suggestion.kind === 'too-many') {
    return (
      <div>
        <p className="doc-meta">Bảng đối chiếu ghép điều này sang {suggestion.count} điều mới, nhiều hơn {MAX_TARGETS} điều một lần sửa nhận.</p>
        <p><button type="button" className="secondary" disabled={busy} onClick={onRecreate}>Tạo bản mới từ bảng đối chiếu</button></p>
      </div>
    )
  }
  return <p className="doc-meta">{crosswalkError ? 'Chưa tải được bảng đối chiếu nên chưa có gợi ý.' : 'Bảng đối chiếu không thuộc cặp luật này nên chưa có gợi ý.'}</p>
}

function Line({ item, update, labels, write, busy, newArticles, crosswalk, crosswalkError, score, onDecide, onRecreate }) {
  const [mode, setMode] = useState(null)
  const view = itemView(item)
  const titleOf = (n) => newArticles.find((a) => a.number === n)?.title
  const editable = write && update.status === 'nhap'
  const decide = (action, payload) => onDecide(item.old_article, action, payload)
  return (
    <li className="lu-line">
      <h4>Điều {view.number ?? '?'} {lawLabel(labels, update.from_law)}</h4>
      <ul className="chips kho-chips"><Chip tone={view.source.tone} mark={view.source.mark}>{view.source.label}</Chip></ul>
      {view.error ? (
        <div className="error"><p>Không ghép được: {view.error}</p></div>
      ) : (
        <div className="lu-quotes">
          <div className="lu-quote">
            <h5>Luật cũ, Điều {view.number ?? '?'}</h5>
            {view.old.length ? view.old.map((q, i) => (
              <div key={i}><blockquote className="nguon-quote">{q.text}</blockquote><ul className="chips kho-chips"><CheckChip checked={q.checked} /></ul></div>
            )) : <p className="doc-meta">Không có đoạn trích của điều cũ</p>}
          </div>
          <div className="lu-quote">
            {view.targets.length ? view.targets.map((t, i) => (
              <div key={i}>
                <h5>Luật mới, Điều {t.article}{titleOf(t.article) ? `. ${titleOf(t.article)}` : ''}</h5>
                <blockquote className="nguon-quote">{t.quote || 'Không có đoạn trích'}</blockquote>
                <ul className="chips kho-chips"><CheckChip checked={t.checked} /></ul>
              </div>
            )) : <><h5>Luật mới</h5><p className="doc-meta">Không có điều mới tương ứng</p></>}
          </div>
        </div>
      )}
      {view.note && <p className="lu-note-text">{view.note}</p>}
      <p className="lu-decision" data-state={view.decision.key}><span aria-hidden="true">{view.decision.mark} </span>{view.decision.label}</p>
      {view.decision.key === 'sua' && view.final.length > 0 && (
        <div className="lu-final">
          <p className="doc-meta">Căn cứ sau khi sửa:</p>
          {view.final.map((t, i) => (
            <div key={i}><h5>Điều {t.article}{titleOf(t.article) ? `. ${titleOf(t.article)}` : ''}</h5><blockquote className="nguon-quote">{t.quote}</blockquote><ul className="chips kho-chips"><CheckChip checked={t.checked} /></ul></div>
          ))}
        </div>
      )}
      <Trail steps={view.trail} />
      {editable && !mode && (
        <div className="choices lu-actions">
          {view.canAccept && <button type="button" className="secondary" disabled={busy} onClick={() => decide('chap-nhan', {})}>Chấp nhận</button>}
          <button type="button" className="secondary" disabled={busy || !newArticles.length} onClick={() => setMode('sua')}>Sửa</button>
          <button type="button" className="secondary danger" disabled={busy} onClick={() => setMode('bac')}>Bác</button>
        </div>
      )}
      {editable && !mode && wrongAiLine(item, score) && (
        <Suggestion suggestion={crosswalkSuggestion(item.old_article, crosswalk, update)} crosswalkError={crosswalkError} busy={busy}
          onUse={() => { const s = crosswalkSuggestion(item.old_article, crosswalk, update); decide('sua', { to: s.to, note: s.note }) }} onRecreate={onRecreate} />
      )}
      {editable && mode === 'sua' && <EditForm item={item} newArticles={newArticles} busy={busy} onSave={(p) => decide('sua', p)} onCancel={() => setMode(null)} />}
      {editable && mode === 'bac' && <RefuseForm busy={busy} onSave={(p) => decide('bac', p)} onCancel={() => setMode(null)} />}
    </li>
  )
}

function Stale({ what, error, onRetry }) {
  return (
    <div className="error">
      <p>Chưa tải lại được {what}: {error}. Những gì dưới đây có thể đã cũ.</p>
      {onRetry && <p><button type="button" className="secondary" onClick={onRetry}>Thử lại</button></p>}
    </div>
  )
}

function ReviewSection({ detail, error, labels, write, busy, crosswalk, crosswalkError, stuckRefused, onDecide, onResume, onRecreate, onRetry }) {
  if (!detail) {
    return (
      <section className="lu-section" aria-labelledby="h-review">
        <h3 id="h-review">Duyệt</h3>
        {error ? <div className="error"><p>Không tải được bản cập nhật: {error}</p><p><button type="button" className="secondary" onClick={onRetry}>Thử lại</button></p></div> : <p className="status">Đang tải…</p>}
      </section>
    )
  }
  const { update } = detail
  const progress = draftingProgress(detail)
  const label = scoreLabel(detail.score, { source: update.source, model: update.model, drafting: progress.drafting })
  const newArticles = Array.isArray(detail.newArticles) ? detail.newArticles : []
  return (
    <section className="lu-section" aria-labelledby="h-review">
      <h3 id="h-review">Duyệt</h3>
      {error && <Stale what="bản cập nhật" error={error} onRetry={onRetry} />}
      {label && <p className="lu-score">{label}</p>}
      {progress.drafting && (
        <div className="lu-progress">
          <p>Đã soạn {progress.done}/{progress.total} dòng</p>
          <progress max={progress.total || 1} value={progress.done} aria-label={`Đã soạn ${progress.done}/${progress.total} dòng`} />
          {progress.stuck && <p><span aria-hidden="true">! </span>Bản nháp dừng giữa chừng.</p>}
          {progress.stuck && write && !stuckRefused && <p><button type="button" className="secondary" disabled={busy} onClick={onResume}>Soạn tiếp</button></p>}
          {progress.stuck && stuckRefused && (
            <div>
              <p>{stuckRefused}</p>
              {write && <p><button type="button" className="secondary" disabled={busy} onClick={() => onRecreate(update.source)}>Tạo bản mới</button></p>}
            </div>
          )}
        </div>
      )}
      {detail.items.length === 0 && !progress.drafting && <p>Bản cập nhật này không có dòng nào.</p>}
      <ol className="lu-lines">
        {detail.items.map((item) => (
          <Line key={`${update.id} ${item.old_article}`} item={item} update={update} labels={labels} write={write} busy={busy} newArticles={newArticles} crosswalk={crosswalk}
            crosswalkError={crosswalkError} score={detail.score} onDecide={onDecide} onRecreate={() => onRecreate('bang-doi-chieu')} />
        ))}
      </ol>
    </section>
  )
}

function NoteEditor({ note, busy, onSave }) {
  const id = useId()
  const noteNow = note.note_final ?? note.note_old ?? ''
  const descNow = note.desc_final ?? note.desc_old ?? ''
  const [text, setText] = useState(noteNow)
  const [desc, setDesc] = useState(descNow)
  const [error, setError] = useState('')
  async function save(e) {
    e.preventDefault()
    const body = {}
    if (text !== noteNow) body.note_final = text
    if (desc !== descNow) body.desc_final = desc
    const problem = !Object.keys(body).length ? 'Chưa có thay đổi nào để lưu.' : textError(text) ?? textError(desc)
    if (problem) return setError(problem)
    setError('')
    const result = await onSave(body)
    if (!result.ok) setError(result.message)
  }
  return (
    <form className="lu-editor" onSubmit={save}>
      <label htmlFor={`${id}-t`}>Ghi chú thời hạn mới</label>
      <textarea id={`${id}-t`} rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      <label htmlFor={`${id}-d`}>Mô tả lệ phí mới</label>
      <textarea id={`${id}-d`} rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} />
      {error && <p className="lu-field-error">{error}</p>}
      <p><button type="submit" className="secondary" disabled={busy}>Lưu ghi chú</button></p>
    </form>
  )
}

function NoteCard({ note, name, stale, editable, busy, onSave }) {
  const check = isRecord(note.check) ? note.check : null
  const problems = Array.isArray(check?.problems) ? check.problems : []
  const side = (label, old, now) => (
    <div className="lu-sides">
      <div><h5>{label} hiện tại</h5><p className="nguon-quote">{old || 'Không có'}</p></div>
      <div><h5>{label} mới</h5><p className="nguon-quote">{now ?? 'Chưa sửa: giữ như hiện tại'}</p></div>
    </div>
  )
  return (
    <li className="lu-note">
      <h4><span className="lu-code">{note.code}</span> {name}</h4>
      {note.national === false && <ul className="chips kho-chips"><Chip tone="info" mark="i">Thủ tục do tỉnh quản lý</Chip></ul>}
      {side('Ghi chú thời hạn', note.note_old, note.note_final)}
      {side('Mô tả lệ phí', note.desc_old, note.desc_final)}
      {stale ? <p className="lu-check" data-tone="warn"><span aria-hidden="true">! </span>Chưa tải lại được kết quả kiểm</p>
        : check?.ok === true
        ? <p className="lu-check" data-tone="ok"><span aria-hidden="true">✓ </span>Qua kiểm số liệu</p>
        : (
          <div className="lu-check" data-tone="bad">
            <p><span aria-hidden="true">✕ </span>Chưa qua kiểm</p>
            {problems.length > 0 ? <ul>{problems.map((p, i) => <li key={i}>{problemText(p)}</li>)}</ul> : !check && <p>Chưa có kết quả kiểm.</p>}
          </div>
        )}
      <Trail steps={trailView(note.trail)} />
      {editable && <NoteEditor key={`${note.note_final} ${note.desc_final}`} note={note} busy={busy} onSave={(body) => onSave(note.code, body)} />}
    </li>
  )
}

function PublishDialog({ codes, effectiveFrom, running, onCancel, onConfirm }) {
  const box = useRef(null)
  useEffect(() => {
    const opener = document.activeElement
    box.current.focus()
    return () => opener?.focus?.()
  }, [])
  function onKeyDown(e) {
    if (e.key === 'Escape' && !running) return onCancel()
    if (e.key !== 'Tab') return
    const items = [...box.current.querySelectorAll('button:not(:disabled)')]
    if (!items.length) return e.preventDefault()
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }
  return createPortal(
    <div className="kho-overlay">
      <div ref={box} className="kho-dialog" role="dialog" aria-modal="true" aria-labelledby="h-publish" tabIndex={-1} onKeyDown={onKeyDown}>
        <h3 id="h-publish">Phát hành lớp quốc gia</h3>
        <p>Áp dụng từ {fmtDate(effectiveFrom)}. Các thủ tục sẽ phát hành:</p>
        <ul>{codes.map((c) => <li key={c} className="lu-code">{c}</li>)}</ul>
        <div className="actions">
          <button type="button" className="secondary" disabled={running} onClick={onCancel}>Huỷ</button>
          <button type="button" className="primary" disabled={running} onClick={onConfirm}>{running ? 'Đang phát hành…' : 'Phát hành'}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function ResultList({ results }) {
  return (
    <ul className="lu-results">
      {results.map((r, i) => (
        <li key={`${r.code} ${i}`} data-tone={r.ref ? 'ok' : r.local ? 'info' : 'bad'}>
          <span aria-hidden="true">{r.ref ? '✓ ' : r.local ? 'i ' : '✕ '}</span>
          <span className="lu-code">{r.code}</span>: {r.ref ? `đã phát hành phiên bản ${r.version} (${r.ref})` : r.local ? r.message : r.error ?? 'chưa phát hành'}
        </li>
      ))}
    </ul>
  )
}

function ProceduresSection({ detail, error, names, write, busy, results, onSaveNote, onApprove, onPublish }) {
  const [confirming, setConfirming] = useState(false)
  const heading = useRef(null)
  if (!detail) {
    return (
      <section className="lu-section" aria-labelledby="h-procedures">
        <h3 id="h-procedures">Thủ tục và phát hành</h3>
        {error ? <div className="error"><p>Không tải được bản cập nhật nên chưa hiện được thủ tục: {error}</p></div> : <p className="status">Đang tải…</p>}
      </section>
    )
  }
  const { update } = detail
  const approval = canApprove(detail)
  const publish = publishState(update, detail.caps, detail.notes)
  const draft = update.status === 'nhap'
  return (
    <section className="lu-section" aria-labelledby="h-procedures">
      <h3 id="h-procedures" ref={heading} tabIndex={-1}>Thủ tục và phát hành</h3>
      {error && <Stale what="thủ tục và trạng thái phát hành" error={error} />}
      {detail.notes.length === 0 && <p>Bản cập nhật này không có thủ tục nào.</p>}
      <ul className="lu-notes">
        {detail.notes.map((n) => <NoteCard key={`${update.id} ${n.code}`} note={n} name={names.get(n.code) ?? ''} stale={!!error} editable={write && draft} busy={busy} onSave={onSaveNote} />)}
      </ul>
      <div className="lu-publish">
        {error
          ? <p className="lu-state" data-tone="warn"><span aria-hidden="true">! </span>Chưa tải lại được trạng thái phát hành</p>
          : <p className="lu-state" data-tone={publish.line.tone}><span aria-hidden="true">{publish.line.mark} </span>{publish.line.text}</p>}
        {draft && write && (
          <>
            <button type="button" className="primary" disabled={busy || !approval.ok || !!error} aria-describedby={approval.ok ? undefined : 'lu-why'} onClick={onApprove}>Duyệt bản cập nhật</button>
            {!approval.ok && <ul id="lu-why" className="lu-why">{approval.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
          </>
        )}
        {draft && !write && !approval.ok && <ul className="lu-why">{approval.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
        {update.approved_by && <p className="doc-meta">Duyệt bởi {update.approved_by} lúc {fmtDateTime(update.approved_at)}</p>}
        {publish.released.length > 0 && <ResultList results={publish.released} />}
        {publish.retry.length > 0 && <ResultList results={publish.retry.map((r) => ({ ...r, error: r.error || 'chưa phát hành' }))} />}
        {write && publish.canPublish && <button type="button" className="primary" disabled={busy || !!error} onClick={() => setConfirming(true)}>Phát hành</button>}
        {results && <><p className="doc-meta">Kết quả lần phát hành vừa rồi:</p><ResultList results={results} /></>}
        {publish.local.length > 0 && (
          <div className="lu-local">
            <h4>{LOCAL}</h4>
            <ul>
              {detail.notes.filter((n) => n.national === false).map((n) => {
                const cited = Array.isArray(n.check?.legislation) ? n.check.legislation.filter((c) => typeof c?.id === 'string') : []
                return (
                  <li key={n.code}>
                    <span className="lu-code">{n.code}</span> {names.get(n.code) ?? ''}: {cited.length
                      ? <>căn cứ mới {cited.map((c, i) => <span key={c.id}>{i > 0 && ', '}<a href={`/id/law/${c.id}`}>{c.id}</a></span>)}</>
                      : 'chưa có căn cứ mới đã quyết định'}
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>
      {confirming && (
        <PublishDialog codes={publish.toRelease} effectiveFrom={update.effective_from} running={!!busy} onCancel={() => setConfirming(false)}
          onConfirm={async () => {
            await onPublish()
            setConfirming(false)
            // A release takes the «Phát hành» button away, so the dialog may have no opener to give focus back to.
            requestAnimationFrame(() => { if (document.activeElement === document.body) heading.current?.focus() })
          }} />
      )}
    </section>
  )
}

export default function LawUpdatePage() {
  const access = lawUpdateAccess(kc.tokenParsed?.realm_access?.roles)
  // The Bộ role drafts, decides, approves and publishes here; a Sở reads it all and gets no button that writes.
  const write = access === 'bo'
  const viewing = useViewDay()
  const [updates, setUpdates] = useState(null)
  const [listError, setListError] = useState('')
  const [listTick, setListTick] = useState(0)
  const [crosswalk, setCrosswalk] = useState(null)
  const [crosswalkError, setCrosswalkError] = useState('')
  const [labels, setLabels] = useState(new Map())
  const [impact, setImpact] = useState({ payload: null, error: '', loading: true })
  const [impactTick, setImpactTick] = useState(0)
  const [selected, setSelected] = useState(null)
  const [detail, setDetail] = useState(null)
  const [detailError, setDetailError] = useState('')
  const [tick, setTick] = useState(0)
  const [failure, setFailure] = useState(null)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState('')
  const [results, setResults] = useState(null)
  const [stuckRefused, setStuckRefused] = useState('')
  // The update a write was made for: an answer that comes back after the person chose another one is dropped.
  const current = useRef(null)
  const wasDrafting = useRef(false)
  const errorBox = useRef(null)
  const shownErrors = useRef('')

  const choose = (id) => {
    if (id === current.current) return
    current.current = id
    wasDrafting.current = false
    setSelected(id)
    setDetail(null)
    setDetailError('')
    setResults(null)
    setStuckRefused('')
  }

  useEffect(() => {
    if (!kc.authenticated) return
    const call = new AbortController()
    api('/law-updates', { signal: call.signal }).then((rows) => {
      if (!Array.isArray(rows) || !rows.every((r) => isRecord(r) && typeof r.id === 'string')) throw new Error('Danh sách trả về không đúng dạng')
      setUpdates(rows)
      setListError('')
      if (!current.current && rows.length) choose(rows[0].id)
    }).catch((e) => { if (!call.signal.aborted && !dropped(e)) setListError(e.message) })
    return () => call.abort()
  }, [listTick])

  useEffect(() => {
    const call = new AbortController()
    publicApi('/evidence', { signal: call.signal }).then((payload) => {
      setLabels(lawLabels(payload))
      const table = payload?.crosswalk
      if (!isRecord(table) || typeof table.from !== 'string' || typeof table.to !== 'string' || !Array.isArray(table.rows)) throw new Error('Bảng đối chiếu trả về không đúng dạng')
      setCrosswalk(table)
    }).catch((e) => { if (!call.signal.aborted && !dropped(e)) setCrosswalkError(e.message) })
    return () => call.abort()
  }, [])

  const row = detail?.update ?? updates?.find((u) => u.id === selected)
  const pair = row ? { from: row.from_law, to: row.to_law } : crosswalk ? { from: crosswalk.from, to: crosswalk.to } : null

  // The impact table is dated (asOf.js): api() cancels it when the viewed day changes, and this effect asks again.
  useEffect(() => {
    if (!kc.authenticated || !pair) return
    const call = new AbortController()
    setImpact({ payload: null, error: '', loading: true })
    api(`/law-impact?from=${encodeURIComponent(pair.from)}&to=${encodeURIComponent(pair.to)}`, { signal: call.signal })
      .then((payload) => { if (!call.signal.aborted) setImpact({ payload, error: '', loading: false }) })
      .catch((e) => { if (!call.signal.aborted && !dropped(e)) setImpact({ payload: null, error: e.message, loading: false }) })
    return () => call.abort()
  }, [pair?.from, pair?.to, viewing, impactTick])

  // The open update, read again every 2 seconds while its AI draft is being written. Changing the update or the viewed day,
  // or leaving the page, aborts the read in flight and the next one.
  useEffect(() => {
    if (!kc.authenticated || !selected) return
    const call = new AbortController()
    let timer = null
    const load = async () => {
      try {
        const answer = await api(`/law-updates/${encodeURIComponent(selected)}`, { signal: call.signal })
        if (call.signal.aborted) return
        if (!isDetail(answer) || answer.update.id !== selected) throw new Error('Bản cập nhật trả về không đúng dạng')
        setDetail(answer)
        setDetailError('')
        if (wasDrafting.current && !answer.drafting) setSaid('Bản nháp đã soạn xong.')
        wasDrafting.current = answer.drafting
        if (answer.drafting) timer = setTimeout(load, POLL_MS)
      } catch (e) {
        if (call.signal.aborted || dropped(e)) return
        // The last answer stays so an open editor keeps what was typed, but it is drawn as stale: no tick from it.
        setDetailError(e.message)
        // A draft being written may still finish: one failed read does not stop the next.
        if (wasDrafting.current) timer = setTimeout(load, POLL_MS)
      }
    }
    load()
    return () => {
      call.abort()
      clearTimeout(timer)
    }
  }, [selected, viewing, tick])

  const messages = [failure?.message, ...(failure?.errors ?? []), listError && `Danh sách: ${listError}`, impact.error && `Tác động: ${impact.error}`,
    detailError && `Bản cập nhật: ${detailError}`, crosswalkError && `Bảng đối chiếu: ${crosswalkError}`].filter(Boolean)
  // Focus moves into the error block only when the person's own action failed, so it is seen on every width. A failed
  // background read (the poll, a list or table load) only adds its line: the block is an alert, so it is still announced,
  // and focus stays in the field being typed in.
  const actionError = failure ? [failure.message, ...(failure.errors ?? [])].join('\n') : ''
  useEffect(() => {
    if (actionError && actionError !== shownErrors.current) errorBox.current?.focus()
    shownErrors.current = actionError
  }, [actionError])

  /** Runs one write for the open update; its answer is used only while that update is still open, then the update is read again. */
  async function act(label, fn, { scoped = true } = {}) {
    const id = current.current
    setFailure(null)
    setBusy(label)
    try {
      const value = await fn()
      if (scoped && current.current !== id) return { ok: false, message: '' }
      return { ok: true, value }
    } catch (e) {
      if (scoped && current.current !== id) return { ok: false, message: '' }
      setFailure({ message: e.message, errors: e.errors ?? [] })
      return { ok: false, message: e.message, error: e }
    } finally {
      setBusy('')
      if (!scoped || current.current === id) setTick((t) => t + 1)
    }
  }

  async function create(source) {
    if (!pair) return false
    const result = await act('Đang soạn bản cập nhật…', () => api('/law-updates', { method: 'POST', body: { from: pair.from, to: pair.to, source } }), { scoped: false })
    if (!result.ok) return false
    setSaid(source === 'ai' ? 'Đã tạo bản cập nhật; AI đang soạn từng dòng.' : 'Đã tạo bản cập nhật từ bảng đối chiếu.')
    choose(result.value.id)
    setListTick((t) => t + 1)
    setImpactTick((t) => t + 1)
    return true
  }

  async function decideLine(old, action, payload) {
    const id = current.current
    const result = await act('Đang lưu…', () => api(`/law-updates/${encodeURIComponent(id)}/items/${encodeURIComponent(old)}/decision`, { method: 'POST', body: { action, ...payload } }))
    const n = old.slice(old.lastIndexOf('-') + 1)
    if (result.ok) setSaid(`Đã lưu quyết định cho Điều ${n}.`)
    return result
  }

  async function saveNote(code, body) {
    const id = current.current
    const result = await act('Đang lưu ghi chú…', () => api(`/law-updates/${encodeURIComponent(id)}/notes/${encodeURIComponent(code)}`, { method: 'PUT', body }))
    if (result.ok) setSaid(`Đã lưu ghi chú của thủ tục ${code}.`)
    return result
  }

  async function approve() {
    const id = current.current
    const result = await act('Đang duyệt…', () => api(`/law-updates/${encodeURIComponent(id)}/approve`, { method: 'POST', body: {} }))
    if (result.ok) {
      setSaid('Đã duyệt bản cập nhật.')
      setListTick((t) => t + 1)
      setImpactTick((t) => t + 1)
    }
  }

  async function publish() {
    const id = current.current
    const result = await act('Đang phát hành…', () => api(`/law-updates/${encodeURIComponent(id)}/publish`, { method: 'POST', body: {} }))
    if (!result.ok) return
    const list = Array.isArray(result.value?.results) ? result.value.results.filter(isRecord) : []
    setResults(list)
    setSaid(result.value?.status === 'da-phat-hanh' ? 'Đã phát hành bản cập nhật.' : 'Đã gửi phát hành; còn thủ tục chưa phát hành xong.')
    setListTick((t) => t + 1)
    setImpactTick((t) => t + 1)
  }

  async function resume() {
    const id = current.current
    setStuckRefused('')
    const result = await act('Đang soạn tiếp…', () => api(`/law-updates/${encodeURIComponent(id)}/resume`, { method: 'POST', body: {} }))
    if (result.ok) {
      wasDrafting.current = true
      setSaid('Đang soạn tiếp bản nháp.')
    } else if (result.error?.status === 409) setStuckRefused(result.message)
  }

  const names = new Map(impactView(impact.payload).rows?.map((r) => [r.code, r.name]) ?? [])
  const pairMissing = !pair && !!crosswalkError && (!!listError || (updates && !updates.length))
  const view = pairMissing ? { state: 'error', message: 'chưa biết cặp luật vì không tải được bảng đối chiếu' } : impactView(impact.payload, impact.error)

  return (
    <section aria-labelledby="h-law-updates">
      <h2 id="h-law-updates">Cập nhật luật</h2>
      {access === 'so' && <p className="role-banner"><span aria-hidden="true">i </span>{LAW_UPDATE_SO_BANNER}</p>}
      {!kc.authenticated ? (
        <p>Đăng nhập bằng tài khoản quản trị quy trình. <button type="button" className="link" onClick={() => login()}>Đăng nhập</button></p>
      ) : (
        <>
          <div className="lu-unreviewed">
            <ul className="chips kho-chips"><Chip tone="warn" mark="!">Chưa có người rà</Chip></ul>
            <p className="doc-meta">Dữ liệu pháp lý ở trang này chưa có người rà.</p>
          </div>
          {messages.length > 0 && (
            <div ref={errorBox} className="error" role="alert" tabIndex={-1}>
              {messages.map((m, i) => <p key={i}>{m}</p>)}
            </div>
          )}
          <p className="sr-only" role="status">{said}</p>
          {busy && <p className="status">{busy}</p>}

          <section className="lu-section" aria-labelledby="h-updates">
            <h3 id="h-updates">Các bản cập nhật</h3>
            <UpdateList updates={updates} error={listError} labels={labels} selected={selected} onSelect={choose} onRetry={() => setListTick((t) => t + 1)} />
            {write && <CreateControl disabled={!!busy || !pair} reason={pair ? '' : 'Chưa biết cặp luật để soạn.'} onCreate={create} />}
          </section>

          <ImpactSection view={view} loading={!pairMissing && impact.loading && !impact.error} pair={pair} labels={labels} onRetry={() => setImpactTick((t) => t + 1)} />

          {selected ? (
            <>
              <ReviewSection detail={detail} error={detailError} labels={labels} write={write} busy={!!busy} crosswalk={crosswalk} crosswalkError={crosswalkError} stuckRefused={stuckRefused}
                onDecide={decideLine} onResume={resume} onRecreate={create} onRetry={() => setTick((t) => t + 1)} />
              <ProceduresSection key={selected} detail={detail} error={detailError} names={names} write={write} busy={!!busy} results={results}
                onSaveNote={saveNote} onApprove={approve} onPublish={publish} />
            </>
          ) : (
            updates?.length === 0 && <p>Tạo một bản cập nhật để duyệt và phát hành.</p>
          )}
        </>
      )}
    </section>
  )
}
