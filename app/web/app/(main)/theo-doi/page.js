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
import { ArrowCounterClockwise, Copy, ListChecks, MagnifyingGlass, SealCheck } from '@phosphor-icons/react'
import { publicApi } from '../../../lib/api.js'
import { startPolling } from '../../../lib/polling.js'
import { citationHref, fmtDateTime } from '../../../lib/helpers.js'
import { createPlayer } from '../../../lib/player.js'
import { readMode, shouldAutoRead } from '../../../lib/autoRead.js'
import { isEnded, refreshMs, trackNews } from '../../../lib/trackView.js'
import { forgetCodes, recentCodes, rememberCode } from '../../../lib/recentCodes.js'
import ReadAloud from '../../../components/ReadAloud.js'
import { useLargeText } from '../../../components/LargeTextContext.js'
import LargeTrack from '../../../components/large/LargeTrack.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import ErrorBlock from '../../../components/ui/ErrorBlock.js'
import CiteLink from '../../../components/ui/CiteLink.js'
import Disclosure from '../../../components/answer/Disclosure.js'
import HolderCard, { MAX_REPLY } from '../../../components/track/HolderCard.js'
import TrackSteps from '../../../components/track/TrackSteps.js'
import TrackThread from '../../../components/track/TrackThread.js'
import TrackMail from '../../../components/track/TrackMail.js'
import RecentCodes from '../../../components/track/RecentCodes.js'
import { useLawLabels } from '../../../lib/useLawLabels.js'

const questionPath = (code) => `/questions/${encodeURIComponent(code)}`
// The day the question was sent, which the list of recent codes shows.
const sentAt = (view) => view.steps?.find((s) => s.key === 'da-gui')?.at

// A cited article opens its page; a source outside /id/ is named only.
function Citation({ c, labels }) {
  const href = citationHref(c.uri)
  if (href?.startsWith('/id/law/')) return <CiteLink slug={href.slice('/id/law/'.length)} labels={labels} />
  if (href) return <Link className="cite-link" href={href} prefetch={false}>{c.label}</Link>
  return <span className="chip">{c.label}</span>
}

// The code, with "Sao chép mã"; the copy is said next to the button.
function CodeLine({ code, onLeave }) {
  const [copied, setCopied] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied('Đã sao chép mã.')
    } catch {
      setCopied('Trình duyệt không cho sao chép; hãy chép mã bằng tay.')
    }
  }
  return (
    <div className="track-code-line">
      <span className="track-meta">Mã theo dõi</span>
      <b className="mono track-code">{code}</b>
      <button type="button" className="btn btn-sm" onClick={copy}><Copy aria-hidden="true" />Sao chép mã</button>
      <button type="button" className="btn btn-sm btn-ghost" onClick={onLeave}><ArrowCounterClockwise aria-hidden="true" />Xem mã khác</button>
      <span className="track-meta" role="status">{copied}</span>
    </div>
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
  const [hidden, setHidden] = useState(false)
  const [news, setNews] = useState('')
  const [recent, setRecent] = useState([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [replyError, setReplyError] = useState(null) // { message, retry, body }: the holder card's last send that failed
  const [micNote, setMicNote] = useState('')
  const [speak, setSpeak] = useState(false)
  const [reading, setReading] = useState(null) // { of: 'answer' | 'ask', state, index, notes }: what is read aloud, and how far
  const player = useRef(null)
  const getPlayer = () => (player.current ??= createPlayer())
  // The view on screen, for the news of the next load; stamp grows with every change the citizen makes, so a refresh that left
  // before it came back is dropped instead of painting the older view over the newer one.
  const current = useRef(null)
  const stamp = useRef(0)
  const remembered = useRef('')
  // One answer at a time from the holder card: a second tap on a choice while the first is on its way sends nothing.
  const answering = useRef(false)
  const holderHeading = useRef(null)
  const replyBox = useRef(null)

  function apply(next) {
    const said = trackNews(current.current, next)
    current.current = next
    // Emptied first, so the same sentence twice in a row (a second lone message) is still read out.
    if (said) {
      setNews('')
      setTimeout(() => setNews(said), 100)
    }
    setView(next)
  }

  // Asks the server again for the question on screen; nothing happens if another code was opened meanwhile.
  async function refresh() {
    const on = current.current?.code
    if (!on) return
    const mine = stamp.current
    const next = await publicApi(questionPath(on))
    if (stamp.current === mine && current.current?.code === next.code) apply(next)
  }

  useEffect(() => {
    publicApi('/voice').then((v) => setSpeak(Boolean(v.speak)), () => setSpeak(false))
    setRecent(recentCodes())
    const ma = new URLSearchParams(location.search).get('ma')
    if (ma) open(ma)
    // A hidden tab stops asking; coming back asks at once, then every 5 seconds again.
    const onVisibility = () => {
      setHidden(document.hidden)
      if (!document.hidden && current.current && !isEnded(current.current)) refresh().catch(() => { /* the next refresh tries again */ })
    }
    onVisibility()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      player.current?.close()
      player.current = null
    }
  }, [])

  // The first load of a code runs even in a hidden tab. A wrong code is told once and not asked again.
  useEffect(() => {
    if (!shown) return undefined
    let live = true
    const mine = stamp.current
    publicApi(questionPath(shown.code)).then(
      (next) => {
        if (!live) return
        setLoading(false)
        if (stamp.current !== mine) return
        apply(next)
        setError('')
        if (remembered.current !== next.code) {
          remembered.current = next.code
          rememberCode(next.code, sentAt(next))
        }
      },
      (e) => {
        if (!live) return
        setLoading(false)
        setError(e.message)
        setShown(null)
      },
    )
    return () => { live = false }
  }, [shown])

  // While the question is open and the tab in view, the page asks again every 5 seconds, so a message or the answer shows by itself.
  const every = view ? refreshMs(view, hidden) : null
  useEffect(() => {
    if (!shown || every === null) return undefined
    return startPolling(refresh, every, { immediate: false })
  }, [shown, every])

  function open(next) {
    setCode(next)
    setLoading(true)
    setError('')
    setView(null)
    current.current = null
    setReplyError(null)
    setText('')
    setShown({ code: next, n: Date.now() })
    history.replaceState(null, '', `${location.pathname}?ma=${encodeURIComponent(next)}`)
  }

  function lookUp(e) {
    e?.preventDefault()
    const next = code.trim()
    if (next) open(next)
  }

  function leave() {
    player.current?.stop()
    setView(null)
    current.current = null
    setShown(null)
    setError('')
    setReading(null)
    setReplyError(null)
    setNews('')
    setRecent(recentCodes())
    history.replaceState(null, '', location.pathname)
  }

  // Sends a message ({ text } or { choice }, never both); null once sent, { message, retry } when not. A 409 means the question
  // moved on elsewhere: the page reads it again and says so, instead of offering to try again.
  async function post(body) {
    setSending(true)
    try {
      const next = await publicApi(`${questionPath(view.code)}/reply`, { method: 'POST', body })
      stamp.current += 1
      apply(next)
      return null
    } catch (e) {
      if (e.status === 409) {
        stamp.current += 1
        refresh().catch(() => { /* the next refresh tries again */ })
      }
      return { message: e.message, retry: e.status !== 400 && e.status !== 409 }
    } finally {
      setSending(false)
    }
  }

  async function answer(body) {
    if (answering.current) return
    answering.current = true
    try {
      const failed = await post(body)
      setReplyError(failed && { ...failed, body })
      if (failed) return
      if (body.text) { setText(''); setMicNote('') }
      // The box and the choices are gone once the answer is in: the focus goes to the sentence that now says who holds the question.
      requestAnimationFrame(() => holderHeading.current?.focus())
    } finally {
      answering.current = false
    }
  }

  function sendText() {
    const typed = text.trim()
    if (typed) answer({ text: typed })
  }

  // The Sở asked while the citizen was writing in the exchange: what they wrote moves to the holder card's box, the one box now.
  function handOver(written) {
    if (written) setText((had) => (had.trim() ? `${had.trim()} ${written}` : written).slice(0, MAX_REPLY))
    requestAnimationFrame(() => replyBox.current?.focus())
  }

  async function mail(method, email) {
    try {
      const next = await publicApi(`${questionPath(view.code)}/email`, { method, ...(email && { body: { email } }) })
      stamp.current += 1
      apply(next)
      return null
    } catch (e) {
      return { message: e.message }
    }
  }

  // One player for the answer and, in Chữ lớn, the Sở's question: starting one stops the other.
  function startReading(speech = view.answer.speech, of = 'answer') {
    const p = getPlayer()
    p.unlock()
    setReading({ of, state: 'preparing', index: null, notes: {} })
    p.play(speech, {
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

  // Each new question of the Sở is read once in the same way: the code with the question's text marks it as read.
  const autoReadAsk = useRef(null)
  useEffect(() => {
    const speech = view?.ask?.speech
    if (!large || !speak || !speech?.length) return
    const asked = `${view.code}\n${view.ask.text}`
    if (autoReadAsk.current === asked) return
    autoReadAsk.current = asked
    if (shouldAutoRead(readMode('always'), false)) startReading(speech, 'ask')
  }, [large, speak, view?.code, view?.ask?.text])

  const reply = {
    text, setText, sendText, choose: (value) => answer({ choice: value }), sending, error: replyError,
    retry: () => replyError && answer(replyError.body), note: micNote, setNote: setMicNote, headingRef: holderHeading, boxRef: replyBox,
  }
  const answered = view?.answer

  // "Lập phiếu chuẩn bị" carries the procedure only: the public view of a question does not hand out its facts.
  const answerPanel = answered && (
    <div className="card track-answer" role="region" aria-label="Câu trả lời của Sở">
      <p className="track-approved">
        <span className="chip" data-tone="ok"><SealCheck weight="fill" aria-hidden="true" />Đã được Lãnh đạo Sở duyệt</span>
        <span className="track-meta">{answered.approverLabel}{answered.approvedAt ? `, ${fmtDateTime(answered.approvedAt)}` : ''}</span>
      </p>
      {speak && answered.speech?.length
        ? <ReadAloud text={answered.text} speech={answered.speech} reading={reading?.of === 'answer' ? reading : null} className="track-text" onRead={() => startReading()} onPause={() => getPlayer().pause()} onResume={() => getPlayer().resume()} onStop={() => getPlayer().stop()} />
        : <p className="track-text">{answered.text}</p>}
      {answered.citations.length > 0 && (
        <Disclosure title="Căn cứ pháp lý" count={answered.citations.length}>
          <ul className="track-cites" aria-label="Căn cứ">
            {answered.citations.map((c) => <li key={c.id ?? c.uri}><Citation c={c} labels={labels} /></li>)}
          </ul>
        </Disclosure>
      )}
      {answered.serviceCode && (
        <div><Link className="btn btn-primary" href={`/phieu?thu-tuc=${encodeURIComponent(answered.serviceCode)}`}><ListChecks aria-hidden="true" />Lập phiếu chuẩn bị</Link></div>
      )}
      <p className="track-meta">Câu trả lời này đã vào kho tri thức, người sau hỏi sẽ nhận ngay.</p>
    </div>
  )

  // One polite region for what changed between two loads: the Sở's new messages and a change of holder, each said once.
  const status = <p className="visually-hidden" role="status">{news}</p>
  const recentList = <RecentCodes codes={recent} onOpen={open} onForget={() => { forgetCodes(); setRecent([]) }} />

  if (large) {
    const askSpeech = speak && view?.ask?.speech?.length ? view.ask.speech : null
    const askReader = askSpeech && {
      speech: askSpeech, reading: reading?.of === 'ask' ? reading : null, onRead: () => startReading(askSpeech, 'ask'),
      onPause: () => getPlayer().pause(), onResume: () => getPlayer().resume(), onStop: () => getPlayer().stop(),
    }
    return (
      <>
        {status}
        <LargeTrack view={view} answerPanel={answerPanel} recent={!loading && recentList} error={error} loading={loading} onReset={leave}
          lookup={{ code, setCode, submit: lookUp }} reply={reply} askReader={askReader} stopReading={() => player.current?.stop()}
          thread={{ send: (typed) => post({ text: typed }), sending, onHandOver: handOver }} mail={mail} />
      </>
    )
  }

  return (
    <section className="track-page" aria-labelledby="h-track">
      {status}
      <h1 id="h-track">Theo dõi câu hỏi</h1>

      {!view && (
        <>
          <p className="track-lead">Nhập mã bạn nhận khi gửi câu hỏi cho Sở. Không cần đăng nhập.</p>
          <form className="track-form" onSubmit={lookUp}>
            <label htmlFor="code">Mã theo dõi</label>
            <div className="track-line">
              <input id="code" className="mono" value={code} maxLength={20} autoComplete="off" autoCapitalize="characters" placeholder="HD-4F9K-2M7Q" required onChange={(e) => setCode(e.target.value)} />
              <button type="submit" className="btn btn-primary" disabled={loading || !code.trim()}><MagnifyingGlass aria-hidden="true" />Xem tiến độ</button>
            </div>
          </form>
          {loading && <div aria-busy="true" aria-label="Đang tìm câu hỏi"><Skeleton lines={3} /></div>}
          {error && <ErrorBlock message={error} kept="Mã bạn nhập vẫn còn trong ô." onRetry={lookUp} />}
          {!loading && recentList}
        </>
      )}

      {view && (
        <>
          <div className="track-question">
            <CodeLine code={view.code} onLeave={leave} />
            <p>{view.question}</p>
          </div>
          <HolderCard view={view} reply={reply} />
          <TrackSteps view={view} />
          {answerPanel}
          <TrackThread view={view} send={(typed) => post({ text: typed })} sending={sending} onHandOver={handOver} />
          <TrackMail view={view} mail={mail} />
        </>
      )}
    </section>
  )
}
