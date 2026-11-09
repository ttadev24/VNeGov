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
import { useEffect, useRef, useState } from 'react'
import { kc, publicApi } from '../lib/api.js'
import { startPolling } from '../lib/polling.js'
import { loadTrackCode, saveTrackCode, clearTrackCode, getSupportContext, supportBody, SUPPORT_STEPS } from '../lib/support.js'

const POLL_MS = 30000
const PHONE_ICON = <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" /></svg>

// The token of a signed-in citizen, if there is one; a failed refresh means the message goes anonymously.
async function sender() {
  if (!kc.authenticated) return {}
  try {
    await kc.updateToken(30)
    return { Authorization: `Bearer ${kc.token}` }
  } catch {
    return {}
  }
}

/** The way to a person: a bar on citizen pages, and a dialog to send a support request and follow it (DESIGN.md "Support bar"). */
export default function SupportBar() {
  const dialog = useRef(null)
  const [code, setCode] = useState(null)
  const [view, setView] = useState('form')
  const [status, setStatus] = useState(null)
  const [areas, setAreas] = useState([])
  const [phone, setPhone] = useState('')
  const [wardCode, setWardCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => { setCode(loadTrackCode()) }, [])

  async function refresh(current) {
    try {
      setStatus(await publicApi(`/support/${current}`))
      setError('')
    } catch (e) {
      if (e.status === 404) { // the row was cleared: the code is of no use any more
        clearTrackCode()
        setCode(null)
        setStatus(null)
        setView('gone')
      } else setError(e.message)
    }
  }

  // It asks again every 30 seconds only while the status is on screen: closing the dialog, by button or Esc, stops it.
  useEffect(() => {
    if (!isOpen || view !== 'status' || !code) return undefined
    return startPolling(() => refresh(code), POLL_MS)
  }, [isOpen, view, code])

  async function open() {
    setError('')
    if (code) setView('status')
    else {
      setView('form')
      setPhone('')
      setWardCode(getSupportContext().wardCode ?? '')
    }
    setIsOpen(true)
    dialog.current.showModal()
    if (!areas.length) publicApi('/areas').then(setAreas, () => {})
  }

  // Other screens (the older-user flows) open the same dialog with this event, so there is one place that sends a request.
  const openNow = useRef(open)
  openNow.current = open
  useEffect(() => {
    const onCall = () => openNow.current()
    window.addEventListener('vnegov:support', onCall)
    return () => window.removeEventListener('vnegov:support', onCall)
  }, [])

  const close = () => dialog.current.close()
  // Runs however the dialog closed (button or Esc).
  function closed() {
    setIsOpen(false)
    if (status?.status === 'xong') { // a finished request needs no reopening
      clearTrackCode()
      setCode(null)
    }
  }

  async function send(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const { trackCode } = await publicApi('/support', { method: 'POST', body: supportBody(getSupportContext(), { phone, wardCode }), headers: await sender() })
      saveTrackCode(trackCode)
      setCode(trackCode)
      setStatus(null)
      setView('status')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const reached = SUPPORT_STEPS.findIndex((s) => s.status === status?.status)
  return (
    <>
      <div className="support-spacer" aria-hidden="true" />
      <div className="support-bar">
        <button type="button" className="secondary" onClick={open}>{PHONE_ICON} {code ? 'Xem yêu cầu hỗ trợ của bạn' : 'Gọi cán bộ hỗ trợ'}</button>
      </div>
      <dialog ref={dialog} className="support-dialog" aria-labelledby="h-support" onClose={closed}>
        <h2 id="h-support">{view === 'form' ? 'Gọi cán bộ hỗ trợ' : 'Yêu cầu hỗ trợ của bạn'}</h2>
        {view === 'form' && (
          <form onSubmit={send}>
            <p>Cán bộ sẽ xem đoạn trò chuyện gần đây của bạn.</p>
            <div className="field">
              <label htmlFor="support-phone">Số điện thoại <small>(không bắt buộc)</small></label>
              <input id="support-phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} />
              <small className="note">Để cán bộ gọi lại cho bạn.</small>
            </div>
            <div className="field">
              <label htmlFor="support-ward">Phường/xã <small>(không bắt buộc)</small></label>
              <select id="support-ward" value={wardCode} onChange={(e) => setWardCode(e.target.value)}>
                <option value="">Chưa chọn</option>
                {areas.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}
              </select>
            </div>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="actions">
              <button type="button" className="secondary" onClick={close}>Đóng</button>
              <button type="submit" className="primary" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi'}</button>
            </div>
          </form>
        )}
        {view === 'status' && (
          <div>
            <ol className="support-steps" aria-label="Tiến độ">
              {SUPPORT_STEPS.map((step, i) => (
                <li key={step.status} data-state={i < reached ? 'reached' : i === reached ? 'current' : 'next'} aria-current={i === reached ? 'step' : undefined}>
                  <span aria-hidden="true">{i <= reached ? '✓' : '○'}</span> {step.label}
                </li>
              ))}
            </ol>
            {!status && !error && <p className="status" role="status">Đang tải…</p>}
            {status?.wardName && <p className="note">Gửi đến cán bộ {status.wardName}.</p>}
            <p className="note">Mã theo dõi: <code>{code}</code></p>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="actions"><button type="button" className="secondary" onClick={close}>Đóng</button></div>
          </div>
        )}
        {view === 'gone' && (
          <div>
            <p>Yêu cầu này không còn. Bạn có thể gửi yêu cầu mới.</p>
            <div className="actions">
              <button type="button" className="secondary" onClick={close}>Đóng</button>
              <button type="button" className="primary" onClick={() => { setPhone(''); setView('form') }}>Gửi yêu cầu mới</button>
            </div>
          </div>
        )}
      </dialog>
    </>
  )
}
