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
import { publicApi } from '../../../lib/api.js'
import { readChat, saveChat } from '../../../lib/intent.js'
import { useLargeText } from '../../../components/LargeTextContext.js'
import LargeAsk from '../../../components/large/LargeAsk.js'
import { rememberConversation } from '../../../lib/paperSession.js'
import { askHistory } from '../../../lib/helpers.js'
import { choiceView, followUp, replyView } from '../../../lib/blocks.js'
import ReadAloud from '../../../components/ReadAloud.js'
import Composer from '../../../components/ask/Composer.js'
import AnswerCard from '../../../components/answer/AnswerCard.js'
import NoBasisCard from '../../../components/answer/NoBasisCard.js'
import GreetingCard from '../../../components/answer/GreetingCard.js'
import ErrorCard from '../../../components/answer/ErrorCard.js'
import ChoiceBlock from '../../../components/answer/blocks/ChoiceBlock.js'
import OfficerAsk from '../../../components/answer/OfficerAsk.js'
import { createPlayer } from '../../../lib/player.js'
import { readMode as loadReadMode, saveReadMode, shouldAutoRead } from '../../../lib/autoRead.js'
import { formatDay, isValidDay, todayVN } from '../../../lib/asOf.js'
import { useViewDay } from '../../../lib/useViewDay.js'
import { MAX_QUESTION, NO_ID_NUMBERS, readAskParam } from '../../../lib/askParam.js'

const ASK_BACK_REASON = 'Trợ lý hỏi lại, người dân chọn hỏi cán bộ'
const CLAUDE_NOTICE = 'Trợ lý đang dùng mô hình Claude (Anthropic); câu hỏi đã được ẩn số giấy tờ trước khi gửi.'
const EXAMPLES = ['Phường cũ của tôi nay là phường nào?', 'Khai sinh cho con cần giấy tờ gì?', 'Chứng thực bản sao ở đâu?']

export default function AskPage() {
  const large = useLargeText()
  const viewing = useViewDay() // the day viewed (null: today); an answer given for another day says so
  // { id, role: 'user', text, choice? } | { id, role: 'bot', question, history, wardCode?, serviceCode?, facts?, clarifyRounds, askedByVoice, result?, error? }
  const [messages, setMessages] = useState(readChat)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [micNote, setMicNote] = useState('')
  const [speak, setSpeak] = useState(false) // the server can read answers aloud: both tts and asr are up
  const [provider, setProvider] = useState(null) // who answers: 'ollama' or 'anthropic', once /public/assistant has said
  const [readMode, setReadMode] = useState('voice')
  const [reading, setReading] = useState(null) // { id, state, index, notes } of the one answer being read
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
    // Without the answer the page says nothing about the model; the failure is still logged.
    publicApi('/assistant').then((a) => setProvider(a.provider), (e) => console.error('hoi-dap: /public/assistant', e))
    const onKey = (e) => e.key === 'Escape' && player.current?.stop()
    document.addEventListener('keydown', onKey)
    return () => {
      mounted.current = false
      document.removeEventListener('keydown', onKey)
      player.current?.close() // leaving the page silences it, cancels its requests and frees the audio context
      player.current = null
    }
  }, [])

  // The large-text mode reads answers aloud by default; a choice the person made before always wins.
  useEffect(() => { setReadMode(loadReadMode(large ? 'always' : 'voice')) }, [large])

  useEffect(() => {
    saveChat(messages)
    if (scrollTo.current === null) return
    document.getElementById(`m-${scrollTo.current}`)?.scrollIntoView({ block: 'nearest' })
    scrollTo.current = null
  }, [messages])

  // The questions the person typed; the buttons they pressed are not questions and stay out of the history sent to the server.
  const userQuestions = () => messages.filter((m) => m.role === 'user' && !m.choice).map((m) => m.text)

  const patchReading = (id, patch) => setReading((r) => (r?.id === id ? { ...r, ...patch } : r))

  function startReading(m) {
    const p = getPlayer()
    p.unlock()
    setReading({ id: m.id, state: 'preparing', index: null, notes: {} })
    p.play(m.result.speech, {
      sentence: (i) => patchReading(m.id, { index: i }),
      skip: (i, note) => setReading((r) => (r?.id === m.id ? { ...r, notes: { ...r.notes, [i]: note } } : r)),
      state: (s) => patchReading(m.id, { state: s }),
    })
  }

  // `req` is what /public/ask takes: question, history, and when known wardCode, serviceCode, facts and clarifyRounds.
  async function send(req, askedByVoice = false) {
    setBusy(true)
    const body = { ...req, clarifyRounds: req.clarifyRounds ?? 0 }
    Object.keys(body).forEach((k) => body[k] === undefined && delete body[k])
    const bot = { id: nextId.current++, role: 'bot', ...req, clarifyRounds: req.clarifyRounds ?? 0, askedByVoice }
    try {
      bot.result = await publicApi('/ask', { method: 'POST', body })
    } catch (e) {
      bot.error = e.message
    }
    setBusy(false)
    // What was settled for a procedure goes to the sheet of that procedure (/phieu): option values only, never a value read from a paper.
    if (bot.result?.serviceCode) rememberConversation({ serviceCode: bot.result.serviceCode, wardCode: bot.result.ward?.code ?? bot.wardCode, facts: bot.facts })
    scrollTo.current = bot.id
    setMessages((list) => [...list, bot])
    // An answer that arrives after the person left the page is not read.
    if (mounted.current && live.current.speak && bot.result?.speech?.length && shouldAutoRead(live.current.readMode, askedByVoice)) startReading(bot)
  }

  // A question brought by the ask box of the home page (?hoi=) is asked once, then dropped from the address so a reload does
  // not ask it again. The large-text flow has its own first screen, so there it only fills the box.
  const brought = useRef(false)
  useEffect(() => {
    if (brought.current) return
    brought.current = true
    const question = readAskParam(location.search)
    if (!question) return
    const url = new URL(location.href)
    url.searchParams.delete('hoi')
    history.replaceState(history.state, '', url)
    if (large) setInput(question)
    else ask(question)
  }, []) // once, on arrival

  function ask(text, byVoice = heard.current) {
    const question = text.trim()
    if (!question || busy) return
    getPlayer().unlock() // inside the tap: Safari plays only after a gesture
    getPlayer().stop()
    heard.current = false
    const history = askHistory(userQuestions())
    setMessages((list) => [...list, { id: nextId.current++, role: 'user', text: question }])
    setInput('')
    return send({ question, history }, byVoice)
  }

  // The person answered the assistant's question back, with a button or typed words: the answer is shown as their reply, and the
  // same question goes again with it (followUp). An answer is not a question, so it stays out of the history sent to the server.
  function respond(m, text, pick) {
    if (busy) return
    getPlayer().unlock()
    getPlayer().stop()
    setMessages((list) => [...list, { id: nextId.current++, role: 'user', text, choice: true }])
    return send(followUp(m, pick, m.result), m.askedByVoice)
  }
  const choose = (m, option) => respond(m, option.label, option.pick)
  // The typed box goes away with the question it answered, so the focus moves to the question box rather than to the page.
  const typed = (m, text) => { inputRef.current?.focus(); return respond(m, text, { text }) }
  const isLatest = (m) => m.id === messages.at(-1)?.id && !busy

  // The text of a reply, with the controls to hear it when the server can read it aloud (large-text flow).
  function body(m, className) {
    const r = m.result
    const note = asOfNote(r)
    if (!speak || !r.speech?.length) return <><p className={className}>{r.text}</p>{note && <p className="asof-note">{note}</p>}</>
    return (
      <>
        <ReadAloud text={r.text} speech={r.speech} reading={readingOf(m)} className={className} {...handlers(m)} />
        {note && <p className="asof-note">{note}</p>}
      </>
    )
  }
  // r.asOf comes from the stored chat as well as the server, so it is checked before it is formatted.
  const asOfNote = (r) => (isValidDay(r.asOf) && r.asOf !== (viewing ?? todayVN()) ? `Câu trả lời này theo ngày ${formatDay(r.asOf)}.` : null)
  const readingOf = (m) => (reading?.id === m.id ? reading : null)
  const handlers = (m) => ({ onRead: () => startReading(m), onPause: () => getPlayer().pause(), onResume: () => getPlayer().resume(), onStop: () => getPlayer().stop() })

  function reply(m) {
    if (m.error) return <ErrorCard message={m.error} question={m.question} canRetry={isLatest(m)} onRetry={() => send({ question: m.question, history: m.history, wardCode: m.wardCode, serviceCode: m.serviceCode, facts: m.facts, clarifyRounds: m.clarifyRounds, replyTo: m.replyTo, wardReply: m.wardReply }, m.askedByVoice)} />
    const r = m.result
    const choices = choiceView(r)
    if (choices) {
      return (
        <>
          <ChoiceBlock text={choices.text} options={choices.options} disabled={!isLatest(m)} onChoose={(o) => choose(m, o)} onType={choices.freeText ? (text) => typed(m, text) : undefined} />
          {choices.officer && <div className="blk-actions"><OfficerAsk question={m.question} serviceCode={m.serviceCode} wardCode={m.wardCode} facts={m.facts} reason={ASK_BACK_REASON} reminder={false} /></div>}
        </>
      )
    }
    if (r.kind === 'answer') {
      const read = speak && r.speech?.length ? { speech: r.speech, reading: readingOf(m), ...handlers(m) } : null
      return <AnswerCard uid={m.id} result={r} question={m.question} facts={m.facts} read={read} asOfNote={asOfNote(r)} />
    }
    const view = replyView(r)
    // A suggestion is a new question, not an answer to this one.
    const askNew = (q) => ask(q, false)
    if (view?.kind === 'greeting') return <GreetingCard text={view.text} suggestions={view.suggestions} links={view.links} onAsk={askNew} disabled={busy} />
    if (view?.kind === 'no-basis') {
      return <NoBasisCard text={view.text} note={view.note} suggestions={view.suggestions} onAsk={askNew} disabled={busy} question={m.question} serviceCode={m.serviceCode} wardCode={m.wardCode} facts={m.facts} />
    }
    return null
  }

  const onMicTap = () => { getPlayer().stop(); getPlayer().unlock() } // stops the reading and unlocks sound for the answer
  const onInput = (text) => { setInput(text); if (!text) heard.current = false }
  const onMicText = (text, final) => { setInput(text); if (final) { heard.current = true; inputRef.current?.focus() } }

  if (large) {
    const last = messages.findLast((m) => m.role === 'bot' && m.result?.serviceCode)
    return (
      <LargeAsk a={{ messages, busy, input, setInput, onInput, inputRef, maxQuestion: MAX_QUESTION, micNote, setMicNote, onMicText, onMicTap, body, reply,
        ask: (text) => ask(text), choose, typed, serviceCode: last?.result.serviceCode }} />
    )
  }

  return (
    <section className="ask-page" aria-labelledby="h-ask">
      <h1 id="h-ask">Hỏi về thủ tục</h1>
      <p className="ask-lead">Hỏi bằng lời của bạn, nêu tên phường hoặc xã nếu có. Câu trả lời nào cũng kèm điều luật; câu chưa có căn cứ sẽ chuyển cho cán bộ.</p>

      <div className="ask-chat" role="log" aria-live="polite" aria-label="Cuộc trò chuyện" aria-busy={busy}>
        {messages.map((m) => (m.role === 'user'
          ? <p key={m.id} id={`m-${m.id}`} className="msg me" data-choice={m.choice ? '' : undefined}>{m.text}</p>
          : <div key={m.id} id={`m-${m.id}`} className="msg ai">{reply(m)}</div>))}
        {busy && (
          <div className="msg ai" role="status">
            <div className="skeleton" style={{ '--sk-w': '70%' }} />
            <div className="skeleton" style={{ '--sk-w': '45%' }} />
            <span className="visually-hidden">Đang tìm căn cứ</span>
          </div>
        )}
        {!messages.length && !busy && (
          <div className="ask-empty">
            <p>Chưa có câu hỏi nào. Hỏi câu đầu tiên, hoặc chọn một câu dưới đây.</p>
            <ul className="ask-examples">
              {EXAMPLES.map((e) => <li key={e}><button type="button" className="chip ask-example" onClick={() => ask(e, false)}>{e}</button></li>)}
            </ul>
          </div>
        )}
      </div>

      <Composer id="question" label="Câu hỏi của bạn" value={input} busy={busy} inputRef={inputRef} placeholder="Ví dụ: Tôi ở phường Bến Nghé cũ, cần giấy xác nhận độc thân để kết hôn"
        onChange={onInput} onSubmit={ask} onHeard={() => { heard.current = true }} onMicTap={onMicTap} help={NO_ID_NUMBERS}
        notice={provider === 'anthropic' ? CLAUDE_NOTICE : ''} officer />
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
    </section>
  )
}
