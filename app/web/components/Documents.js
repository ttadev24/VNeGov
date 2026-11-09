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
import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { fmtDate, domainOf } from '../lib/helpers.js'
import { useBusy } from '../lib/useBusy.js'

const STATUS = { 'hop-le': 'Hợp lệ', 'het-han': 'Hết hạn', 'da-thu-hoi': 'Đã thu hồi' }

// trial: every document listed is a guest's (the guest's own list).
export default function Documents({ staff = false, canRevoke = false, trial = false }) {
  const [docs, setDocs] = useState([])
  const [revoking, setRevoking] = useState(null)
  const [reason, setReason] = useState('')
  const { busy, error, run } = useBusy()

  useEffect(() => { run('Đang tải…', async () => setDocs(await api('/documents'))) }, [])

  const download = (d) => run('Đang tải PDF…', async () => {
    const blob = await api(`/documents/${d.id}/pdf`)
    window.open(URL.createObjectURL(blob), '_blank', 'noopener')
  })

  function startRevoke(d) {
    setRevoking(d.id)
    setReason('')
  }

  const revoke = (e) => {
    e.preventDefault()
    return run('Đang thu hồi…', async () => {
      await api(`/documents/${revoking}/revoke`, { method: 'POST', body: { reason } })
      setRevoking(null)
      setDocs(await api('/documents'))
    })
  }

  return (
    <section aria-labelledby="h-docs">
      <h2 id="h-docs" className="sr-only">Giấy tờ</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {busy && <p className="status" role="status">{busy}</p>}
      {!docs.length && !busy && <p>{staff ? 'Chưa cấp giấy nào.' : 'Bạn chưa có giấy xác nhận nào.'}</p>}

      {docs.map((d) => (
        <article key={d.id} className={`row${d.status !== 'hop-le' ? ' done' : ''}`} data-domain={domainOf(d.service_code)}>
          <div>
            <p className="doc-meta">
              Cấp ngày {fmtDate(d.issued_at)} · có giá trị đến hết {fmtDate(d.expires_at)}
              {staff && <> · {d.holder_name}</>}
            </p>
            <h3>{d.service_code}</h3>
            <div className="doc-actions">
              <button type="button" className="link" disabled={!!busy} onClick={() => download(d)}>Tải PDF</button>
              {canRevoke && d.status !== 'da-thu-hoi' && revoking !== d.id && (
                <button type="button" className="link danger" disabled={!!busy} onClick={() => startRevoke(d)}>Thu hồi</button>
              )}
            </div>
            {revoking === d.id && (
              <form className="revoke" onSubmit={revoke}>
                <label htmlFor={`reason-${d.id}`}>Lý do thu hồi<span className="req" aria-label="bắt buộc">*</span></label>
                <input id={`reason-${d.id}`} value={reason} required maxLength={500} onChange={(e) => setReason(e.target.value)} />
                <div className="assist-row">
                  <button type="button" className="link" onClick={() => setRevoking(null)}>Hủy</button>
                  <button type="submit" className="primary" disabled={!reason.trim() || !!busy}>Xác nhận thu hồi</button>
                </div>
              </form>
            )}
          </div>
          {trial && <span className="stamp" data-status="Dữ liệu thử">DỮ LIỆU THỬ</span>}
          <span className="stamp" data-status={STATUS[d.status]}>{STATUS[d.status] ?? d.status}</span>
        </article>
      ))}
    </section>
  )
}
