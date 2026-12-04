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
import { House, Info, ListChecks, MagnifyingGlass, SealCheck, X } from '@phosphor-icons/react'
import { publicApi } from '../../../lib/api.js'
import { startPolling } from '../../../lib/polling.js'
import { citationHref, fmtDateTime } from '../../../lib/helpers.js'
import { createPlayer } from '../../../lib/player.js'
import { readMode, shouldAutoRead } from '../../../lib/autoRead.js'
import { codeKind, isEnded, refreshMs, trackNews } from '../../../lib/trackView.js'
import { forgetCodes, recentCodes, rememberCode } from '../../../lib/recentCodes.js'
import { MAIL_NOTE } from '../../../lib/askParam.js'
import ReadAloud from '../../../components/ReadAloud.js'
import { useLargeText } from '../../../components/LargeTextContext.js'
import LargeTrack from '../../../components/large/LargeTrack.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import ErrorBlock from '../../../components/ui/ErrorBlock.js'
import CiteLink from '../../../components/ui/CiteLink.js'
import Disclosure from '../../../components/answer/Disclosure.js'
import TrackStart from '../../../components/track/TrackStart.js'
import HolderCard, { MAX_REPLY, RoleCards } from '../../../components/track/HolderCard.js'
import TrackDossier from '../../../components/track/TrackDossier.js'
import TrackTimeline from '../../../components/track/TrackTimeline.js'
import FileTrack from '../../../components/track/FileTrack.js'
import TrackMail from '../../../components/track/TrackMail.js'
import RecentCodes from '../../../components/track/RecentCodes.js'
import { useConfirm } from '../../../components/ui/ConfirmDialog.js'
import { useWide } from '../../../lib/useWide.js'
import { useLawLabels } from '../../../lib/useLawLabels.js'

const questionPath = (code) => `/questions/${encodeURIComponent(code)}`
// The day the question was sent, which the list of recent codes shows.
const sentAt = (view) => view.steps?.find((s) => s.key === 'da-gui')?.at
// What a confirm dialog the citizen cancelled hands back to the box that asked: nothing was sent, nothing is said.
const CANCELLED = { cancelled: true }
const WRONG_CODE = 'Mã bắt đầu bằng HD- hoặc PCB-'
const NO_EDIT = 'Sau khi gửi, bạn không sửa được tin này.'

// A cited article opens its page; a source outside /id/ is named only.
function Citation({ c, labels }) {
  const href = citationHref(c.uri)
  if (href?.startsWith('/id/law/')) return <CiteLink slug={href.slice('/id/law/'.length)} labels={labels} />
  if (href) return <Link className="cite-link" href={href} prefetch={false}>{c.label}</Link>
  return <span className="chip">{c.label}</span>
}

export default function TrackPage() {
  const large = useLargeText()
  const wide = useWide()
  const { confirm, dialog } = useConfirm(large ? 'lg' : undefined)
  const you = large ? 'bác' : 'bạn'
  const labels = useLawLabels()
  const [code, setCode] = useState('')
  const [shown, setShown] = useState(null) // { code, n }: the code being tracked; n makes a second look-up of the same code run again
  const [view, setView] = useState(null)
  const [file, setFile] = useState(null) // a pre-check file opened by its PCB code
  const [error, setError] = useState('')
  const [missing, setMissing] = useState(null) // the code the server did not know (404), for the "Không tìm thấy" card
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
  const fileStamp = useRef(0)
  // One answer at a time from the holder card: a second tap on a choice while the first is on its way sends nothing.
  const answering = useRef(false)
  const holderHeading = useRef(null)
  const replyBox = useRef(null)
  const fileHeading = useRef(null)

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
        setMissing(e.status === 404 ? shown.code : null)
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

  // A PCB code opens a file, an HD code a question; anything else is told at once and nothing is asked.
  function open(next) {
    const kind = codeKind(next)
    setMissing(null)
    setCode(next)
    setFile(null)
    setView(null)
    current.current = null
    setShown(null)
    if (!kind) {
      setLoading(false)
      setError(WRONG_CODE)
      return
    }
    if (kind === 'PCB') {
      openFile(next)
      return
    }
    setLoading(true)
    setError('')
    setReplyError(null)
    setText('')
    setShown({ code: next, n: Date.now() })
    history.replaceState(null, '', `${location.pathname}?ma=${encodeURIComponent(next)}`)
  }

  function openFile(next) {
    const mine = ++fileStamp.current
    setLoading(true)
    setError('')
    history.replaceState(null, '', `${location.pathname}?ma=${encodeURIComponent(next)}`)
    publicApi(`/checklists/${encodeURIComponent(next)}`).then(
      (found) => {
        if (fileStamp.current !== mine) return
        setLoading(false)
        setFile(found)
        // The form is gone: the focus goes to the heading and the status line says what opened, as an HD code does.
        setNews('')
        setTimeout(() => setNews(`Đã mở hồ sơ ${found.code}`), 100)
        requestAnimationFrame(() => fileHeading.current?.focus())
      },
      (e) => { if (fileStamp.current === mine) { setLoading(false); setError(e.message); setMissing(e.status === 404 ? next : null) } },
    )
  }

  function focusCode() {
    const box = document.getElementById('code')
    box?.focus()
    box?.select()
  }

  function lookUp(e) {
    e?.preventDefault()
    const next = code.trim()
    if (next) open(next)
  }

  function leave() {
    player.current?.stop()
    fileStamp.current += 1
    setFile(null)
    setView(null)
    current.current = null
    setShown(null)
    setError('')
    setMissing(null)
    setReading(null)
    setReplyError(null)
    setNews('')
    setRecent(recentCodes())
    history.replaceState(null, '', location.pathname)
    requestAnimationFrame(() => document.getElementById('code')?.focus())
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

  // Asks first (DESIGN.md section 5, Confirm before sending), unless this is "Thử lại" of an answer already confirmed.
  async function answer(body, confirmed = false) {
    if (answering.current) return
    answering.current = true
    try {
      const quote = body.text ?? view.ask?.options?.find((o) => o.value === body.choice)?.label ?? body.choice
      if (!confirmed && !(await confirm({ title: 'Gửi câu trả lời cho Sở?', quote, note: NO_EDIT.replace('bạn', you), action: 'Gửi cho Sở' }))) return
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

  // A note from "Viết thêm cho Sở", sent once the citizen confirmed it ("Thử lại" of a note already confirmed does not ask again).
  // If the Sở started waiting or the question stopped taking messages while the dialog was open, the note is not sent: the box
  // already handed the text to the holder card or kept it read-only.
  async function sendNote(typed, confirmed = false) {
    if (!confirmed && !(await confirm({ title: 'Gửi tin cho Sở?', quote: typed, note: NO_EDIT.replace('bạn', you), action: 'Gửi cho Sở' }))) return CANCELLED
    const now = current.current
    if (!now?.canWrite || now.holder === 'cho-ban') return CANCELLED
    return post({ text: typed })
  }

  // The e-mail box asks (ask) before it turns busy, so "Thôi" gives the focus back to a button that is still enabled; then sends.
  const mail = {
    ask: (method, email) => confirm(method === 'DELETE'
      ? { title: 'Ngừng nhận email?', note: `Sở sẽ xoá địa chỉ của ${you} và không gửi thư về câu hỏi này nữa.`, action: 'Ngừng nhận email' }
      : { title: 'Nhận email về câu hỏi này?', quote: email, note: MAIL_NOTE, action: 'Lưu email' }),
    send: sendMail,
  }

  async function sendMail(method, email) {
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
    retry: () => replyError && answer(replyError.body, true), note: micNote, setNote: setMicNote, headingRef: holderHeading, boxRef: replyBox,
  }
  const answered = view?.answer

  // "Chuẩn bị hồ sơ" carries the procedure only: the public view of a question does not hand out its facts.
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
        <div><Link className="btn btn-primary" href={`/phieu?thu-tuc=${encodeURIComponent(answered.serviceCode)}`}><ListChecks aria-hidden="true" />Chuẩn bị hồ sơ</Link></div>
      )}
      <p className="track-meta">Câu trả lời này đã vào kho tri thức, người sau hỏi sẽ nhận ngay.</p>
    </div>
  )

  // One polite region for what changed between two loads: the Sở's new messages and a change of holder, each said once.
  const status = <p className="visually-hidden" role="status">{news}</p>
  const recentList = <RecentCodes codes={recent} onOpen={open} onForget={() => { forgetCodes(); setRecent([]) }} />

  if (file) {
    return (
      <section className="track-page wide-page" aria-labelledby="h-track">
        {status}
        <div className="hero-band">
          <div className="page-in hero-in">
            <div className="hero-copy">
              <ol className="crumbs" aria-label="Vị trí">
                <li><Link href="/"><House aria-hidden="true" weight="fill" />Trang chủ</Link></li>
                <li><button type="button" className="crumbs-btn" onClick={leave}>Theo dõi</button></li>
                <li><span aria-current="page" className="mono">{file.code}</span></li>
              </ol>
              <h1 id="h-track" ref={fileHeading} tabIndex={-1}>Theo dõi hồ sơ <span className="mono">{file.code}</span></h1>
            </div>
          </div>
        </div>
        <div className="page-in page-body">
          <div className="card track-file"><FileTrack file={file} onLeave={leave} /></div>
        </div>
      </section>
    )
  }

  if (large) {
    const askSpeech = speak && view?.ask?.speech?.length ? view.ask.speech : null
    const askReader = askSpeech && {
      speech: askSpeech, reading: reading?.of === 'ask' ? reading : null, onRead: () => startReading(askSpeech, 'ask'),
      onPause: () => getPlayer().pause(), onResume: () => getPlayer().resume(), onStop: () => getPlayer().stop(),
    }
    return (
      <>
        {status}
        {dialog}
        <LargeTrack view={view} answerPanel={answerPanel} recent={!loading && recentList} error={error} loading={loading} onReset={leave}
          lookup={{ code, setCode, submit: lookUp }} reply={reply} askReader={askReader} stopReading={() => player.current?.stop()}
          thread={{ send: sendNote, sending, onHandOver: handOver }} mail={mail} />
      </>
    )
  }

  const dossier = view && <TrackDossier view={view} onLeave={leave} />
  const mailBox = view && <TrackMail view={view} mail={mail} />
  // Tracking needs no account: said once beside the recent codes, and beside the dossier of an open question.
  const noAccount = (
    <section className="track-note" aria-labelledby="h-no-account">
      <h2 id="h-no-account"><Info aria-hidden="true" />Không cần tài khoản</h2>
      <p>Bạn không cần đăng nhập để theo dõi câu hỏi. Hãy giữ mã câu hỏi để tra cứu lại sau.</p>
    </section>
  )
  return (
    <section className={view ? 'track-page track-page--open wide-page' : 'track-page wide-page'} aria-labelledby="h-track">
      {status}
      {dialog}
      <div className="hero-band">
        <div className="page-in hero-in">
          <div className="hero-copy">
            <ol className="crumbs" aria-label="Vị trí">
              <li><Link href="/"><House aria-hidden="true" weight="fill" />Trang chủ</Link></li>
              {view ? <><li><button type="button" className="crumbs-btn" onClick={leave}>Theo dõi</button></li><li><span aria-current="page" className="mono">{view.code}</span></li></> : <li><span aria-current="page">Theo dõi</span></li>}
            </ol>
            <h1 id="h-track">Theo dõi câu hỏi</h1>
            <p className="hero-lede">Tra cứu tiến độ và trao đổi với Sở Tư pháp.</p>
            <form className="track-form" onSubmit={lookUp}>
              <label htmlFor="code" className="visually-hidden">Mã theo dõi hoặc mã hồ sơ</label>
              <div className="track-line find-bar">
                <MagnifyingGlass aria-hidden="true" />
                <input id="code" className="mono" value={code} maxLength={20} autoComplete="off" autoCapitalize="characters" placeholder="HD-4F9K-2M7Q hoặc PCB-7K2Q-9M" required onChange={(e) => setCode(e.target.value)} />
                {code && <button type="button" className="track-clear" aria-label="Xoá mã" onClick={() => { setCode(''); focusCode() }}><X aria-hidden="true" /></button>}
                <button type="submit" className="btn btn-primary" disabled={loading}><MagnifyingGlass aria-hidden="true" />Tra cứu</button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <div className="page-in page-body">
        {!view && (
          <>
            {loading && <div aria-busy="true" aria-label="Đang tìm câu hỏi"><Skeleton lines={3} /></div>}
            {error && !missing && <ErrorBlock message={error} kept="Mã bạn nhập vẫn còn trong ô." onRetry={lookUp} />}
            {!loading && <TrackStart missing={missing} onFocusCode={focusCode} onRetry={lookUp} recent={recentList} />}
          </>
        )}

        {view && (
          // Drawn once each, in the order they are on screen so the Tab key follows it: on a phone the dossier, the main, the e-mail
          // box; from 1024px the main, then the right column that keeps the dossier and the e-mail box together under the top bar.
          <div className="track-layout">
            {!wide && dossier}
            <div className="track-main">
              <HolderCard view={view} reply={reply} strip={false} />
              <RoleCards view={view} />
              {answerPanel}
              <TrackTimeline view={view} send={sendNote} sending={sending} onHandOver={handOver} />
            </div>
            {wide ? <div className="track-aside">{dossier}{mailBox}{recentList}{noAccount}</div> : <>{mailBox}{recentList}{noAccount}</>}
          </div>
        )}
      </div>
    </section>
  )
}
