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
import { useEffect, useState } from 'react'
import { overall } from '../../lib/verdict.js'

const STATUS = {
  'hop-le': 'HỢP LỆ',
  'het-han': 'HẾT HẠN',
  'da-thu-hoi': 'ĐÃ THU HỒI',
  'khong-ton-tai': 'KHÔNG TỒN TẠI',
}
const SIGNATURE_VERDICT = { 'hop-le': 'Hợp lệ', 'canh-bao': 'Cần lưu ý', 'khong-hop-le': 'Không hợp lệ' }
// The big verdict is coloured by data-status (see globals.css): green, amber, red for levels 0, 1, 2.
const LEVEL_STATUS = ['hop-le', 'het-han', 'da-thu-hoi']
const MISSING = 'Mã giấy không có trong sổ ghi của phường/xã. Hãy kiểm tra lại mã hoặc mã QR.'
const MAX_UPLOAD = 10 * 1024 * 1024
const DAY = { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }
const date = (v) => new Intl.DateTimeFormat('en-GB', DAY).format(new Date(v))
const dateTime = (v) => new Intl.DateTimeFormat('en-GB', { ...DAY, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(v))
const NO_HASH = 'Đối chiếu file cần HTTPS hoặc mở trên chính máy chủ (localhost)'
const SENT = 'Tệp được gửi lên máy chủ để kiểm chữ ký số, không được lưu lại'
const REVOCATION = {
  ok: () => 'Không bị thu hồi',
  'chua-kiem': () => 'Chưa kiểm được thu hồi',
  'thu-hoi': ({ revokedAt }) => (revokedAt ? `Đã bị thu hồi lúc ${dateTime(revokedAt)}` : 'Đã bị thu hồi'),
}

const rows = (list) => <dl className="details">{list.flatMap(([k, v]) => [<dt key={`t-${k}`}>{k}</dt>, <dd key={`d-${k}`}>{v}</dd>])}</dl>

// The whole page is the drop target, so a file that misses the box is still taken (and never opened by the browser).
function DropBox({ label, note, status, onFile, className = '', children }) {
  const [over, setOver] = useState(false)

  useEffect(() => {
    const enter = () => setOver(true)
    const leave = (e) => { if (!e.relatedTarget) setOver(false) }
    const drop = (e) => {
      setOver(false)
      onFile(e.dataTransfer?.files[0])
    }
    window.addEventListener('dragover', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [onFile])

  return (
    <div className={`assist drop${over ? ' over' : ''}`}>
      <label htmlFor="pdf">{label}</label>
      <input type="file" id="pdf" accept="application/pdf" onChange={(e) => onFile(e.target.files[0])} />
      {note && <small>{note}</small>}
      <p className={className || 'status'} role="status">{status}</p>
      {children}
    </div>
  )
}

// This box keeps the file in the browser and compares only its SHA-256 with the ledger; the signature check below uploads it to /public/verify-pdf.
function Checker({ expected }) {
  const [result, setResult] = useState(null)

  async function compare(file) {
    if (!file) return
    const hex = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))].map((b) => b.toString(16).padStart(2, '0')).join('')
    setResult(hex === expected)
  }

  return (
    <DropBox
      label="Thả file PDF vào đây hoặc chọn file để đối chiếu"
      onFile={compare}
      className={result === null ? 'status' : `match ${result ? 'ok' : 'bad'}`}
      status={result === null ? '' : result ? 'Khớp với bản gốc' : 'File đã bị thay đổi'}
    />
  )
}

function LedgerBlock({ doc }) {
  return (
    <section aria-labelledby="ledger-h">
      <h2 id="ledger-h">Tình trạng giấy</h2>
      <p className="status"><strong>{STATUS[doc.status] ?? doc.status}</strong></p>
      {rows([
        ['Loại giấy', doc.service_name],
        ['Người được xác nhận', doc.holder],
        ['Nơi cấp', doc.ward_name],
        ['Ngày cấp', date(doc.issued_at)],
        ['Hạn dùng', date(doc.expires_at)],
        ...(doc.revoked_at ? [['Thu hồi lúc', dateTime(doc.revoked_at)]] : []),
      ])}
    </section>
  )
}

function SignatureBlock({ signature, inLedger }) {
  return (
    <section aria-labelledby="signature-h">
      <h2 id="signature-h">Chữ ký số</h2>
      {signature ? (
        <>
          <p className="status"><strong>{SIGNATURE_VERDICT[signature.verdict]}</strong> <span className="chip">{signature.label}</span></p>
          {signature.messages.length > 0 && <ul className="notes">{signature.messages.map((m) => <li key={m}>{m}</li>)}</ul>}
          {signature.signer && rows([
            ['Người ký', signature.signer.name],
            ...(signature.signer.ward ? [['Mã phường/xã', signature.signer.ward]] : []),
            ['Tỉnh', signature.signer.province],
            ['Chuỗi chứng thư', signature.chain.map((c) => c.name).join(' → ')],
            ['Chứng thư có hạn đến', date(signature.signer.notAfter)],
            ['Thu hồi', REVOCATION[signature.revocation.status](signature.revocation)],
          ])}
        </>
      ) : <p className="status"><strong>Chưa kiểm được chữ ký số</strong></p>}
      <p className="status">{inLedger ? 'Có trong sổ của instance này' : 'Không có trong sổ của instance này'}</p>
    </section>
  )
}

function Verdict({ ledgerStatus, signature, children }) {
  const { level, label } = overall(ledgerStatus, signature?.verdict ?? null)
  return (
    <section data-status={LEVEL_STATUS[level]}>
      <div className="verdict">{label}</div>
      {children}
    </section>
  )
}

function Result({ doc }) {
  if (doc.status === 'khong-ton-tai') {
    return (
      <section data-status={doc.status}>
        <div className="verdict">{STATUS[doc.status]}</div>
        <p className="status">{MISSING}</p>
      </section>
    )
  }
  return (
    <Verdict ledgerStatus={doc.status} signature={doc.signature}>
      <LedgerBlock doc={doc} />
      <SignatureBlock signature={doc.signature} inLedger />
      {/* crypto.subtle only exists in a secure context (HTTPS or localhost), not on a LAN http:// address. */}
      {globalThis.crypto?.subtle ? <Checker expected={doc.pdf_sha256} /> : <div className="assist"><p className="status" role="status">{NO_HASH}</p></div>}
    </Verdict>
  )
}

function UploadResult({ result }) {
  return (
    <Verdict ledgerStatus={result.ledger?.status ?? null} signature={result.signature}>
      {result.ledger && <LedgerBlock doc={result.ledger} />}
      <SignatureBlock signature={result.signature} inLedger={result.inLedger} />
    </Verdict>
  )
}

const UPLOAD_ERRORS = {
  413: 'Tệp lớn hơn 10 MB, hãy chọn tệp khác.',
  429: 'Bạn kiểm tra quá nhanh, hãy thử lại sau một phút.',
}

// /v with no code: any signed PDF, from any province under the same root.
function Upload() {
  const [state, setState] = useState({ note: 'Chỉ nhận PDF, tối đa 10 MB', busy: false, result: null, error: '' })

  async function send(file) {
    if (!file) return
    if (file.size > MAX_UPLOAD) {
      setState((s) => ({ ...s, result: null, error: UPLOAD_ERRORS[413] }))
      return
    }
    setState({ note: SENT, busy: true, result: null, error: '' })
    try {
      const res = await fetch('/public/verify-pdf', { method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: file })
      if (!res.ok) throw new Error(UPLOAD_ERRORS[res.status] ?? 'Không kiểm tra được lúc này, hãy thử lại sau.')
      setState({ note: SENT, busy: false, result: await res.json(), error: '' })
    } catch (e) {
      setState({ note: SENT, busy: false, result: null, error: e instanceof TypeError ? 'Không kiểm tra được lúc này, hãy thử lại sau.' : e.message })
    }
  }

  return (
    <>
      <DropBox label="Thả file PDF vào đây hoặc chọn file để kiểm tra chữ ký số" note={state.note} onFile={send} status={state.busy ? 'Đang kiểm tra…' : ''} />
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.result && <UploadResult result={state.result} />}
    </>
  )
}

export default function Verification() {
  const [id, setId] = useState(null)
  const [doc, setDoc] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    // A file dropped anywhere must never replace the page (the browser default is to open it).
    const stop = (e) => e.preventDefault()
    window.addEventListener('dragover', stop)
    window.addEventListener('drop', stop)
    // Read after mount, so the exported page and the first client render agree. '/v' and '/v/' have no code.
    const parts = location.pathname.split('/').filter(Boolean)
    setId(parts.length > 1 ? parts.pop() : '')
    return () => {
      window.removeEventListener('dragover', stop)
      window.removeEventListener('drop', stop)
    }
  }, [])

  useEffect(() => {
    if (!id) return
    async function load() {
      try {
        const res = await fetch(`/public/verify/${encodeURIComponent(id)}`)
        if (res.status === 429) throw new Error('Bạn kiểm tra quá nhanh, hãy thử lại sau một phút.')
        if (!res.ok) throw new Error('Không kiểm tra được lúc này, hãy thử lại sau.')
        setDoc(await res.json())
      } catch (e) {
        setError(e.message)
      }
    }
    load()
  }, [id])

  return (
    <div id="result" aria-live="polite">
      {id === '' ? <Upload /> : error ? <p className="error">{error}</p> : doc ? <Result doc={doc} /> : <p className="status">Đang kiểm tra…</p>}
    </div>
  )
}
