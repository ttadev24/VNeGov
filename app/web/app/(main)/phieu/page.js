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
import { addPaper, confirmed, fieldIds, valuesFor } from '../../../lib/paperSession.js'
import { progressText, withConfirmed } from '../../../lib/checklistView.js'
import ProgressRing from '../../../components/checklist/ProgressRing.js'
import ChecklistItems from '../../../components/checklist/ChecklistItems.js'
import ChecklistAside from '../../../components/checklist/ChecklistAside.js'

const PORTAL_URL = 'https://dichvucong.gov.vn'
const enc = encodeURIComponent

export default function ChecklistPage() {
  const router = useRouter()
  const { busy, error, run } = useBusy()
  const [start, setStart] = useState(null) // { ma, thuTuc } from the address; null until it is read
  const [sheet, setSheet] = useState(null) // { code, checklist } as the server computed it
  const [papers, setPapers] = useState([]) // [{ docType, source }] of this tab: laid over the sheet
  const [name, setName] = useState('')
  const [prefilling, setPrefilling] = useState(false)
  const created = useRef(false) // StrictMode runs effects twice; one visit makes one sheet

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    setStart({ ma: params.get('ma'), thuTuc: params.get('thu-tuc') })
  }, [])

  async function open() {
    const { ma, thuTuc } = start
    await run('Đang mở phiếu…', async () => {
      if (ma) {
        setSheet(await publicApi(`/checklists/${enc(ma)}`))
      } else {
        // facts stay empty: this page does not know the answers of the conversation, and the sheet then lists what may be needed.
        const made = await publicApi('/checklists', { method: 'POST', body: { serviceCode: thuTuc, facts: {}, confirmed: confirmed() } })
        setSheet(made)
        router.replace(`/phieu?ma=${made.code}`)
      }
      setPapers(confirmed())
    })
  }

  useEffect(() => {
    if (!start || created.current || !(start.ma || start.thuTuc)) return
    created.current = true
    open()
  }, [start])

  const serviceCode = sheet?.checklist.serviceCode
  useEffect(() => {
    if (!serviceCode) return
    publicApi('/services').then((list) => setName(list.find((s) => s.code === serviceCode)?.name ?? ''), () => setName(''))
  }, [serviceCode])

  async function prefill() {
    setPrefilling(true)
    await run('Đang tạo tờ khai…', async () => {
      const pdf = await publicApi(`/forms/${enc(serviceCode)}/prefill`, { method: 'POST', body: { values: valuesFor(fieldIds()) } })
      const url = URL.createObjectURL(pdf)
      const link = Object.assign(document.createElement('a'), { href: url, download: `to-khai-${serviceCode}.pdf` })
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      addPaper({ docType: 'to-khai', source: 'tai-xuong' })
      setPapers(confirmed())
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

  const view = withConfirmed(sheet.checklist, papers)
  const complete = view.requiredTotal > 0 && view.requiredDone >= view.requiredTotal

  return (
    <div className="check-page">
      <header className="check-head">
        <ProgressRing done={view.requiredDone} total={view.requiredTotal} />
        <div>
          <p className="check-kicker">Phiếu chuẩn bị</p>
          <h1>{name || 'Hồ sơ cần chuẩn bị'}</h1>
          <span className="chip" data-tone={complete ? 'ok' : 'warn'}>{progressText(view)}</span>
        </div>
      </header>

      {error && <p className="check-error" role="alert">{error}</p>}
      {busy && <p className="check-status" role="status">{busy}</p>}

      <div className="check-grid">
        <div className="check-main">
          <ChecklistItems items={view.items} onPrefill={prefill} prefilling={prefilling} />
          {view.notes.length > 0 && (
            <ul className="check-notes" aria-label="Lưu ý">
              {view.notes.map((n) => <li key={n.text}>{n.text}</li>)}
            </ul>
          )}
          {view.missingFacts.length > 0 && (
            <p className="check-more">Phiếu có thể cần thêm giấy tuỳ hoàn cảnh của bạn. <Link href="/hoi-dap">Hỏi đáp</Link> sẽ hỏi lại các điểm còn thiếu.</p>
          )}
          <div className="check-actions">
            <a className="btn btn-primary" href={PORTAL_URL} target="_blank" rel="noopener noreferrer"><ArrowSquareOut aria-hidden="true" />Nộp trên Cổng Dịch vụ công<span className="sr-only"> (mở trang mới)</span></a>
            <Link className="btn" href={`/doc-giay?thu-tuc=${enc(serviceCode)}`}><FilePlus aria-hidden="true" />Thêm ảnh giấy tờ</Link>
            <button type="button" className="btn btn-ghost" onClick={() => window.print()}><Printer aria-hidden="true" />In phiếu</button>
          </div>
        </div>
        <ChecklistAside checklist={view} code={sheet.code} />
      </div>
    </div>
  )
}
