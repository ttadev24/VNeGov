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
import { ArrowUp, Check, ListChecks, MagnifyingGlass, PencilSimple, SealCheck } from '@phosphor-icons/react'
import { publicApi } from '../../../lib/api.js'
import { startPolling } from '../../../lib/polling.js'
import { citationHref, fmtDateTime } from '../../../lib/helpers.js'
import { createPlayer } from '../../../lib/player.js'
import { readMode, shouldAutoRead } from '../../../lib/autoRead.js'
import MicButton from '../../../components/MicButton.js'
import ReadAloud from '../../../components/ReadAloud.js'
import { useLargeText } from '../../../components/LargeTextContext.js'
import LargeTrack from '../../../components/large/LargeTrack.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import ErrorBlock from '../../../components/ui/ErrorBlock.js'
import CiteLink from '../../../components/ui/CiteLink.js'
import Disclosure from '../../../components/answer/Disclosure.js'
import { useLawLabels } from '../../../lib/useLawLabels.js'

const REFRESH_MS = 30_000
const MAX_REPLY = 1000
const STEP_LABEL = { 'da-gui': 'Đã gửi', soan: 'Chuyên viên Sở đang soạn', duyet: 'Lãnh đạo Sở duyệt', 'da-tra-loi': 'Đã trả lời' }
const STEP_ICON = { 'da-gui': Check, soan: PencilSimple, duyet: SealCheck, 'da-tra-loi': Check }

// The step the question stands at: the first not done, or none once the answer is out.
const currentStep = (steps) => steps.find((s) => !s.done)?.key ?? null

// A cited article opens its page; a source outside /id/ is named only.
function Citation({ c, labels }) {
  const href = citationHref(c.uri)
  if (href?.startsWith('/id/law/')) return <CiteLink slug={href.slice('/id/law/'.length)} labels={labels} />
  if (href) return <Link className="cite-link" href={href} prefetch={false}>{c.label}</Link>
  return <span className="chip">{c.label}</span>
}

function Steps({ view }) {
  const now = currentStep(view.steps)
  return (
    <ol className="step-path" aria-label="Tiến độ câu hỏi">
      {view.steps.map((s, i) => {
        const Icon = STEP_ICON[s.key]
        const state = s.done ? 'done' : s.key === now ? 'now' : 'todo'
        return (
          <li key={s.key} className="step-path__item" data-state={state} aria-current={state === 'now' ? 'step' : undefined}>
            <span className="step-path__seal" aria-hidden="true">{s.done || state === 'now' ? <Icon weight="bold" /> : i + 1}</span>
            <span className="step-path__name">{STEP_LABEL[s.key]}</span>
            <span className="step-path__state">
              {s.done && s.at ? fmtDateTime(s.at) : ''}
              {state === 'now' && s.key === 'soan' && view.dueAt ? `Dự kiến trả lời trước ${fmtDateTime(view.dueAt)}` : ''}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export default function TrackPage() {
  const large = useLargeText()
  const labels = useLawLabels()
  const [code, setCode] = useState('')
  const [shown, setShown] = useState(null) // { code, n }: the code being tracked; n makes a second look-up of the same code run again
  const [view, setView] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [micNote, setMicNote] = useState('')
  const [speak, setSpeak] = useState(false)
  const [reading, setReading] = useState(null)
  const player = useRef(null)
  const getPlayer = () => (player.current ??= createPlayer())

  useEffect(() => {
    publicApi('/voice').then((v) => setSpeak(Boolean(v.speak)), () => setSpeak(false))
    const ma = new URLSearchParams(location.search).get('ma')
    if (ma) {
      setCode(ma)
      setShown({ code: ma, n: 0 })
    }
    return () => { player.current?.close(); player.current = null }
  }, [])

  // The page refreshes itself while it is open, so a question the department just answered shows without a reload.
  useEffect(() => {
    if (!shown) return undefined
    let first = true
    return startPolling(async () => {
      try {
        const next = await publicApi(`/questions/${encodeURIComponent(shown.code)}`)
        setView(next)
        setError('')
      } catch (e) {
        // A wrong code is told once; a later refresh that fails keeps what is on the screen.
        if (first) { setView(null); setError(e.message) }
        throw e
      } finally {
        first = false
        setLoading(false)
      }
    }, REFRESH_MS)
  }, [shown])

  function lookUp(e) {
    e?.preventDefault()
    const next = code.trim()
    if (!next) return
    setLoading(true)
    setError('')
    setView(null)
    setShown({ code: next, n: Date.now() })
    history.replaceState(null, '', `${location.pathname}?ma=${encodeURIComponent(next)}`)
  }

  async function reply(e) {
    e?.preventDefault()
    const body = text.trim()
    if (!body || sending) return
    setSending(true)
    setError('')
    try {
      setView(await publicApi(`/questions/${encodeURIComponent(view.code)}/reply`, { method: 'POST', body: { text: body } }))
      setText('')
      setMicNote('')
    } catch (err) {
      setError(err.message)
    }
    setSending(false)
  }

  function startReading() {
    const p = getPlayer()
    p.unlock()
    setReading({ state: 'preparing', index: null, notes: {} })
    p.play(view.answer.speech, {
      sentence: (i) => setReading((r) => r && { ...r, index: i }),
      skip: (i, note) => setReading((r) => r && { ...r, notes: { ...r.notes, [i]: note } }),
      state: (s) => setReading((r) => r && { ...r, state: s }),
    })
  }

  // The large-text mode reads the answer of the Sở by itself once, unless automatic reading was turned off.
  const autoRead = useRef(null)
  useEffect(() => {
    const code = view?.code
    if (!large || !speak || !view?.answer?.speech?.length || autoRead.current === code) return
    autoRead.current = code
    if (shouldAutoRead(readMode('always'), false)) startReading()
  }, [large, speak, view?.code, view?.answer])

  const askedMore = view?.status === 'cho-dan' ? [...view.messages].reverse().find((m) => m.from === 'so') : null
  const answer = view?.answer

  const answerPanel = answer && (
    <div className="card track-answer" role="region" aria-label="Câu trả lời của Sở">
      <p className="track-approved">
        <span className="chip" data-tone="ok"><SealCheck weight="fill" aria-hidden="true" />Đã được Lãnh đạo Sở duyệt</span>
        <span className="track-meta">{answer.approverLabel}{answer.approvedAt ? `, ${fmtDateTime(answer.approvedAt)}` : ''}</span>
      </p>
      {speak && answer.speech?.length
        ? <ReadAloud text={answer.text} speech={answer.speech} reading={reading} className="track-text" onRead={startReading} onPause={() => getPlayer().pause()} onResume={() => getPlayer().resume()} onStop={() => getPlayer().stop()} />
        : <p className="track-text">{answer.text}</p>}
      {answer.citations.length > 0 && (
        <Disclosure title="Căn cứ pháp lý" count={answer.citations.length}>
          <ul className="track-cites" aria-label="Căn cứ">
            {answer.citations.map((c) => <li key={c.id ?? c.uri}><Citation c={c} labels={labels} /></li>)}
          </ul>
        </Disclosure>
      )}
      {answer.serviceCode && (
        <div><Link className="btn btn-primary" href={`/phieu?thu-tuc=${encodeURIComponent(answer.serviceCode)}`}><ListChecks aria-hidden="true" />Lập phiếu chuẩn bị</Link></div>
      )}
      <p className="track-meta">Câu trả lời này đã vào kho tri thức, người sau hỏi sẽ nhận ngay.</p>
    </div>
  )

  if (large) {
    const leave = () => { player.current?.stop(); setView(null); setShown(null); setError(''); setReading(null); history.replaceState(null, '', location.pathname) }
    return (
      <LargeTrack view={view} steps={view && <Steps view={view} />} answerPanel={answerPanel} askedMore={askedMore} error={error} loading={loading} onReset={leave}
        lookup={{ code, setCode, submit: lookUp }}
        reply={{ text, setText, submit: reply, sending, note: micNote, setNote: setMicNote, onHeard: (heard) => setText(heard.slice(0, MAX_REPLY)), max: MAX_REPLY }} />
    )
  }

  // A failed look-up leaves the code in its box; a failed reply leaves the typed answer in its box.
  const errorBlock = error && <ErrorBlock message={error} kept={view ? 'Câu trả lời của bạn vẫn còn trong ô.' : 'Mã bạn nhập vẫn còn trong ô.'} onRetry={view ? reply : lookUp} />

  return (
    <section className="track-page" aria-labelledby="h-track">
      <h1 id="h-track">Theo dõi câu hỏi</h1>
      <p className="track-lead">Nhập mã bạn nhận khi gửi câu hỏi cho Sở. Không cần đăng nhập.</p>

      {!view && (
        <form className="track-form" onSubmit={lookUp}>
          <label htmlFor="code">Mã theo dõi</label>
          <div className="track-line">
            <input id="code" className="mono" value={code} maxLength={20} autoComplete="off" autoCapitalize="characters" placeholder="HD-4F9K-2M7Q" required onChange={(e) => setCode(e.target.value)} />
            <button type="submit" className="btn btn-primary" disabled={loading || !code.trim()}><MagnifyingGlass aria-hidden="true" />Xem tiến độ</button>
          </div>
        </form>
      )}
      {loading && <div aria-busy="true" aria-label="Đang tìm câu hỏi"><Skeleton lines={3} /></div>}
      {!view && errorBlock}

      {view && (
        <>
          <div className="card track-question">
            <span className="track-meta">Mã theo dõi</span>
            <b className="mono track-code">{view.code}</b>
            <p>{view.question}</p>
          </div>

          <Steps view={view} />

          {askedMore && (
            <form className="card track-more" onSubmit={reply}>
              <h2>Chuyên viên hỏi thêm</h2>
              <p>{askedMore.text}</p>
              <label htmlFor="reply">Trả lời chuyên viên</label>
              <div className="track-line">
                <input id="reply" value={text} maxLength={MAX_REPLY} autoComplete="off" required onChange={(e) => setText(e.target.value)} />
                <MicButton disabled={sending} onStatus={setMicNote} onText={(heard) => setText(heard.slice(0, MAX_REPLY))} />
                <button type="submit" className="btn btn-primary" disabled={sending || !text.trim()}><ArrowUp aria-hidden="true" />Gửi</button>
              </div>
              {micNote && <p className="mic-note" role="status">{micNote}</p>}
            </form>
          )}
          {errorBlock}

          {answerPanel}

          {view.messages.length > 0 && !askedMore && (
            <section className="track-thread" aria-labelledby="h-thread">
              <h2 id="h-thread">Trao đổi với Sở</h2>
              <ul aria-labelledby="h-thread">
                {view.messages.map((m, i) => <li key={i}><b>{m.from === 'so' ? 'Sở' : 'Bạn'}</b><p>{m.text}</p></li>)}
              </ul>
            </section>
          )}
        </>
      )}
    </section>
  )
}
