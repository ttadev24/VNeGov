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
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CaretLeft, Check, FloppyDisk, PaperPlaneTilt, Plus, Warning } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { formatDay, todayVN } from '../../../../lib/asOf.js'
import { citeHref, citeLabel } from '../../../../lib/checklistView.js'
import { addCitation, articleCitation } from '../../../../lib/draftCitations.js'
import { readArticles, waitNote } from '../../../../lib/mappedArticles.js'
import { useLawLabels } from '../../../../lib/useLawLabels.js'
import { refreshSoCounts } from '../../../../lib/soCounts.js'
import { staffMe } from '../../../../lib/staffMe.js'
import { useBusy } from '../../../../lib/useBusy.js'
import DraftFields, { draftBody } from '../../../../components/so/DraftFields.js'
import DraftSkeleton from '../../../../components/so/DraftSkeleton.js'
import SourcePanel from '../../../../components/so/SourcePanel.js'
import ActionBar from '../../../../components/ui/ActionBar.js'
import ErrorBlock from '../../../../components/ui/ErrorBlock.js'
import Skeleton from '../../../../components/ui/Skeleton.js'

const EDITABLE = ['nhap', 'tra-ve']
// A row of «Điều đối chiếu»: its border and padding, the 44px link, the line of its first day and the chip of an article
// still waiting for that day, which is what a mapped article of the next law is until then.
const MAPPED_ROW_PX = 123
const STATE_NOTE = { 'cho-duyet': 'Đã trình Lãnh đạo Sở, đang chờ duyệt. Bản này chỉ xem.', 'da-duyet': 'Bản này đã được duyệt.' }

const fromBody = (body) => ({ title: body?.title ?? '', text: body?.text ?? '', citations: body?.citations ?? [], ...(body?.serviceCode ? { serviceCode: body.serviceCode } : {}) })

/**
 * "Điều đối chiếu": the articles the old basis became, each with the day it applies from and a button that cites it. Nothing is
 * cited until the officer presses. `ids` are well-formed article ids; one the store does not hold is not listed.
 */
function MappedArticles({ ids, citations, busy, onAdd }) {
  const labels = useLawLabels()
  const [found, setFound] = useState(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  // The ids as one text: the list is a new array on every drawing of the page.
  const wanted = ids.join(',')
  useEffect(() => {
    if (!wanted) return undefined
    let live = true
    setFailed(false)
    readArticles(wanted.split(',')).then(
      (read) => { if (live) setFound(read) },
      (e) => {
        console.error('The mapped articles could not be read', e)
        if (live) setFailed(true)
      },
    )
    return () => { live = false }
  }, [wanted, attempt])

  if (failed) return <ErrorBlock message="Không đọc được điều đối chiếu." kept="Bản thảo vẫn như cũ." onRetry={() => setAttempt((n) => n + 1)} />
  if (!wanted) return null
  // One bar for each article, the height of its row, so the form below does not move when they arrive.
  if (!found) {
    return (
      <section className="so-mapped" aria-busy="true" aria-labelledby="h-mapped">
        <h2 id="h-mapped">Điều đối chiếu</h2>
        <div className="so-sk-list"><Skeleton lines={wanted.split(',').length} height={MAPPED_ROW_PX} /></div>
      </section>
    )
  }
  if (!found.length) return null
  const today = todayVN()
  return (
    <section className="so-mapped" aria-labelledby="h-mapped">
      <h2 id="h-mapped">Điều đối chiếu</h2>
      <ul>
        {found.map(({ id, from }) => {
          const label = citeLabel(id, labels)
          const citation = articleCitation(id, label)
          const cited = citations.some((c) => c.id === citation.id)
          const note = waitNote(from, today)
          const nameId = `mapped-${id.replace('/', '-')}`
          return (
            <li key={id}>
              <div>
                {/* A new tab: leaving the page would drop what is typed and not yet saved. */}
                <a id={nameId} className="cite-link" href={citeHref(id)} target="_blank" rel="noreferrer">{label}</a>
                {from && <span>Hiệu lực từ {formatDay(from)}</span>}
                {note && <span className="chip" data-tone="warn"><Warning aria-hidden="true" />{note}</span>}
              </div>
              {onAdd && (
                // Off but still focusable, so the focus stays on the button that was just pressed.
                <button type="button" className="btn" disabled={busy} aria-disabled={cited || undefined} aria-describedby={nameId} onClick={() => !cited && onAdd({ ...citation, uri: '' })}>
                  {cited ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
                  {cited ? 'Đã thêm vào căn cứ' : 'Thêm vào căn cứ'}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Editing a revision of a knowledge item (the draft that "Soạn bản cập nhật" opens): same fields and sources as an answer, sent over /api/drafts. */
export default function Revision({ id, articles = [] }) {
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
  if (!row || !draft) return <div className="so-page" aria-busy="true"><h1>Soạn bản cập nhật</h1><DraftSkeleton /></div>
  if (row.kind !== 'tri-thuc') {
    return <div className="so-page"><h1>Soạn bản cập nhật</h1><p className="so-banner">Bản thảo này là {row.kind === 'quy-tac' ? 'bộ quy tắc' : 'thủ tục'}, soạn trong <Link href="/thiet-ke">Xưởng</Link>.</p></div>
  }

  const editable = EDITABLE.includes(row.status) && me.isCv
  const complete = draft.title.trim() && draft.text.trim()
  const change = (next) => {
    setDraft(next)
    setDirty(true)
  }
  const cite = (citation) => change({ ...draft, citations: addCitation(draft.citations, citation) })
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
            <MappedArticles ids={articles} citations={draft.citations} busy={Boolean(busy)} onAdd={editable ? cite : null} />
            <DraftFields draft={draft} onChange={change} readOnly={!editable} />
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
