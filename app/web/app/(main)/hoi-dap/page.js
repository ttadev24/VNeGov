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
import { ArrowClockwise, FilePdf } from '@phosphor-icons/react'
import { publicApi } from '../../../lib/api.js'
import { readChat, saveChat } from '../../../lib/intent.js'
import { useLargeText } from '../../../components/LargeTextContext.js'
import LargeAsk from '../../../components/large/LargeAsk.js'
import { addPaper, confirmed, rememberConversation } from '../../../lib/paperSession.js'
import { askPapers, pickFiles, readAll, replyBody } from '../../../lib/paperTurn.js'
import { askHistory } from '../../../lib/helpers.js'
import { ASK_BACK_REASON, choiceView, followUp, latestAnswerId, replyView } from '../../../lib/blocks.js'
import ReadAloud from '../../../components/ReadAloud.js'
import Composer from '../../../components/ask/Composer.js'
import AnswerCard from '../../../components/answer/AnswerCard.js'
import NoBasisCard from '../../../components/answer/NoBasisCard.js'
import GreetingCard from '../../../components/answer/GreetingCard.js'
import ErrorCard from '../../../components/answer/ErrorCard.js'
import PaperReplyCard from '../../../components/answer/PaperReplyCard.js'
import PaperCard from '../../../components/paper/PaperCard.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import ChoiceBlock from '../../../components/answer/blocks/ChoiceBlock.js'
import OfficerAsk from '../../../components/answer/OfficerAsk.js'
import AsOfControl from '../../../components/AsOfControl.js'
import { createPlayer } from '../../../lib/player.js'
import { readMode as loadReadMode, saveReadMode, shouldAutoRead } from '../../../lib/autoRead.js'
import { formatDay, isValidDay, todayVN } from '../../../lib/asOf.js'
import { useViewDay } from '../../../lib/useViewDay.js'
import { MAX_QUESTION, NO_ID_NUMBERS, readAskParam } from '../../../lib/askParam.js'

const EXAMPLES = ['Phường cũ của tôi nay là phường nào?', 'Khai sinh cho con cần giấy tờ gì?', 'Chứng thực bản sao ở đâu?']

const FILE_TYPES = 'image/jpeg,image/png,image/webp,application/pdf'
const SERVICE_CODE = /^\d\.\d{6}$/
const FILES_ID = 'question-files' // the Composer's buttons: `${id}-files` and `${id}-camera`
const CAMERA_ID = 'question-camera'
const DEFAULT_MAX_FILES = 4
// The server says whether photos go to a cloud reader, never which model reads them. The line waits for its answer; when it
// cannot be asked, the line makes no promise that the photo stays on this server.
const CLOUD_NOTE = 'Ảnh được gửi tới dịch vụ AI để đọc và không được lưu lại.'
const LOCAL_NOTE = 'Ảnh chỉ dùng trong phiên này, tự xoá khi bạn rời trang, không lưu vào hệ thống.'
const READ_DOWN = 'Chưa đọc được ảnh lúc này vì dịch vụ đọc ảnh đang tắt.'
const READ_LOST = 'Chưa đọc được ảnh này vì đường truyền bị gián đoạn.'
const READ_REFUSED = 'Không đọc được tệp này, hãy chụp lại rõ hơn hoặc chọn tệp khác'
const REPLY_LOST = 'Chưa kiểm được các giấy vì đường truyền bị gián đoạn.'
const ASK_TOO_BIG = 'Câu hỏi kèm các giấy đã đọc quá lớn. Hãy gửi ít ảnh hơn trong một lượt rồi hỏi lại.'

const bare = (message) => !message || /^Lỗi \d+$/.test(message) // the client's fallback when the server gave no sentence

// A photo turn lives in this page's memory only: its values were not confirmed (DESIGN.md, Papers in the chat) and its files
// and object URLs do not survive a reload, so the saved chat leaves it out.
const savable = (m) => !m.files && m.kind !== 'papers'

// The declaration form of a procedure is read as to-khai-<code>, while the procedure's paper row calls it to-khai
// (app/data/services/1.004873.jsonld): stored under that name, the confirmed form ticks its row on the sheet.
const storedType = (docType) => (docType.startsWith('to-khai-') ? 'to-khai' : docType)
const sourceNumber = (source) => Number(/^anh-(\d+)$/.exec(source ?? '')?.[1] ?? 0)

// What a failed read shows: the reader's own sentence for a file it refused, a plain sentence for anything else, never a code.
function readFailure(e) {
  if (e.status === 503) return { error: READ_DOWN, down: true, retry: true }
  if (e.superseded) return { error: e.message, retry: true }
  if (!e.status || e.status >= 500) return { error: READ_LOST, retry: true }
  return { error: bare(e.message) ? READ_REFUSED : e.message, retry: e.status === 429 }
}

// The reader's answer as the card keeps it: a paper with the values to correct, anything else with its sentence only.
const settled = (reading) => (reading?.kind === 'paper' && Array.isArray(reading.fields)
  ? { state: 'paper', reading, values: Object.fromEntries(reading.fields.map((f) => [f.id, f.value])) }
  : { state: 'none', reading: { ...reading, message: reading?.message || READ_REFUSED } })

// A paper as the citizen corrected it: a changed value is theirs, so it no longer counts as matched to a line of the photo.
const corrected = (item) => ({
  ...item.reading,
  source: item.source,
  fields: item.reading.fields.map((f) => {
    const value = item.values?.[f.id] ?? f.value
    return { ...f, value, checked: f.checked === true && value === f.value }
  }),
})

// Every paper read in this page, newest first and one per type: what a follow-up question carries (types and fields, no photo).
function pagePapers(messages) {
  const seen = new Set()
  return messages.filter((m) => m.kind === 'papers').flatMap((m) => m.items).filter((i) => i.state === 'paper').map(corrected).reverse()
    .filter((p) => !seen.has(p.docType) && seen.add(p.docType))
}

export default function AskPage() {
  const large = useLargeText()
  const viewing = useViewDay() // the day viewed (null: today); an answer given for another day says so
  // { id, role: 'user', text, choice?, files? } | { id, role: 'bot', question, history, wardCode?, serviceCode?, facts?, clarifyRounds, askedByVoice, result?, error? }
  // | { id, role: 'bot', kind: 'papers', message, serviceCode?, items: [PaperCard item], replying?, reply?, replyError? }
  const [messages, setMessages] = useState(readChat)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [micNote, setMicNote] = useState('')
  const [speak, setSpeak] = useState(false) // the server can read answers aloud: both tts and asr are up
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
  const [attached, setAttached] = useState([]) // { key, file, name, url } of the files that go with the next question
  const [refused, setRefused] = useState([]) // { name, reason } of the files just turned away
  const [paperInfo, setPaperInfo] = useState({ note: null, max: DEFAULT_MAX_FILES })
  const fileInput = useRef(null)
  const cameraInput = useRef(null)
  const urls = useRef(new Set()) // the object URLs of the photos, freed when the person leaves
  const fileKey = useRef(0)
  const lastSource = useRef(0)
  const pageService = useRef(null) // the procedure named by ?thu-tuc=
  const services = useRef(null)

  const getPlayer = () => (player.current ??= createPlayer())

  useEffect(() => {
    mounted.current = true
    publicApi('/voice').then((v) => setSpeak(Boolean(v.speak)), () => setSpeak(false))
    publicApi('/assistant').then(
      (a) => setPaperInfo({ note: a.paperCloud === false ? LOCAL_NOTE : CLOUD_NOTE, max: Number.isInteger(a.paperMaxFiles) && a.paperMaxFiles > 0 ? a.paperMaxFiles : DEFAULT_MAX_FILES }),
      () => setPaperInfo((p) => ({ ...p, note: CLOUD_NOTE })),
    )
    const onKey = (e) => e.key === 'Escape' && player.current?.stop()
    document.addEventListener('keydown', onKey)
    return () => {
      mounted.current = false
      document.removeEventListener('keydown', onKey)
      player.current?.close() // leaving the page silences it, cancels its requests and frees the audio context
      player.current = null
      urls.current.forEach((u) => URL.revokeObjectURL(u))
      urls.current.clear()
    }
  }, [])

  // The large-text mode reads answers aloud by default; a choice the person made before always wins.
  useEffect(() => { setReadMode(loadReadMode(large ? 'always' : 'voice')) }, [large])

  useEffect(() => {
    saveChat(messages.filter(savable))
    if (scrollTo.current === null) return
    document.getElementById(`m-${scrollTo.current}`)?.scrollIntoView({ block: 'nearest' })
    scrollTo.current = null
  }, [messages])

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

  // `req` is what /public/ask takes: question, history, and when known wardCode, serviceCode, prevServiceCode, facts and clarifyRounds.
  async function send(req, askedByVoice = false) {
    setBusy(true)
    const body = { ...req, clarifyRounds: req.clarifyRounds ?? 0 }
    Object.keys(body).forEach((k) => body[k] === undefined && delete body[k])
    // The papers read in this page go in the request only, never into the message kept in the chat (which is saved).
    const papers = askPapers(pagePapers(messages))
    if (papers.length) body.papers = papers
    const bot = { id: nextId.current++, role: 'bot', ...req, clarifyRounds: req.clarifyRounds ?? 0, askedByVoice }
    try {
      bot.result = await publicApi('/ask', { method: 'POST', body })
    } catch (e) {
      bot.error = e.status === 413 && body.papers ? ASK_TOO_BIG : e.message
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

  // "Tải giấy tờ" and "Chụp" elsewhere open the chat with ?dinh-kem=1 (and &chup=1, &thu-tuc=<code>). The flags leave the address
  // once used, so a reload does not open the picker again; the procedure stays the one the photos are for.
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const code = params.get('thu-tuc')
    if (code && SERVICE_CODE.test(code)) pageService.current = code
    const camera = params.get('chup') === '1'
    if (params.get('dinh-kem') !== '1' && !camera) return
    const url = new URL(location.href)
    url.searchParams.delete('dinh-kem')
    url.searchParams.delete('chup')
    history.replaceState(history.state, '', url)
    // A browser may refuse to open a picker without a tap on this page; then the focused button is one Enter or tap away.
    const button = camera ? document.getElementById(CAMERA_ID) : document.getElementById(FILES_ID) ?? document.getElementById(CAMERA_ID)
    button?.focus()
    if (camera) cameraInput.current?.click()
  }, []) // once, on arrival

  const openPicker = (kind) => (kind === 'camera' ? cameraInput : fileInput).current?.click()
  const keep = (url) => { urls.current.add(url); return url }
  const entry = (file) => ({ key: fileKey.current++, file, name: file.name, url: file.type === 'application/pdf' ? null : keep(URL.createObjectURL(file)) })

  function picked(event) {
    const chosen = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!chosen.length) return
    if (large) {
      // One task per screen: in Chữ lớn a photo is sent as soon as it is taken, with the words in the box as its message.
      const { files, refused: out } = pickFiles(chosen, { max: paperInfo.max })
      sendPapers(files.map(entry), input, out)
      return
    }
    // The limit counts the files already attached, so the reason names the real number.
    const { files, refused: out } = pickFiles([...attached.map((a) => a.file), ...chosen], { max: paperInfo.max })
    setAttached(files.map((f) => attached.find((a) => a.file === f) ?? entry(f)))
    setRefused(out)
  }

  function removeFile(key) {
    const gone = attached.find((a) => a.key === key)
    if (gone?.url) { URL.revokeObjectURL(gone.url); urls.current.delete(gone.url) }
    setAttached((list) => list.filter((a) => a.key !== key))
    setRefused([])
    inputRef.current?.focus() // the removed thumbnail took the focus with it
  }

  // Sources stay unique in the tab: past the photos of this page and past every paper confirmed before (anh-1, anh-2...).
  function takeSource() {
    const n = Math.max(lastSource.current, ...confirmed().map((p) => sourceNumber(p.source))) + 1
    lastSource.current = n
    return `anh-${n}`
  }

  // The kinds of paper the procedure asks for: a hint for the reader, which guesses from the photo alone without it.
  function expectedTypes(code) {
    if (!code) return Promise.resolve([])
    services.current ??= publicApi('/services').catch(() => { services.current = null; return [] })
    return services.current.then((list) => {
      const service = Array.isArray(list) ? list.find((s) => s.code === code) : null
      return [...new Set((service?.documentsRequired ?? []).map((d) => d.docType).filter((t) => t && t !== 'to-khai'))]
    })
  }

  // The procedure the photos are for: the one the address named, else the one the conversation is about.
  function turnService() {
    const last = messages.findLast((m) => m.role === 'bot' && (m.result?.serviceCode || m.reply?.serviceCode))
    return pageService.current ?? last?.result?.serviceCode ?? last?.reply?.serviceCode
  }

  const patchTurn = (id, patch) => setMessages((list) => list.map((m) => (m.id === id ? { ...m, ...patch } : m)))
  const patchItem = (id, key, patch) => setMessages((list) => list.map((m) => (m.id === id
    ? { ...m, items: m.items.map((i) => (i.key === key ? { ...i, ...(typeof patch === 'function' ? patch(i) : patch) } : i)) }
    : m)))

  // A turn of photos: each file is read in turn while its card shows how it goes, then the server checks what was read and
  // replies. The values read stay in this page; the reply gets types and fields only, never a photo.
  async function sendPapers(entries, text, out = []) {
    if (busy || (!entries.length && !out.length)) return
    getPlayer().unlock()
    getPlayer().stop()
    const message = text.trim()
    const serviceCode = turnService()
    const items = [
      ...entries.map((e) => ({ key: e.key, source: takeSource(), name: e.name, url: e.url, file: e.file, state: 'reading' })),
      ...out.map((r) => ({ key: fileKey.current++, name: r.name, state: 'error', error: r.reason })),
    ]
    const userId = nextId.current++
    const turnId = nextId.current++
    scrollTo.current = userId
    setMessages((list) => [...list,
      { id: userId, role: 'user', text: message, files: entries.map(({ key, name, url }) => ({ key, name, url })) },
      { id: turnId, role: 'bot', kind: 'papers', message, serviceCode, items }])
    setInput('')
    setAttached([])
    setRefused([])
    setBusy(true)
    const loai = await expectedTypes(serviceCode)
    const readOne = async (item) => {
      const n = sourceNumber(item.source)
      const query = new URLSearchParams({ ...(serviceCode && { thuTuc: serviceCode }), ...(n <= 99 && { anh: String(n) }), ...(loai.length && { loai: loai.join(',') }) })
      try {
        const reading = await publicApi(`/papers/read?${query}`, { method: 'POST', body: item.file, headers: { 'Content-Type': item.file.type } })
        patchItem(turnId, item.key, settled(reading))
        return reading
      } catch (e) {
        const failed = readFailure(e)
        patchItem(turnId, item.key, { state: 'error', ...failed })
        throw new Error(failed.error)
      }
    }
    const results = await readAll(items.filter((i) => i.state === 'reading'), readOne)
    await replyTo(turnId, { message, items: results.filter((r) => r.reading).map((r) => ({ ...r.reading, source: r.file.source })), serviceCode })
    setBusy(false)
  }

  // The server's checks and reply for what was read. With no paper among the photos there is nothing to check: no call, and
  // the cards' own sentences are the reply.
  async function replyTo(turnId, { message, items, serviceCode }) {
    const body = replyBody({ message, items, serviceCode })
    if (!body) return
    patchTurn(turnId, { replying: true, replyError: undefined })
    try {
      const reply = await publicApi('/papers/reply', { method: 'POST', body })
      patchTurn(turnId, { replying: false, reply })
    } catch (e) {
      patchTurn(turnId, { replying: false, replyError: e.status && e.status < 500 && !bare(e.message) ? e.message : REPLY_LOST })
    }
  }

  // "Thử lại" on a failed reply asks again with the papers as they are now, without reading the photos again.
  async function retryReply(m) {
    if (busy) return
    setBusy(true)
    await replyTo(m.id, { message: m.message, items: m.items.filter((i) => i.state === 'paper').map(corrected), serviceCode: m.serviceCode })
    setBusy(false)
  }

  // A corrected value must be confirmed again before it reaches the sheet.
  const editItem = (m, item, id, value) => patchItem(m.id, item.key, (i) => ({ values: { ...i.values, [id]: value }, confirmed: false }))

  // Only a confirmed paper is kept for the sheet and the declaration form (sessionStorage, this tab only).
  function confirmItem(m, item) {
    addPaper({ docType: storedType(item.reading.docType), source: item.source, fields: item.reading.fields.map((f) => ({ id: f.id, value: item.values[f.id] ?? '' })) })
    patchItem(m.id, item.key, { confirmed: true })
  }

  const submit = (text) => (attached.length ? sendPapers(attached, text) : ask(text))

  function ask(text, byVoice = heard.current) {
    const question = text.trim()
    if (!question || busy) return
    getPlayer().unlock() // inside the tap: Safari plays only after a gesture
    getPlayer().stop()
    heard.current = false
    // A new question keeps what the last answer settled: the ward and the person's circumstances. The procedure is only a hint
    // (prevServiceCode): the new question may be about another one, so it never starts that procedure's rule questions.
    const prev = messages.findLast((m) => m.role === 'bot' && m.result)
    const history = askHistory(messages.filter((m) => !(m.files && !m.text))) // a turn of photos alone has no words to recall
    setMessages((list) => [...list, { id: nextId.current++, role: 'user', text: question }])
    setInput('')
    return send({ question, history, wardCode: prev?.result.ward?.code ?? prev?.wardCode, facts: prev?.facts, prevServiceCode: prev?.result.serviceCode ?? prev?.serviceCode ?? prev?.prevServiceCode }, byVoice)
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

  function paperTurn(m) {
    return (
      <div className="paper-turn">
        {m.items.map((item) => (
          <PaperCard key={item.key} item={item} onChange={(id, v) => editItem(m, item, id, v)} onConfirm={() => confirmItem(m, item)}
            onRetake={() => openPicker('camera')} onOther={() => openPicker('files')}
            onRetry={item.file && item.retry ? () => sendPapers([{ key: fileKey.current++, file: item.file, name: item.name, url: item.url }], '') : undefined} />
        ))}
        {m.replying && (
          <div aria-busy="true">
            <Skeleton lines={2} />
            <span className="visually-hidden" role="status">Đang kiểm các giấy</span>
          </div>
        )}
        {m.reply && <PaperReplyCard reply={m.reply} latest={m.id === primaryId} onAsk={(q) => ask(q, false)} onUpload={() => openPicker('files')} disabled={busy} />}
        {m.replyError && (
          <article className="notice-card" data-tone="error" role="alert">
            <p className="notice-title">Chưa trả lời được lúc này</p>
            <p>{m.replyError}</p>
            <p className="notice-keep">Các giấy đã đọc vẫn còn ở trên.</p>
            <div className="blk-actions"><button type="button" className="btn" disabled={busy} onClick={() => retryReply(m)}><ArrowClockwise aria-hidden="true" />Thử lại</button></div>
          </article>
        )}
      </div>
    )
  }

  // Only the newest reply with a procedure, answer or paper reply, holds the primary "Lập phiếu chuẩn bị" (ids only grow).
  const primaryId = Math.max(latestAnswerId(messages) ?? -1, messages.findLast((m) => m.reply)?.id ?? -1)

  function reply(m) {
    if (m.kind === 'papers') return paperTurn(m)
    if (m.error) return <ErrorCard message={m.error} question={m.question} canRetry={isLatest(m)} onRetry={() => send({ question: m.question, history: m.history, wardCode: m.wardCode, serviceCode: m.serviceCode, prevServiceCode: m.prevServiceCode, facts: m.facts, clarifyRounds: m.clarifyRounds, replyTo: m.replyTo, wardReply: m.wardReply }, m.askedByVoice)} />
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
      return <AnswerCard uid={m.id} result={r} question={m.question} facts={m.facts} read={read} asOfNote={asOfNote(r)} latest={m.id === primaryId} />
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

  // The person's photos as thumbnails above their message; a PDF has no picture of its own here, so it shows its name.
  const photoBubble = (m) => (
    <div key={m.id} id={`m-${m.id}`} className="msg me msg-photos">
      {m.files.length > 0 && (
        <ul className="msg-thumbs" aria-label="Ảnh đã gửi">
          {m.files.map((f) => <li key={f.key}>{f.url ? <img src={f.url} alt={f.name} /> : <span className="msg-thumb-file"><FilePdf aria-hidden="true" />{f.name}</span>}</li>)}
        </ul>
      )}
      {m.text && <p>{m.text}</p>}
    </div>
  )

  const onMicTap = () => { getPlayer().stop(); getPlayer().unlock() } // stops the reading and unlocks sound for the answer
  const onInput = (text) => { setInput(text); if (!text) heard.current = false }
  const onMicText = (text, final) => { setInput(text); if (final) { heard.current = true; inputRef.current?.focus() } }

  const pickers = (
    <>
      <input ref={fileInput} type="file" accept={FILE_TYPES} multiple hidden onChange={picked} />
      <input ref={cameraInput} type="file" accept={FILE_TYPES} capture="environment" hidden onChange={picked} />
    </>
  )

  if (large) {
    const last = messages.findLast((m) => m.role === 'bot' && m.result?.serviceCode)
    return (
      <>
        {pickers}
        <LargeAsk a={{ messages, busy, input, setInput, onInput, inputRef, maxQuestion: MAX_QUESTION, micNote, setMicNote, onMicText, onMicTap, body, reply,
          ask: (text) => ask(text), choose, typed, serviceCode: last?.result.serviceCode, camera: { id: CAMERA_ID, open: () => openPicker('camera'), note: paperInfo.note } }} />
      </>
    )
  }

  return (
    <section className="ask-page" aria-labelledby="h-ask">
      <div className="ask-head">
        <h1 id="h-ask">Hỏi về thủ tục</h1>
        <AsOfControl />
      </div>
      <p className="ask-lead">Hỏi bằng lời của bạn, nêu tên phường hoặc xã nếu có. Câu trả lời nào cũng kèm điều luật; câu chưa có căn cứ sẽ chuyển cho cán bộ.</p>

      {pickers}
      <div className="ask-chat" role="log" aria-live="polite" aria-label="Cuộc trò chuyện" aria-busy={busy}>
        {messages.map((m) => (m.role === 'user'
          ? m.files ? photoBubble(m) : <p key={m.id} id={`m-${m.id}`} className="msg me" data-choice={m.choice ? '' : undefined}>{m.text}</p>
          : <div key={m.id} id={`m-${m.id}`} className="msg ai">{reply(m)}</div>))}
        {/* A turn of photos shows its own progress on each card. */}
        {busy && messages.at(-1)?.kind !== 'papers' && (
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
        onChange={onInput} onSubmit={submit} onHeard={() => { heard.current = true }} onMicTap={onMicTap} help={NO_ID_NUMBERS}
        officer attach={{ files: attached, refused, onOpen: openPicker, onRemove: removeFile, note: paperInfo.note }} />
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
