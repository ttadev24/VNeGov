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
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowSquareOut, FilePlus, Printer } from '@phosphor-icons/react'
import { publicApi } from '../../../lib/api.js'
import { useBusy } from '../../../lib/useBusy.js'
import { addPaper, checklistBody, fillsForm, formBody, namedExtras, rememberSheet, rememberedSheet } from '../../../lib/paperSession.js'
import { progressText, sourceText } from '../../../lib/checklistView.js'
import ProgressRing from '../../../components/checklist/ProgressRing.js'
import ChecklistItems from '../../../components/checklist/ChecklistItems.js'
import ChecklistAside from '../../../components/checklist/ChecklistAside.js'
import { useLargeText } from '../../../components/LargeTextContext.js'
import LargeChecklist from '../../../components/large/LargeChecklist.js'
import ActionBar from '../../../components/ui/ActionBar.js'

const enc = encodeURIComponent

export default function ChecklistPage() {
  const large = useLargeText()
  const router = useRouter()
  const { busy, error, run } = useBusy()
  const [start, setStart] = useState(null) // { ma, thuTuc } from the address; null until it is read
  const [sheet, setSheet] = useState(null) // { code, checklist } as the server computed it
  const [name, setName] = useState('')
  const [prefilling, setPrefilling] = useState(false)
  const [prefilled, setPrefilled] = useState(false) // a confirmed value lands in this sheet's form; read from this tab's sessionStorage after mount
  const created = useRef(false) // StrictMode runs effects twice; one visit makes one sheet

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    setStart({ ma: params.get('ma'), thuTuc: params.get('thu-tuc') })
  }, [])

  // The answers and the ward settled in Hỏi đáp go with the request, so the sheet does not ask again what the person already said.
  const make = (serviceCode) => publicApi('/checklists', { method: 'POST', body: checklistBody(serviceCode) })

  async function open() {
    const { ma, thuTuc } = start
    await run('Đang mở phiếu…', async () => {
      if (ma) {
        setSheet(await publicApi(`/checklists/${enc(ma)}`))
        return
      }
      // Coming back to the same procedure with the same papers reopens this tab's sheet instead of making another.
      const earlier = rememberedSheet(thuTuc)
      const reused = earlier && await publicApi(`/checklists/${enc(earlier)}`).catch(() => null)
      const found = reused || await make(thuTuc)
      rememberSheet({ serviceCode: thuTuc, code: found.code })
      setSheet(found)
      router.replace(`/phieu?ma=${found.code}`)
    })
  }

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
      // The server holds the papers of a sheet, so the sheet is made again with the form in it: the screen, the QR and the printout then agree.
      const made = await make(serviceCode)
      rememberSheet({ serviceCode, code: made.code })
      setSheet(made)
      router.replace(`/phieu?ma=${made.code}`)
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
    return <LargeChecklist view={view} name={name} code={sheet.code} serviceCode={serviceCode} speech={sheet.speech} onPrefill={prefill} prefilling={prefilling} prefilled={prefilled} error={error} busy={busy} />
  }

  return (
    <div className="check-page">
      <header className="check-head">
        <ProgressRing done={view.requiredDone} total={view.requiredTotal} />
        <div>
          <p className="check-kicker">Phiếu chuẩn bị</p>
          <h1>{name || 'Hồ sơ cần chuẩn bị'}</h1>
          <p className="check-promise">Phiếu chỉ để chuẩn bị, không thay hồ sơ nộp.</p>
          <span className="chip" data-tone={complete ? 'ok' : 'warn'}>{progressText(view)}</span>
        </div>
      </header>

      {/* Above the papers: the portal is where the sheet leads, so on a wide screen it is in the first view (on a phone the bar holds it). */}
      <div className="check-actions">
        {view.portalUrl && <ActionBar><a className="btn btn-primary" href={view.portalUrl} target="_blank" rel="noopener noreferrer"><ArrowSquareOut aria-hidden="true" />Nộp trên Cổng Dịch vụ công<span className="sr-only"> (mở trang mới)</span></a></ActionBar>}
        <Link className="btn" href={`/hoi-dap?dinh-kem=1&thu-tuc=${enc(serviceCode)}`}><FilePlus aria-hidden="true" />Thêm ảnh giấy tờ</Link>
        <button type="button" className="btn btn-ghost" onClick={() => window.print()}><Printer aria-hidden="true" />In phiếu</button>
      </div>

      {error && <p className="check-error" role="alert">{error}</p>}
      {busy && <p className="check-status" role="status">{busy}</p>}

      <div className="check-grid">
        <div className="check-main">
          <ChecklistItems items={view.items} onPrefill={prefill} prefilling={prefilling} prefilled={prefilled} />
          {view.notes.length > 0 && (
            <ul className="check-notes" aria-label="Lưu ý">
              {view.notes.map((n) => <li key={n.text}>{n.text}</li>)}
            </ul>
          )}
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
          {!view.portalUrl && <p className="check-more">Hãy tra cứu thủ tục này trên Cổng Dịch vụ công để nộp hồ sơ.</p>}
        </div>
        <ChecklistAside checklist={view} code={sheet.code} />
      </div>
    </div>
  )
}
