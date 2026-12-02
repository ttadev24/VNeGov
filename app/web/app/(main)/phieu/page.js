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
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Warning } from '@phosphor-icons/react'
import { publicApi } from '../../../lib/api.js'
import { useBusy } from '../../../lib/useBusy.js'
import { useFoldsOpenOnPrint } from '../../../lib/useFoldsOpenOnPrint.js'
import { addPaper, fillsForm, formBody, namedExtras, rememberSheet, rememberedProcedure, rememberedSheet, sheetBody } from '../../../lib/paperSession.js'
import { progressText, sourceText } from '../../../lib/checklistView.js'
import ProgressRing from '../../../components/checklist/ProgressRing.js'
import ChecklistItems from '../../../components/checklist/ChecklistItems.js'
import ChecklistAside from '../../../components/checklist/ChecklistAside.js'
import NextStep from '../../../components/checklist/NextStep.js'
import KeepSheet from '../../../components/checklist/KeepSheet.js'
import { useLargeText } from '../../../components/LargeTextContext.js'
import LargeChecklist from '../../../components/large/LargeChecklist.js'
import Precheck from '../../../components/precheck/Precheck.js'

const enc = encodeURIComponent

export default function ChecklistPage() {
  const large = useLargeText()
  const router = useRouter()
  const { busy, error, run } = useBusy()
  const [start, setStart] = useState(null) // { ma, thuTuc } from the address; null until it is read
  const [sheet, setSheet] = useState(null) // { code, checklist } as the server computed it
  const [file, setFile] = useState(null) // { serviceCode, first } or { serviceCode, opened }: a procedure with an approved form and rules is a pre-check file
  const [name, setName] = useState('')
  const [prefilling, setPrefilling] = useState(false)
  const [prefilled, setPrefilled] = useState(false) // a confirmed value lands in this sheet's form; read from this tab's sessionStorage after mount
  const created = useRef(false) // StrictMode runs effects twice; one visit makes one sheet
  useFoldsOpenOnPrint()

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    setStart({ ma: params.get('ma'), thuTuc: params.get('thu-tuc') })
  }, [])

  const patch = (code, body) => publicApi(`/checklists/${enc(code)}`, { method: 'PATCH', body })

  // One code serves the whole life of a sheet: a procedure this tab already made a sheet for updates that sheet with the answers
  // and papers held now, and only a procedure with none (or a sheet that expired) makes a new one. Values read from papers travel
  // in the body of these calls only.
  async function sync(serviceCode, code) {
    let found = null
    if (code) {
      const { serviceCode: _, ...changes } = sheetBody(serviceCode)
      found = await patch(code, changes).catch((e) => { if (e.status !== 404) throw e; return null })
    }
    found ??= await publicApi('/checklists', { method: 'POST', body: sheetBody(serviceCode) })
    rememberSheet({ serviceCode, code: found.code })
    setSheet(found)
    if (found.code !== start?.ma) router.replace(`/phieu?ma=${found.code}`)
  }

  async function open() {
    const { ma, thuTuc } = start
    await run('Đang mở phiếu…', async () => {
      if (ma) {
        // A saved pre-check file opens as it was saved. Any other code: a code this tab made updates its sheet, so coming back
        // (Back after confirming a paper in Hỏi đáp) shows the new papers; a code from elsewhere (a mailed link, another device)
        // is only read: opening it never changes the sheet.
        const own = rememberedProcedure(ma)
        const found = await publicApi(`/checklists/${enc(ma)}`).catch((e) => { if (own && e.status === 404) return null; throw e })
        if (found?.precheck) return setFile({ serviceCode: found.checklist.serviceCode, opened: found })
        return own ? sync(own, ma) : setSheet(found)
      }
      // The check stores nothing: it only says whether the procedure has a form and rules to check by.
      const first = await publicApi(`/precheck/${enc(thuTuc)}/check`, { method: 'POST', body: {} })
      if (first.precheck) return setFile({ serviceCode: thuTuc, first })
      return sync(thuTuc, rememberedSheet(thuTuc))
    })
  }

  // Opening a code only reads it; acting on it (a tick, a photo of a paper) makes it this tab's sheet for its procedure, so the
  // way back from Hỏi đáp ("?thu-tuc=") finds this sheet instead of starting a second one with another code.
  const adopt = (found) => rememberSheet({ serviceCode: found.checklist.serviceCode, code: found.code })
  const leave = () => adopt(sheet)

  // A change of the sheet itself: the server answers with the sheet as it is now.
  const change = (label, body) => run(label, async () => {
    const changed = await patch(sheet.code, body)
    adopt(changed)
    setSheet(changed)
  })
  const tick = (key) => change('Đang cập nhật phiếu…', { tick: [key] })
  const untick = (key) => change('Đang cập nhật phiếu…', { untick: [key] })
  const markSeen = () => change('Đang cập nhật phiếu…', { seen: true })
  // Resolves { sent: true }; rejects with the server's own message, which the component shows next to its form.
  const sendMail = (email) => publicApi(`/checklists/${enc(sheet.code)}/email`, { method: 'POST', body: { email } })

  useEffect(() => {
    if (!start || created.current || !(start.ma || start.thuTuc)) return
    created.current = true
    open()
  }, [start])

  const serviceCode = sheet?.checklist.serviceCode
  useEffect(() => { setPrefilled(fillsForm(sheet?.checklist.formFields)) }, [sheet])
  useEffect(() => {
    if (!serviceCode) return
    publicApi('/services').then((list) => setName(list.find((s) => s.code === serviceCode)?.name ?? ''), () => setName(''))
  }, [serviceCode])

  async function prefill() {
    setPrefilling(true)
    await run('Đang tạo tờ khai…', async () => {
      const pdf = await publicApi(`/forms/${enc(serviceCode)}/prefill`, { method: 'POST', body: { values: formBody(sheet.checklist.formFields) } })
      const url = URL.createObjectURL(pdf)
      const link = Object.assign(document.createElement('a'), { href: url, download: `to-khai-${serviceCode}.pdf` })
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      addPaper({ docType: 'to-khai', source: 'tai-xuong' })
      // The form joins the same sheet as a paper, so the screen, the QR and the printout agree.
      await sync(serviceCode, sheet.code)
    })
    setPrefilling(false)
  }

  if (!start) return <div className="check-page" aria-busy="true"><div className="skeleton check-skeleton" /></div>

  if (!start.ma && !start.thuTuc) {
    return (
      <div className="check-page">
        <h1>Phiếu chuẩn bị hồ sơ</h1>
        <p className="check-empty">Bạn chưa có phiếu nào ở đây. Chọn một thủ tục để lập phiếu, hoặc nhập mã phiếu đã có.</p>
        <form className="check-open" action="/phieu" method="get">
          <label htmlFor="ma">Mã phiếu</label>
          <input id="ma" name="ma" placeholder="PCB-XXXX-XX" autoComplete="off" required />
          <button type="submit" className="btn">Mở phiếu</button>
        </form>
        <Link className="btn btn-primary" href="/thu-tuc">Chọn thủ tục</Link>
      </div>
    )
  }

  if (file) return <Precheck serviceCode={file.serviceCode} name={(file.opened ?? file.first).precheck.name} first={file.first} opened={file.opened} />

  if (!sheet) {
    return (
      <div className="check-page" aria-busy={Boolean(busy)}>
        <h1>Phiếu chuẩn bị hồ sơ</h1>
        {busy && <p role="status">{busy}</p>}
        {busy && <div className="skeleton check-skeleton" />}
        {error && !busy && (
          <div className="check-error" role="alert">
            <p>{error}</p>
            <div className="check-error-actions">
              <button type="button" className="btn" onClick={open}>Thử lại</button>
              <Link className="btn btn-ghost" href="/thu-tuc">Chọn thủ tục</Link>
            </div>
          </div>
        )}
      </div>
    )
  }

  // The server names a generic paper only by its type; its printed title stays in this tab.
  const view = { ...sheet.checklist, extraPapers: namedExtras(sheet.checklist.extraPapers) }
  const complete = view.requiredTotal > 0 && view.requiredDone >= view.requiredTotal

  if (large) {
    return <LargeChecklist view={view} name={name} code={sheet.code} serviceCode={serviceCode} speech={sheet.speech} expiresAt={sheet.expiresAt} canEmail={Boolean(sheet.canEmail)} onPrefill={prefill} prefilling={prefilling} prefilled={prefilled} onTick={tick} onUntick={untick} onSeen={markSeen} onSend={sendMail} onLeave={leave} error={error} busy={busy} />
  }

  return (
    <div className="check-page">
      <header className="check-head">
        <ProgressRing done={view.requiredDone} total={view.requiredTotal} />
        <div>
          <p className="check-kicker">Phiếu chuẩn bị</p>
          <h1>{name || 'Hồ sơ cần chuẩn bị'}</h1>
          <p className="check-promise">Phiếu chỉ để chuẩn bị, không thay hồ sơ nộp.</p>
          {sheet.precheck === null && <p className="check-promise">Thủ tục này chưa có tờ khai và quy tắc đã duyệt nên chỉ có danh sách giấy tờ.</p>}
          <span className="chip" data-tone={complete ? 'ok' : 'warn'}>{progressText(view)}</span>
        </div>
      </header>

      {error && <p className="check-error" role="alert">{error}</p>}
      {busy && <p className="check-status" role="status">{busy}</p>}

      {view.notes.length > 0 && (
        <section className="check-notes" aria-labelledby="check-notes-label">
          <p className="check-label" id="check-notes-label">Lưu ý</p>
          <ul>{view.notes.map((n) => <li key={n.text}>{n.text}</li>)}</ul>
        </section>
      )}

      <NextStep next={view.next} serviceCode={serviceCode} portalUrl={view.portalUrl} onPrefill={prefill} onTick={tick} onSeen={markSeen} onLeave={leave} prefilling={prefilling} prefilled={prefilled} busy={Boolean(busy)} />

      {view.issues.length > 0 && (
        <section className="check-issues" aria-labelledby="check-issues-title">
          <h2 id="check-issues-title"><Warning aria-hidden="true" weight="fill" />Cần xem lại</h2>
          <ul>
            {view.issues.map((issue) => (
              <li key={issue.text} data-seen={issue.seen ? '' : undefined}>
                {issue.text}{issue.seen && <span className="check-issue-seen"> (đã xem lại)</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="check-grid">
        <div className="check-main">
          <ChecklistItems items={view.items} serviceCode={serviceCode} onPrefill={prefill} onTick={tick} onUntick={untick} onLeave={leave} prefilling={prefilling} prefilled={prefilled} busy={Boolean(busy)} />
          {view.extraPapers?.length > 0 && (
            <section className="check-extra" aria-labelledby="check-extra-title">
              <h2 id="check-extra-title">Giấy bạn đã thêm</h2>
              <p>Phiếu chưa tính các giấy này vì thủ tục chưa cần chúng theo những gì bạn đã trả lời.</p>
              <ul>{view.extraPapers.map((p) => <li key={`${p.docType}:${p.source}`}><b>{p.name}</b><span className="check-detail">{sourceText(p.source)}</span></li>)}</ul>
            </section>
          )}
          {view.missingFacts.length > 0 && (
            <p className="check-more">Phiếu có thể cần thêm giấy tuỳ hoàn cảnh của bạn. <Link href="/hoi-dap">Hỏi đáp</Link> sẽ hỏi lại các điểm còn thiếu.</p>
          )}
        </div>
        <div className="check-side">
          <ChecklistAside checklist={view} />
          <KeepSheet code={sheet.code} expiresAt={sheet.expiresAt} canEmail={Boolean(sheet.canEmail)} onSend={sendMail} busy={Boolean(busy)} />
        </div>
      </div>
    </div>
  )
}
