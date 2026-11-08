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
import { kc, publicApi, login } from '../../lib/api.js'
import { saveIntent, readChat, saveChat } from '../../lib/intent.js'
import { askHistory, citationHref } from '../../lib/helpers.js'
import MicButton from '../../components/MicButton.js'

const EXAMPLES = ['Đăng ký khai sinh ở phường Bến Nghé cần giấy tờ gì?', 'Xin giấy xác nhận tình trạng hôn nhân ở phường Phú Cường mất bao lâu?']
const MAX_QUESTION = 500
// Example questions and shortcuts as bento tiles; data-domain picks the colour family (globals.css).
const EXAMPLE_TILES = [{ domain: 'khai-sinh', icon: '👶', title: 'Khai sinh' }, { domain: 'hon-nhan', icon: '💍', title: 'Hôn nhân' }]
const SHORTCUTS = [
  { href: '/do-thi', domain: 'phuong', icon: '🏠', title: 'Phường tôi', text: 'Tra phường mới sau sáp nhập' },
  { href: '/ho-so', domain: 'ho-so', icon: '📂', title: 'Hồ sơ', text: 'Theo dõi hồ sơ đã nộp' },
  { href: '/thu-tuc', domain: 'khac', icon: '📋', title: 'Thủ tục', text: 'Giấy tờ, lệ phí, thời hạn' },
]

export default function AskPage() {
  const router = useRouter()
  const [messages, setMessages] = useState(readChat) // { id, role: 'user', text } | { id, role: 'bot', question, history, result?, error? }
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [micNote, setMicNote] = useState('')
  const inputRef = useRef(null)
  const nextId = useRef(Math.max(-1, ...messages.map((m) => m.id)) + 1)
  const scrollTo = useRef(null)

  useEffect(() => {
    saveChat(messages)
    if (scrollTo.current === null) return
    document.getElementById(`m-${scrollTo.current}`)?.scrollIntoView({ block: 'nearest' })
    scrollTo.current = null
  }, [messages])

  // Vietnamese is addressed by the last word of the given name ("Văn An" -> "An").
  const firstName = kc.tokenParsed?.given_name?.trim().split(/\s+/).pop() || 'bạn'
  const userQuestions = () => messages.filter((m) => m.role === 'user').map((m) => m.text)

  async function send(question, history, wardCode) {
    setBusy(true)
    const bot = { id: nextId.current++, role: 'bot', question, history }
    try {
      bot.result = await publicApi('/ask', { method: 'POST', body: { question, history, ...(wardCode && { wardCode }) } })
    } catch (e) {
      bot.error = e.message
    }
    setBusy(false)
    scrollTo.current = bot.id
    setMessages((list) => [...list, bot])
  }

  function ask(text, history = askHistory(userQuestions())) {
    const question = text.trim()
    if (!question || busy) return
    const id = nextId.current++
    setMessages((list) => [...list, { id, role: 'user', text: question }])
    setInput('')
    return send(question, history)
  }

  // The server re-reads the place from the question, so a ward choice resends the same text with the chosen code.
  const chooseWard = (m, code) => !busy && send(m.question, m.history, code)
  const chooseDistrict = (m, district) => ask(`${m.question} ${district}`, m.history)

  function startFiling(m) {
    saveIntent({ serviceCode: m.result.serviceCode, wardCode: m.result.ward?.code ?? null, conversation: userQuestions().join('\n').slice(-2000) })
    if (kc.authenticated) router.push('/thu-tuc')
    else login('/thu-tuc')
  }

  const isLatest = (m) => m.id === messages.at(-1)?.id && !busy

  function reply(m) {
    if (m.error) return <p className="error" role="alert">{m.error}</p>
    const r = m.result
    if (r.kind === 'choose-ward') {
      return (
        <>
          <p>{r.old ? `${r.old.name}${r.old.district ? ` (${r.old.district})` : ''} nay thuộc nhiều phường/xã mới.` : 'Tên này trùng nhiều phường/xã.'} Bạn hỏi về nơi nào?</p>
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
          <p>Có nhiều “{r.name}”. Bạn hỏi về quận/huyện nào?</p>
          <div className="choices">
            {r.districts.map((d) => <button key={d} type="button" className="secondary" disabled={!isLatest(m)} onClick={() => chooseDistrict(m, d)}>{d}</button>)}
          </div>
          {r.newCandidates?.length > 0 && (
            <>
              <p className="doc-meta">Phường mới cùng tên:</p>
              <div className="choices">
                {r.newCandidates.map((c) => <button key={c.code} type="button" className="secondary" disabled={!isLatest(m)} onClick={() => chooseWard(m, c.code)}>{c.name}</button>)}
              </div>
            </>
          )}
        </>
      )
    }
    if (r.kind === 'answer') {
      return (
        <>
          <p className="answer">{r.text}</p>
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
    return r.kind === 'referred' ? <p className="answer">{r.text}</p> : null
  }

  return (
    <section aria-labelledby="h-ask">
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

      <form className="ask-form hero-ask" onSubmit={(e) => { e.preventDefault(); ask(input) }}>
        <label htmlFor="question">Câu hỏi của bạn</label>
        <div className="ask-line">
          <input id="question" ref={inputRef} value={input} maxLength={MAX_QUESTION} autoComplete="off" placeholder="Ví dụ: Phường Phú Cường cũ giờ thuộc đâu?" required onChange={(e) => setInput(e.target.value)} />
          <MicButton disabled={busy} onStatus={setMicNote} onText={(text, final) => { setInput(text); if (final) inputRef.current?.focus() }} />
          <button type="submit" className="primary" disabled={busy || !input.trim()}>Gửi</button>
        </div>
        {micNote && <p className="mic-note" role="status">{micNote}</p>}
      </form>

      {!messages.length && (
        <div className="bento">
          <p className="bento-label">Thử hỏi:</p>
          <div className="examples">
            {EXAMPLES.map((e, i) => (
              <button key={e} type="button" className="tile" data-domain={EXAMPLE_TILES[i].domain} onClick={() => ask(e)}>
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
