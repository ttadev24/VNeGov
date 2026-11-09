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
import { useRouter } from 'next/navigation'
import { kc, api, publicApi, login } from '../../../lib/api.js'
import { readIntent, saveIntent, clearIntent } from '../../../lib/intent.js'
import { mergeDraft, domainOf, guestPrefill } from '../../../lib/helpers.js'
import { becomeGuest, isGuest } from '../../../lib/guest.js'
import { setSupportContext } from '../../../lib/support.js'
import { useElderlyMode } from '../../../components/ElderlyContext.js'
import FilingFlow from '../../../components/elderly/FilingFlow.js'
import { useBusy } from '../../../lib/useBusy.js'
import Fields from '../../../components/Fields.js'

const fee = (s) => (s.price === null ? 'Chưa rõ lệ phí' : s.price === 0 ? 'Miễn phí' : `${s.price.toLocaleString('vi-VN')} đồng`)
const days = (iso) => /^P(\d+)D$/.exec(iso ?? '')?.[1]

export default function ServicesPage() {
  const router = useRouter()
  const elderly = useElderlyMode()
  const [sent, setSent] = useState(false) // the older-user flow stays on its "sent" screen instead of leaving for /ho-so
  const [services, setServices] = useState([])
  const [areas, setAreas] = useState([])
  const [selected, setSelected] = useState(null)
  const [values, setValues] = useState({})
  const typed = useRef(values) // what the form holds now, for code that resumes after a slow request
  typed.current = values
  const [wardCode, setWardCode] = useState('')
  const [story, setStory] = useState('')
  const [note, setNote] = useState('')
  const { busy, error, run: track } = useBusy()
  const [guestOk, setGuestOk] = useState(false) // the BFF can make guests
  const [asking, setAsking] = useState(null) // the procedure whose row offers guest or sign-in
  const guest = kc.authenticated && isGuest(kc.tokenParsed?.preferred_username)

  const wardName = areas.find((a) => a.code === wardCode)?.name ?? ''
  useEffect(() => { if (wardCode) setSupportContext({ wardCode }) }, [wardCode]) // the support dialog starts from the ward chosen here
  const run = (label, fn) => {
    setNote('')
    return track(label, fn)
  }

  async function draft(service, text) {
    const { values: filled } = await api('/requests/draft', { method: 'POST', body: { serviceCode: service.code, conversation: text } })
    const current = typed.current // the citizen can keep typing while the assistant works
    const merged = mergeDraft(service.form, current, filled, service.fileFields)
    setNote(Object.keys(merged).length > Object.keys(current).length ? 'Trợ lý đã điền sẵn một số ô. Hãy kiểm tra lại trước khi gửi.' : 'Trợ lý chưa tìm được thông tin để điền sẵn.')
    setValues(merged)
  }

  // The older-user flow can step back to the list; choosing the same procedure again must not wipe what was filled in.
  const lastOpened = useRef(null)
  async function open(service, intent = {}) {
    const resume = elderly && !intent.serviceCode && lastOpened.current === service.code
    lastOpened.current = service.code
    const text = intent.conversation ?? ''
    setSelected(service)
    if (!resume) {
      setValues(guest ? guestPrefill(service.form, kc.tokenParsed.preferred_username) : {})
      setWardCode(intent.wardCode ?? '')
      setStory(text)
    }
    if (!areas.length) setAreas(await publicApi('/areas'))
    // A failed draft is not a failed filing: the citizen can still type the form.
    if (!resume && text.trim()) await draft(service, text).catch((e) => setNote(`Không điền sẵn được (${e.message}). Bạn có thể tự nhập.`))
  }

  const intentFor = (service) => ({ serviceCode: service.code, wardCode: null, conversation: '' })

  function choose(service) {
    if (kc.authenticated) return run('Đang mở biểu mẫu…', () => open(service))
    if (guestOk) return setAsking(service.code)
    return signIn(service)
  }

  function signIn(service) {
    if (service) saveIntent(intentFor(service))
    return login('/thu-tuc')
  }

  // The page reloads into the guest session; the intent opens the chosen form after it.
  const tryAsGuest = (service) => run('Đang tạo phiên khách…', () => becomeGuest(() => { if (service) saveIntent(intentFor(service)) }))

  const submit = (e) => {
    e?.preventDefault()
    return run('Đang gửi hồ sơ…', async () => {
      await api('/requests', { method: 'POST', body: { serviceCode: selected.code, wardCode, values } })
      clearIntent()
      lastOpened.current = null // the next filing starts empty
      if (elderly) setSent(true)
      else router.push('/ho-so')
    })
  }

  useEffect(() => {
    run('Đang tải…', async () => {
      // The intent is only meant for the visit that follows a login; a visitor who got here without one starts fresh.
      const intent = kc.authenticated ? readIntent() : null
      if (!kc.authenticated) setGuestOk((await publicApi('/guest').catch(() => null))?.available === true)
      const list = kc.authenticated ? await api('/services') : await publicApi('/services')
      setServices(list)
      const wanted = intent && list.find((s) => s.code === intent.serviceCode)
      clearIntent()
      if (wanted) await open(wanted, intent)
    })
  }, [])

  if (elderly) {
    return (
      <FilingFlow f={{ authenticated: kc.authenticated, services, selected, setSelected, values, setValues, wardCode, setWardCode, areas, story, setStory, note, busy, error,
        run, choose, signIn, draft, submit, sent, fee, days }} />
    )
  }

  return (
    <section aria-labelledby="h-services">
      <h2 id="h-services">Thủ tục</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {busy && <p className="status" role="status">{busy}</p>}

      {!selected ? (
        <>
          {!services.length && !busy && <p>Chưa có thủ tục nào được công bố.</p>}
          {services.length > 0 && !kc.authenticated && !guestOk && <p className="lead">Bạn có thể xem thủ tục không cần đăng nhập; nộp hồ sơ cần đăng nhập.</p>}
          {services.length > 0 && !kc.authenticated && guestOk && (
            <div className="guest-box">
              <p>Bạn có thể xem thủ tục không cần đăng nhập. Muốn nộp thử một hồ sơ:</p>
              <div className="actions">
                <button type="button" className="primary" disabled={!!busy} onClick={() => tryAsGuest()}>Dùng thử với tư cách khách</button>
                <button type="button" className="link" onClick={() => signIn()}>Đăng nhập</button>
              </div>
              <p className="note">Không nhập thông tin thật; hồ sơ tự xóa sau 24 giờ.</p>
            </div>
          )}
          {services.map((s) => (
            <article key={s.code} className="row" data-domain={domainOf(s.code, s.name)}>
              <div>
                <p className="doc-meta">Mã {s.code} · {fee(s)}{days(s.processingTime) && <> · giải quyết trong {days(s.processingTime)} ngày</>}</p>
                <h3>{s.name}</h3>
                {s.documentsRequired.length > 0 && <p className="ai">Giấy tờ: {s.documentsRequired.map((d) => d.name).join('; ')}</p>}
              </div>
              {asking === s.code ? (
                <div className="actions">
                  <button type="button" className="primary" disabled={!!busy} onClick={() => tryAsGuest(s)}>Dùng thử với tư cách khách</button>
                  <button type="button" className="link" onClick={() => signIn(s)}>Đăng nhập</button>
                </div>
              ) : (
                <button type="button" className="primary" disabled={!!busy} onClick={() => choose(s)}>{kc.authenticated ? 'Tạo hồ sơ' : 'Đăng nhập để tạo hồ sơ'}</button>
              )}
            </article>
          ))}
        </>
      ) : (
        <form className="sheet" data-domain={domainOf(selected.code, selected.name)} onSubmit={submit}>
          <h3>{selected.name}</h3>
          {note && <p className="status" role="status">{note}</p>}
          {guest && <p className="note">Không nhập thông tin thật; hồ sơ tự xóa sau 24 giờ.</p>}

          <div className="assist">
            <label htmlFor="story">Kể ngắn gọn việc cần làm, trợ lý sẽ điền sẵn giúp bạn</label>
            <div className="assist-row">
              <textarea id="story" value={story} rows={2} maxLength={2000} onChange={(e) => setStory(e.target.value)} />
              <button type="button" disabled={!!busy || !story.trim()} onClick={() => run('Trợ lý đang điền…', () => draft(selected, story))}>Điền sẵn</button>
            </div>
          </div>

          <div className="grid">
            <div className="field wide">
              <label htmlFor="ward">Phường/xã nộp hồ sơ<span className="req" aria-label="bắt buộc">*</span></label>
              <select id="ward" value={wardCode} required onChange={(e) => setWardCode(e.target.value)}>
                <option value="" disabled>Chọn phường/xã…</option>
                {areas.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}
              </select>
              {wardName && <small className="hint">Hồ sơ sẽ gửi đến cán bộ của {wardName}.</small>}
            </div>
            <Fields values={values} setValues={setValues} fields={selected.form} fileFields={selected.fileFields} />
          </div>

          <div className="actions">
            <button type="button" className="link" onClick={() => setSelected(null)}>Quay lại danh sách</button>
            <button type="submit" className="primary" disabled={!!busy}>Gửi hồ sơ</button>
          </div>
        </form>
      )}
    </section>
  )
}
