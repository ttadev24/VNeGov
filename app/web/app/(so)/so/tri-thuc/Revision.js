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
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CaretLeft, FloppyDisk, PaperPlaneTilt, Warning } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { refreshSoCounts } from '../../../../lib/soCounts.js'
import { staffMe } from '../../../../lib/staffMe.js'
import { useBusy } from '../../../../lib/useBusy.js'
import DraftFields, { draftBody } from '../../../../components/so/DraftFields.js'
import SourcePanel from '../../../../components/so/SourcePanel.js'
import ActionBar from '../../../../components/ui/ActionBar.js'
import ErrorBlock from '../../../../components/ui/ErrorBlock.js'
import Skeleton from '../../../../components/ui/Skeleton.js'

const EDITABLE = ['nhap', 'tra-ve']
const STATE_NOTE = { 'cho-duyet': 'Đã trình Lãnh đạo Sở, đang chờ duyệt. Bản này chỉ xem.', 'da-duyet': 'Bản này đã được duyệt.' }

const fromBody = (body) => ({ title: body?.title ?? '', text: body?.text ?? '', citations: body?.citations ?? [], ...(body?.serviceCode ? { serviceCode: body.serviceCode } : {}) })

/** Editing a revision of a knowledge item (the draft that "Soạn bản cập nhật" opens): same fields and sources as an answer, sent over /api/drafts. */
export default function Revision({ id }) {
  const router = useRouter()
  const me = staffMe()
  const [problems, setProblems] = useState([])
  const { busy, error, run } = useBusy((e) => setProblems(e.errors ?? []))
  const [row, setRow] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [draft, setDraft] = useState(null)
  const [dirty, setDirty] = useState(false)

  const load = useCallback(async () => {
    setLoadError('')
    try {
      // GET /api/drafts lists them all; there is no single-draft route.
      const found = (await api('/drafts')).find((d) => d.id === id)
      if (!found) throw new Error('Không tìm thấy bản thảo này')
      setRow(found)
      setDraft(fromBody(found.body))
      setDirty(false)
    } catch (e) {
      if (!e.superseded) setLoadError(e.message)
    }
  }, [id])
  useEffect(() => { load() }, [load])

  async function persist() {
    const saved = await api(`/drafts/${id}`, { method: 'PUT', body: { body: draftBody(draft) } })
    setRow(saved)
    setDraft(fromBody(saved.body))
    setDirty(false)
  }
  // The last action, so an error can offer "Thử lại" for exactly that action.
  const [last, setLast] = useState(null)
  const again = (fn) => () => { setLast(() => fn); fn() }
  const save = () => run('Đang lưu…', async () => {
    setProblems([])
    await persist()
  })
  const submit = () => run('Đang trình Lãnh đạo Sở…', async () => {
    setProblems([])
    if (dirty) await persist()
    await api(`/drafts/${id}/submit`, { method: 'POST' })
    refreshSoCounts()
    router.push('/so/tri-thuc')
  })

  if (loadError) {
    return (
      <div className="so-page">
        <h1>Soạn bản cập nhật</h1>
        <ErrorBlock message="Không tải được bản thảo này." kept="Bản thảo vẫn được lưu trên máy chủ." onRetry={load} />
        <p><Link className="btn" href="/so/tri-thuc">Về kho tri thức</Link></p>
      </div>
    )
  }
  if (!row || !draft) return <div className="so-page" aria-busy="true"><h1>Soạn bản cập nhật</h1><Skeleton lines={1} height={320} /></div>
  if (row.kind !== 'tri-thuc') {
    return <div className="so-page"><h1>Soạn bản cập nhật</h1><p className="so-banner">Bản thảo này là {row.kind === 'quy-tac' ? 'bộ quy tắc' : 'thủ tục'}, soạn trong <Link href="/thiet-ke">Xưởng</Link>.</p></div>
  }

  const editable = EDITABLE.includes(row.status) && me.isCv
  const complete = draft.title.trim() && draft.text.trim()
  return (
    <div className="so-page">
      <header className="so-head">
        <div>
          <Link className="so-back" href="/so/tri-thuc"><CaretLeft aria-hidden="true" />Kho tri thức</Link>
          <h1>Soạn bản cập nhật</h1>
          <p className="so-sub">Thay mục <span className="so-code">{row.ref}</span>. Khi được duyệt, mục mới nhận mã tri thức mới và mục cũ chuyển sang "Đã thay".</p>
        </div>
      </header>
      <div className="so-cq">
        <div className="so-compose">
          <section className="card so-main" aria-label="Bản cập nhật" aria-busy={Boolean(busy)}>
            {row.returnReason && <p className="so-banner" role="status"><Warning aria-hidden="true" />Lãnh đạo Sở trả về: {row.returnReason}</p>}
            {STATE_NOTE[row.status] && <p className="so-banner" role="status">{STATE_NOTE[row.status]}</p>}
            <DraftFields draft={draft} onChange={(next) => { setDraft(next); setDirty(true) }} readOnly={!editable} />
            {error && (
              <ErrorBlock message={error} kept="Phần bạn đang soạn vẫn còn trên màn hình." onRetry={() => last?.()}>
                {problems.length > 0 && <ul>{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
              </ErrorBlock>
            )}
            <div role="status" className="so-note">{busy}</div>
            {editable && (
              <ActionBar always>
                <div className="so-actions-row">
                  <button type="button" className="btn" disabled={Boolean(busy) || !dirty || !complete} onClick={again(save)}><FloppyDisk aria-hidden="true" />Lưu nháp</button>
                  <button type="button" className="btn btn-primary so-push" disabled={Boolean(busy) || !complete} onClick={again(submit)}><PaperPlaneTilt aria-hidden="true" />Trình Lãnh đạo Sở</button>
                </div>
              </ActionBar>
            )}
          </section>
          <SourcePanel citations={draft.citations} draftText={draft.text} />
        </div>
      </div>
    </div>
  )
}
