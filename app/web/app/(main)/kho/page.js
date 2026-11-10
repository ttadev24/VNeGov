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
import { fmtDate, fmtDateTime, domainOf } from '../../../lib/helpers.js'
import { useBusy } from '../../../lib/useBusy.js'
import { useViewDay } from '../../../lib/useViewDay.js'
import { BO_STORE_BANNER, workshopAccess } from '../../../lib/roles.js'
import Compare from './Compare.js'
import InstallDialog from './InstallDialog.js'
import { Chip, RevocationChip, SignerConfirm } from '../../../components/SignatureBlock.js'
import { FingerprintCheck, TrustDialog } from './TrustDialog.js'

const TABS = [['find', 'Tìm gói'], ['installed', 'Đã cài'], ['updates', 'Cập nhật'], ['sources', 'Nguồn']]
const LAYERS = { 'quoc-gia': 'quốc gia', tinh: 'tỉnh' }
const publisherOf = (ref) => ref.slice(ref.indexOf('/') + 1, ref.lastIndexOf('@'))
// An installed row is named by its package, or by its code when this instance holds no row for that package.
const nameOf = (p) => p.package?.name ?? p.service_code
const when = fmtDateTime

// What each signature status says in a chip; installing is offered only where the signature holds.
const SIGNATURE_CHIP = {
  'chung-thu': (sg) => ['ok', '✓', `Ký bởi ${sg.cn}`],
  'dau-van-tay': () => ['ok', '✓', 'Ngoài gốc, tin bằng dấu vân tay'],
  'chua-tin': () => ['warn', '!', 'Ngoài gốc, chưa tin cậy'],
  loi: () => ['bad', '✕', 'Chứng thư không hợp lệ'],
}

function PackageRow({ p, busy, readOnly, onInstall, onPull, onTrust }) {
  const national = p.layer === 'quoc-gia'
  // The Bộ role reads the store: a button that writes is not drawn (the server refuses it too).
  const write = (button) => (readOnly ? null : button)
  let action
  if (p.installed) action = <span className="kho-state"><span aria-hidden="true">✓</span> Đã cài</span>
  else if (national && p.held) action = <span className="kho-state"><span aria-hidden="true">✓</span> Đã lấy về</span>
  else if (p.signature.status === 'chua-tin') action = write(<button type="button" className="secondary" disabled={busy} aria-label={`Tin cậy nhà phát hành của ${p.name}`} onClick={() => onTrust(p)}>Tin cậy nhà phát hành</button>)
  else if (p.signature.status === 'loi' || p.signature.revocation?.state === 'revoked') action = <span className="kho-state">Không cài được gói này</span>
  else if (national) action = write(<button type="button" className="primary" disabled={busy} aria-label={`Lấy về ${p.name}`} onClick={() => onPull(p)}>Lấy về</button>)
  else action = write(<button type="button" className="primary" disabled={busy} aria-label={`Cài gói ${p.name}`} onClick={() => onInstall(p)}>Cài gói</button>)

  const [sigTone, sigMark, sigText] = SIGNATURE_CHIP[p.signature.status](p.signature)
  return (
    <li className="row" data-domain={domainOf(p.code, p.name)}>
      <div>
        <h3>{p.name}</h3>
        <p className="doc-meta">{p.code} · {p.publisherName} · Lớp {LAYERS[p.layer] ?? p.layer} · Phiên bản {p.version} · Hiệu lực từ {fmtDate(p.effectiveFrom)}</p>
        {p.provinces > 0 && <p className="doc-meta">Có ít nhất {p.provinces} tỉnh trong các nguồn bạn biết</p>}
        <ul className="chips kho-chips">
          <Chip tone={sigTone} mark={sigMark}>{sigText}</Chip>
          <RevocationChip signature={p.signature} />
          {p.reviewed ? <Chip tone="ok" mark="✓">Đã thẩm định</Chip> : <Chip tone="warn" mark="!">Chưa thẩm định</Chip>}
          {p.legalOk && <Chip tone="ok" mark="✓">Căn cứ còn hiệu lực</Chip>}
          {p.legalReplaced && <Chip tone="bad" mark="✕">Có căn cứ đã thay thế</Chip>}
          {p.legalExpired && <Chip tone="bad" mark="✕">Có căn cứ hết hiệu lực</Chip>}
          {/* A warning, not a block: the package stays installable (a province may prepare a package that takes effect later). */}
          {p.legalPending && <Chip tone="warn" mark="!">Có căn cứ chưa có hiệu lực</Chip>}
        </ul>
        {p.signature.status === 'loi' && <p className="error">{p.signature.reason}</p>}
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

function FindTab({ catalog, query, setQuery, search, busy, readOnly, failed, retry, goSources, onInstall, onPull, onTrust, onFile, fileError }) {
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
      {!readOnly && (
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
      )}
      {fileError && <div className="error" role="alert"><p>{fileError}</p></div>}
      {!catalog && failed && <Retry retry={retry} />}
      {!catalog && !failed && <Skeleton />}
      {catalog && catalog.packages.length === 0 && <Empty text="Không có gói nào khớp." action="Xem các nguồn" go={goSources} />}
      {catalog && (
        <ul className="kho-list">
          {catalog.packages.map((p) => <PackageRow key={p.ref} p={p} busy={busy} readOnly={readOnly} onInstall={onInstall} onPull={onPull} onTrust={onTrust} />)}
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
function ConfirmDialog({ action, p, onClose }) {
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const box = useRef(null)
  const { title, lines, label, done } = CONFIRMS[action](p)

  useEffect(() => {
    const opener = document.activeElement
    box.current.focus()
    return () => opener?.focus?.()
  }, [])

  async function submit() {
    setError('')
    setRunning(true)
    try {
      await api(`/packages/${action}`, { method: 'POST', body: { code: p.service_code } })
      onClose(done)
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
        <p className="doc-meta">{p.service_code}</p>
        {lines.map((line) => <p key={line}>{line}</p>)}
        <p className="sr-only" role="status">{running ? 'Đang thực hiện' : ''}</p>
        {error && <div className="error" role="alert"><p>{error}</p></div>}
        <div className="actions">
          <button type="button" className="secondary" disabled={running} onClick={() => onClose()}>Hủy</button>
          <button type="button" className={action === 'remove' ? 'secondary danger' : 'primary'} disabled={running} onClick={submit}>
            {running ? 'Đang thực hiện…' : label}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function InstalledRow({ p, busy, readOnly, onAct }) {
  const basedOn = p.package?.based_on ?? {}
  const bases = [basedOn.quoc_gia && `lớp quốc gia ${basedOn.quoc_gia}`, basedOn.tinh && `gói tỉnh ${basedOn.tinh}`].filter(Boolean)
  return (
    <li className="row" data-domain={domainOf(p.service_code, p.package?.name)}>
      <div>
        <h3>{nameOf(p)}</h3>
        <p className="doc-meta">{p.service_code} · Đang chạy {p.package_ref}</p>
        <p className="doc-meta">Dựa trên: {bases.length ? bases.join(', ') : 'không dựa trên gói nào, tỉnh tự soạn'}</p>
        <p className="doc-meta">Cài ngày {fmtDate(p.installed_at)}{p.installed_by ? ` bởi ${p.installed_by}` : ''}</p>
        {p.package?.expired && (
          <ul className="chips kho-chips"><Chip tone="warn" mark="!">Chứng thư nhà phát hành đã hết hạn, gói vẫn chạy</Chip></ul>
        )}
        {p.scheduled && (
          <div className="kho-schedule">
            <ul className="chips">
              <Chip tone="info" mark="◷">Hẹn nâng cấp lên {p.scheduled} từ {fmtDate(p.scheduled_from)}</Chip>
            </ul>
            {!readOnly && <button type="button" className="secondary" disabled={busy} aria-label={`Huỷ hẹn nâng cấp ${nameOf(p)}`} onClick={() => onAct('unschedule', p)}>Huỷ hẹn</button>}
          </div>
        )}
      </div>
      {(!readOnly || p.package?.file) && <div className="kho-row-actions">
        {p.package?.file && (
          <a className="secondary" href={`/packages/${encodeURIComponent(p.package.file)}`} download aria-label={`Tải về gói ${p.package.name}`}>Tải về</a>
        )}
        {!readOnly && p.previous && (
          <button type="button" className="secondary" disabled={busy} aria-label={`Quay lại bản trước của ${nameOf(p)}`} onClick={() => onAct('rollback', p)}>Quay lại</button>
        )}
        {!readOnly && <button type="button" className="secondary danger" disabled={busy} aria-label={`Gỡ ${nameOf(p)}`} onClick={() => onAct('remove', p)}>Gỡ</button>}
      </div>}
    </li>
  )
}

function InstalledTab({ installed, failed, retry, goFind, busy, readOnly, onAct }) {
  if (!installed) return failed ? <Retry retry={retry} /> : <Skeleton />
  const { packages, unpackaged, pulled } = installed
  if (!packages.length && !unpackaged.length && !pulled.length) return <Empty text="Chưa có thủ tục nào chạy từ gói." action="Tìm gói" go={goFind} />
  return (
    <>
      {packages.length > 0 && <ul className="kho-list">{packages.map((p) => <InstalledRow key={p.service_code} p={p} busy={busy} readOnly={readOnly} onAct={onAct} />)}</ul>}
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
          <p className="lead">
            {readOnly
              ? 'Gói quốc gia đã lấy về nhưng chưa chạy. Người của Sở cần tạo lớp tỉnh trong Xưởng rồi xuất bản để người dân nộp được.'
              : 'Gói quốc gia đã lấy về nhưng chưa chạy. Tạo lớp tỉnh trong Xưởng rồi xuất bản để người dân nộp được.'}
          </p>
          <ul className="kho-list">
            {pulled.map((p) => (
              <li key={p.ref} className="row" data-domain={domainOf(p.code, p.name)}>
                <div>
                  <h3>{p.name}</h3>
                  <p className="doc-meta">{p.code} · Lớp quốc gia · Phiên bản {p.version} · Hiệu lực từ {fmtDate(p.effective_from)}</p>
                </div>
                {!readOnly && <Link className="secondary" href={`/thiet-ke?ma=${encodeURIComponent(p.code)}`} aria-label={`Tạo lớp tỉnh cho ${p.name} ở Xưởng`}>Tạo lớp tỉnh ở Xưởng</Link>}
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

function SourcesTab({ sources, failed, retry, busy, readOnly, run, reload, setNotice }) {
  const [url, setUrl] = useState('')
  const [preview, setPreview] = useState(null)

  const look = () => run('Đang đọc nguồn…', async () => setPreview({ ...(await api('/sources/preview', { method: 'POST', body: { url: url.trim() } })), url: url.trim() }))
  const add = () => run('Đang thêm nguồn…', async () => {
    // Only the fingerprint path asks the designer to vouch for a key; a chain or an unsigned catalogue is added by its URL.
    await api('/sources', { method: 'POST', body: { url: preview.url, ...(preview.path === 'dau-van-tay' ? { fingerprint: preview.fingerprint } : {}) } })
    setNotice(`Đã thêm nguồn ${preview.publisher.name}.`)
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
        <p className="lead">Gói chỉ được cài từ nguồn đang bật và do nhà phát hành đã tin cậy ký.</p>
        {!readOnly && <button type="button" className="secondary" disabled={busy} onClick={refresh}>Làm mới</button>}
      </div>
      <ul className="kho-list">
        {sources.map((s) => (
          <li key={s.id} className="row">
            <div>
              <h3>{s.name}</h3>
              <p className="doc-meta kho-url">{s.url}</p>
              <p className="doc-meta">{s.last_ok_at ? `Đọc lần gần nhất: ${when(s.last_ok_at)}` : 'Chưa đọc được lần nào'}</p>
              <ul className="chips kho-chips">
                {s.catalog_signer?.cn ? <Chip tone="ok" mark="✓">Danh mục ký bởi {s.catalog_signer.cn}, lúc {when(s.catalog_modified)}</Chip>
                  : s.catalog_signer?.path === 'dau-van-tay' ? <Chip tone="ok" mark="✓">Danh mục ký bằng khoá đã ghim, lúc {when(s.catalog_modified)}</Chip>
                  : s.catalog_signed ? <Chip tone="info" mark="◷">Chưa đọc được danh mục</Chip>
                  : <Chip tone="warn" mark="!">Danh mục chưa ký</Chip>}
                {s.stale && <Chip tone="warn" mark="!">Danh mục chưa được làm mới</Chip>}
              </ul>
              {s.last_error && <p className="error">{s.last_error}</p>}
            </div>
            {readOnly ? <span className="kho-state">{s.enabled ? 'Đang bật' : 'Đã tắt'}</span> : (
              <button type="button" role="switch" aria-checked={s.enabled} className="kho-switch" aria-label={`Nguồn ${s.name}`} disabled={busy} onClick={() => toggle(s)}>
                <span className="kho-track" aria-hidden="true"></span>
                {s.enabled ? 'Đang bật' : 'Đã tắt'}
              </button>
            )}
          </li>
        ))}
      </ul>
      {sources.length === 0 && <p className="status kho-empty">{readOnly ? 'Chưa có nguồn nào.' : 'Chưa có nguồn nào. Thêm nguồn bên dưới.'}</p>}

      {!readOnly && <AddSource preview={preview} setPreview={setPreview} url={url} setUrl={setUrl} busy={busy} look={look} add={add} />}
    </>
  )
}

function AddSource({ preview, setPreview, url, setUrl, busy, look, add }) {
  return (
    <>
      <h3 className="kho-sub">Thêm nguồn</h3>
      {preview ? (
        preview.path === 'dau-van-tay' ? (
          <FingerprintCheck id="h-fp" title="Đối chiếu dấu vân tay trước khi tin cậy" fingerprint={preview.fingerprint}
            rows={[['Nhà phát hành', preview.publisher.name], ['Mã nhà phát hành', preview.publisher.id], ['Số gói', preview.packages]]}>
            <div className="choices">
              <button type="button" className="secondary" disabled={busy} onClick={() => setPreview(null)}>Hủy</button>
              <button type="button" className="primary" disabled={busy} onClick={add}>Tin cậy và thêm nguồn</button>
            </div>
          </FingerprintCheck>
        ) : (
          <div className="confirm" role="group" aria-labelledby="h-fp">
            <p id="h-fp">{preview.path === 'chung-thu' ? 'Nguồn có chứng thư ký' : 'Danh mục chưa ký'}</p>
            <dl className="details">
              <dt>Nhà phát hành</dt><dd>{preview.publisher.name}</dd>
              <dt>Mã nhà phát hành</dt><dd>{preview.publisher.id}</dd>
              <dt>Số gói</dt><dd>{preview.packages}</dd>
              {preview.path === 'chung-thu' && <><dt>Ký bởi</dt><dd>{preview.signer.cn}</dd><dt>Chuỗi chứng thư</dt><dd>{preview.signer.chain.join(' ← ')}</dd></>}
            </dl>
            {preview.path === 'chung-thu'
              ? <small>Chứng thư do gốc tin cậy của instance này cấp, nên không cần đối chiếu dấu vân tay. Mỗi gói vẫn được kiểm chữ ký khi cài.</small>
              : <small>Danh mục chưa ký nên không biết ai đứng sau nó. Mỗi gói vẫn phải có chữ ký hợp lệ mới cài được.</small>}
            <div className="choices">
              <button type="button" className="secondary" disabled={busy} onClick={() => setPreview(null)}>Hủy</button>
              <button type="button" className="primary" disabled={busy} onClick={add}>Thêm nguồn</button>
            </div>
          </div>
        )
      ) : (
        <form className="ask-form" onSubmit={(e) => { e.preventDefault(); look() }}>
          <label htmlFor="kho-url">Địa chỉ nguồn</label>
          <div className="ask-line">
            <input id="kho-url" type="url" required value={url} maxLength={300} placeholder="https://" onChange={(e) => setUrl(e.target.value)} />
            <button type="submit" className="secondary" disabled={busy}>Xem nguồn</button>
          </div>
        </form>
      )}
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
  const [trusting, setTrusting] = useState(null)
  const [signing, setSigning] = useState(null)
  const [installed, setInstalled] = useState(null)
  const [updates, setUpdates] = useState(null)
  const [comparing, setComparing] = useState(null)
  const [returnTo, setReturnTo] = useState(null)
  const openers = useRef(new Map())
  const heading = useRef(null)
  const { busy, error, run } = useBusy()
  const viewing = useViewDay()
  const shownDay = useRef(viewing)
  // The Bộ role reads and compares; the server refuses its writes, so the buttons that write are not drawn.
  const readOnly = workshopAccess(kc.tokenParsed?.realm_access?.roles) === 'bo'

  const loadCatalog = async (q = '') => setCatalog(await api(`/packages${q ? `?q=${encodeURIComponent(q)}` : ''}`))
  const reload = async () => {
    await Promise.all([loadCatalog(query.trim()), api('/sources').then(setSources), api('/packages/installed').then(setInstalled), api('/packages/updates').then(setUpdates)])
  }
  const retry = () => run('Đang tải…', reload)

  useEffect(() => {
    if (kc.authenticated) run('Đang tải…', reload)
  }, [])

  // The package chips say whether the laws are in force on the day viewed: after a change of day the old ones go at once, never green
  // beside the new banner, and the catalogue is read again for the new day (the call for the old day was cancelled by api()).
  useEffect(() => {
    if (shownDay.current === viewing) return
    shownDay.current = viewing
    setCatalog(null)
    if (kc.authenticated) run('Đang tải…', () => loadCatalog(query.trim()))
  }, [viewing])

  const pull = async (p) => {
    await run(`Đang lấy về ${p.name}…`, async () => {
      await api('/packages/pull', { method: 'POST', body: { ref: p.ref } })
      setNotice(`Đã lấy về gói ${p.name}.`)
      await reload()
    })
    // The busy label disables the opener while pulling, and a pulled package's button turns into text; keep focus on the page.
    if (document.activeElement === document.body) heading.current?.focus()
  }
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
  const closeTrust = async (message) => {
    setTrusting(null)
    if (message) {
      setNotice(message)
      await run('', reload)
    }
    // Once trusted, the trust button turns into an install button; keep focus on the page if the opener is gone.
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
      {readOnly && <p className="role-banner"><span aria-hidden="true">i </span>{BO_STORE_BANNER}</p>}
      {!kc.authenticated ? (
        <p>Đăng nhập bằng tài khoản quản trị quy trình. <button type="button" className="link" onClick={() => login()}>Đăng nhập</button></p>
      ) : (
        <>
          <div className="kho-banner">
            <span className="chip">{catalog?.instance.name ?? '…'}</span>
            <span>{!catalog ? 'Đang đếm gói…' : readOnly ? `${catalog.packages.length} gói trong các nguồn; việc cài do người của Sở làm` : `${catalog.packages.length} gói có thể cài`}</span>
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
            <FindTab catalog={catalog} query={query} setQuery={setQuery} busy={!!busy} readOnly={readOnly} failed={!!error} goSources={go('sources')}
              search={() => run('Đang tìm…', () => loadCatalog(query.trim()))} retry={retry}
              onInstall={(p) => { setNotice(''); setFileError(''); setSigning({ p, verb: 'Cài gói' }) }} onPull={(p) => { setNotice(''); setSigning({ p, verb: 'Lấy về' }) }} onTrust={(p) => { setNotice(''); setTrusting({ p }) }} onFile={pickFile} fileError={fileError} />
          )}
          {tab === 'installed' && (
            <InstalledTab installed={installed} failed={!!error} retry={retry} goFind={go('find')} busy={!!busy} readOnly={readOnly}
              onAct={(action, p) => { setNotice(''); setConfirming({ action, p }) }} />
          )}
          {tab === 'updates' && !comparing && (
            <UpdatesTab updates={updates} failed={!!error} retry={retry} busy={!!busy} openers={openers} goSources={go('sources')} onCompare={(u) => { setNotice(''); setComparing(u) }} />
          )}
          {tab === 'updates' && comparing && (
            <Compare key={comparing.target} item={comparing} from={runningRef(comparing)} signer={signerOf(comparing.target)} readOnly={readOnly}
              onClose={() => closeCompare()} onDone={closeCompare} />
          )}
          {tab === 'sources' && <SourcesTab sources={sources} failed={!!error} retry={retry} busy={!!busy} readOnly={readOnly} run={run} reload={reload} setNotice={setNotice} />}

          {installing && <InstallDialog key={installing.file?.name ?? installing.ref} pkg={installing.file ? undefined : installing} file={installing.file} onClose={closeInstall} />}
          {signing && <SignerConfirm p={signing.p} verb={signing.verb} onClose={() => setSigning(null)}
            onConfirm={() => { const { p, verb } = signing; setSigning(null); if (verb === 'Lấy về') pull(p); else setInstalling(p) }} />}
          {trusting && <TrustDialog key={trusting.p.ref} p={trusting.p} onClose={closeTrust} />}
          {confirming && <ConfirmDialog key={`${confirming.action} ${confirming.p.service_code}`} action={confirming.action} p={confirming.p} onClose={closeConfirm} />}
        </>
      )}
    </section>
  )
}
