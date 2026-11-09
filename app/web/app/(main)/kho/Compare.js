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
import { Fragment, useEffect, useRef, useState } from 'react'
import { api } from '../../../lib/api.js'
import { fmtDate, valueText } from '../../../lib/helpers.js'

const KIND = { national: 'Lớp quốc gia', province: 'Gói tỉnh' }
const KEPT = [['offers', 'Lệ phí'], ['x:flow', 'Luồng'], ['x:fields', 'Tờ khai'], ['x:issuesCertificate', 'Giấy kết quả']]

function Override() {
  return <span className="chip kho-chip" data-tone="info"><span aria-hidden="true">✎</span>Tỉnh ghi đè</span>
}

function ChangeTable({ rows }) {
  return (
    <table className="kho-table">
      <thead><tr><th scope="col">Mục</th><th scope="col">Đang dùng</th><th scope="col">Bản mới</th></tr></thead>
      <tbody>
        {rows.map((c) => (
          <tr key={c.field}>
            <th scope="row">{c.label}</th>
            <td data-label="Đang dùng"><del>{valueText(c.field, c.before)}</del></td>
            <td data-label="Bản mới"><ins>{valueText(c.field, c.after)}</ins>{c.override && <> <Override /></>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Excerpts({ items }) {
  return (
    <>
      <h5 className="kho-label">Đoạn trích căn cứ đổi</h5>
      {items.map((e) => (
        <div key={e.id} className="kho-cite">
          <p className="doc-meta"><strong>{e.id}</strong> · {e.before === null ? 'căn cứ mới thêm' : e.after === null ? 'căn cứ bị bỏ' : 'đoạn trích đổi'}</p>
          <div className="kho-excerpts">
            <div><strong>Đang dùng</strong><p>{e.before ?? 'Không có'}</p></div>
            <div><strong>Bản mới</strong><p>{e.after ?? 'Không có'}</p></div>
          </div>
        </div>
      ))}
    </>
  )
}

/** The comparison screen of one update: `from` is the running package, `item` an entry of /packages/updates. */
export default function Compare({ item, from, signer, readOnly = false, onClose, onDone }) {
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [date, setDate] = useState(item.effectiveFrom)
  const [working, setWorking] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const [failure, setFailure] = useState(null)
  const heading = useRef(null)
  const asking = useRef(null)
  const upgradeButton = useRef(null)

  useEffect(() => { heading.current.focus() }, [])

  useEffect(() => {
    let live = true
    setLoadError(null)
    api(`/packages/compare?a=${encodeURIComponent(from)}&b=${encodeURIComponent(item.target)}`)
      .then((res) => { if (live) setData(res) })
      .catch((e) => { if (live) setLoadError(e) })
    return () => { live = false }
  }, [attempt])

  useEffect(() => { if (confirm) asking.current.focus() }, [confirm])

  async function upgrade(overwrite) {
    setWorking(true)
    setFailure(null)
    try {
      const res = await api('/packages/upgrade', { method: 'POST', body: { code: item.code, target: item.target, from: date, overwrite } })
      onDone(res.scheduled ? `Đã hẹn nâng cấp từ ${fmtDate(res.scheduled)}` : `Đã nâng cấp lên ${res.ref}`)
    } catch (e) {
      const ask = e.status === 409 && e.overwrite
      setConfirm(ask ? e.message : null)
      if (!ask) {
        setFailure(e)
        // The confirmation box that held focus may be gone; the button it replaced is back.
        requestAnimationFrame(() => upgradeButton.current?.focus())
      }
    } finally {
      setWorking(false)
    }
  }

  const cancelConfirm = () => {
    setConfirm(null)
    requestAnimationFrame(() => upgradeButton.current?.focus())
  }

  const blocked = data ? data.guards.length > 0 : true
  const { national = [], province = [] } = data?.changes ?? {}

  return (
    <section className="kho-compare" aria-labelledby="h-compare">
      <h3 id="h-compare" ref={heading} tabIndex={-1}>So sánh: {item.name} · {item.code}</h3>
      <p className="doc-meta">{KIND[item.kind] ?? item.kind} {item.current} → {item.target} · Hiệu lực từ {fmtDate(item.effectiveFrom)}</p>

      {!data && !loadError && <div className="row kho-skeleton" aria-busy="true" aria-label="Đang so sánh" />}
      {loadError && (
        <div className="error" role="alert">
          <p>Chưa so sánh được: {loadError.message}</p>
          <div className="choices">
            <button type="button" className="secondary" onClick={onClose}>Đóng so sánh</button>
            <button type="button" className="secondary" onClick={() => setAttempt((n) => n + 1)}>Thử lại</button>
          </div>
        </div>
      )}

      {data && (
        <>
          <ul className="chips kho-chips">
            <li className="chip kho-chip" data-tone="ok"><span aria-hidden="true">✓</span>Chữ ký hợp lệ · {signer}</li>
          </ul>

          <h4 className="kho-label">Lớp quốc gia thay đổi</h4>
          {national.length ? <ChangeTable rows={national} /> : <p className="status">Lớp quốc gia không đổi.</p>}
          {data.excerpts.length > 0 && <Excerpts items={data.excerpts} />}

          {province.length ? (
            <>
              <h4 className="kho-label">Lớp tỉnh thay đổi</h4>
              <ChangeTable rows={province} />
            </>
          ) : (
            <>
              <h4 className="kho-label">Lớp tỉnh của bạn, giữ nguyên</h4>
              {data.after && (
                <dl className="details kho-kept">
                  {KEPT.map(([field, label]) => (
                    <Fragment key={field}>
                      <dt>{label}</dt>
                      <dd>{valueText(field, data.after[field])}{field === 'offers' && data.override.after && <> <Override /></>}</dd>
                    </Fragment>
                  ))}
                </dl>
              )}
            </>
          )}

          {data.guards.length > 0 && (
            <div className="error kho-guards" id="kho-guards">
              <p><strong>Không thể nâng cấp:</strong></p>
              <ul>{data.guards.map((g, i) => <li key={i}>{g}</li>)}</ul>
              {readOnly
                ? <p>Người của Sở cần chỉnh lớp tỉnh cho hợp với bản mới rồi xuất bản thì mới nâng cấp được.</p>
                : <p>Cách sửa: chỉnh lớp tỉnh ở <Link href="/thiet-ke">Xưởng</Link> cho hợp với bản mới, xuất bản, rồi mở lại màn hình này.</p>}
            </div>
          )}

          {readOnly ? (
            <div className="choices">
              <button type="button" className="secondary" onClick={onClose}>Đóng so sánh</button>
            </div>
          ) : (
            <>
              <form className="kho-upgrade" onSubmit={(e) => { e.preventDefault(); upgrade(false) }}>
                <div>
                  <label htmlFor="kho-from">Nâng cấp từ ngày</label>
                  <input id="kho-from" type="date" required min={item.effectiveFrom} value={date} onChange={(e) => setDate(e.target.value)} />
                  <small className="doc-meta">Không sớm hơn ngày hiệu lực {fmtDate(item.effectiveFrom)}. Ngày đã tới thì nâng cấp ngay, ngày sau thì hẹn.</small>
                </div>
                {!confirm && (
                  <div className="choices">
                    <button type="button" className="secondary" onClick={onClose}>Đóng so sánh</button>
                    <button ref={upgradeButton} type="submit" className="primary" disabled={blocked || working} aria-describedby={data.guards.length ? 'kho-blocked' : undefined}>
                      {working ? 'Đang nâng cấp…' : 'Nâng cấp'}
                    </button>
                  </div>
                )}
              </form>
              {data.guards.length > 0 && <p className="status" id="kho-blocked">Nút Nâng cấp bị khoá cho đến khi hết các lỗi trong khối Không thể nâng cấp.</p>}
            </>
          )}

          {confirm && (
            <div ref={asking} className="confirm" role="group" aria-labelledby="h-ask" tabIndex={-1}>
              <p id="h-ask">Cần xác nhận trước khi nâng cấp</p>
              <small>{confirm}</small>
              <div className="choices">
                <button type="button" className="secondary" disabled={working} onClick={cancelConfirm}>Hủy</button>
                <button type="button" className="primary" disabled={working} onClick={() => upgrade(true)}>{working ? 'Đang nâng cấp…' : 'Vẫn nâng cấp'}</button>
              </div>
            </div>
          )}
          {failure && (
            <div className="error" role="alert">
              <p>{failure.message}</p>
              {failure.errors?.length > 0 && <ul>{failure.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
            </div>
          )}
        </>
      )}
    </section>
  )
}
