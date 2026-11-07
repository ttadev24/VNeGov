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
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { kc, api, login } from '../../../lib/api.js'
import { fmtDate, domainOf } from '../../../lib/helpers.js'
import { useBusy } from '../../../lib/useBusy.js'
import Compare from './Compare.js'
import InstallDialog from './InstallDialog.js'
import Signers, { revokeSpec } from './Signers.js'

const TABS = [['find', 'Tìm gói'], ['installed', 'Đã cài'], ['updates', 'Cập nhật'], ['sources', 'Nguồn'], ['signers', 'Chữ ký']]
const LAYERS = { 'quoc-gia': 'quốc gia', tinh: 'tỉnh' }
const publisherOf = (ref) => ref.slice(ref.indexOf('/') + 1, ref.lastIndexOf('@'))
// An installed row is named by its package, or by its code when this instance holds no row for that package.
const nameOf = (p) => p.package?.name ?? p.service_code
const when = (value) => (value ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' }) : '')

// Every status is a word and a symbol: colour alone is not enough.
function Chip({ tone, mark, children }) {
  return <li className="chip kho-chip" data-tone={tone}><span aria-hidden="true">{mark}</span>{children}</li>
}

function PackageRow({ p, busy, onInstall, onPull }) {
  const national = p.layer === 'quoc-gia'
  let action
  if (p.installed) action = <span className="kho-state"><span aria-hidden="true">✓</span> Đã cài</span>
  else if (national && p.held) action = <span className="kho-state"><span aria-hidden="true">✓</span> Đã lấy về</span>
  else if (national) action = <button type="button" className="primary" disabled={busy} aria-label={`Lấy về ${p.name}`} onClick={() => onPull(p)}>Lấy về</button>
  else action = <button type="button" className="primary" disabled={busy} aria-label={`Cài gói ${p.name}`} onClick={() => onInstall(p)}>Cài gói</button>

  return (
    <li className="row" data-domain={domainOf(p.code, p.name)}>
      <div>
        <h3>{p.name}</h3>
        <p className="doc-meta">{p.code} · {p.publisherName} · Lớp {LAYERS[p.layer] ?? p.layer} · Phiên bản {p.version} · Hiệu lực từ {fmtDate(p.effectiveFrom)}</p>
        {p.provinces > 0 && <p className="doc-meta">Có ít nhất {p.provinces} tỉnh trong các nguồn bạn biết</p>}
        <ul className="chips kho-chips">
          <Chip tone="info" mark="i">Chữ ký kiểm khi cài</Chip>
          {p.reviewed ? <Chip tone="ok" mark="✓">Đã thẩm định</Chip> : <Chip tone="warn" mark="!">Chưa thẩm định</Chip>}
          {p.legalOk ? <Chip tone="ok" mark="✓">Căn cứ còn hiệu lực</Chip> : <Chip tone="bad" mark="✕">Có căn cứ đã thay thế</Chip>}
        </ul>
      </div>
      {action}
    </li>
  )
}

function Skeleton() {
  return (
    <div aria-busy="true" aria-label="Đang tải">
      {[0, 1, 2].map((i) => <div key={i} className="row kho-skeleton" />)}
    </div>
  )
}

const Retry = ({ retry }) => <p><button type="button" className="secondary" onClick={retry}>Thử lại</button></p>

// The same limit as the server's archive cap, checked first so a large file is not sent only to be refused.
const MAX_PACKAGE_BYTES = 10485760

function FindTab({ catalog, query, setQuery, search, busy, failed, retry, goSources, onInstall, onPull, onFile, fileError }) {
  const picker = useRef(null)
  return (
    <>
      <form className="ask-form" onSubmit={(e) => { e.preventDefault(); search() }}>
        <label htmlFor="kho-q">Tìm theo tên hoặc mã thủ tục</label>
        <div className="ask-line">
          <input id="kho-q" type="search" value={query} maxLength={100} onChange={(e) => setQuery(e.target.value)} />
          <button type="submit" className="secondary" disabled={busy}>Tìm</button>
        </div>
      </form>
      <div className="kho-file">
        {/* The input is hidden so the labelled button is the one control; a click on the button opens the same picker. */}
        <input ref={picker} type="file" hidden accept=".gz,.tgz,application/gzip" aria-label="Chọn tệp gói" onChange={(e) => {
          const file = e.target.files[0]
          // Cleared so picking the same file again still fires change.
          e.target.value = ''
          if (file) onFile(file)
        }} />
        <button type="button" className="secondary" disabled={busy} onClick={() => picker.current.click()}>Cài từ tệp</button>
        <span className="doc-meta">Gói .tar.gz đã tải về từ một tỉnh khác, tối đa 10 MB.</span>
      </div>
      {fileError && <div className="error" role="alert"><p>{fileError}</p></div>}
      {!catalog && failed && <Retry retry={retry} />}
      {!catalog && !failed && <Skeleton />}
      {catalog && catalog.packages.length === 0 && <Empty text="Không có gói nào khớp." action="Xem các nguồn" go={goSources} />}
      {catalog && (
        <ul className="kho-list">
          {catalog.packages.map((p) => <PackageRow key={p.ref} p={p} busy={busy} onInstall={onInstall} onPull={onPull} />)}
        </ul>
      )}
    </>
  )
}

function Empty({ text, action, go }) {
  return <p className="status kho-empty">{text} <button type="button" className="link" onClick={go}>{action}</button></p>
}

// What each action tells the designer before it runs; the version it returns to is named, since a rollback is not a plain undo.
const CONFIRMS = {
  rollback: (p) => ({
    title: `Quay lại bản trước của ${nameOf(p)}`,
    lines: [
      `Thủ tục sẽ chạy lại gói ${p.previous}, thay cho gói ${p.package_ref}.`,
      'Hồ sơ đã nộp vẫn đi tiếp theo định nghĩa quy trình đang chạy của chúng. Bản nháp ở Xưởng và lịch hẹn nâng cấp (nếu có) được giữ nguyên.',
    ],
    label: 'Quay lại',
    done: `Đã quay lại gói ${p.previous}.`,
  }),
  remove: (p) => ({
    title: `Gỡ ${nameOf(p)}`,
    lines: [
      'Thủ tục sẽ biến khỏi danh mục của người dân và khỏi trợ lý.',
      'Hồ sơ đã nộp vẫn đi tiếp theo định nghĩa đang chạy của chúng. Lịch hẹn nâng cấp (nếu có) bị xoá. Gói vẫn nằm trong kho nên cài lại được.',
    ],
    label: 'Gỡ thủ tục',
    done: `Đã gỡ thủ tục ${nameOf(p)}.`,
  }),
  unschedule: (p) => ({
    title: `Huỷ hẹn nâng cấp ${nameOf(p)}`,
    lines: [`Gói ${p.scheduled} sẽ không được cài từ ${fmtDate(p.scheduled_from)}. Thủ tục vẫn chạy gói ${p.package_ref}.`],
    label: 'Huỷ hẹn',
    done: `Đã huỷ hẹn nâng cấp lên ${p.scheduled}.`,
  }),
}

// Same focus pattern as InstallDialog: focus in, Tab kept inside, Escape closes unless a request is running, focus back to the opener.
function ConfirmDialog({ spec: { title, meta, lines, label, done, danger, request }, onClose }) {
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const box = useRef(null)

  useEffect(() => {
    const opener = document.activeElement
    box.current.focus()
    return () => opener?.focus?.()
  }, [])

  async function submit() {
    setError('')
    setRunning(true)
    try {
      const result = await request()
      onClose(typeof done === 'function' ? done(result) : done)
    } catch (e) {
      setError(e.message)
      setRunning(false)
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && !running) return onClose()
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
      <div ref={box} className="kho-dialog" role="dialog" aria-modal="true" aria-labelledby="h-confirm" tabIndex={-1} onKeyDown={onKeyDown}>
        <h3 id="h-confirm">{title}</h3>
        <p className="doc-meta kho-url">{meta}</p>
        {lines.map((line) => <p key={line}>{line}</p>)}
        <p className="sr-only" role="status">{running ? 'Đang thực hiện' : ''}</p>
        {error && <div className="error" role="alert"><p>{error}</p></div>}
        <div className="actions">
          <button type="button" className="secondary" disabled={running} onClick={() => onClose()}>Hủy</button>
          <button type="button" className={danger ? 'secondary danger' : 'primary'} disabled={running} onClick={submit}>
            {running ? 'Đang thực hiện…' : label}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

// A package action asks the server by the service code; the dialog itself only knows its spec.
const packageSpec = (action, p) => ({
  ...CONFIRMS[action](p),
  meta: p.service_code,
  danger: action === 'remove',
  request: () => api(`/packages/${action}`, { method: 'POST', body: { code: p.service_code } }),
})

function InstalledRow({ p, busy, onAct }) {
  const signer = p.package?.signer
  const basedOn = p.package?.based_on ?? {}
  const bases = [basedOn.quoc_gia && `lớp quốc gia ${basedOn.quoc_gia}`, basedOn.tinh && `gói tỉnh ${basedOn.tinh}`].filter(Boolean)
  return (
    <li className="row" data-domain={domainOf(p.service_code, p.package?.name)}>
      <div>
        <h3>{nameOf(p)}</h3>
        <p className="doc-meta">{p.service_code} · Đang chạy {p.package_ref}</p>
        <p className="doc-meta">Dựa trên: {bases.length ? bases.join(', ') : 'không dựa trên gói nào, tỉnh tự soạn'}</p>
        <p className="doc-meta">Cài ngày {fmtDate(p.installed_at)}{p.installed_by ? ` bởi ${p.installed_by}` : ''}</p>
        {signer ? (
          <>
            <p className="doc-meta">Ký bởi {signer.name} ({signer.publisher})</p>
            <p className="doc-meta kho-url">Dấu vân tay {signer.fingerprint}</p>
            <p className="doc-meta">Hết hạn ngày {fmtDate(signer.notAfter)}</p>
            <ul className="chips kho-chips">
              <Chip tone="info" mark="◇">Gốc tin cậy mô phỏng</Chip>
              {signer.revocation === 'chua-kiem' && <Chip tone="warn" mark="!">Chưa kiểm được thu hồi</Chip>}
              {signer.notes.map((note) => <Chip key={note} tone="bad" mark="✕">{note}</Chip>)}
              {p.national?.signer?.revocation === 'chua-kiem' && <Chip tone="warn" mark="!">Lớp quốc gia: Chưa kiểm được thu hồi</Chip>}
            </ul>
          </>
        ) : signer === null && (
          // No held row at all leaves signer undefined; only a held package without a signature is the old format.
          <p className="doc-meta">Gói theo định dạng cũ, hãy ký lại bằng chứng thư mới</p>
        )}
        {p.scheduled && (
          <div className="kho-schedule">
            <ul className="chips">
              <Chip tone="info" mark="◷">Hẹn nâng cấp lên {p.scheduled} từ {fmtDate(p.scheduled_from)}</Chip>
            </ul>
            <button type="button" className="secondary" disabled={busy} aria-label={`Huỷ hẹn nâng cấp ${nameOf(p)}`} onClick={() => onAct('unschedule', p)}>Huỷ hẹn</button>
          </div>
        )}
      </div>
      <div className="kho-row-actions">
        {p.package?.file && (
          <a className="secondary" href={`/packages/${encodeURIComponent(p.package.file)}`} download aria-label={`Tải về gói ${p.package.name}`}>Tải về</a>
        )}
        {p.previous && (
          <button type="button" className="secondary" disabled={busy} aria-label={`Quay lại bản trước của ${nameOf(p)}`} onClick={() => onAct('rollback', p)}>Quay lại</button>
        )}
        <button type="button" className="secondary danger" disabled={busy} aria-label={`Gỡ ${nameOf(p)}`} onClick={() => onAct('remove', p)}>Gỡ</button>
      </div>
    </li>
  )
}

function InstalledTab({ installed, failed, retry, goFind, busy, onAct }) {
  if (!installed) return failed ? <Retry retry={retry} /> : <Skeleton />
  const { packages, unpackaged, pulled } = installed
  if (!packages.length && !unpackaged.length && !pulled.length) return <Empty text="Chưa có thủ tục nào chạy từ gói." action="Tìm gói" go={goFind} />
  return (
    <>
      {packages.length > 0 && <ul className="kho-list">{packages.map((p) => <InstalledRow key={p.service_code} p={p} busy={busy} onAct={onAct} />)}</ul>}
      {unpackaged.length > 0 && (
        <>
          <h3 className="kho-sub">Chưa đóng gói</h3>
          <p className="lead">Các thủ tục này đang chạy nhưng chưa có gói. Lần xuất bản sau ở Xưởng sẽ đóng gói chúng.</p>
          <ul className="kho-list">
            {unpackaged.map((s) => (
              <li key={s.code} className="row" data-domain={domainOf(s.code, s.name)}><div><h3>{s.name}</h3><p className="doc-meta">{s.code}</p></div></li>
            ))}
          </ul>
        </>
      )}
      {pulled.length > 0 && (
        <>
          <h3 className="kho-sub">Chưa có lớp tỉnh</h3>
          <p className="lead">Gói quốc gia đã lấy về nhưng chưa chạy. Tạo lớp tỉnh trong Xưởng rồi xuất bản để người dân nộp được.</p>
          <ul className="kho-list">
            {pulled.map((p) => (
              <li key={p.ref} className="row" data-domain={domainOf(p.code, p.name)}>
                <div>
                  <h3>{p.name}</h3>
                  <p className="doc-meta">{p.code} · Lớp quốc gia · Phiên bản {p.version} · Hiệu lực từ {fmtDate(p.effective_from)}</p>
                  {p.revocation === 'chua-kiem' && (
                    <ul className="chips kho-chips">
                      <Chip tone="info" mark="◇">Gốc tin cậy mô phỏng</Chip>
                      <Chip tone="warn" mark="!">Chưa kiểm được thu hồi</Chip>
                    </ul>
                  )}
                </div>
                <Link className="secondary" href="/thiet-ke" aria-label={`Tạo lớp tỉnh cho ${p.name} ở Xưởng`}>Tạo lớp tỉnh ở Xưởng</Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

function UpdatesTab({ updates, failed, retry, busy, openers, goSources, onCompare }) {
  if (!updates) return failed ? <Retry retry={retry} /> : <Skeleton />
  if (!updates.length) return <Empty text="Các gói đang chạy chưa có bản mới." action="Xem các nguồn" go={goSources} />
  return (
    <ul className="kho-list">
      {updates.map((u) => (
        <li key={`${u.code} ${u.target}`} className="row" data-domain={domainOf(u.code, u.name)}>
          <div>
            <h3>{u.name}</h3>
            <p className="doc-meta">{u.code} · {u.kind === 'national' ? 'Lớp quốc gia' : 'Gói tỉnh'} {u.current} → {u.target}</p>
            <p className="doc-meta">Hiệu lực từ {fmtDate(u.effectiveFrom)}</p>
          </div>
          <button ref={(el) => { if (el) openers.current.set(u.target, el); else openers.current.delete(u.target) }} type="button" className="primary"
            disabled={busy} aria-label={`So sánh ${u.name} với bản ${u.target}`} onClick={() => onCompare(u)}>So sánh</button>
        </li>
      ))}
    </ul>
  )
}

function SourcesTab({ sources, failed, retry, busy, run, reload, setNotice }) {
  const [url, setUrl] = useState('')
  const [preview, setPreview] = useState(null)

  const look = () => run('Đang đọc nguồn…', async () => setPreview(await api('/sources/preview', { method: 'POST', body: { url: url.trim() } })))
  const add = () => run('Đang thêm nguồn…', async () => {
    const added = await api('/sources', { method: 'POST', body: { url: url.trim() } })
    setNotice(`Đã thêm nguồn ${added.name}.`)
    setPreview(null)
    setUrl('')
    await reload()
  })
  const toggle = (s) => run('Đang lưu…', async () => {
    await api(`/sources/${s.id}`, { method: 'PATCH', body: { enabled: !s.enabled } })
    await reload()
  })
  const refresh = () => run('Đang làm mới các nguồn…', async () => {
    await api('/sources/refresh', { method: 'POST' })
    await reload()
  })

  if (!sources) return failed ? <Retry retry={retry} /> : <Skeleton />
  return (
    <>
      <div className="actions kho-toolbar">
        <p className="lead">Gói chỉ được cài từ nguồn đang bật.</p>
        <button type="button" className="secondary" disabled={busy} onClick={refresh}>Làm mới</button>
      </div>
      <ul className="kho-list">
        {sources.map((s) => (
          <li key={s.id} className="row">
            <div>
              <h3>{s.name}</h3>
              <p className="doc-meta kho-url">{s.url}</p>
              <p className="doc-meta">{s.last_ok_at ? `Đọc lần gần nhất: ${when(s.last_ok_at)}` : 'Chưa đọc được lần nào'}</p>
              {s.last_error && <p className="error">{s.last_error}</p>}
            </div>
            <button type="button" role="switch" aria-checked={s.enabled} className="kho-switch" aria-label={`Nguồn ${s.name}`} disabled={busy} onClick={() => toggle(s)}>
              <span className="kho-track" aria-hidden="true"></span>
              {s.enabled ? 'Đang bật' : 'Đã tắt'}
            </button>
          </li>
        ))}
      </ul>
      {sources.length === 0 && <p className="status kho-empty">Chưa có nguồn nào. Thêm nguồn bên dưới.</p>}

      <h3 className="kho-sub">Thêm nguồn</h3>
      <form className="ask-form" onSubmit={(e) => { e.preventDefault(); add() }}>
        <label htmlFor="kho-url">Địa chỉ nguồn</label>
        <input id="kho-url" type="url" required value={url} maxLength={300} placeholder="https://" onChange={(e) => { setUrl(e.target.value); setPreview(null) }} />
        <div className="choices">
          <button type="button" className="secondary" disabled={busy || !url.trim()} onClick={look}>Xem trước</button>
          <button type="submit" className="primary" disabled={busy}>Thêm nguồn</button>
        </div>
      </form>
      {preview && <p className="doc-meta" role="status">Nguồn tự khai mã {preview.publisher.id}, có {preview.packages} gói.</p>}
      <small>Nguồn chỉ là đường vận chuyển: mỗi gói được kiểm chuỗi chứng thư tới gốc tin cậy mô phỏng khi cài.</small>
    </>
  )
}

export default function Kho() {
  const [tab, setTab] = useState('find')
  const [catalog, setCatalog] = useState(null)
  const [sources, setSources] = useState(null)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState('')
  const [installing, setInstalling] = useState(null)
  const [fileError, setFileError] = useState('')
  const [confirming, setConfirming] = useState(null)
  const [installed, setInstalled] = useState(null)
  const [signers, setSigners] = useState(null)
  const [signersError, setSignersError] = useState('')
  const [updates, setUpdates] = useState(null)
  const [comparing, setComparing] = useState(null)
  const [returnTo, setReturnTo] = useState(null)
  const openers = useRef(new Map())
  const heading = useRef(null)
  const { busy, error, run } = useBusy()

  const loadCatalog = async (q = '') => setCatalog(await api(`/packages${q ? `?q=${encodeURIComponent(q)}` : ''}`))
  // OpenBao answers only the Chữ ký tab, so its outage is shown there and leaves the other tabs loaded.
  const loadSigners = () => api('/pki/signers').then((list) => { setSigners(list); setSignersError('') }, (e) => { setSigners(null); setSignersError(e.message) })
  const reload = async () => {
    await Promise.all([loadCatalog(query.trim()), api('/sources').then(setSources), api('/packages/installed').then(setInstalled), api('/packages/updates').then(setUpdates), loadSigners()])
  }
  const retry = () => run('Đang tải…', reload)

  useEffect(() => {
    if (kc.authenticated) run('Đang tải…', reload)
  }, [])

  const pull = (p) => run(`Đang lấy về ${p.name}…`, async () => {
    await api('/packages/pull', { method: 'POST', body: { ref: p.ref } })
    setNotice(`Đã lấy về gói ${p.name}.`)
    await reload()
  })
  const pickFile = (file) => {
    setNotice('')
    if (file.size > MAX_PACKAGE_BYTES) return setFileError(`Tệp ${file.name} lớn hơn 10 MB nên không phải gói. Hãy chọn tệp .tar.gz tải về từ Kho.`)
    setFileError('')
    setInstalling({ file })
  }
  const closeInstall = async () => {
    setInstalling(null)
    // No busy label: it would disable the button the dialog is about to give focus back to.
    await run('', reload)
    // An installed package's button turns into text, so the opener may be gone; keep focus on the page.
    if (document.activeElement === document.body) heading.current?.focus()
  }
  const closeConfirm = async (message) => {
    setConfirming(null)
    if (message) {
      setNotice(message)
      // No busy label, as in closeInstall: the dialog is about to give focus back to a button.
      await run('', reload)
    }
    // A removed package takes its buttons with it, so the opener may be gone; keep focus on the page.
    if (document.activeElement === document.body) heading.current?.focus()
  }
  // The So sánh button that opened the screen, or the heading once an upgrade has taken that update off the list.
  useEffect(() => {
    if (returnTo === null) return
    const opener = openers.current.get(returnTo)
    ;(opener?.isConnected ? opener : heading.current)?.focus()
    setReturnTo(null)
  }, [returnTo])
  const closeCompare = async (message) => {
    const { target } = comparing
    setComparing(null)
    if (message) {
      setNotice(message)
      await run('', reload)
    }
    setReturnTo(target)
  }
  // A national update names the national layer as current; what runs on it, and so what is compared, is the installed package.
  const runningRef = (u) => (u.kind === 'national' ? installed?.packages.find((p) => p.service_code === u.code)?.package_ref ?? u.current : u.current)
  const signerOf = (ref) => {
    const id = publisherOf(ref)
    return catalog?.packages.find((p) => p.publisher === id)?.publisherName ?? id
  }
  const go = (id) => () => { setComparing(null); setTab(id) }

  return (
    <section aria-labelledby="h-kho">
      <h2 id="h-kho" ref={heading} tabIndex={-1}>Kho thủ tục</h2>
      {!kc.authenticated ? (
        <p>Đăng nhập bằng tài khoản quản trị quy trình. <button type="button" className="link" onClick={() => login()}>Đăng nhập</button></p>
      ) : (
        <>
          <div className="kho-banner">
            <span className="chip">{catalog?.instance.name ?? '…'}</span>
            <span>{catalog ? `${catalog.packages.length} gói có thể cài` : 'Đang đếm gói…'}</span>
          </div>

          <div className="tabs" role="group" aria-label="Các thẻ của Kho">
            {TABS.map(([id, label]) => (
              <button key={id} type="button" aria-current={tab === id ? 'true' : undefined} onClick={go(id)}>
                {label}{id === 'updates' && updates?.length ? ` (${updates.length})` : ''}
              </button>
            ))}
          </div>

          {error && <div className="error" role="alert"><p>{error}</p></div>}
          {notice && <p className="status" role="status">{notice}</p>}
          {busy && <p className="status" role="status">{busy}</p>}

          {tab === 'find' && (
            <FindTab catalog={catalog} query={query} setQuery={setQuery} busy={!!busy} failed={!!error} goSources={go('sources')}
              search={() => run('Đang tìm…', () => loadCatalog(query.trim()))} retry={retry}
              onInstall={(p) => { setNotice(''); setFileError(''); setInstalling(p) }} onPull={pull} onFile={pickFile} fileError={fileError} />
          )}
          {tab === 'installed' && (
            <InstalledTab installed={installed} failed={!!error} retry={retry} goFind={go('find')} busy={!!busy}
              onAct={(action, p) => { setNotice(''); setConfirming({ key: `${action} ${p.service_code}`, spec: packageSpec(action, p) }) }} />
          )}
          {tab === 'updates' && !comparing && (
            <UpdatesTab updates={updates} failed={!!error} retry={retry} busy={!!busy} openers={openers} goSources={go('sources')} onCompare={(u) => { setNotice(''); setComparing(u) }} />
          )}
          {tab === 'updates' && comparing && (
            <Compare key={comparing.target} item={comparing} from={runningRef(comparing)} signer={signerOf(comparing.target)}
              onClose={() => closeCompare()} onDone={closeCompare} />
          )}
          {tab === 'signers' && (
            <Signers signers={signers} failed={!!error || !!signersError} error={signersError} retry={retry} busy={!!busy} onRevoke={(s) => {
              setNotice('')
              setConfirming({ key: `revoke ${s.serial}`, spec: revokeSpec(s) })
            }} />
          )}
          {tab === 'sources' && <SourcesTab sources={sources} failed={!!error} retry={retry} busy={!!busy} run={run} reload={reload} setNotice={setNotice} />}

          {installing && <InstallDialog key={installing.file?.name ?? installing.ref} pkg={installing.file ? undefined : installing} file={installing.file} onClose={closeInstall} />}
          {confirming && <ConfirmDialog key={confirming.key} spec={confirming.spec} onClose={closeConfirm} />}
        </>
      )}
    </section>
  )
}
