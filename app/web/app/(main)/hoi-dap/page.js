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
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowClockwise, ArrowDown, FileImage, FilePdf, PencilSimple, User } from '@phosphor-icons/react'
import { publicApi } from '../../../lib/api.js'
import { readChat, readOfficerMarks, saveChat, saveOfficerMarks } from '../../../lib/intent.js'
import { useLargeText } from '../../../components/LargeTextContext.js'
import LargeAsk from '../../../components/large/LargeAsk.js'
import { addPaper, confirmed, earlierPapers, genericName, hasConversations, rememberConversation, rememberedSheets } from '../../../lib/paperSession.js'
import { asksSomething, asksWhatItIs, chatToSave, confirmedPaper, corrected, expectedTypes, fitPapers, pagePapers, pickFiles, readAll, readFailure, replyBody, replyFailure, restoredCounters, settled, takeSource } from '../../../lib/paperTurn.js'
import { askHistory } from '../../../lib/helpers.js'
import { END_SESSION_KEYS, NEW_CONVERSATION_KEYS, askedTurns, canEdit, clearKeys, copyText, editSend, nextStepService, paperCount, requestOf, sessionCountText, sessionStart, splitCodes, stillEditing } from '../../../lib/askSession.js'
import { recentCodes } from '../../../lib/recentCodes.js'
import { isFarBelow, pinTopDelta, readingIndex, tailSpace } from '../../../lib/askScroll.js'
import { chooseDay } from '../../../lib/viewDay.js'
import { ASK_BACK_REASON, choiceView, followUp, latestAnswerId, replyView } from '../../../lib/blocks.js'
import ReadAloud from '../../../components/ReadAloud.js'
import Composer from '../../../components/ask/Composer.js'
import SessionBar from '../../../components/ask/SessionBar.js'
import EndSessionDialog from '../../../components/ask/EndSessionDialog.js'
import SessionReceipt from '../../../components/ask/SessionReceipt.js'
import AskOptions from '../../../components/ask/AskOptions.js'
import SessionPanel from '../../../components/ask/SessionPanel.js'
import NextStepPanel from '../../../components/ask/NextStepPanel.js'
import AskHero from '../../../components/ask/AskHero.js'
import { popularOf } from '../../../lib/procedureLook.js'
import AskWelcome from '../../../components/ask/AskWelcome.js'
import AnswerCard from '../../../components/answer/AnswerCard.js'
import NoBasisCard from '../../../components/answer/NoBasisCard.js'
import AnswerTools from '../../../components/answer/AnswerTools.js'
import GreetingCard from '../../../components/answer/GreetingCard.js'
import ErrorCard from '../../../components/answer/ErrorCard.js'
import PaperReplyCard from '../../../components/answer/PaperReplyCard.js'
import PaperCard from '../../../components/paper/PaperCard.js'
import Skeleton from '../../../components/ui/Skeleton.js'
import ChoiceBlock from '../../../components/answer/blocks/ChoiceBlock.js'
import OfficerAsk from '../../../components/answer/OfficerAsk.js'
import { OfficerPage, OfficerTurn } from '../../../components/answer/officerScope.js'
import { createPlayer } from '../../../lib/player.js'
import { readFolded, saveFolded } from '../../../lib/sessionFold.js'
import { readMode as loadReadMode, saveReadMode, shouldAutoRead } from '../../../lib/autoRead.js'
import { formatDay, isValidDay, todayVN } from '../../../lib/asOf.js'
import { useViewDay } from '../../../lib/useViewDay.js'
import { MAX_QUESTION, NO_ID_NUMBERS, readAskParam } from '../../../lib/askParam.js'
import { layoutPx } from '../../../lib/zoom.js'

const EXAMPLES = ['Phường cũ của tôi nay là phường nào?', 'Khai sinh cho con cần giấy tờ gì?', 'Chứng thực bản sao ở đâu?', 'Xác nhận tình trạng hôn nhân cần gì?']

const FILE_TYPES = 'image/jpeg,image/png,image/webp,application/pdf'
const SERVICE_CODE = /^\d\.\d{6}$/
const FILES_ID = 'question-files' // the Composer's buttons: `${id}-files` and `${id}-camera`
const CAMERA_ID = 'question-camera'
const DEFAULT_MAX_FILES = 4
// The server says whether photos go to a cloud reader, never which model reads them. The line waits for its answer; when it
// cannot be asked, the line makes no promise that the photo stays on this server.
const CLOUD_NOTE = 'Ảnh được gửi tới dịch vụ AI để đọc và không được lưu lại.'
const LOCAL_NOTE = 'Ảnh chỉ dùng trong phiên này, tự xoá khi bạn rời trang, không lưu vào hệ thống.'
const ASK_TOO_BIG = 'Câu hỏi kèm các giấy đã đọc trên trang này quá lớn để gửi. Hãy hỏi ngắn hơn, hoặc hỏi cán bộ.'
// Reading `sessionStorage` itself throws when site data is blocked, so it is read here, where a throw cannot reach a render or a handler.
const tabStorage = () => {
  try {
    return globalThis.sessionStorage ?? null
  } catch {
    return null
  }
}
// A confirmed paper's name: the printed title the tab kept for a generic paper, else the name its card in the chat carries.
const PAPER_FALLBACK = 'Giấy tờ đã xác nhận'
const paperName = (messages, { source, stored }) => stored
  ?? messages.flatMap((m) => (m.kind === 'papers' ? m.items : [])).find((i) => i.source === source && i.reading?.name)?.reading.name
  ?? PAPER_FALLBACK
const smoothScroll = () => !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const sourceNumber = (source) => Number(/^anh-(\d+)$/.exec(source ?? '')?.[1] ?? 0)

export default function AskPage() {
  const large = useLargeText()
  const viewing = useViewDay() // the day viewed (null: today); an answer given for another day says so
  // { id, role: 'user', text, choice?, suggested?, files? } | { id, role: 'bot', question, history, wardCode?, serviceCode?, facts?, clarifyRounds, askedByVoice, result?, error? }
  // | { id, role: 'bot', kind: 'papers', message, serviceCode?, items: [PaperCard item], replying?, reply?, replyError?, followUp?: { question, bubble } }
  const [messages, setMessages] = useState(readChat)
  // Ids of the last message covered by each question sent to the Sở: the next one hands over only what came after (officerDraft.js).
  const [marks, setMarks] = useState(readOfficerMarks)
  const [restored] = useState(() => restoredCounters(messages)) // a reload brings back turns of photos: new keys and photos go past theirs
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  // Set at once, while `busy` only changes with the next render: a tap in between must not send a second question.
  const inFlight = useRef(false)
  // The /ask call that is running, so "Dừng" can cancel it. Only that call: reading a photo has its own progress on each card.
  const asker = useRef(null)
  // The turn of photos that is running (reading, then the reply), so "Cuộc hỏi mới" and leaving the page can cancel it, like `asker`.
  const photoCall = useRef(null)
  // Counts the "Cuộc hỏi mới" presses: a call that was running when one happened must not write its answer into the new chat.
  const epoch = useRef(0)
  const [asking, setAsking] = useState(false)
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
  // The id of the question being edited ("Sửa câu hỏi"); sending the new words drops that turn and every one after it.
  const editing = useRef(null)
  const nextId = useRef(Math.max(-1, ...messages.map((m) => m.id)) + 1)
  const pinId = useRef(null) // the citizen's bubble to bring to the top of the conversation once it is drawn
  const [attached, setAttached] = useState([]) // { key, file, name, url } of the files that go with the next question
  const [refused, setRefused] = useState([]) // { name, reason } of the files just turned away
  const [paperInfo, setPaperInfo] = useState({ note: null, max: DEFAULT_MAX_FILES })
  const fileInput = useRef(null)
  const cameraInput = useRef(null)
  const urls = useRef(new Set()) // the object URLs of the photos, freed when the person leaves
  const fileKey = useRef(restored.key)
  const lastSource = useRef(restored.source)
  const pageService = useRef(null) // the procedure named by ?thu-tuc=
  const services = useRef(null)
  const edits = useRef(new Map()) // key -> values of each paper card as corrected so far, read when a turn's reply is asked for
  const [ending, setEnding] = useState(false) // the "Kết thúc phiên hỏi?" dialog is open
  const [receipt, setReceipt] = useState(null) // { at, questions, papers, sheets, sent } after "Kết thúc và xoá"; in memory only, so a reload drops it
  const focusAsk = useRef(false) // the box takes the focus once the receipt is gone and the box is drawn again
  const [attachAsked, setAttachAsked] = useState(false) // the address asked for the picker: Chữ lớn opens its asking screen
  const scrollRef = useRef(null) // the conversation, the one part of the frame that scrolls
  const tailRef = useRef(null) // the empty room at the end of the chat that lets the newest question reach the top
  const boxShown = useRef(false) // the conversation was drawn at the last layout: drawing it again opens it at the newest question
  // The question pinned on opening, held at the top while late fonts and pictures settle the layout, until the citizen moves the
  // conversation (or a send pins another): the browser's own anchoring does not keep it there under the page zoom.
  const holdPin = useRef(null)
  // The session column is folded to its button. Read before the first drawing (the page draws only in the browser, after the sign-in
  // check), so a folded column never shows open and the conversation opens at its newest question measured at the folded width.
  const [folded, setFolded] = useState(readFolded)
  const [short, setShort] = useState(false) // a window under 600px high, where the page scrolls instead of the conversation
  // What the side panels read from the tab and the device, refreshed after each change of the chat (storage is not read while rendering).
  const [kept, setKept] = useState({ papers: [], sheets: [], recent: [], since: null })
  const [serviceList, setServiceList] = useState(null) // the procedure list `loai` and the hero use; null until it came
  const [online, setOnline] = useState(null) // whether GET /public/assistant answered; null until it did or failed
  const [current, setCurrent] = useState(null) // id of the question the person is reading, for the "Đã hỏi" list
  const readingAt = useRef(null) // the same as `current`, readable before the render that a crossing of 600px high brings
  const [away, setAway] = useState(false) // the newest question is more than one height of the conversation below it: "Về câu mới nhất" shows
  const [fresh, setFresh] = useState(false) // an answer arrived while away
  const awayNow = useRef(false) // the same as `away`, readable inside a handler that must not wait for a render
  const newestBot = useRef(messages.findLast((m) => m.role === 'bot')?.id ?? -1)
  const measure = useRef(() => {})
  // The newest question is the citizen's newest bubble, a choice or photos too: it is the one a send brings up, so the room at the end,
  // the jump button and the jump are all measured from it. With no question the jump goes to the newest turn.
  const newestAsk = messages.findLast((m) => m.role === 'user')?.id
  const latest = useRef({})
  latest.current = { ask: newestAsk, turn: newestAsk ?? messages.at(-1)?.id }

  const getPlayer = () => (player.current ??= createPlayer())

  useEffect(() => {
    mounted.current = true
    sessionStart(tabStorage()) // the tab's session mark exists from the first visit, so codes sent later can be told from earlier ones
    publicApi('/voice').then((v) => setSpeak(Boolean(v.speak)), () => setSpeak(false))
    publicApi('/assistant').then(
      (a) => { setOnline(true); setPaperInfo({ note: a.paperCloud === false ? LOCAL_NOTE : CLOUD_NOTE, max: Number.isInteger(a.paperMaxFiles) && a.paperMaxFiles > 0 ? a.paperMaxFiles : DEFAULT_MAX_FILES }) },
      () => { setOnline(false); setPaperInfo((p) => ({ ...p, note: CLOUD_NOTE })) },
    )
    // The hero and the welcome list the procedures; the same list later names the sheets and the procedure being talked about.
    loadServices().then((list) => { if (mounted.current) setServiceList(Array.isArray(list) ? list : []) })
    const onKey = (e) => e.key === 'Escape' && player.current?.stop()
    document.addEventListener('keydown', onKey)
    return () => {
      mounted.current = false
      asker.current?.abort() // an answer that arrives after the person left the page is not written
      photoCall.current?.abort()
      document.removeEventListener('keydown', onKey)
      player.current?.close() // leaving the page silences it, cancels its requests and frees the audio context
      player.current = null
      urls.current.forEach((u) => URL.revokeObjectURL(u))
      urls.current.clear()
    }
  }, [])

  // The large-text mode reads answers aloud by default; a choice the person made before always wins.
  useEffect(() => { setReadMode(loadReadMode(large ? 'always' : 'voice')) }, [large])

  useEffect(() => { saveOfficerMarks(marks) }, [marks])

  useEffect(() => { saveChat(chatToSave(messages)) }, [messages])

  // shell.css keeps the frame only from 600px high, else the page scrolls: every measure below follows the scroller. The same query
  // as the CSS, so a fractional height under zoom cannot fall between the two.
  useEffect(() => {
    const query = globalThis.matchMedia?.('(min-height: 600px)')
    if (!query) return undefined
    const change = () => setShort(!query.matches)
    change()
    // Crossing 600px moves the conversation between its box and the page, and neither keeps the other's place. The question being
    // read is taken now, before a scroll in the new layout picks another one, and the layout effect brings it back to the top.
    // A send waiting to be pinned keeps its turn.
    const cross = () => {
      pinId.current ??= readingAt.current ?? latest.current.ask ?? null
      change()
    }
    query.addEventListener('change', cross)
    return () => query.removeEventListener('change', cross)
  }, [])

  // Before the paint, so a sent question is never seen at the foot first: the room at the end is set, then the question marked by
  // a send is brought up (in that order, or the box could not scroll far enough). An answer coming in only shrinks the room.
  useLayoutEffect(() => {
    const shown = !large && !receipt
    const opened = shown && !boxShown.current
    if (opened) pinId.current = latest.current.ask ?? null // opened, reloaded, back from Chữ lớn: as just after the last send
    if (opened) holdPin.current = pinId.current
    else if (pinId.current !== null) holdPin.current = null // a send pins its own question
    boxShown.current = shown
    if (!shown) return
    setTail()
    if (pinId.current !== null && pinTurn(pinId.current)) pinId.current = null
  }, [messages, busy, large, receipt, short])

  // The room at the end depends on the height of the conversation, which changes with the window and the ask box.
  useEffect(() => {
    const box = scrollRef.current
    if (!box || typeof ResizeObserver === 'undefined') return undefined
    // A box that shrinks without a window resize (the ask box grows) also moves the newest question away from its view.
    const chat = box.querySelector('.ask-chat')
    let frame = 0
    const size = () => {
      setTail()
      if (holdPin.current !== null) pinTurn(holdPin.current)
      measure.current()
    }
    const later = () => { frame = 0; size() }
    const letGo = () => { holdPin.current = null }
    const moves = ['wheel', 'touchstart', 'pointerdown', 'keydown']
    for (const type of moves) box.addEventListener(type, letGo, { passive: true })
    window.addEventListener('keydown', letGo)
    const watcher = new ResizeObserver((entries) => {
      if (entries.some((e) => e.target === box)) size()
      // The newest turn can also change height by itself (a paper card corrected, the officer form, a late image or font). Sizing
      // the room here would resize the chat again inside this callback, which the browser reports as a loop: it waits a frame.
      else frame ||= requestAnimationFrame(later)
    })
    watcher.observe(box)
    if (chat) watcher.observe(chat)
    return () => {
      cancelAnimationFrame(frame)
      watcher.disconnect()
      for (const type of moves) box.removeEventListener(type, letGo)
      window.removeEventListener('keydown', letGo)
    }
  }, [large, receipt])

  // The side panels' data. Not while the receipt shows: ending the session cleared the tab's session mark, and reading it would make a new one.
  useEffect(() => {
    if (receipt) return
    const tab = tabStorage()
    setKept({ papers: confirmed(tab).map((p) => ({ ...p, stored: genericName(p.source, tab) })), sheets: rememberedSheets(tab), recent: recentCodes(), since: sessionStart(tab) })
  }, [messages, marks, receipt])

  // The procedure list is asked for once and shared with `loai`, and only when a name from it can be drawn.
  const wantsServices = kept.sheets.length > 0 || messages.some((m) => m.role === 'bot' && (m.result?.serviceCode || m.reply?.serviceCode))
  useEffect(() => {
    if (!wantsServices || serviceList !== null) return
    loadServices().then((list) => { if (mounted.current) setServiceList(Array.isArray(list) ? list : []) })
  }, [wantsServices, serviceList])

  // The question the person is reading: the last one whose top has passed the middle of the conversation. The observer only says
  // when a question crosses the middle line; the choice is made from where the questions are then.
  const turnIds = askedTurns(messages).map((t) => t.id).join(',')
  useEffect(() => {
    const els = (turnIds ? turnIds.split(',') : []).map((id) => document.getElementById(`m-${id}`)).filter(Boolean)
    if (receipt || large || !els.length || typeof IntersectionObserver === 'undefined') {
      readingAt.current = null
      setCurrent(null)
      return undefined
    }
    const { el, target } = scrollBox()
    const pick = () => {
      const i = readingIndex(els.map((q) => q.getBoundingClientRect().top), scrollBox().view)
      readingAt.current = i < 0 ? null : Number(els[i].id.slice('m-'.length))
      setCurrent(readingAt.current)
    }
    // A jump (a link, Page Down, a fling) can carry a question over the band without a callback, so every scroll picks again too.
    let frame = 0
    const schedule = () => { frame ||= requestAnimationFrame(() => { frame = 0; pick() }) }
    const watcher = new IntersectionObserver(pick, { root: target === window ? null : el, rootMargin: '-49% 0px -49% 0px' })
    els.forEach((q) => watcher.observe(q))
    target.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    pick()
    return () => {
      watcher.disconnect()
      cancelAnimationFrame(frame)
      target.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [turnIds, receipt, large, short])

  // "Về câu mới nhất": shown while the newest question is more than one height of the conversation below it.
  useEffect(() => {
    let frame = 0
    const run = () => {
      frame = 0
      const turn = latest.current.turn === undefined ? null : document.getElementById(`m-${latest.current.turn}`)
      const far = Boolean(turn) && isFarBelow(turn.getBoundingClientRect(), scrollBox().view)
      awayNow.current = far
      setAway(far)
      if (!far) setFresh(false)
    }
    const schedule = () => { frame ||= requestAnimationFrame(run) }
    const { target } = scrollBox()
    measure.current = run
    run()
    target.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      target.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [large, receipt, short])

  // A new answer while the button shows turns its label into "Có câu trả lời mới". `awayNow` still holds the state from before the answer.
  useEffect(() => {
    const id = messages.findLast((m) => m.role === 'bot')?.id ?? -1
    if (id > newestBot.current && awayNow.current) setFresh(true)
    newestBot.current = id
    measure.current()
  }, [messages])

  // What scrolls the conversation: the box in the frame, the page in a short window, where the box does not scroll (shell.css).
  // On the page the top bar stays stuck over the text, so what is seen starts under it. The box counts only while the shell holds
  // the frame (its content a flex column one window high): a browser without :has() still gives the box its `overflow-y` but lets
  // it grow, and then the page scrolls. The page itself scrolls on to the footer either way, so its overflow tells nothing.
  function scrollBox() {
    const box = scrollRef.current
    if (box && getComputedStyle(box).overflowY === 'auto' && getComputedStyle(box.closest('.shell-content') ?? box).display === 'flex') {
      const { top, bottom } = box.getBoundingClientRect()
      return { el: box, target: box, view: { top, bottom } }
    }
    const bar = Math.max(0, document.querySelector('.top-bar')?.getBoundingClientRect().bottom ?? 0)
    return { el: document.scrollingElement, target: window, view: { top: bar, bottom: window.innerHeight } }
  }

  // Brings turn `id` to the top of the conversation; false while it is not drawn yet. Only its top is placed, so a turn taller
  // than the conversation shows its start. Instant unless asked: after a send the question must already be there when it shows.
  function pinTurn(id, smooth = false) {
    const turn = document.getElementById(`m-${id}`)
    if (!turn) return false
    const { el, view } = scrollBox()
    const top = pinTopDelta(turn.getBoundingClientRect(), view)
    // Measured on screen, scrolled before the page zoom (DESIGN.md section 4, Scale).
    if (Math.abs(top) >= 0.5) el.scrollBy({ top: layoutPx(top), behavior: smooth && smoothScroll() ? 'smooth' : 'auto' })
    return true
  }

  // A question picked in the session column comes up, and the focus goes to it so the next Tab or arrow starts from there; the
  // scroll is already under way (smooth), which a focus that scrolled too would cut short.
  function showTurn(id) {
    holdPin.current = null
    pinTurn(id, true)
    document.getElementById(`m-${id}`)?.focus({ preventScroll: true })
  }

  // Sizes the room at the end of the chat from the top of the newest question to the end of what follows it, the room itself left
  // out. None without a question or in a short window, where the page goes on with the ask box below.
  function setTail() {
    const tail = tailRef.current
    if (!tail) return
    const { el } = scrollBox()
    const question = latest.current.ask === undefined ? null : document.getElementById(`m-${latest.current.ask}`)
    const end = tail.previousElementSibling
    const room = question && end && el === scrollRef.current ? tailSpace(el.clientHeight, layoutPx(end.getBoundingClientRect().bottom - question.getBoundingClientRect().top)) : 0
    tail.hidden = room === 0
    tail.style.height = `${room}px`
  }

  // "Hỏi lại" and "Thử lại" send the question above turn `m` again without a new bubble: that bubble comes up as a sent one does.
  const pinAsked = (m) => { pinId.current = messages.findLast((x) => x.role === 'user' && x.id < m.id)?.id ?? null }

  function jumpToLatest() {
    holdPin.current = null
    if (latest.current.turn !== undefined) pinTurn(latest.current.turn, true)
    setFresh(false)
  }

  const patchReading = (id, patch) => setReading((r) => (r?.id === id ? { ...r, ...patch } : r))

  // The answer and its basis path are read apart, each with its own sentences, so each reading has its own id.
  const readId = (m, path) => (path ? `path-${m.id}` : m.id)

  function startReading(m, path = false) {
    const id = readId(m, path)
    const p = getPlayer()
    p.unlock()
    setReading({ id, state: 'preparing', index: null, notes: {} })
    p.play(path ? m.result.pathSpeech : m.result.speech, {
      sentence: (i) => patchReading(id, { index: i }),
      skip: (i, note) => setReading((r) => (r?.id === id ? { ...r, notes: { ...r.notes, [i]: note } } : r)),
      state: (s) => patchReading(id, { state: s }),
    })
  }

  // `req` is what /public/ask takes: question, history, and when known wardCode, serviceCode, prevServiceCode, facts and clarifyRounds.
  async function send(req, askedByVoice = false) {
    inFlight.current = true
    editing.current = null // any request ends an edit: later turns are not the ones being edited
    setBusy(true)
    const body = { ...req, clarifyRounds: req.clarifyRounds ?? 0 }
    Object.keys(body).forEach((k) => body[k] === undefined && delete body[k])
    // Every paper read on the page rides along as corrected, confirmed or not, and the confirmed ones from before (spec 6.4, 6.6),
    // the newest that keep the body within the limit of /public/ask.
    const papers = fitPapers(body, pagePapers(messages, earlierPapers()))
    if (papers.length) body.papers = papers
    const bot = { id: nextId.current++, role: 'bot', ...req, clarifyRounds: req.clarifyRounds ?? 0, askedByVoice }
    const call = new AbortController()
    const began = epoch.current
    asker.current = call
    setAsking(true)
    try {
      bot.result = await publicApi('/ask', { method: 'POST', body, signal: call.signal })
    } catch (e) {
      // Whoever stopped it decides, not the shape of the error: a stopped call is not a failure, so no error card.
      if (call.signal.aborted) bot.result = { kind: 'stopped' }
      else bot.error = e.status === 413 && body.papers ? ASK_TOO_BIG : e.message
    }
    if (began !== epoch.current) return // newConversation() already reset the state of this call
    asker.current = null
    inFlight.current = false
    setBusy(false)
    setAsking(false)
    // What was settled for a procedure goes to the sheet of that procedure (/phieu): option values only, never a value read from a paper.
    if (bot.result?.serviceCode) rememberConversation({ serviceCode: bot.result.serviceCode, wardCode: bot.result.ward?.code ?? bot.wardCode, facts: bot.facts })
    setMessages((list) => [...list, bot])
    // An answer that arrives after the person left the page is not read.
    if (mounted.current && live.current.speak && bot.result?.speech?.length && shouldAutoRead(live.current.readMode, askedByVoice)) startReading(bot)
  }

  const stopAsking = () => asker.current?.abort()

  // The chat and what hangs on it, emptied: shared by "Cuộc hỏi mới" and "Kết thúc phiên", which differ only in the keys they clear.
  function resetChat(keys) {
    if (asker.current || photoCall.current) {
      epoch.current += 1
      stopAsking()
      photoCall.current?.abort() // a read that ends after this writes nothing: no card, no value, no reply call
      asker.current = null
      photoCall.current = null
      inFlight.current = false
      setBusy(false)
      setAsking(false)
    }
    getPlayer().stop()
    setReading(null)
    clearKeys(keys, tabStorage())
    setMessages([])
    setMarks([])
    setInput('')
    heard.current = false
    editing.current = null
    pinId.current = null
    setAttached([])
    setRefused([])
    // The photos of the cleared chat are gone with it, so every object URL of the page can be freed, not only the attached ones.
    urls.current.forEach((u) => URL.revokeObjectURL(u))
    urls.current.clear()
  }

  // "Cuộc hỏi mới": a clean chat for a different matter. The papers read (vnegov.giay), the sheet codes and the codes sent to the Sở
  // stay: the same person still needs them. Only "Kết thúc phiên" clears those.
  function newConversation() {
    resetChat(NEW_CONVERSATION_KEYS)
    if (!large) scrollBox().el.scrollTo({ top: 0 }) // Chữ lớn has no conversation box and keeps its own place (spec 4.8)
    inputRef.current?.focus()
  }

  // What "Kết thúc phiên" will clear and what survives it, read from the page and the tab as they are now (before any clearing).
  const sessionSnapshot = () => ({
    questions: askedTurns(messages).length,
    papers: paperCount(messages, confirmed(tabStorage())),
    sheets: rememberedSheets(tabStorage()),
    sent: splitCodes(recentCodes(), sessionStart(tabStorage())).session,
  })

  // "Kết thúc phiên": the next person on this device must find nothing of the last one. The codes are read first (they are cleared
  // below), and only they go on the receipt, which lives in page memory.
  function endSession() {
    const kept = sessionSnapshot()
    setEnding(false) // while the dialog stays open, every render reads the snapshot, which would make the session mark again
    resetChat(END_SESSION_KEYS)
    edits.current.clear()
    setKept((k) => ({ ...k, papers: [], sheets: [], since: null })) // the panels are redrawn from the tab only after the receipt: until then they hold nothing of this session
    chooseDay(null)
    setReceipt({ at: new Date(), ...kept })
  }

  // "Cuộc hỏi mới" on the receipt: the page is a fresh one, with a new session mark.
  function leaveReceipt() {
    setReceipt(null)
    sessionStart(tabStorage())
    focusAsk.current = true
  }

  useEffect(() => {
    if (receipt || !focusAsk.current) return
    focusAsk.current = false
    inputRef.current?.focus()
  }, [receipt])

  const endSessionRequested = () => setEnding(true)

  // "Hỏi lại" on a stopped turn: the turn goes, and the same question is sent again.
  function askAgain(m) {
    if (busy || inFlight.current) return
    pinAsked(m)
    setMessages((list) => list.filter((x) => x.id !== m.id))
    return send(requestOf(m), m.askedByVoice)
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
    setAttachAsked(true)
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

  function nextSource() {
    const { last, source } = takeSource(lastSource.current, confirmed())
    lastSource.current = last
    return source
  }

  // The kinds of paper the procedure asks for: a hint for the reader, which guesses from the photo alone without it.
  const loadServices = () => (services.current ??= publicApi('/services').catch(() => { services.current = null; return [] }))

  async function loai(code) {
    if (!code) return []
    return expectedTypes(await loadServices(), code)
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
    if (busy || inFlight.current || (!entries.length && !out.length)) return
    inFlight.current = true
    getPlayer().unlock()
    getPlayer().stop()
    heard.current = false // the words sent with the photos are spent, like a question's
    const message = text.trim()
    const serviceCode = turnService()
    const items = [
      ...entries.map((e) => ({ key: e.key, source: nextSource(), name: e.name, url: e.url, file: e.file, state: 'reading' })),
      ...out.map((r) => ({ key: fileKey.current++, name: r.name, state: 'error', error: r.reason })),
    ]
    const userId = nextId.current++
    const turnId = nextId.current++
    pinId.current = userId
    setMessages((list) => [...list,
      { id: userId, role: 'user', text: message, files: entries.map(({ key, name, url }) => ({ key, name, url })) },
      // Words that ask something are asked as a question once the papers are read (followUp): at once in the normal mode, and in
      // Chữ lớn, which keeps one task per screen, when the person leaves the screen of the papers with "Hỏi tiếp". Words that only ask
      // what the paper is are not: the paper reply says it, and a second answer would only repeat it.
      { id: turnId, role: 'bot', kind: 'papers', message, serviceCode, items, ...(asksSomething(message) && !asksWhatItIs(message) && { followUp: { question: message, bubble: userId } }) }])
    setInput('')
    setAttached([])
    setRefused([])
    setBusy(true)
    const call = beginPhotoCall()
    try {
      await readAndReply(turnId, { items, message, serviceCode }, call)
    } catch (e) {
      if (call.stale()) return // the chat was emptied meanwhile: the turn it belonged to is gone
      // A fault of this page, not of a file: the turn still ends, says so, and no card is left reading.
      setMessages((list) => list.map((m) => (m.id === turnId
        ? { ...m, replying: false, replyError: replyFailure(e), items: m.items.map((i) => (i.state === 'reading' ? { ...i, state: 'error', ...readFailure(e) } : i)) }
        : m)))
    } finally {
      // A stale call was ended by resetChat, and a new turn may be running since: it must keep its own busy state.
      if (!call.stale()) {
        photoCall.current = null
        inFlight.current = false
        setBusy(false)
      }
    }
  }

  // The abort handle of a turn of photos and the check every await of it makes: once "Cuộc hỏi mới" or leaving the page ended it
  // (resetChat bumps `epoch` and aborts), nothing it still holds may be written to the page.
  function beginPhotoCall() {
    const controller = new AbortController()
    const began = epoch.current
    photoCall.current = controller
    return { signal: controller.signal, stale: () => controller.signal.aborted || began !== epoch.current }
  }

  async function readAndReply(turnId, { items, message, serviceCode }, call) {
    const kinds = await loai(serviceCode)
    if (call.stale()) return
    const readOne = async (item) => {
      const n = sourceNumber(item.source)
      const query = new URLSearchParams({ ...(serviceCode && { thuTuc: serviceCode }), ...(n <= 99 && { anh: String(n) }), ...(kinds.length && { loai: kinds.join(',') }) })
      try {
        const reading = await publicApi(`/papers/read?${query}`, { method: 'POST', body: item.file, headers: { 'Content-Type': item.file.type }, signal: call.signal })
        if (call.stale()) throw new Error('stopped')
        const card = settled(reading)
        if (card.values) edits.current.set(item.key, card.values)
        patchItem(turnId, item.key, card)
        return reading
      } catch (e) {
        if (call.stale()) throw e
        const failed = readFailure(e)
        patchItem(turnId, item.key, { state: 'error', ...failed })
        throw new Error(failed.error)
      }
    }
    const results = await readAll(items.filter((i) => i.state === 'reading'), readOne)
    if (call.stale()) return
    // The reply checks the papers as they are now: a card corrected while the next file was still read counts with its correction.
    const read = results.filter((r) => r.reading).map((r) => corrected({ source: r.file.source, reading: r.reading, values: edits.current.get(r.file.key) }))
    await replyTo(turnId, { message, items: read, serviceCode }, call)
  }

  // The server's checks and reply for what was read. With no paper among the photos there is nothing to check: no call, and
  // the cards' own sentences are the reply. The papers confirmed before go along, so this turn's are checked against them too.
  async function replyTo(turnId, { message, items, serviceCode }, call) {
    const body = replyBody({ message, items, serviceCode, earlier: earlierPapers() })
    if (!body || call.stale()) return
    patchTurn(turnId, { replying: true, replyError: undefined })
    try {
      const reply = await publicApi('/papers/reply', { method: 'POST', body, signal: call.signal })
      if (call.stale()) return
      patchTurn(turnId, { replying: false, reply })
    } catch (e) {
      if (!call.stale()) patchTurn(turnId, { replying: false, replyError: replyFailure(e) })
    }
  }

  // "Thử lại" on a failed reply asks again with the papers as they are now, without reading the photos again.
  async function retryReply(m) {
    if (busy) return
    setBusy(true)
    const call = beginPhotoCall()
    try {
      await replyTo(m.id, { message: m.message, items: m.items.filter((i) => i.state === 'paper').map(corrected), serviceCode: m.serviceCode }, call)
    } catch (e) {
      if (!call.stale()) patchTurn(m.id, { replying: false, replyError: replyFailure(e) })
    } finally {
      if (!call.stale()) {
        photoCall.current = null
        setBusy(false)
      }
    }
  }

  // A correction on a confirmed card is kept for the sheet at once: the paper of the same type is saved again over the old values.
  function editItem(m, item, id, value) {
    const values = { ...item.values, [id]: value }
    edits.current.set(item.key, values)
    if (item.confirmed) addPaper(confirmedPaper({ ...item, values }))
    patchItem(m.id, item.key, { values })
  }

  // Only a confirmed paper is kept for the sheet and the declaration form (sessionStorage, this tab only); a follow-up question
  // carries every paper of the page, confirmed or not.
  function confirmItem(m, item) {
    addPaper(confirmedPaper(item))
    patchItem(m.id, item.key, { confirmed: true })
  }

  // "Thử lại" on a failed file sends it again as a new turn; the old card gives up its button so it cannot start another.
  function retryItem(m, item) {
    if (busy) return
    patchItem(m.id, item.key, { retry: false })
    sendPapers([{ key: fileKey.current++, file: item.file, name: item.name, url: item.url }], '')
  }

  // Chữ lớn sends a photo the moment it is taken, so while a turn runs its pickers stay shut (the photo would be dropped).
  const pickLocked = large && busy

  function submit(text) {
    if (attached.length) {
      editing.current = null
      return sendPapers(attached, text)
    }
    setRefused([])
    // The old pair goes with the new question, so its words are not in the history the new one carries.
    const { messages: kept, ask: goes } = editSend(messages, editing.current, text)
    if (goes && kept !== messages && !busy && !inFlight.current) setMessages(kept)
    return ask(text, undefined, undefined, undefined, undefined, kept)
  }

  function editQuestion(m) {
    setInput(m.text)
    editing.current = m.id
    // After the render that puts the words in the box, so there is something to select.
    requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })
  }

  // `shown` is the id of a bubble that already shows the question (the words sent with photos): no second bubble, and that bubble
  // stays out of the history so the question is not sent twice. `withPhotos` tells the server the question is about those photos.
  function ask(text, byVoice = heard.current, shown, withPhotos, suggested, list = messages) {
    const question = text.trim()
    if (!question || busy || inFlight.current) return
    getPlayer().unlock() // inside the tap: Safari plays only after a gesture
    getPlayer().stop()
    heard.current = false
    // A new question keeps what the last answer settled: the ward and the person's circumstances. The procedure is only a hint
    // (prevServiceCode): the new question may be about another one, so it never starts that procedure's rule questions. A paper
    // reply that chose a procedure after the last answer gives the hint instead.
    const prev = list.findLast((m) => m.role === 'bot' && m.result && m.result.kind !== 'stopped')
    const paperTurn = list.findLast((m) => m.kind === 'papers' && m.reply?.serviceCode)
    const hint = paperTurn && (!prev || paperTurn.id > prev.id) ? paperTurn.reply.serviceCode : prev?.result.serviceCode ?? prev?.serviceCode ?? prev?.prevServiceCode
    const history = askHistory(list.filter((m) => !(m.files && !m.text) && m.id !== shown)) // a turn of photos alone has no words to recall
    if (shown === undefined) {
      const id = nextId.current++
      pinId.current = id
      setMessages((list) => [...list, { id, role: 'user', text: question, ...(suggested && { suggested: true }) }])
      setInput('')
    }
    return send({ question, history, wardCode: prev?.result.ward?.code ?? prev?.wardCode, facts: prev?.facts, prevServiceCode: hint, withPhotos }, byVoice)
  }

  // A suggestion chip asks its question as the person's own turn, but the words are the assistant's: `suggested` keeps them out of
  // what the Hỏi cán bộ dialog drafts from and hands the Sở as the person's words.
  const askSuggested = (q) => ask(q, false, undefined, undefined, true)

  // The words sent with the photos of turn `m`, asked once. Without a paper read in the turn there is nothing they can be about, so
  // they are dropped. Returns whether the question went.
  function askFollowUp(m) {
    patchTurn(m.id, { followUp: undefined })
    if (!pagePapers([m], []).length) return false
    ask(m.followUp.question, false, m.followUp.bubble, true)
    return true
  }

  // In the normal mode the words sent with photos that ask something are asked once the turn is done, so the answer follows the
  // paper reply. Read here, after the render, so the question carries the papers this turn read.
  useEffect(() => {
    const m = busy || inFlight.current || large ? null : messages.find((x) => x.followUp && !x.replying)
    if (m) askFollowUp(m)
  }, [messages, busy, large])

  // The person answered the assistant's question back, with a button or typed words: the answer is shown as their reply, and the
  // same question goes again with it (followUp). An answer is not a question, so it stays out of the history sent to the server.
  function respond(m, text, pick) {
    if (busy || inFlight.current) return
    getPlayer().unlock()
    getPlayer().stop()
    const id = nextId.current++
    pinId.current = id
    setMessages((list) => [...list, { id, role: 'user', text, choice: true }])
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
  const readingOf = (m, path) => (reading?.id === readId(m, path) ? reading : null)
  const handlers = (m, path) => ({ onRead: () => startReading(m, path), onPause: () => getPlayer().pause(), onResume: () => getPlayer().resume(), onStop: () => getPlayer().stop() })

  // The row under the newest answer only, and never in Chữ lớn: its screens have their own buttons. A paper reply has no
  // "Hỏi lại" (its photos are gone after a reload); `officer` is the "Hỏi cán bộ" for a turn whose card has none.
  const tools = (m, copy, retry, officer) => !large && isLatest(m) && (
    <AnswerTools copy={copy} onRetry={retry ? () => askAgain(m) : undefined} feedback={m.feedback} onFeedback={(v) => patchTurn(m.id, { feedback: v })} officer={officer || undefined} />
  )

  function paperTurn(m) {
    return (
      <div className="paper-turn">
        {m.items.map((item) => (
          <PaperCard key={item.key} item={item} busy={busy} pickLocked={pickLocked} onChange={(id, v) => editItem(m, item, id, v)} onConfirm={() => confirmItem(m, item)}
            onRetake={() => openPicker('camera')} onOther={() => openPicker('files')} onRetry={item.file && item.retry ? () => retryItem(m, item) : undefined}
            onType={large ? undefined : () => inputRef.current?.focus()} />
        ))}
        {m.replying && (
          <div aria-busy="true">
            <Skeleton lines={2} />
            <span className="visually-hidden" role="status">Đang kiểm các giấy</span>
          </div>
        )}
        {m.reply && <PaperReplyCard reply={m.reply} latest={m.id === primaryId} onAsk={askSuggested} onUpload={() => openPicker('files')} disabled={busy} />}
        {m.reply && tools(m, copyText(m.reply), false, (m.message ?? '').trim().length >= 5 && <OfficerAsk question={m.message} reason="Người dân thấy câu trả lời về giấy chưa đúng" />)}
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

  const photosRunning = (m) => m?.kind === 'papers' && (m.replying || m.items.some((i) => i.state === 'reading'))

  // Only the newest reply with a procedure, answer or paper reply, holds the primary "Chuẩn bị hồ sơ" (ids only grow).
  const primaryId = Math.max(latestAnswerId(messages) ?? -1, messages.findLast((m) => m.reply)?.id ?? -1)
  // "Hỏi cán bộ" on a card only for the newest turn, even when an older answer is still the primary one.
  const lastId = messages.at(-1)?.id
  // "Sửa câu hỏi" only under the newest question of the person: an older one would drop the answers after it.
  const lastUserId = messages.findLast((m) => m.role === 'user')?.id

  const markSent = (at) => { if (Number.isInteger(at)) setMarks((list) => (list.includes(at) ? list : [...list, at])) }
  // setCloseFn(fn) stores fn itself: a bare function passed to a state setter would be called as an updater.
  const [closeFn, storeCloseFn] = useState(null)
  const setCloseFn = useCallback((fn) => storeCloseFn(() => fn), [])
  const dialog = { closeFn, setCloseFn }
  const officerPage = { messages, marks, markSent, dialog }

  // Each card tells its "Hỏi cán bộ" which message it is, so an older card's question stops there (also in Chữ lớn, which draws it).
  // A message with no card stays null, without the wrapper: Chữ lớn then draws a card of its own.
  const reply = (m) => {
    const shown = card(m)
    return shown && <OfficerTurn.Provider value={{ at: m.id }}>{shown}</OfficerTurn.Provider>
  }

  function card(m) {
    if (m.kind === 'papers') return paperTurn(m)
    if (m.error) return <ErrorCard message={m.error} question={m.question} officer={m.id === lastId} canRetry={isLatest(m)} onRetry={() => { pinAsked(m); send(requestOf(m), m.askedByVoice) }} />
    const r = m.result
    if (r.kind === 'stopped') {
      return (
        <>
          <p className="msg-stopped">Đã dừng. Bạn có thể hỏi lại.</p>
          {isLatest(m) && <div className="blk-actions"><button type="button" className="btn" onClick={() => askAgain(m)}><ArrowClockwise aria-hidden="true" />Hỏi lại</button></div>}
        </>
      )
    }
    const choices = choiceView(r)
    if (choices) {
      return (
        <>
          <ChoiceBlock text={choices.text} options={choices.options} disabled={!isLatest(m)} onChoose={(o) => choose(m, o)} onType={choices.freeText ? (text) => typed(m, text) : undefined} />
          {choices.officer && <div className="blk-actions"><OfficerAsk offer={m.id === lastId} question={m.question} serviceCode={m.serviceCode} wardCode={m.wardCode} facts={m.facts} reason={ASK_BACK_REASON} /></div>}
        </>
      )
    }
    if (r.kind === 'answer') {
      const read = speak && r.speech?.length ? { speech: r.speech, reading: readingOf(m), ...handlers(m) } : null
      const readPath = speak && r.pathSpeech?.length ? { speech: r.pathSpeech, reading: readingOf(m, true), ...handlers(m, true) } : null
      return (
        <>
          <AnswerCard uid={m.id} result={r} question={m.question} facts={m.facts} read={read} readPath={readPath} asOfNote={asOfNote(r)} latest={m.id === primaryId} officer={m.id === lastId} />
          {tools(m, copyText(r), true)}
        </>
      )
    }
    const view = replyView(r)
    // A suggestion is a new question, not an answer to this one.
    if (view?.kind === 'greeting') return <GreetingCard text={view.text} suggestions={view.suggestions} links={view.links} onAsk={askSuggested} disabled={busy} />
    if (view?.kind === 'no-basis') {
      return (
        <>
          <NoBasisCard text={view.text} note={view.note} suggestions={view.suggestions} onAsk={askSuggested} disabled={busy} question={m.question} serviceCode={m.serviceCode} wardCode={m.wardCode} facts={m.facts} officer={m.id === lastId} />
          {tools(m, copyText(r), true)}
        </>
      )
    }
    return null
  }

  // The person's photos above their message, outside its bubble (DESIGN.md, Photo bubble); a PDF has no picture of its own
  // here, so it shows its name.
  const photoBubble = (m) => (
    <div key={m.id} id={`m-${m.id}`} tabIndex={-1} className="msg-photos" role="group" aria-label="Ảnh đã gửi">
      {m.files.length > 0 && (
        <ul className="msg-thumbs" aria-label="Ảnh đã gửi">
          {/* After a reload the photo is gone (its object URL died with the page): the file's name stands in its place. */}
          {m.files.map((f) => <li key={f.key}>{f.url ? <img src={f.url} alt={f.name} /> : <span className="msg-thumb-file">{/\.pdf$/i.test(f.name) ? <FilePdf aria-hidden="true" /> : <FileImage aria-hidden="true" />}{f.name}</span>}</li>)}
        </ul>
      )}
      {m.text && <p className="msg me">{m.text}</p>}
    </div>
  )

  const onMicTap = () => { getPlayer().stop(); getPlayer().unlock() } // stops the reading and unlocks sound for the answer
  // Emptying the box abandons "Sửa câu hỏi": the next words are a new question and must not delete the old pair.
  const onInput = (text) => { setInput(text); editing.current = stillEditing(editing.current, text); if (!text) heard.current = false }
  const onMicText = (text, final) => { setInput(text); if (final) { heard.current = true; inputRef.current?.focus() } }

  const pickers = (
    <>
      <input ref={fileInput} type="file" accept={FILE_TYPES} multiple hidden onChange={picked} />
      <input ref={cameraInput} type="file" accept={FILE_TYPES} capture="environment" hidden onChange={picked} />
    </>
  )

  const canEnd = !receipt && (messages.length > 0 || confirmed(tabStorage()).length > 0 || rememberedSheets(tabStorage()).length > 0 || hasConversations(tabStorage()))

  const closing = ending ? sessionSnapshot() : null

  // The side panels: this session's codes on the left, the earlier ones this device remembers (and are not on the left) on the right.
  const listed = serviceList ?? []
  const popular = popularOf(listed) // the welcome's procedures
  const nextService = nextStepService(messages, listed)
  const { session: sentCodes, earlier: earlierCodes } = splitCodes(kept.recent, kept.since)
  const panelPapers = kept.papers.map((p) => ({ source: p.source, docType: p.docType, name: paperName(messages, p) }))
  const panelSheets = kept.sheets.map((s) => ({ ...s, name: listed.find((x) => x.code === s.serviceCode)?.name }))

  if (large) {
    const last = messages.findLast((m) => m.role === 'bot' && m.result?.serviceCode)
    return (
      <>
        {pickers}
        <OfficerPage.Provider value={officerPage}>
          <LargeAsk a={{ messages, busy, input, setInput, onInput, inputRef, maxQuestion: MAX_QUESTION, micNote, setMicNote, onMicText, onMicTap, body, reply,
            ask: (text) => ask(text), askFollowUp, choose, typed, serviceCode: last?.result.serviceCode, camera: { id: CAMERA_ID, open: () => openPicker('camera'), note: paperInfo.note, asked: attachAsked },
            session: { onNew: newConversation, onEnd: endSessionRequested, onLeave: leaveReceipt, receipt } }} />
          {/* Inside the provider: the dialog tells the page how Back closes it. */}
          {closing && <EndSessionDialog open size="lg" questions={closing.questions} papers={closing.papers} hasCodes={closing.sheets.length + closing.sent.length > 0}
            onCancel={() => setEnding(false)} onConfirm={endSession} />}
        </OfficerPage.Provider>
      </>
    )
  }

  const sessionBar = (
    <SessionBar status={online} count={sessionCountText(askedTurns(messages).length, paperCount(messages, confirmed(tabStorage())))} canNew={messages.length > 0 || receipt !== null} canEnd={canEnd}
      onNew={receipt ? leaveReceipt : newConversation} onEnd={endSessionRequested}
      options={<AskOptions speak={speak} readMode={readMode} onReadMode={(v) => { setReadMode(v); saveReadMode(v) }} />} />
  )

  // .ask-app turns the shell into the window-high frame (shell.css); the receipt leaves it out, so its page scrolls as before.
  return (
    <section className={receipt ? 'ask-page' : 'ask-page ask-app'} aria-labelledby="h-ask">
      {receipt && sessionBar}
      {pickers}
      {closing && <EndSessionDialog open questions={closing.questions} papers={closing.papers} hasCodes={closing.sheets.length + closing.sent.length > 0}
        onCancel={() => setEnding(false)} onConfirm={endSession} />}
      {!receipt && <AskHero />}
      {receipt ? <SessionReceipt {...receipt} onNew={leaveReceipt} /> : (
        <OfficerPage.Provider value={officerPage}>
          <div className="ask-layout" data-fold={folded ? '' : undefined}>
            <SessionPanel turns={askedTurns(messages)} papers={panelPapers} sheets={panelSheets} sent={sentCodes} current={current} onShow={showTurn}
              folded={folded} onFold={() => { setFolded(!folded); saveFolded(!folded) }} examples={EXAMPLES} onAsk={(e) => ask(e, false)}
              canNew={messages.length > 0} canEnd={canEnd} onNew={newConversation} onEnd={endSessionRequested} />
            <div className="ask-chatcol">
              {sessionBar}
              {/* A named stop of the keyboard only while it scrolls by itself: in a short window the page scrolls and the arrows already work. */}
              <div ref={scrollRef} className="ask-scroll" role={short ? undefined : 'region'} tabIndex={short ? undefined : 0} aria-label={short ? undefined : 'Cuộc hỏi'}>
                <div className="ask-chat" role="log" aria-live="polite" aria-label="Cuộc trò chuyện" aria-busy={busy}>
                  {messages.map((m) => (m.role === 'user'
                    ? m.files ? photoBubble(m) : (
                      <Fragment key={m.id}>
                        <div className="msg-line msg-line-me">
                          <p id={`m-${m.id}`} tabIndex={-1} className="msg me" data-choice={m.choice ? '' : undefined}>{m.text}</p>
                          <span className="ask-avatar ask-avatar-me" aria-hidden="true"><User /></span>
                        </div>
                        {m.id === lastUserId && canEdit(m) && !busy && (
                          <button type="button" className="btn btn-ghost msg-edit" onClick={() => editQuestion(m)}><PencilSimple aria-hidden="true" />Sửa câu hỏi</button>
                        )}
                      </Fragment>
                    )
                    : (
                      <div key={m.id} className="msg-line msg-line-bot">
                        <span className="ask-avatar ask-avatar-bot" aria-hidden="true"><img src="/giao-dien/tro-ly.webp" alt="" /></span>
                        <div id={`m-${m.id}`} className="msg ai">{reply(m)}</div>
                      </div>
                    )))}
                  {/* A turn of photos shows its own progress on each card; the question asked after it shows this one. */}
                  {busy && !photosRunning(messages.at(-1)) && (
                    <div className="msg ai" role="status">
                      <div className="skeleton" style={{ '--sk-w': '70%' }} />
                      <div className="skeleton" style={{ '--sk-w': '45%' }} />
                      <span className="visually-hidden">Đang tìm căn cứ</span>
                    </div>
                  )}
                  {!messages.length && !busy && (
                    <AskWelcome services={popular} onAsk={(q) => ask(q, false)} onOfficer={() => inputRef.current?.focus()}
                      onExplain={() => { onInput('Giải thích quy định về '); inputRef.current?.focus() }} />
                  )}
                  <div ref={tailRef} className="ask-tail" aria-hidden="true" />
                </div>
                {/* The page's one status region: it says when an answer came while the person was reading above. */}
                <p className="visually-hidden" role="status">{away && fresh ? 'Có câu trả lời mới' : ''}</p>
                {away && <button type="button" className="btn ask-jump" onClick={jumpToLatest}><ArrowDown aria-hidden="true" />{fresh ? 'Có câu trả lời mới' : 'Về câu mới nhất'}</button>}
              </div>
              <div className="ask-dock">
                <Composer id="question" label="Câu hỏi của bạn" value={input} busy={busy} onStop={asking ? stopAsking : undefined} inputRef={inputRef} placeholder="Nhập câu hỏi của bạn..."
                  onChange={onInput} onSubmit={submit} onHeard={() => { heard.current = true }} onMicTap={onMicTap} help={NO_ID_NUMBERS} primary
                  officer attach={{ files: attached, refused, onOpen: openPicker, onRemove: removeFile, note: paperInfo.note }} />
              </div>
            </div>
            <NextStepPanel service={nextService} earlier={earlierCodes} onWriteOfficer={() => inputRef.current?.focus()}
              stage={nextService ? 3 : panelPapers.length > 0 ? 2 : 1} />
          </div>
        </OfficerPage.Provider>
      )}
    </section>
  )
}
