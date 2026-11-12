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
import { kc, publicApi, login } from '../../../lib/api.js'
import { saveIntent, readChat, saveChat } from '../../../lib/intent.js'
import { setSupportContext } from '../../../lib/support.js'
import { useElderlyMode } from '../../../components/ElderlyContext.js'
import AskFlow from '../../../components/elderly/AskFlow.js'
import { askHistory, citationHref } from '../../../lib/helpers.js'
import MicButton from '../../../components/MicButton.js'
import Character from '../../../components/Character.js'
import { markVoiceUsed, moodOf } from '../../../lib/character.js'
import ReadAloud from '../../../components/ReadAloud.js'
import { createPlayer } from '../../../lib/player.js'
import { readMode as loadReadMode, saveReadMode, shouldAutoRead } from '../../../lib/autoRead.js'
import { formatDay, isValidDay, todayVN } from '../../../lib/asOf.js'
import { useViewDay } from '../../../lib/useViewDay.js'
import { MAX_QUESTION, readAskParam } from '../../../lib/askParam.js'

const EXAMPLES = ['Đăng ký khai sinh ở phường Bến Nghé cần giấy tờ gì?', 'Xin giấy xác nhận tình trạng hôn nhân ở phường Phú Cường mất bao lâu?']
// Example questions and shortcuts as bento tiles; data-domain picks the colour family (globals.css).
const EXAMPLE_TILES = [{ domain: 'khai-sinh', icon: '👶', title: 'Khai sinh' }, { domain: 'hon-nhan', icon: '💍', title: 'Hôn nhân' }]
const SHORTCUTS = [
  { href: '/do-thi', domain: 'phuong', icon: '🏠', title: 'Phường tôi', text: 'Tra phường mới sau sáp nhập' },
  { href: '/ho-so', domain: 'ho-so', icon: '📂', title: 'Hồ sơ', text: 'Theo dõi hồ sơ đã nộp' },
  { href: '/thu-tuc', domain: 'khac', icon: '📋', title: 'Thủ tục', text: 'Giấy tờ, lệ phí, thời hạn' },
]

export default function AskPage() {
  const router = useRouter()
  const elderly = useElderlyMode()
  const viewing = useViewDay() // the day viewed (null: today); an answer given for another day says so
  const [messages, setMessages] = useState(readChat) // { id, role: 'user', text } | { id, role: 'bot', question, history, result?, error? }
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [micNote, setMicNote] = useState('')
  const [speak, setSpeak] = useState(false) // the server can read answers aloud: both tts and asr are up
  const [readMode, setReadMode] = useState('voice')
  const [reading, setReading] = useState(null) // { id, state, index, notes } of the one answer being read
  const [micPhase, setMicPhase] = useState('idle')
  const [voiceUsed, setVoiceUsed] = useState(false) // voice was used on this visit: the 3D character loads at once
  const player = useRef(null)
  const heard = useRef(false) // the question box holds text that came from the microphone
  const mounted = useRef(false)
  const live = useRef({}) // speak and readMode as they are now: an answer can arrive after the person changed them
  live.current = { speak, readMode }
  const inputRef = useRef(null)
  const nextId = useRef(Math.max(-1, ...messages.map((m) => m.id)) + 1)
  const scrollTo = useRef(null)

  const getPlayer = () => (player.current ??= createPlayer())

  useEffect(() => {
    mounted.current = true
    publicApi('/voice').then((v) => setSpeak(Boolean(v.speak)), () => setSpeak(false))
    const onKey = (e) => e.key === 'Escape' && player.current?.stop()
    document.addEventListener('keydown', onKey)
    return () => {
      mounted.current = false
      document.removeEventListener('keydown', onKey)
      player.current?.close() // leaving the page silences it, cancels its requests and frees the audio context
      player.current = null
    }
  }, [])

  // The older-user mode reads answers aloud by default; a choice the person made before always wins.
  useEffect(() => { setReadMode(loadReadMode(elderly ? 'always' : 'voice')) }, [elderly])

  useEffect(() => {
    saveChat(messages)
    if (scrollTo.current === null) return
    document.getElementById(`m-${scrollTo.current}`)?.scrollIntoView({ block: 'nearest' })
    scrollTo.current = null
  }, [messages])

  // The support dialog quotes what the person asked and the ward the assistant settled on.
  useEffect(() => {
    const ward = [...messages].reverse().find((m) => m.result?.ward?.code)?.result.ward.code
    setSupportContext({ conversation: messages.filter((m) => m.role === 'user').map((m) => m.text).join('\n'), ...(ward && { wardCode: ward }) })
  }, [messages])

  // Vietnamese is addressed by the last word of the given name ("Văn An" -> "An").
  const firstName = kc.tokenParsed?.given_name?.trim().split(/\s+/).pop() || 'bạn'
  const userQuestions = () => messages.filter((m) => m.role === 'user').map((m) => m.text)

  const patchReading = (id, patch) => setReading((r) => (r?.id === id ? { ...r, ...patch } : r))

  function noteVoiceUse() {
    markVoiceUsed()
    setVoiceUsed(true)
  }

  function startReading(m) {
    noteVoiceUse()
    const p = getPlayer()
    p.unlock()
    setReading({ id: m.id, state: 'preparing', index: null, notes: {} })
    p.play(m.result.speech, {
      sentence: (i) => patchReading(m.id, { index: i }),
      skip: (i, note) => setReading((r) => (r?.id === m.id ? { ...r, notes: { ...r.notes, [i]: note } } : r)),
      state: (s) => patchReading(m.id, { state: s }),
    })
  }

  async function send(question, history, wardCode, askedByVoice = false) {
    setBusy(true)
    const bot = { id: nextId.current++, role: 'bot', question, history, askedByVoice }
    try {
      bot.result = await publicApi('/ask', { method: 'POST', body: { question, history, ...(wardCode && { wardCode }) } })
    } catch (e) {
      bot.error = e.message
    }
    setBusy(false)
    scrollTo.current = bot.id
    setMessages((list) => [...list, bot])
    // An answer that arrives after the person left the page is not read.
    if (mounted.current && live.current.speak && bot.result?.speech?.length && shouldAutoRead(live.current.readMode, askedByVoice)) startReading(bot)
  }

  // Typed questions count as typed; a question the microphone filled in counts as asked by voice even if it was corrected, and so do
  // the follow-ups of that same question (a chosen ward or district).
  // A question brought by the portal's ask box (?hoi=, D37) is asked once, then dropped from the address so a reload does
  // not ask it again. The older-user flow has a ward step first, so there it only fills the box.
  const brought = useRef(false)
  useEffect(() => {
    if (brought.current) return
    brought.current = true
    const question = readAskParam(location.search)
    if (!question) return
    const url = new URL(location.href)
    url.searchParams.delete('hoi')
    history.replaceState(history.state, '', url)
    if (elderly) setInput(question)
    else ask(question)
  }, []) // once, on arrival

  function ask(text, history = askHistory(userQuestions()), byVoice = heard.current) {
    const question = text.trim()
    if (!question || busy) return
    getPlayer().unlock() // inside the tap: Safari plays only after a gesture
    getPlayer().stop()
    heard.current = false
    const id = nextId.current++
    setMessages((list) => [...list, { id, role: 'user', text: question }])
    setInput('')
    return send(question, history, undefined, byVoice)
  }

  // The server re-reads the place from the question, so a ward choice resends the same text with the chosen code.
  const chooseWard = (m, code) => {
    if (busy) return
    getPlayer().unlock()
    getPlayer().stop()
    return send(m.question, m.history, code, m.askedByVoice)
  }
  const chooseDistrict = (m, district) => ask(`${m.question} ${district}`, m.history, m.askedByVoice)

  function startFiling(m) {
    saveIntent({ serviceCode: m.result.serviceCode, wardCode: m.result.ward?.code ?? null, conversation: userQuestions().join('\n').slice(-2000) })
    if (kc.authenticated) router.push('/thu-tuc')
    else login('/thu-tuc')
  }

  const isLatest = (m) => m.id === messages.at(-1)?.id && !busy

  // The text of a reply, with the controls to hear it when the server can read it aloud.
  function body(m, className) {
    const r = m.result
    // r.asOf comes from the stored chat as well as the server, so it is checked before it is formatted.
    const other = isValidDay(r.asOf) && r.asOf !== (viewing ?? todayVN())
    const note = other && <p className="asof-note">Câu trả lời này theo ngày {formatDay(r.asOf)}.</p>
    if (!speak || !r.speech?.length) return <><p className={className}>{r.text}</p>{note}</>
    const here = reading?.id === m.id ? reading : null
    return (
      <>
        <ReadAloud
          text={r.text}
          speech={r.speech}
          reading={here}
          className={className}
          onRead={() => startReading(m)}
          onPause={() => getPlayer().pause()}
          onResume={() => getPlayer().resume()}
          onStop={() => getPlayer().stop()}
        />
        {note}
      </>
    )
  }

  function reply(m) {
    if (m.error) return <p className="error" role="alert">{m.error}</p>
    const r = m.result
    if (r.kind === 'choose-ward') {
      return (
        <>
          {body(m, '')}
          <div className="choices">
            {r.candidates.map((c) => (
              <button key={c.code} type="button" className="secondary" disabled={!isLatest(m)} onClick={() => chooseWard(m, c.code)}>
                {c.name} {c.isDefault && <span className="tag">mặc định</span>}
              </button>
            ))}
          </div>
        </>
      )
    }
    if (r.kind === 'ask-district') {
      return (
        <>
          {body(m, '')}
          <div className="choices">
            {r.districts.map((d) => <button key={d} type="button" className="secondary" disabled={!isLatest(m)} onClick={() => chooseDistrict(m, d)}>{d}</button>)}
          </div>
          {r.newCandidates?.length > 0 && (
            <div className="choices">
              {r.newCandidates.map((c) => <button key={c.code} type="button" className="secondary" disabled={!isLatest(m)} onClick={() => chooseWard(m, c.code)}>{c.name}</button>)}
            </div>
          )}
        </>
      )
    }
    if (r.kind === 'answer') {
      return (
        <>
          {body(m, 'answer')}
          {r.citations?.length > 0 && (
            <ul className="chips" aria-label="Căn cứ">
              {r.citations.map((c) => (
                <li key={c.id ?? c.uri}>
                  {citationHref(c.uri) ? <a className="chip" href={citationHref(c.uri)}>{c.label}</a> : <span className="chip">{c.label}</span>}
                </li>
              ))}
            </ul>
          )}
          {r.serviceCode && <button type="button" className="primary" onClick={() => startFiling(m)}>Tạo hồ sơ</button>}
        </>
      )
    }
    return r.kind === 'referred' ? body(m, 'answer') : null
  }

  // What the typing box does when the text changes, and when the microphone fills it in: shared by both layouts.
  const onInput = (text) => { setInput(text); if (!text) heard.current = false }
  const onMicText = (text, final) => { setInput(text); if (final) { heard.current = true; inputRef.current?.focus() } }
  // A tap on the microphone stops the reading, unlocks sound for the answer and counts as using voice for the 3D character.
  const onMicTap = () => { getPlayer().stop(); getPlayer().unlock(); noteVoiceUse() }

  if (elderly) {
    return (
      <AskFlow a={{ messages, busy, input, setInput, onInput, inputRef, maxQuestion: MAX_QUESTION, micNote, setMicNote, setMicPhase, onMicText, onMicTap, body,
        ask: (text) => ask(text), chooseWard, chooseDistrict, startFiling }} />
    )
  }

  return (
    <section aria-labelledby="h-ask">
      <div className="ask-layout">
      <div className="hero">
        <h2 id="h-ask">Hỏi về thủ tục</h2>
        <p className="greeting">Chào {firstName}, hôm nay <em>cần giúp gì?</em></p>
        <p className="lead">Hỏi bằng lời của bạn, ví dụ nêu tên phường/xã. Trợ lý chỉ trả lời có dẫn căn cứ; câu chưa có căn cứ sẽ chuyển cho cán bộ.</p>
      </div>

      <div className="chat" role="log" aria-live="polite" aria-label="Cuộc trò chuyện">
        {messages.map((m) => (m.role === 'user'
          ? <p key={m.id} id={`m-${m.id}`} className="bubble me">{m.text}</p>
          : <div key={m.id} id={`m-${m.id}`} className="bubble bot">{reply(m)}</div>))}
        {busy && <p className="status" role="status">Đang tìm căn cứ…</p>}
      </div>

      <Character speak={speak} voiceUsed={voiceUsed} micPhase={micPhase} busy={busy} playerState={reading?.state ?? null} getOutput={() => player.current?.output ?? null} mood={moodOf(messages.at(-1))} />

      <form className="ask-form hero-ask" onSubmit={(e) => { e.preventDefault(); ask(input) }}>
        <label htmlFor="question">Câu hỏi của bạn</label>
        <div className="ask-line">
          <input id="question" ref={inputRef} value={input} maxLength={MAX_QUESTION} autoComplete="off" placeholder="Ví dụ: Phường Phú Cường cũ giờ thuộc đâu?" required onChange={(e) => { setInput(e.target.value); if (!e.target.value) heard.current = false }} />
          {/* A tap on the microphone stops the reading, unlocks sound for the answer and counts as using voice for the 3D character. */}
          <span className="contents" onClickCapture={() => { getPlayer().stop(); getPlayer().unlock(); noteVoiceUse() }}>
            <MicButton disabled={busy} onStatus={setMicNote} onPhase={setMicPhase} onText={(text, final) => { setInput(text); if (final) { heard.current = true; inputRef.current?.focus() } }} />
          </span>
          <button type="submit" className="primary" disabled={busy || !input.trim()}>Gửi</button>
        </div>
        {micNote && <p className="mic-note" role="status">{micNote}</p>}
        {speak && (
          <label className="read-mode">
            Tự đọc:
            <select value={readMode} onChange={(e) => { setReadMode(e.target.value); saveReadMode(e.target.value) }}>
              <option value="voice">Khi hỏi bằng giọng</option>
              <option value="always">Luôn luôn</option>
              <option value="off">Không</option>
            </select>
          </label>
        )}
      </form>
      </div>

      {!messages.length && (
        <div className="bento">
          <p className="bento-label">Thử hỏi:</p>
          <div className="examples">
            {EXAMPLES.map((e, i) => (
              <button key={e} type="button" className="tile" data-domain={EXAMPLE_TILES[i].domain} onClick={() => ask(e, undefined, false)}>
                <span className="tile-icon" aria-hidden="true">{EXAMPLE_TILES[i].icon}</span>
                <b>{EXAMPLE_TILES[i].title}</b>
                <span className="tile-text">{e}</span>
              </button>
            ))}
          </div>
          <p className="bento-label">Lối tắt</p>
          <nav className="shortcuts" aria-label="Lối tắt">
            {SHORTCUTS.map((t) => (
              <Link key={t.href} href={t.href} className="tile" data-domain={t.domain}>
                <span className="tile-icon" aria-hidden="true">{t.icon}</span>
                <b>{t.title}</b>
                <span className="tile-text">{t.text}</span>
              </Link>
            ))}
          </nav>
        </div>
      )}
    </section>
  )
}
