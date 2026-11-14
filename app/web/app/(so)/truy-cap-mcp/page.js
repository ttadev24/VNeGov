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
import { api, kc, login } from '../../../lib/api.js'
import { fmtDateTime } from '../../../lib/helpers.js'
import { startPolling } from '../../../lib/polling.js'
import { Chip } from '../../../components/ui/Chip.js'
import { canWrite, connectSteps, shapeAccess, shapeEvents, validateGrantForm } from '../../../lib/mcpAccess.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import ErrorBlock from '../../../components/ui/ErrorBlock.js'
import EmptyBlock from '../../../components/ui/EmptyBlock.js'
import Disclosure from '../../../components/answer/Disclosure.js'
import { Check, Info, Warning, X } from '@phosphor-icons/react'

const POLL_MS = 10000
const LD_ONLY = 'Chỉ tài khoản lãnh đạo Sở được xem và cấp quyền truy cập AI.'
const ACTIONS = {
  revoke: { button: 'Thu hồi', title: 'Thu hồi quyền', ask: 'Thu hồi quyền của', effect: 'Tài khoản này sẽ bị đăng xuất và không gọi được MCP nữa; token đang dùng ngừng hiệu lực trong vài giây.', done: 'Đã thu hồi quyền của' },
  grant: { button: 'Cấp lại', title: 'Cấp lại quyền', ask: 'Cấp lại quyền cho', effect: 'Tài khoản này đăng nhập lại được và gọi MCP như trước.', done: 'Đã cấp lại quyền cho' },
}
const dropped = (e) => e?.name === 'AbortError' || e?.superseded === true
const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const MARK = { ok: <Check />, warn: <Warning />, bad: <X /> }

function ConfirmDialog({ action, row, running, onCancel, onConfirm }) {
  const box = useRef(null)
  const text = ACTIONS[action]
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
      <div ref={box} className="kho-dialog" role="dialog" aria-modal="true" aria-labelledby="h-mcp-confirm" tabIndex={-1} onKeyDown={onKeyDown}>
        <h2 id="h-mcp-confirm">{text.title}</h2>
        <p>{text.ask} {row.name} ({row.email})?</p>
        <p className="doc-meta">{text.effect}</p>
        <div className="actions">
          <button type="button" className="btn" disabled={running} onClick={onCancel}>Huỷ</button>
          <button type="button" className={action === 'revoke' ? 'btn btn-danger' : 'btn btn-primary'} disabled={running} onClick={onConfirm}>{running ? 'Đang xử lý…' : text.button}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function TempPassword({ issued, onDismiss }) {
  const [copied, setCopied] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(issued.password)
      setCopied('Đã sao chép.')
    } catch {
      setCopied('Không sao chép được: hãy chọn và chép tay.')
    }
  }
  return (
    <div className="lu-editor" role="group" aria-labelledby="h-mcp-temp">
      <h3 id="h-mcp-temp">Mật khẩu tạm của {issued.username}</h3>
      <p className="nguon-quote"><code>{issued.password}</code></p>
      <p><strong>Chỉ hiện một lần.</strong> Gửi cho người dùng qua kênh riêng; họ phải đổi mật khẩu khi đăng nhập lần đầu. Đóng khung này là không xem lại được.</p>
      <div className="choices">
        <button type="button" className="btn" onClick={copy}>Sao chép</button>
        <button type="button" className="btn btn-primary" onClick={onDismiss}>Đã lưu, ẩn đi</button>
      </div>
      {copied && <p className="doc-meta">{copied}</p>}
    </div>
  )
}

function GrantForm({ id, busy, onCreate }) {
  const [form, setForm] = useState({ name: '', email: '', unit: '' })
  const [errors, setErrors] = useState({})
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  async function submit(e) {
    e.preventDefault()
    const check = validateGrantForm(form)
    setErrors(check.errors)
    if (!check.ok) return
    if (await onCreate(check.value)) setForm({ name: '', email: '', unit: '' })
  }
  const field = (key, label, type, auto) => (
    <>
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input id={`${id}-${key}`} type={type} autoComplete={auto} value={form[key]} onChange={set(key)} aria-invalid={errors[key] ? 'true' : undefined} aria-describedby={errors[key] ? `${id}-${key}-e` : undefined} />
      {errors[key] && <p className="lu-field-error" id={`${id}-${key}-e`}>{errors[key]}</p>}
    </>
  )
  return (
    <form className="lu-editor" onSubmit={submit} noValidate>
      {field('name', 'Họ tên', 'text', 'off')}
      {field('email', 'Email', 'email', 'off')}
      {field('unit', 'Đơn vị', 'text', 'off')}
      <p><button type="submit" className="btn btn-primary" disabled={busy}>Cấp quyền</button></p>
    </form>
  )
}

function AccessTable({ rows, write, busy, onAsk, onNew }) {
  if (!rows.length) return <EmptyBlock text={write ? 'Chưa cấp quyền cho ai. Cấp quyền cho đơn vị đầu tiên.' : 'Chưa cấp quyền cho ai.'} action={write ? { label: 'Cấp quyền mới', onClick: onNew } : undefined} />
  return (
    <table className="lu-impact">
      <caption className="sr-only">Quyền truy cập AI đã cấp</caption>
      <thead>
        <tr><th scope="col">Họ tên</th><th scope="col">Đơn vị</th><th scope="col">Trạng thái</th><th scope="col">24 giờ qua</th><th scope="col">Lần gọi cuối</th>{write && <th scope="col">Thao tác</th>}</tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td data-label="Họ tên">{r.name}<span className="doc-meta"> · {r.email}</span></td>
            <td data-label="Đơn vị">{r.unit}</td>
            <td data-label="Trạng thái"><ul className="chips kho-chips"><Chip tone={r.chip.tone} mark={MARK[r.chip.tone]}>{r.chip.label}</Chip></ul></td>
            <td data-label="24 giờ qua">{r.calls}</td>
            <td data-label="Lần gọi cuối">{fmtDateTime(r.lastCallAt) || 'Chưa có'}</td>
            {write && (
              <td data-label="Thao tác">
                {r.action
                  ? <button type="button" className={r.action === 'revoke' ? 'btn btn-danger' : 'btn'} disabled={busy} onClick={() => onAsk(r.action, r)}>{ACTIONS[r.action].button}<span className="sr-only"> {r.name}</span></button>
                  : <span className="doc-meta">Không có</span>}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function EventsTable({ lines }) {
  if (!lines.length) return <EmptyBlock text="Chưa có sự kiện nào. Sự kiện hiện ở đây khi một đơn vị gọi MCP." />
  return (
    <table className="lu-impact">
      <caption className="sr-only">Nhật ký truy cập AI gần nhất</caption>
      <thead><tr><th scope="col">Lúc</th><th scope="col">Việc</th><th scope="col">Tài khoản</th><th scope="col">Kết quả</th></tr></thead>
      <tbody>
        {lines.map((l, i) => (
          <tr key={i}>
            <td data-label="Lúc">{fmtDateTime(l.at) || 'Chưa rõ'}</td>
            <td data-label="Việc">{l.what}</td>
            <td data-label="Tài khoản">{l.who}</td>
            <td data-label="Kết quả">{l.result}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function StatusStrip({ status }) {
  if (!status) return null
  const [tone, mark, label] = !status.enabled ? ['warn', MARK.warn, 'MCP: Không bật'] : status.running === true ? ['ok', MARK.ok, 'MCP đang chạy'] : status.running === false ? ['bad', MARK.bad, 'MCP: Ngừng'] : ['warn', MARK.warn, 'MCP: Chưa rõ']
  return <ul className="chips kho-chips mcp-status"><Chip tone={tone} mark={mark}>{label}</Chip></ul>
}

export default function McpAccessPage() {
  const roles = kc.tokenParsed?.realm_access?.roles
  const write = canWrite(roles)
  const [status, setStatus] = useState(null)
  const [rows, setRows] = useState(null)
  const [lines, setLines] = useState(null)
  const [readError, setReadError] = useState('')
  const [failure, setFailure] = useState('')
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(null)
  const [issued, setIssued] = useState(null)
  const [tick, setTick] = useState(0)
  const errorBox = useRef(null)

  // Read again every 10 seconds while the page is in view, so a revoke made elsewhere or a new call shows without a reload.
  // The first read, and so the one after a write, always goes; a hidden tab skips its later turns.
  useEffect(() => {
    if (!kc.authenticated) return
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
        setReadError('')
      } catch (err) {
        if (call.signal.aborted || dropped(err)) return
        setReadError(err.message)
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

  /** Runs one write; the lists are read again whatever the outcome, since a refused write may still have changed something. */
  async function act(fn) {
    setFailure('')
    setBusy(true)
    try {
      return { ok: true, value: await fn() }
    } catch (e) {
      setFailure(e.message)
      return { ok: false }
    } finally {
      setBusy(false)
      setTick((t) => t + 1)
    }
  }

  async function create(value) {
    const result = await act(() => api('/mcp/access', { method: 'POST', body: value }))
    if (!result.ok) return false
    setIssued({ username: result.value.username, password: result.value.tempPassword })
    setSaid(`Đã tạo tài khoản ${result.value.username}.`)
    return true
  }

  async function confirm() {
    const { action, row } = pending
    const result = await act(() => api(`/mcp/access/${encodeURIComponent(row.id)}/${action}`, { method: 'POST', body: {} }))
    setPending(null)
    if (result.ok) setSaid(`${ACTIONS[action].done} ${row.name}.`)
  }

  const grantId = useId()

  return (
    <section aria-labelledby="h-mcp">
      <h1 id="h-mcp">Truy cập AI</h1>
      {!kc.authenticated ? (
        <p>Đăng nhập bằng tài khoản lãnh đạo Sở. <button type="button" className="btn btn-ghost" onClick={() => login()}>Đăng nhập</button></p>
      ) : (
        <>
          {!write && <p className="role-banner"><Info aria-hidden="true" /> {LD_ONLY}</p>}
          <StatusStrip status={status} />
          {failure && <div ref={errorBox} className="error" role="alert" tabIndex={-1}><p>{failure}</p></div>}
          {readError && <ErrorBlock message="Không tải lại được danh sách quyền và nhật ký. Những gì dưới đây có thể đã cũ." kept="Quyền đã cấp không đổi." onRetry={() => setTick((t) => t + 1)} />}
          <p className="sr-only" role="status">{said}</p>

          <section className="lu-section" aria-labelledby="h-mcp-access">
            <h2 id="h-mcp-access">Quyền đã cấp</h2>
            {rows ? <AccessTable rows={rows} write={write} busy={busy} onAsk={(action, row) => setPending({ action, row })} onNew={() => document.getElementById(`${grantId}-name`)?.focus()} /> : !readError && <div aria-busy="true" aria-label="Đang tải quyền đã cấp"><Skeleton lines={3} height={44} /></div>}
          </section>

          {write && (
            <section className="lu-section" aria-labelledby="h-mcp-new">
              <h2 id="h-mcp-new">Cấp quyền mới</h2>
              {issued && <TempPassword issued={issued} onDismiss={() => setIssued(null)} />}
              <GrantForm id={grantId} busy={busy || !status?.enabled} onCreate={create} />
              {status && !status.enabled && <p className="doc-meta">MCP chưa bật nên chưa cấp quyền được.</p>}
            </section>
          )}

          <section className="lu-section" aria-labelledby="h-mcp-log">
            <h2 id="h-mcp-log">Nhật ký gần nhất</h2>
            <p className="doc-meta">100 dòng gần nhất. Nhật ký chỉ ghi công cụ, kết quả và thời gian; không ghi câu hỏi hay câu trả lời.</p>
            {lines ? <EventsTable lines={lines} /> : !readError && <div aria-busy="true" aria-label="Đang tải nhật ký"><Skeleton lines={3} height={44} /></div>}
          </section>

          {/* How a unit connects is the operator's setup, so it stays folded under the leader's tables. */}
          <section className="lu-section" aria-label="Kết nối">
            <Disclosure title="Cách kết nối cho đơn vị">
              <ol>{connectSteps(status).map((s, i) => <li key={i}>{s}</li>)}</ol>
            </Disclosure>
          </section>

          {pending && <ConfirmDialog action={pending.action} row={pending.row} running={busy} onCancel={() => setPending(null)} onConfirm={confirm} />}
        </>
      )}
    </section>
  )
}
