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
import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowCounterClockwise, CaretLeft, CaretRight, ChatCircleText, FloppyDisk, PaperPlaneTilt, Sparkle, Warning } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { startPolling } from '../../../../lib/polling.js'
import { checkItems, readyToSubmit } from '../../../../lib/draftChecks.js'
import { draftFigures } from '../../../../lib/figures.js'
import { refreshSoCounts } from '../../../../lib/soCounts.js'
import { staffMe } from '../../../../lib/staffMe.js'
import { useBusy } from '../../../../lib/useBusy.js'
import { useNow } from '../../../../lib/useNow.js'
import CheckChips from '../../../../components/so/CheckChips.js'
import AskedBefore from '../../../../components/so/AskedBefore.js'
import DraftFields, { draftBody } from '../../../../components/so/DraftFields.js'
import DraftSkeleton from '../../../../components/so/DraftSkeleton.js'
import DueChip from '../../../../components/so/DueChip.js'
import SourcePanel from '../../../../components/so/SourcePanel.js'
import Exchange, { Situation } from '../../../../components/so/Exchange.js'
import SourceChip from '../../../../components/so/SourceChip.js'
import CycleSteps from '../../../../components/so/CycleSteps.js'
import UnsavedConfirm from '../../../../components/so/UnsavedConfirm.js'
import { neighbours } from '../../../../lib/queueList.js'
import ClarifyPane from './ClarifyPane.js'
import ClassifyPane from './ClassifyPane.js'
import ActionBar from '../../../../components/ui/ActionBar.js'
import ErrorBlock from '../../../../components/ui/ErrorBlock.js'
import { MarkAi } from '../../../../components/paper/Marks.js'
import { reasonText } from '../../../../lib/queue.js'
import { draftTitle } from '../../../../lib/draftTitle.js'

const SERVICE_CODE = /^\d\.\d{6}$/
// The clarification stage has its own pane in place of the draft (DESIGN.md section 5, Clarify pane).
const CLARIFY = ['lam-ro', 'cho-dan']
const WAIT_REFRESH_MS = 5_000

const blankDraft = (row) => ({
  title: draftTitle(row),
  text: '',
  citations: [],
  ...(SERVICE_CODE.test(row.context?.serviceCode ?? '') ? { serviceCode: row.context.serviceCode } : {}),
})

const STATE_NOTE = {
  'cho-duyet': 'Đã trình Lãnh đạo Sở, đang chờ duyệt. Bản này chỉ xem.',
  'da-tra-loi': 'Câu hỏi này đã được trả lời.',
  'da-gop': 'Câu hỏi này đã được gộp vào câu khác.',
}

// What stops a failed check from being submitted, said short enough to sit next to the button it disables.
const CHECK_GAP = { citations: 'thiếu căn cứ hợp lệ', numbers: 'có con số không khớp nguồn', inForce: 'có căn cứ đã hết hiệu lực' }

/** Why "Trình Lãnh đạo Sở" is disabled, in words; '' when it is not. */
function blockedText({ draft, dirty, saved, checks }) {
  const missing = [!draft.title.trim() && 'tiêu đề', !draft.text.trim() && 'câu trả lời'].filter(Boolean)
  if (missing.length) return `Chưa trình được: cần có ${missing.join(' và ')}.`
  if (dirty || !saved || checkItems(checks).length === 0) return 'Chưa trình được: hãy bấm Lưu và kiểm.'
  const gaps = checkItems(checks).filter((c) => !c.ok).map((c) => CHECK_GAP[c.key])
  return gaps.length ? `Chưa trình được: ${gaps.join(', ')}.` : ''
}

/**
 * The figures of the draft under its text, in the answer slip of the desk (DESIGN.md section 5, Cluster pane): one the AI draft
 * holds as it stands carries the AI mark, one the officer typed or changed is plain text.
 */
function DraftFigureRow({ text, aiText }) {
  const labelId = useId()
  const figures = draftFigures(text, aiText)
  return (
    <div className="so-field">
      <span className="so-label" id={labelId}>Con số trong bản nháp</span>
      {figures.length === 0
        ? <p className="so-empty">Bản nháp chưa có con số nào.</p>
        : <ul className="draft-figures" aria-labelledby={labelId}>{figures.map((f) => <li key={f.figure}>{f.ai ? <MarkAi>{f.figure}</MarkAi> : f.figure}</li>)}</ul>}
    </div>
  )
}

/**
 * Screen 9: the question, the AI draft with its checks, the sources beside it, and the three things the specialist can do with it.
 * `embedded` draws it as the answer slip of the desk: no page head and no way back, its buttons at its foot, the figures of the
 * draft under the text, and onDone() in place of going back to the queue once the question moved on; onDone({ inPlace: true })
 * when the slip turned into another pane in place (classified, sent to or back from the clarification stage). onDirty(bool)
 * says whether the officer has typed something not saved yet, here or in the Clarify pane.
 */
export default function Compose({ id, embedded = false, onDone, onDirty }) {
  const router = useRouter()
  const now = useNow()
  const me = staffMe()
  const { busy, error, run, clearError } = useBusy()
  const [row, setRow] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [draft, setDraft] = useState(null)
  const [checks, setChecks] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [saved, setSaved] = useState(false)
  const [fromAi, setFromAi] = useState(false)
  const [aiOff, setAiOff] = useState(false)
  const [aiDrafting, setAiDrafting] = useState(false)
  const [confirmRedo, setConfirmRedo] = useState(false)
  // The last action by name, so "Thử lại" runs this render's version of it and never sends what an earlier one held.
  const [last, setLast] = useState(null)
  // What the officer typed and has not saved: in the draft (touched) or in the Clarify pane's box.
  const [touched, setTouched] = useState(false)
  const [clarifyTyped, setClarifyTyped] = useState(false)
  // Where this question stands in the list the officer came from, read after the first paint (sessionStorage), and the question a
  // "Câu trước" or "Câu sau" waits to open while unsaved text is asked about (DESIGN.md section 5, Drafting head).
  const [near, setNear] = useState(null)
  const [goAsk, setGoAsk] = useState(null)
  useEffect(() => { if (!embedded) setNear(neighbours(id)) }, [id, embedded])
  const openOther = (other) => router.push(`/so/hang-viec?id=${encodeURIComponent(other)}`)
  const goTo = (other) => (other ? (touched || clarifyTyped ? setGoAsk(other) : openOther(other)) : undefined)
  // The title as last read or saved: one that differs was typed, and stays unsaved text after an AI draft, which keeps it.
  const cleanTitle = useRef('')
  const saveButton = useRef(null)
  useEffect(() => {
    onDirty?.(touched || clarifyTyped)
    return () => onDirty?.(false)
  }, [touched, clarifyTyped, onDirty])

  const editable = row?.status === 'dang-soan' && me.isCv

  const draftWithAi = (base) => run('Đang soạn nháp bằng AI…', async () => {
    setLast('draft')
    setAiOff(false)
    setAiDrafting(true)
    try {
      const ai = await api(`/questions/${id}/draft-ai`, { method: 'POST' })
      setDraft({ ...base, text: ai.text, citations: ai.citations })
      setRow((r) => ({ ...r, aiDraft: ai.text }))
      setTouched(base.title !== cleanTitle.current)
      setChecks(ai.checks)
      setFromAi(true)
      setDirty(true)
    } catch (e) {
      // A refusal (another officer drafts it, or it left drafting) says why in the server's words; the model is not off.
      if (e.superseded || e.status === 409) throw e
      // The assistant failing is not the end: the specialist writes the answer by hand from the sources.
      setAiOff(true)
    } finally {
      setAiDrafting(false)
    }
  })

  async function load() {
    setLoadError('')
    try {
      const r = await api(`/questions/${id}`)
      setRow(r)
      setDirty(false)
      setTouched(false)
      if (r.draft) {
        cleanTitle.current = r.draft.title
        setDraft({ title: r.draft.title, text: r.draft.text, citations: r.draft.citations ?? [], ...(r.draft.serviceCode ? { serviceCode: r.draft.serviceCode } : {}) })
        setChecks(r.checks)
        setSaved(true)
        return
      }
      const base = blankDraft(r)
      cleanTitle.current = base.title
      setDraft(base)
      setChecks(null)
      setSaved(false)
      // Only the drafter's question is drafted by itself: opening another officer's never starts the model nor replaces its text.
      if (r.status === 'dang-soan' && me.isCv && r.draftedBy === me.username) draftWithAi(base)
    } catch (e) {
      if (!e.superseded) setLoadError(e.message)
    }
  }
  // Read again only when another question is opened; the actions below call load themselves.
  useEffect(() => { load() }, [id])
  // While the citizen is asked, the open question reads itself again so the reply shows in the pane as it arrives. Only the row
  // is replaced, so the Clarify pane keeps what the officer is typing; a question that left the stage loads in full. A failed
  // read leaves the screen as it is for the next tick to retry.
  useEffect(() => {
    if (row?.status !== 'cho-dan') return undefined
    return startPolling(async () => {
      if (document.visibilityState !== 'visible') return
      const next = await api(`/questions/${id}`)
      if (CLARIFY.includes(next.status)) setRow(next)
      else await load()
    }, WAIT_REFRESH_MS, { immediate: false })
  }, [row?.status, id])

  const edit = (next) => {
    setDraft(next)
    setDirty(true)
    setTouched(true)
  }

  async function persist() {
    const res = await api(`/questions/${id}/draft`, { method: 'PUT', body: draftBody(draft) })
    cleanTitle.current = res.draft.title
    setDraft(res.draft)
    setChecks(res.checks)
    setDirty(false)
    setTouched(false)
    setSaved(true)
    setFromAi(false)
  }

  // The question moved on: back to the queue, or, in the desk, the slip reads it again.
  const leave = () => (embedded ? onDone?.() : router.push('/so/hang-viec'))
  // In the desk, a slip that turned into another pane in place says so, so the focus is not left on a button that is gone.
  const pane = !row ? null : row.status === 'moi' ? 'classify' : CLARIFY.includes(row.status) ? 'clarify' : 'draft'
  const shownPane = useRef(null)
  useEffect(() => {
    if (embedded && shownPane.current && pane && pane !== shownPane.current) onDone?.({ inPlace: true })
    if (pane) shownPane.current = pane
  }, [pane, embedded, onDone])

  const save = () => run('Đang lưu và kiểm…', persist)
  const submit = () => run('Đang trình Lãnh đạo Sở…', async () => {
    await api(`/questions/${id}/submit`, { method: 'POST' })
    refreshSoCounts()
    leave()
  })
  const toClarify = () => run('Đang chuyển sang làm rõ…', async () => {
    // The question leaves drafting, so what is typed so far is kept first.
    if (dirty && draft.text.trim()) await persist()
    try {
      await api(`/questions/${id}/clarify`, { method: 'POST' })
    } catch (e) {
      // The question moved on elsewhere: retrying cannot help, the screen shows where it stands now.
      if (e.status !== 409) throw e
    }
    refreshSoCounts()
    await load()
  })
  // A closed question has nothing left to do here; any other move shows the question in its new state.
  const clarified = (status) => (status === 'da-dong' ? leave() : load())
  const redo = () => {
    setConfirmRedo(false)
    draftWithAi(draft)
  }
  const askRedo = () => (dirty && draft.text.trim() ? setConfirmRedo(true) : draftWithAi(draft))
  const actions = { save, submit, clarify: toClarify, draft: askRedo }
  const perform = (name) => () => {
    setLast(name)
    actions[name]()
  }
  const canSubmit = readyToSubmit({ editable, saved, dirty, checks })
  // A retried submit passes the gate of its button. Text typed since the failure is saved and checked first: the error gives
  // way to the note beside the button, which says so, and the focus goes to "Lưu và kiểm".
  const retry = () => {
    if (last !== 'submit' || canSubmit) return actions[last]?.()
    clearError()
    saveButton.current?.focus()
  }
  const noteId = useId()

  if (loadError && embedded) return <ErrorBlock message="Không tải được câu hỏi này." kept="Câu hỏi và bản nháp vẫn được lưu trên máy chủ." onRetry={load} />
  if (loadError) {
    return (
      <div className="so-page">
        <h1>Soạn trả lời</h1>
        <ErrorBlock message="Không tải được câu hỏi này." kept="Câu hỏi và bản nháp vẫn được lưu trên máy chủ." onRetry={load} />
        <p><Link className="btn" href="/so/hang-viec">Về hàng việc</Link></p>
      </div>
    )
  }
  if (!row || !draft) return embedded ? <div aria-busy="true"><DraftSkeleton /></div> : <div className="so-page" aria-busy="true"><h1>Soạn trả lời</h1><DraftSkeleton /></div>

  const blocked = canSubmit ? '' : blockedText({ draft, dirty, saved, checks })
  const clarifyButton = <button type="button" className="btn" disabled={Boolean(busy)} onClick={perform('clarify')}><ChatCircleText aria-hidden="true" />Cần làm rõ</button>
  const redoButton = <button type="button" className="btn btn-ghost" disabled={Boolean(busy)} onClick={askRedo}><ArrowCounterClockwise aria-hidden="true" />Soạn lại</button>
  const Heading = embedded ? 'h3' : 'h2'
  // In the desk the buttons sit at the foot of the slip; the drafting screen keeps them in the bar at the bottom of the window.
  const Bar = embedded ? 'div' : ActionBar
  // The text the AI wrote first, so the slip can tell the figures it holds from those the officer typed.
  const aiText = row.aiDraft ?? null
  return (
    <div className={embedded ? 'so-slip' : 'so-page'}>
      {!embedded && <header className="so-head so-subhero">
        <div>
          <Link className="so-back" href="/so/hang-viec"><CaretLeft aria-hidden="true" />Hàng việc</Link>
          <h1>{CLARIFY.includes(row.status) ? 'Làm rõ với người dân' : 'Soạn trả lời'}</h1>
          {/* The Clarify pane carries the code and the deadline itself. */}
          {!CLARIFY.includes(row.status) && <p className="so-sub"><span className="so-code">{row.code}</span> <DueChip dueAt={row.dueAt} now={now} /> {row.status !== 'moi' && <SourceChip source={row.source} />}</p>}
        </div>
        <div className="so-subhero-side">
          <CycleSteps status={row.status} />
          {near && (
            <nav className="so-step-nav" aria-label="Câu trong danh sách hàng việc">
              <button type="button" className="btn btn-sm" aria-disabled={!near.prev} onClick={() => goTo(near.prev)}><CaretLeft aria-hidden="true" />Câu trước</button>
              <span className="so-step-pos">Câu {near.index}/{near.total}</span>
              <button type="button" className="btn btn-sm" aria-disabled={!near.next} onClick={() => goTo(near.next)}>Câu sau<CaretRight aria-hidden="true" /></button>
            </nav>
          )}
        </div>
      </header>}
      {goAsk && <UnsavedConfirm onDiscard={() => openOther(goAsk)} onKeep={() => setGoAsk(null)} />}

      {row.status === 'moi' ? (
        <ClassifyPane row={row} canAct={me.isCv} embedded={embedded} onDone={(action) => (action === 'draft' || action === 'clarify' ? load() : leave())} />
      ) : CLARIFY.includes(row.status) ? (
        <ClarifyPane row={row} me={me} onChanged={clarified} onDirty={setClarifyTyped} />
      ) : (
        <div className="so-cq">
          <div className="so-compose">
            <section className="card so-main" aria-labelledby="h-question" aria-busy={Boolean(busy)}>
              {embedded && <p className="so-sub"><span className="so-code">{row.code}</span> <DueChip dueAt={row.dueAt} now={now} /> <SourceChip source={row.source} /></p>}
              <p className="so-label">Câu hỏi</p>
              <Heading id="h-question" className="so-question">{row.question}</Heading>
              {row.ruleSuggested === false && <p className="so-note">Chưa đề xuất được quy tắc từ câu trả lời này</p>}
              {reasonText(row.context.reason) && <p className="so-note">Lý do chuyển lên: {reasonText(row.context.reason)}</p>}
              <AskedBefore askedBefore={row.askedBefore} />
              {row.returnReason && <p className="so-banner" role="status"><Warning aria-hidden="true" />Lãnh đạo Sở trả về: {row.returnReason}</p>}
              {STATE_NOTE[row.status] && <p className="so-banner" role="status">{STATE_NOTE[row.status]}</p>}
              {row.precheck && <Situation precheck={row.precheck} facts={row.facts} />}
              {(row.messages.length > 0 || (!row.precheck && row.facts?.length > 0)) && <Exchange messages={row.messages} facts={row.precheck ? [] : row.facts} title="Trao đổi với người dân" />}
              <div className="so-chips-row">
                {fromAi && <span className="chip" data-tone="warn"><Sparkle aria-hidden="true" />Bản nháp AI</span>}
                <CheckChips checks={checks} />
              </div>
              {/* A fixed sentence: the reason the model failed means nothing to the specialist, the way forward does. */}
              {aiOff && <p className="so-note" role="status"><span className="chip" data-tone="warn"><Warning aria-hidden="true" />Không có nháp AI</span>Trợ lý AI đang tạm dừng. Hãy tự soạn từ nguồn.</p>}
              <div role="status" className="so-note">{busy}</div>
              <DraftFields draft={draft} onChange={edit} readOnly={!editable} loading={aiDrafting}
                afterText={embedded && <DraftFigureRow text={draft.text} aiText={aiText} />} />
              {editable && (
                <>
                  {/* Below 640px the bar keeps only the two buttons that finish the draft; the other two wait here. */}
                  <div className="so-actions-row so-card-more">{clarifyButton}{redoButton}</div>
                  <Bar {...(embedded ? { className: 'so-slip-bar' } : { always: true })}>
                    <div className="so-actbar">
                      {error && <ErrorBlock message={error} kept="Phần bạn đang soạn vẫn còn trên màn hình." onRetry={retry} />}
                      {confirmRedo && (
                        <p className="so-actbar-confirm" role="status">
                          Soạn lại sẽ thay phần bạn đang sửa.
                          <button type="button" className="btn btn-sm" onClick={redo}>Soạn lại</button>
                          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setConfirmRedo(false)}>Giữ bản đang sửa</button>
                        </p>
                      )}
                      <div className="so-actions-row so-actbar-row">
                        <span className="so-actbar-more">{clarifyButton}{redoButton}</span>
                        <button type="button" ref={saveButton} className="btn" disabled={Boolean(busy) || !dirty || !draft.title.trim() || !draft.text.trim()} onClick={perform('save')}><FloppyDisk aria-hidden="true" />Lưu và kiểm</button>
                        {blocked && <p id={noteId} className="so-actbar-note">{blocked}</p>}
                        <button type="button" className="btn btn-primary so-push" disabled={Boolean(busy) || !canSubmit} aria-describedby={blocked ? noteId : undefined} onClick={perform('submit')}><PaperPlaneTilt aria-hidden="true" />Trình Lãnh đạo Sở</button>
                      </div>
                    </div>
                  </Bar>
                </>
              )}
              {!editable && error && <ErrorBlock message={error} kept="Phần bạn đang soạn vẫn còn trên màn hình." onRetry={retry} />}
            </section>
            <SourcePanel citations={draft.citations} draftText={draft.text} loading={aiDrafting} />
          </div>
        </div>
      )}
    </div>
  )
}
