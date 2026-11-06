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

const STATUS = {
  'hop-le': 'HỢP LỆ',
  'het-han': 'HẾT HẠN',
  'da-thu-hoi': 'ĐÃ THU HỒI',
  'khong-ton-tai': 'KHÔNG TỒN TẠI',
}
const MISSING = 'Mã giấy không có trong sổ ghi của phường/xã. Hãy kiểm tra lại mã hoặc mã QR.'
const DAY = { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }
const date = (v) => new Intl.DateTimeFormat('en-GB', DAY).format(new Date(v))
const dateTime = (v) => new Intl.DateTimeFormat('en-GB', { ...DAY, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(v))
const NO_HASH = 'Đối chiếu file cần HTTPS hoặc mở trên chính máy chủ (localhost)'

// The file never leaves the browser: only its SHA-256 is compared with the ledger.
function Checker({ expected }) {
  const [result, setResult] = useState(null)
  const [over, setOver] = useState(false)

  async function compare(file) {
    if (!file) return
    const hex = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))].map((b) => b.toString(16).padStart(2, '0')).join('')
    setResult(hex === expected)
  }

  // The whole page is the drop target, so a file that misses the box is still checked.
  useEffect(() => {
    const enter = () => setOver(true)
    const leave = (e) => { if (!e.relatedTarget) setOver(false) }
    const drop = (e) => {
      setOver(false)
      compare(e.dataTransfer?.files[0])
    }
    window.addEventListener('dragover', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [expected])

  return (
    <div className={`assist drop${over ? ' over' : ''}`}>
      <label htmlFor="pdf">Thả file PDF vào đây hoặc chọn file để đối chiếu</label>
      <input type="file" id="pdf" accept="application/pdf" onChange={(e) => compare(e.target.files[0])} />
      <p className={result === null ? 'status' : `match ${result ? 'ok' : 'bad'}`} role="status">
        {result === null ? '' : result ? 'Khớp với bản gốc' : 'File đã bị thay đổi'}
      </p>
    </div>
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
  const rows = [
    ['Loại giấy', doc.service_name],
    ['Người được xác nhận', doc.holder],
    ['Nơi cấp', doc.ward_name],
    ['Ngày cấp', date(doc.issued_at)],
    ['Hạn dùng', date(doc.expires_at)],
    ...(doc.revoked_at ? [['Thu hồi lúc', dateTime(doc.revoked_at)]] : []),
  ]
  return (
    <section data-status={doc.status}>
      <div className="verdict">{STATUS[doc.status] ?? doc.status}</div>
      <dl className="details">{rows.flatMap(([k, v]) => [<dt key={`t-${k}`}>{k}</dt>, <dd key={`d-${k}`}>{v}</dd>])}</dl>
      {/* crypto.subtle only exists in a secure context (HTTPS or localhost), not on a LAN http:// address. */}
      {globalThis.crypto?.subtle ? <Checker expected={doc.pdf_sha256} /> : <div className="assist"><p className="status" role="status">{NO_HASH}</p></div>}
    </section>
  )
}

export default function Verification() {
  const [doc, setDoc] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    // A file dropped anywhere must never replace the page (the browser default is to open it).
    const stop = (e) => e.preventDefault()
    window.addEventListener('dragover', stop)
    window.addEventListener('drop', stop)

    async function load() {
      const id = location.pathname.split('/').filter(Boolean).pop() ?? ''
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
    return () => {
      window.removeEventListener('dragover', stop)
      window.removeEventListener('drop', stop)
    }
  }, [])

  return (
    <div id="result" aria-live="polite">
      {error ? <p className="error">{error}</p> : doc ? <Result doc={doc} /> : <p className="status">Đang kiểm tra…</p>}
    </div>
  )
}
