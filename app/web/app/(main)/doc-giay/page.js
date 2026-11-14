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
import { ArrowClockwise, Camera, FileArrowUp, Lock, Warning } from '@phosphor-icons/react'
import { publicApi } from '../../../lib/api.js'
import { useBusy } from '../../../lib/useBusy.js'
import { addPaper, nextSource } from '../../../lib/paperSession.js'
import PaperViewer from '../../../components/paper/PaperViewer.js'
import FieldList from '../../../components/paper/FieldList.js'
import ConfirmBar, { TypeQuestion } from '../../../components/paper/ConfirmBar.js'
import ProcedurePick from '../../../components/paper/ProcedurePick.js'

const FILE_TYPES = 'image/jpeg,image/png,image/webp,application/pdf'

export default function ReadPaperPage() {
  const router = useRouter()
  const [down, setDown] = useState(false) // the reading service is off: the page offers the other way
  const { busy, error, run } = useBusy((e) => setDown(e.status === 503))
  const [code, setCode] = useState(null) // the procedure the sheet is for, from ?thu-tuc=; null until the address is read, '' when it names none
  const [services, setServices] = useState(null) // the published procedures; null while loading, { error } when they could not be read
  const [chosen, setChosen] = useState('') // with no ?thu-tuc=, the procedure the citizen picks for the paper
  const [photo, setPhoto] = useState(null) // { url, file } of the chosen file; url is the photo itself, null for a PDF (its pages come back as pictures)
  const [paper, setPaper] = useState(null) // { docType, name, fields, pages } as the server read it
  const [values, setValues] = useState({})
  const [answer, setAnswer] = useState(null) // 'yes' | 'no' to "is this the kind of paper"
  const cameraInput = useRef(null)
  const fileInput = useRef(null)
  const cameraButton = useRef(null)
  const urlRef = useRef(null)
  const wantsCamera = useRef(false) // ?chup=1: the person came from "Chụp" and wants the camera first

  useEffect(() => {
    const thuTuc = new URLSearchParams(location.search).get('thu-tuc')
    wantsCamera.current = new URLSearchParams(location.search).get('chup') === '1'
    setCode(thuTuc && /^[\w.-]{1,40}$/.test(thuTuc) ? thuTuc : '')
    // The object URL holds the photo in memory: let it go when the person leaves.
    return () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current) }
  }, [])

  useEffect(() => {
    if (code === null || !wantsCamera.current) return
    wantsCamera.current = false
    // A browser may refuse to open a file picker without a tap on this page; then the focused camera button is one Enter or tap away.
    cameraButton.current?.focus()
    cameraInput.current?.click()
  }, [code])

  // With a procedure the list names it; without one it is what the citizen picks from after the reading.
  const loadServices = () => {
    setServices(null)
    publicApi('/services').then(setServices, (e) => setServices({ error: e.message }))
  }
  useEffect(loadServices, [])
  const service = code && Array.isArray(services) ? services.find((s) => s.code === code) ?? null : null

  const reset = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    urlRef.current = null
    setPhoto(null)
    setPaper(null)
    setValues({})
    setAnswer(null)
    setChosen('')
    setDown(false)
  }

  async function read(file) {
    const expected = [...new Set((service?.documentsRequired ?? []).map((d) => d.docType).filter((t) => t && t !== 'to-khai'))]
    const number = nextSource().slice('anh-'.length)
    const query = new URLSearchParams({ ...(code && { thuTuc: code }), anh: number, ...(expected.length && { loai: expected.join(',') }) })
    await run('Đang đọc giấy tờ…', async () => {
      setDown(false)
      const result = await publicApi(`/papers/read?${query}`, { method: 'POST', body: file, headers: { 'Content-Type': file.type } })
      setPaper({ docType: result.docType, name: result.name, fields: result.fields, pages: result.pages })
      setValues(Object.fromEntries(result.fields.map((f) => [f.id, f.value])))
    })
  }

  function choose(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    reset()
    const url = file.type === 'application/pdf' ? null : URL.createObjectURL(file)
    urlRef.current = url
    setPhoto({ url, file })
    read(file)
  }

  const target = code || chosen
  function confirm() {
    addPaper({ docType: paper.docType, source: nextSource(), fields: paper.fields.map((f) => ({ id: f.id, value: values[f.id] ?? '' })) })
    router.push(`/phieu?thu-tuc=${encodeURIComponent(target)}`)
  }

  // A photo is drawn from its own object URL; each page of a PDF from the small picture the reader sent back.
  const sheets = photo?.url
    ? [{ src: photo.url, page: paper?.pages[0] ?? null }]
    : (paper?.pages ?? []).filter((p) => p.preview).map((p) => ({ src: p.preview, page: p }))
  const original = Object.fromEntries((paper?.fields ?? []).map((f) => [f.id, f.value]))
  // Without a procedure there is no sheet yet to go back to: the way back is Hỏi đáp, where the paper buttons are.
  const back = code ? <Link className="btn btn-ghost" href={`/phieu?thu-tuc=${encodeURIComponent(code)}`}>Về phiếu chuẩn bị</Link> : <Link className="btn btn-ghost" href="/hoi-dap">Về Hỏi đáp</Link>

  if (code === null) return <div className="paper-page" aria-busy="true"><div className="skeleton paper-skeleton" /></div>

  return (
    <div className="paper-page">
      <header className="paper-head">
        <h1>Đọc giấy tờ</h1>
        {service && <p className="paper-sub">Cho thủ tục: {service.name}</p>}
      </header>

      <input ref={cameraInput} type="file" accept={FILE_TYPES} capture="environment" hidden onChange={choose} />
      <input ref={fileInput} type="file" accept={FILE_TYPES} hidden onChange={choose} />

      {!photo && (
        <section className="paper-pick" aria-label="Chọn ảnh giấy tờ">
          <p>Chụp ảnh hoặc chọn tệp giấy tờ. Máy khoanh những chỗ đọc được để bạn kiểm tra.</p>
          <p className="paper-note"><Lock aria-hidden="true" />Ảnh chỉ dùng trong phiên này, tự xoá khi bạn rời trang, không lưu vào hệ thống.</p>
          <div className="paper-pick-actions">
            <button ref={cameraButton} type="button" className="btn btn-primary" onClick={() => cameraInput.current?.click()}><Camera aria-hidden="true" />Chụp ảnh</button>
            <button type="button" className="btn" onClick={() => fileInput.current?.click()}><FileArrowUp aria-hidden="true" />Chọn tệp từ máy</button>
            {back}
          </div>
          <p className="paper-hint">Nhận ảnh JPEG, PNG, WebP hoặc tệp PDF dưới 10 MB.</p>
        </section>
      )}

      {photo && (
        <div className="paper-grid" aria-busy={Boolean(busy)}>
          {sheets.length > 0 && <PaperViewer sheets={sheets} fields={paper?.fields ?? []} />}

          <div className="paper-side">
            {busy && <p className="paper-status" role="status">{busy}</p>}
            {busy && <div className="skeleton paper-skeleton" />}

            {error && !busy && (
              <div className="paper-error" role="alert">
                <p><Warning aria-hidden="true" />{down ? 'Chưa đọc được giấy tờ lúc này vì dịch vụ đọc ảnh đang tắt.' : error} Tệp của bạn vẫn còn trên máy, chưa lưu ở đâu.</p>
                {down && <span className="chip" data-tone="warn">Dịch vụ đọc ảnh đang tắt</span>}
                <div className="paper-error-actions">
                  <button type="button" className="btn" onClick={() => read(photo.file)}><ArrowClockwise aria-hidden="true" />Thử lại</button>
                  <button type="button" className="btn btn-ghost" onClick={reset}>Chọn tệp khác</button>
                  {back}
                </div>
              </div>
            )}

            {paper && (
              <>
                <TypeQuestion name={paper.name} answer={answer} onAnswer={setAnswer} />
                {answer === 'no' && (
                  <div className="paper-wrong" role="status">
                    <p>Máy nhận nhầm loại giấy. Hãy chụp lại cho rõ, đủ bốn góc, hoặc chọn tệp khác.</p>
                    <button type="button" className="btn" onClick={reset}>Chọn tệp khác</button>
                  </div>
                )}
                {answer === 'yes' && (
                  <>
                    <h2 className="paper-h2">Máy đọc được</h2>
                    <FieldList fields={paper.fields} values={values} original={original} onChange={(id, v) => setValues((cur) => ({ ...cur, [id]: v }))} />
                    {!code && <ProcedurePick services={services} docType={paper.docType} value={chosen} onChange={setChosen} onRetry={loadServices} />}
                  </>
                )}
                <ConfirmBar ready={answer === 'yes' && Boolean(target)} onConfirm={confirm} extra={<button type="button" className="btn btn-ghost" onClick={reset}>Tệp khác</button>} />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
