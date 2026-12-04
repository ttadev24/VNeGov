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
import '../../screens/mcp.css'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../../../lib/api.js'
import { fmtDateTime } from '../../../lib/helpers.js'
import { startPolling } from '../../../lib/polling.js'
import { Chip } from '../../../components/ui/Chip.js'
import { LEVELS, connectSteps, levelLabel, levelTally, mcpNotice, shapeAccess, shapeEvents, validateGrantForm } from '../../../lib/mcpAccess.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import ErrorBlock from '../../../components/ui/ErrorBlock.js'
import EmptyBlock from '../../../components/ui/EmptyBlock.js'
import Disclosure from '../../../components/answer/Disclosure.js'
import { Check, ClockCounterClockwise, PlugsConnected, ShieldCheck, ShieldSlash, Warning, X } from '@phosphor-icons/react'
import SoPageHead from '../../../components/so/SoPageHead.js'
import StatCards from '../../../components/so/StatCards.js'

const POLL_MS = 10000
const LOG_PAGE = 20
const ALL = ''
const ACTIONS = {
  revoke: { button: 'Thu hồi', title: 'Thu hồi quyền', ask: 'Thu hồi quyền của', effect: 'Tài khoản này sẽ bị đăng xuất và không gọi được MCP nữa; token đang dùng ngừng hiệu lực trong vài giây.', done: 'Đã thu hồi quyền của', failed: 'Không thu hồi được quyền của' },
  level: { button: 'Đổi mức', title: 'Đổi mức quyền', ask: 'Chọn mức quyền mới cho', effect: 'Việc ghi bản nháp dùng mức mới ngay; các lần gọi MCP khác nhận mức mới trong khoảng 5 giây.', done: 'Đã đổi mức quyền của', failed: 'Không đổi được mức quyền của' },
  grant: { button: 'Cấp lại', title: 'Cấp lại quyền', ask: 'Cấp lại quyền cho', effect: 'Tài khoản này đăng nhập lại được và gọi MCP ở mức Chỉ đọc.', done: 'Đã cấp lại quyền cho', failed: 'Không cấp lại được quyền cho' },
}
const dropped = (e) => e?.name === 'AbortError' || e?.superseded === true
const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const MARK = { ok: <Check />, warn: <Warning />, bad: <X /> }
// A refused form (400) or an email already in use (409) carries the server's own sentence, worth showing; anything else is
// a fault whose text means nothing to the leader.
const reasonOf = (e) => (e?.status === 400 || e?.status === 409) && typeof e.message === 'string' ? ` ${e.message}.` : ''

/** Keys that stay the same across the 10-second reads: the log has no id, so a line is its content plus its rank among equal lines. */
function keyed(lines) {
  const seen = new Map()
  return lines.map((l) => {
    const base = `${l.at}|${l.what}|${l.who}|${l.result}`
    const n = seen.get(base) ?? 0
    seen.set(base, n + 1)
    return { ...l, key: `${base}|${n}` }
  })
}

/** The radio group of the two levels, shared by the grant form and the «Đổi mức» dialog. */
function LevelChoice({ name, value, onChange, disabled, error, errorId }) {
  return (
    <fieldset className="mcp-level" aria-describedby={error ? errorId : undefined}>
      <legend>Mức quyền</legend>
      <div className="mcp-level-options">
        {LEVELS.map((l) => (
          <label key={l.value} className="check">
            <input type="radio" name={name} value={l.value} checked={value === l.value} disabled={disabled} onChange={() => onChange(l.value)} /> {l.label}
          </label>
        ))}
      </div>
      {error && <p className="mcp-field-error" id={errorId}>{error}</p>}
    </fieldset>
  )
}

function ConfirmDialog({ action, row, running, onCancel, onConfirm }) {
  const box = useRef(null)
  const text = ACTIONS[action]
  const [level, setLevel] = useState(row.level ?? LEVELS[0].value)
  // Choosing the level the account already holds changes nothing, so the button waits for a different one.
  const same = action === 'level' && level === row.level
  useEffect(() => {
    const opener = document.activeElement
    box.current.focus()
    return () => opener?.focus?.()
  }, [])
  function onKeyDown(e) {
    if (e.key === 'Escape' && !running) return onCancel()
    if (e.key !== 'Tab') return
    // A browser tabs to the checked radio of a group only, so the unchecked ones are not stops of the loop.
    const items = [...box.current.querySelectorAll('button:not(:disabled), input:checked:not(:disabled)')]
    if (!items.length) return e.preventDefault()
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }
  return createPortal(
    <>
      <div className="so-dialog-overlay" />
      <div ref={box} className="so-dialog" role="dialog" aria-modal="true" aria-labelledby="h-mcp-confirm" tabIndex={-1} onKeyDown={onKeyDown}>
        <h2 id="h-mcp-confirm">{text.title}</h2>
        <p>{text.ask} {row.name} ({row.email}){action === 'level' ? '.' : '?'}</p>
        {action === 'level' && <LevelChoice name="mcp-dialog-level" value={level} onChange={setLevel} disabled={running} />}
        <p>{text.effect}</p>
        <div className="mcp-dialog-actions">
          <button type="button" className="btn" disabled={running} onClick={onCancel}>Huỷ</button>
          <button type="button" className={action === 'revoke' ? 'btn btn-danger' : 'btn btn-primary'} disabled={running || same} onClick={() => onConfirm(level)}>{running ? 'Đang xử lý…' : text.button}</button>
        </div>
      </div>
    </>,
    document.body,
  )
}

/** Shown once after a grant, in place of the form: the leader saves the password before granting anyone else. */
function TempPassword({ issued, onDismiss }) {
  const [copied, setCopied] = useState('')
  const box = useRef(null)
  // The grant button that opened it is gone, so the focus moves here rather than to the top of the page.
  useEffect(() => { box.current?.focus() }, [])
  async function copy() {
    try {
      await navigator.clipboard.writeText(issued.password)
      setCopied('Đã sao chép.')
    } catch {
      setCopied('Không sao chép được: hãy chọn và chép tay.')
    }
  }
  return (
    <div ref={box} className="mcp-secret" role="group" aria-labelledby="h-mcp-temp" tabIndex={-1}>
      <h3 id="h-mcp-temp">Mật khẩu tạm của {issued.username}</h3>
      <code>{issued.password}</code>
      <p><strong>Chỉ hiện một lần.</strong> Gửi cho người dùng qua kênh riêng; họ phải đổi mật khẩu khi đăng nhập lần đầu. Đóng khung này là không xem lại được.</p>
      <div className="mcp-actions">
        <button type="button" className="btn" onClick={copy}>Sao chép</button>
        <button type="button" className="btn btn-primary" onClick={onDismiss}>Đã lưu, ẩn đi</button>
      </div>
      {copied && <p className="doc-meta">{copied}</p>}
    </div>
  )
}

function GrantForm({ id, busy, onCreate }) {
  const [form, setForm] = useState({ name: '', email: '', unit: '', level: LEVELS[0].value })
  const [errors, setErrors] = useState({})
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  // A grant that works replaces this form with the password box, which unmounts it and so clears the fields.
  async function submit(e) {
    e.preventDefault()
    const check = validateGrantForm(form)
    setErrors(check.errors)
    if (check.ok) await onCreate(check.value)
  }
  const field = (key, label, type) => (
    <div className="mcp-field">
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input id={`${id}-${key}`} type={type} autoComplete="off" value={form[key]} onChange={set(key)} aria-invalid={errors[key] ? 'true' : undefined} aria-describedby={errors[key] ? `${id}-${key}-e` : undefined} />
      {errors[key] && <p className="mcp-field-error" id={`${id}-${key}-e`}>{errors[key]}</p>}
    </div>
  )
  return (
    <form className="mcp-form" onSubmit={submit} noValidate>
      <div className="mcp-fields">
        {field('name', 'Họ tên', 'text')}
        {field('email', 'Email', 'email')}
        {field('unit', 'Đơn vị', 'text')}
      </div>
      <LevelChoice name={`${id}-level`} value={form.level} onChange={(level) => setForm((f) => ({ ...f, level }))} error={errors.level} errorId={`${id}-level-e`} />
      <button type="submit" className="btn btn-primary" disabled={busy}>Cấp quyền</button>
    </form>
  )
}

/** The three steps of «Cách kết nối», with a button that copies the address of the server; a warning leads when MCP is off or stopped. */
function ConnectSteps({ status }) {
  const [copied, setCopied] = useState('')
  const notice = mcpNotice(status)
  async function copy() {
    try {
      await navigator.clipboard.writeText(status.publicUrl)
      setCopied('Đã sao chép.')
    } catch {
      setCopied('Không sao chép được: hãy chọn và chép tay.')
    }
  }
  return (
    <>
      {notice && <p>{notice}</p>}
      <ol className="mcp-steps">
        {connectSteps(status).map((s, i) => (
          <li key={s}>
            {s}
            {i === 1 && status?.publicUrl && (
              <div className="mcp-actions">
                <button type="button" className="btn" onClick={copy}>Sao chép<span className="sr-only"> địa chỉ máy chủ</span></button>
                {copied && <span className="doc-meta" role="status">{copied}</span>}
              </div>
            )}
          </li>
        ))}
      </ol>
    </>
  )
}

/** MCP is off: no form that cannot work, but the reason and the steps that turn it on. */
function McpOff({ status }) {
  return (
    <div className="mcp-off">
      <p><span className="chip" data-tone="warn"><Warning aria-hidden="true" />MCP chưa bật</span>Chưa cấp quyền mới được cho tới khi bật MCP theo các bước dưới đây.</p>
      <ConnectSteps status={status} />
    </div>
  )
}

function AccessTable({ rows, busy, onAsk, onNew }) {
  if (!rows.length) return <EmptyBlock text={onNew ? 'Chưa cấp quyền cho ai. Cấp quyền cho đơn vị đầu tiên.' : 'Chưa cấp quyền cho ai.'} action={onNew ? { label: 'Cấp quyền mới', onClick: onNew } : undefined} />
  return (
    <div className="queue-table-wrap">
      {/* Explicit roles: below 800px the cells are blocks, and Chromium drops the table semantics of a table drawn that way. */}
      <table className="queue-table mcp-table" role="table" aria-label="Quyền truy cập AI đã cấp">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">Họ tên</th>
            <th role="columnheader" scope="col">Đơn vị</th>
            <th role="columnheader" scope="col">Trạng thái</th>
            <th role="columnheader" scope="col">Mức quyền</th>
            <th role="columnheader" scope="col">24 giờ qua</th>
            <th role="columnheader" scope="col">Lần gọi cuối</th>
            <th role="columnheader" scope="col">Thao tác</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((r) => (
            <tr key={r.id} role="row">
              <td role="cell" data-label="Họ tên"><span className="mcp-name">{r.name}</span><span className="queue-table-line">{r.email}</span></td>
              <td role="cell" data-label="Đơn vị">{r.unit}</td>
              <td role="cell" data-label="Trạng thái"><ul className="chips"><Chip tone={r.chip.tone} mark={MARK[r.chip.tone]}>{r.chip.label}</Chip></ul></td>
              <td role="cell" data-label="Mức quyền">{r.levelText || <span className="queue-table-none">Không có</span>}</td>
              <td role="cell" data-label="24 giờ qua" className="queue-table-num">{r.calls}</td>
              <td role="cell" data-label="Lần gọi cuối" className="queue-table-num">{fmtDateTime(r.lastCallAt) || <span className="queue-table-none">Chưa có</span>}</td>
              <td role="cell" data-label="Thao tác">
                {r.action
                  ? (
                    <div className="mcp-row-actions">
                      {r.level && <button type="button" className="btn" disabled={busy} onClick={() => onAsk('level', r)}>{ACTIONS.level.button}<span className="sr-only"> {r.name}</span></button>}
                      <button type="button" className={r.action === 'revoke' ? 'btn btn-danger' : 'btn'} disabled={busy} onClick={() => onAsk(r.action, r)}>{ACTIONS[r.action].button}<span className="sr-only"> {r.name}</span></button>
                    </div>
                  )
                  : <span className="queue-table-none">Không có</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** The latest lines, LOG_PAGE at a time, with a filter by account; the filter and the count shown survive the 10-second reads. */
function EventLog({ lines }) {
  const filterId = useId()
  const [who, setWho] = useState(ALL)
  const [limit, setLimit] = useState(LOG_PAGE)
  const accounts = useMemo(() => [...new Set(lines.map((l) => l.who).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi')), [lines])
  const matching = useMemo(() => keyed(who === ALL ? lines : lines.filter((l) => l.who === who)), [lines, who])
  if (!lines.length) return <EmptyBlock text="Chưa có sự kiện nào. Sự kiện hiện ở đây khi một đơn vị gọi MCP." />
  const shown = matching.slice(0, limit)
  const left = matching.length - shown.length
  return (
    <>
      <div className="mcp-filter">
        <label htmlFor={filterId}>Tài khoản</label>
        <select id={filterId} value={who} onChange={(e) => { setWho(e.target.value); setLimit(LOG_PAGE) }}>
          <option value={ALL}>Tất cả tài khoản</option>
          {/* A chosen account stays in the list even when its lines have left the latest 100. */}
          {[...new Set([...accounts, ...(who === ALL ? [] : [who])])].map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>
      <div className="queue-table-wrap">
        {shown.length === 0 ? <p className="queue-table-empty">Tài khoản này chưa có sự kiện nào trong 100 dòng gần nhất.</p> : (
          <table className="queue-table mcp-table mcp-log" role="table" aria-label="Nhật ký truy cập AI gần nhất">
            <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Lúc</th><th role="columnheader" scope="col">Việc</th><th role="columnheader" scope="col">Tài khoản</th><th role="columnheader" scope="col">Kết quả</th></tr></thead>
            <tbody role="rowgroup">
              {shown.map((l) => (
                <tr key={l.key} role="row">
                  <td role="cell" data-label="Lúc" className="queue-table-num">{fmtDateTime(l.at) || 'Chưa rõ'}</td>
                  <td role="cell" data-label="Việc">{l.what}</td>
                  <td role="cell" data-label="Tài khoản">{l.who || <span className="queue-table-none">Không rõ</span>}</td>
                  <td role="cell" data-label="Kết quả">{l.result}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {left > 0 && <button type="button" className="btn mcp-more" onClick={() => setLimit((n) => n + LOG_PAGE)}>Xem thêm ({left} dòng nữa)</button>}
    </>
  )
}

function StatusStrip({ status }) {
  if (!status) return null
  const [tone, mark, label] = !status.enabled ? ['warn', MARK.warn, 'MCP: Không bật'] : status.running === true ? ['ok', MARK.ok, 'MCP đang chạy'] : status.running === false ? ['bad', MARK.bad, 'MCP: Ngừng'] : ['warn', MARK.warn, 'MCP: Chưa rõ']
  return <ul className="chips"><Chip tone={tone} mark={mark}>{label}</Chip></ul>
}

// The shell's gate (components/Shell.js, lib/nav.js) opens this page to a signed-in Lãnh đạo Sở only, so it can write.
export default function McpAccessPage() {
  const [status, setStatus] = useState(null)
  const [rows, setRows] = useState(null)
  const [lines, setLines] = useState(null)
  const [readError, setReadError] = useState(false)
  const [failure, setFailure] = useState(null)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(null)
  const [issued, setIssued] = useState(null)
  const [tick, setTick] = useState(0)
  const errorBox = useRef(null)
  const dismissed = useRef(false)
  const grantId = useId()

  // Read again every 10 seconds while the page is in view, so a revoke made elsewhere or a new call shows without a reload.
  // The first read, and so the one after a write, always goes; a hidden tab skips its later turns.
  useEffect(() => {
    const call = new AbortController()
    let first = true
    const load = async () => {
      if (!first && document.hidden) return
      first = false
      try {
        const [s, a, e] = await Promise.all([
          api('/mcp/status', { signal: call.signal }),
          api('/mcp/access', { signal: call.signal }),
          api('/mcp/events?limit=100', { signal: call.signal }),
        ])
        if (call.signal.aborted) return
        if (!isRecord(s) || !isRecord(a) || !isRecord(e)) throw new Error('Phản hồi không đúng dạng')
        setStatus(s)
        setRows(shapeAccess(a.items))
        setLines(shapeEvents(e.items))
        setReadError(false)
      } catch (err) {
        if (call.signal.aborted || dropped(err)) return
        setReadError(true)
      }
    }
    const stop = startPolling(load, POLL_MS)
    return () => {
      call.abort()
      stop()
    }
  }, [tick])

  useEffect(() => {
    if (failure) errorBox.current?.focus()
  }, [failure])

  // Back from the password box, the focus goes to the first field of the form that replaces it.
  useEffect(() => {
    if (issued || !dismissed.current) return
    dismissed.current = false
    document.getElementById(`${grantId}-name`)?.focus()
  }, [issued, grantId])

  /** Runs one write; the lists are read again whatever the outcome, since a refused write may still have changed something. */
  async function act(fn, failed, retry) {
    setFailure(null)
    setBusy(true)
    try {
      return { ok: true, value: await fn() }
    } catch (e) {
      if (!dropped(e)) setFailure({ message: `${failed}${reasonOf(e)}`, retry })
      return { ok: false }
    } finally {
      setBusy(false)
      setTick((t) => t + 1)
    }
  }

  async function create(value) {
    const result = await act(() => api('/mcp/access', { method: 'POST', body: value }), `Không cấp được quyền cho ${value.name}.`, () => create(value))
    if (!result.ok) return
    setIssued({ username: result.value.username, password: result.value.tempPassword })
    setSaid(`Đã tạo tài khoản ${result.value.username}.`)
  }

  async function run(action, row, level) {
    const body = action === 'level' ? { level } : {}
    const result = await act(() => api(`/mcp/access/${encodeURIComponent(row.id)}/${action}`, { method: 'POST', body }), `${ACTIONS[action].failed} ${row.name}.`, () => run(action, row, level))
    if (result.ok) setSaid(`${ACTIONS[action].done} ${row.name}${action === 'level' ? ` thành «${levelLabel(level)}»` : ''}.`)
  }

  async function confirm(level) {
    const { action, row } = pending
    await run(action, row, level)
    setPending(null)
  }

  function dismiss() {
    dismissed.current = true
    setIssued(null)
  }

  const off = status && !status.enabled

  return (
    <div className="so-page so-page-wide mcp-page">
      <SoPageHead id="h-mcp" title="Truy cập AI" lede="Cấp quyền cho các đơn vị dùng trợ lý qua MCP và xem nhật ký những lần gọi.">
        <StatusStrip status={status} />
      </SoPageHead>
      {/* What the table and the log hold now (DESIGN.md section 5, Figure filters, plain figures): counted from what was read. */}
      {rows && (
        <StatCards
          label="Tình hình truy cập AI"
          cards={[
            { key: 'all', label: 'Tài khoản đơn vị', count: rows.length, note: 'đã từng được cấp quyền', Icon: PlugsConnected, tone: 'pink' },
            { key: 'on', label: 'Đang cấp', count: rows.filter((r) => r.chip.tone === 'ok').length, note: levelTally(rows) || 'gọi được công cụ', Icon: ShieldCheck, tone: 'green' },
            { key: 'off', label: 'Đã thu hồi', count: rows.filter((r) => r.chip.tone !== 'ok').length, note: 'thu hồi hoặc vô hiệu', Icon: ShieldSlash, tone: 'amber' },
            { key: 'log', label: 'Dòng nhật ký', count: lines?.length ?? 0, note: 'lần gọi gần nhất', Icon: ClockCounterClockwise, tone: 'blue' },
          ]}
        />
      )}
      {failure && <div ref={errorBox} tabIndex={-1}><ErrorBlock message={failure.message} kept="Quyền đã cấp không đổi." onRetry={failure.retry} /></div>}
      {readError && <ErrorBlock message="Không tải lại được danh sách quyền và nhật ký. Những gì dưới đây có thể đã cũ." kept="Quyền đã cấp không đổi." onRetry={() => setTick((t) => t + 1)} />}
      <p className="sr-only" role="status">{said}</p>

      <div className="mcp-grid">
      <div className="mcp-main">
      <section className="mcp-section so-panel" aria-labelledby="h-mcp-access">
        <h2 id="h-mcp-access" className="sec-title">Quyền đã cấp</h2>
        {rows
          ? <AccessTable rows={rows} busy={busy} onAsk={(action, row) => setPending({ action, row })} onNew={status?.enabled && !issued ? () => document.getElementById(`${grantId}-name`)?.focus() : undefined} />
          : !readError && <div className="queue-table-wrap" aria-busy="true" aria-label="Đang tải quyền đã cấp"><Skeleton lines={3} height={44} /></div>}
      </section>

      <section className="mcp-section so-panel" aria-labelledby="h-mcp-log">
        <h2 id="h-mcp-log" className="sec-title">Nhật ký gần nhất</h2>
        <p className="doc-meta">100 dòng gần nhất. Nhật ký chỉ ghi công cụ, kết quả và thời gian; không ghi câu hỏi hay câu trả lời.</p>
        {lines ? <EventLog lines={lines} /> : !readError && <div className="queue-table-wrap" aria-busy="true" aria-label="Đang tải nhật ký"><Skeleton lines={3} height={44} /></div>}
      </section>

      </div>
      <aside className="mcp-side">
      <section className="mcp-section so-panel" aria-labelledby="h-mcp-new">
        <h2 id="h-mcp-new" className="sec-title">Cấp quyền mới</h2>
        {off ? <McpOff status={status} /> : issued ? <TempPassword issued={issued} onDismiss={dismiss} /> : <GrantForm id={grantId} busy={busy || !status} onCreate={create} />}
      </section>

      {/* How a unit connects is the operator's setup, so it stays folded under the leader's tables; with MCP off the steps are
          already open in place of the form. */}
      {!off && (
        <section className="mcp-section so-panel" aria-label="Kết nối">
          <Disclosure title="Cách kết nối cho đơn vị">
            <ConnectSteps status={status} />
          </Disclosure>
        </section>
      )}

      </aside>
      </div>

      {pending && <ConfirmDialog action={pending.action} row={pending.row} running={busy} onCancel={() => setPending(null)} onConfirm={confirm} />}
    </div>
  )
}
