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
import { useEffect, useReducer, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Files, X } from '@phosphor-icons/react'
import { publicApi } from '../../lib/api.js'
import { conversationFor } from '../../lib/paperSession.js'
import { answerRows, confirmedBody, initial, leftCount, previewBody, recall, reduce, remember, saidInSession, sheetRows, statusLine, waitingCells, afterSave } from '../../lib/precheck.js'
import { rememberCode } from '../../lib/recentCodes.js'
import { useBusy } from '../../lib/useBusy.js'
import { useSpeech } from '../../lib/useSpeech.js'
import { useLargeText } from '../LargeTextContext.js'
import ActionBar from '../ui/ActionBar.js'
import AskOffice from './AskOffice.js'
import FactStep from './FactStep.js'
import FormStep from './FormStep.js'
import PaperStep from './PaperStep.js'
import PrecheckSheet from './PrecheckSheet.js'
import ResultStep from './ResultStep.js'
import StepBar, { STEPS } from './StepBar.js'

const enc = encodeURIComponent
const CHECK_AGAIN_MS = 12_000

// A reopened file is read as saved; a new one starts from what this tab remembers, then from what Hỏi đáp settled for the procedure.
function start(serviceCode, opened, first) {
  if (opened) return reduce(initial(serviceCode), { type: 'loaded', ...opened })
  const base = recall(serviceCode) ?? initial(serviceCode)
  const said = conversationFor(serviceCode).facts
  return first.precheck.questions.reduce((s, q) => {
    const value = said[q.id]
    return !Object.hasOwn(s.marks.facts, q.id) && q.options.some((o) => o.value === value) ? reduce(s, { type: 'answer', fact: q.id, value }) : s
  }, base)
}

/**
 * The four steps of the pre-check file (design 2026-11-26-tien-kiem-design, section 5.2). `first` is the answer of the check made when
 * the page opened (it also decided that this procedure can be pre-checked); `opened` is the saved file when it is opened by its code.
 * The file lives in the tab: only what the citizen confirmed is sent to a check, and nothing is stored until "Lưu hồ sơ, lấy mã"
 * or "Gửi Sở".
 */
export default function Precheck({ serviceCode, name, first, opened }) {
  const large = useLargeText()
  const voice = useSpeech()
  const { busy, error, run } = useBusy()
  // The file this page starts with and the body it would send: a reopened file is already checked for that body.
  const begun = useRef(null)
  if (!begun.current) {
    const file = start(serviceCode, opened, first)
    begun.current = { file, key: JSON.stringify(confirmedBody(file)) }
  }
  const [state, dispatch] = useReducer(reduce, begun.current.file)
  const [checked, setChecked] = useState({ res: opened ?? first, key: opened ? begun.current.key : null })
  const [failure, setFailure] = useState('')
  const [question, setQuestion] = useState(0)
  const [selected, setSelected] = useState(null)
  const [cards, setCards] = useState({})
  const [saved, setSaved] = useState(opened ? { expiresAt: opened.expiresAt, canEmail: Boolean(opened.canEmail) } : null)
  const [viewing, setViewing] = useState(false)
  const [asking, setAsking] = useState(false)
  const [said, setSaid] = useState('')
  const [, setPapers] = useState(0)
  const [again, setAgain] = useState(0)
  const heading = useRef(null)
  const drawer = useRef(null)
  const sourceRef = useRef(0)
  const moved = useRef(false)
  const before = useRef(state)

  const body = confirmedBody(state)
  const key = JSON.stringify(body)
  const known = useRef(null)
  known.current = checked.key
  const saveKey = useRef(opened ? begun.current.key : null)
  const cardsRef = useRef(cards)
  cardsRef.current = cards
  const { checklist, precheck } = checked.res
  // After a check fails for this body the last good answer stays and is said to be out of date; the retry still runs, and a second failure gives it up.
  const stale = Boolean(failure) && key !== checked.key
  const pending = key !== checked.key && !stale
  const dirty = state.code !== null && saveKey.current !== key

  // Every confirmed change is checked again, gathered in 300 ms, on the screens that show the answer: the papers the answers ask for
  // (step 2) and the result (step 4), and the question the voice reads (step 1, when the server can read aloud). The check allows 30 a
  // minute, and typing the declaration (step 3) needs none. A check that fails is tried once more later, then given up (the person
  // can ask again where it matters); the last good answer stays and says it is out of date.
  const wanted = state.step === 2 || state.step === 4 || (state.step === 1 && voice.speak)
  useEffect(() => {
    setFailure('')
    if (!wanted || key === known.current) return undefined
    const ctl = new AbortController()
    let timer
    let failed = 0
    const run = () => publicApi(`/precheck/${enc(serviceCode)}/check`, { method: 'POST', body, signal: ctl.signal }).then(
      (res) => { setChecked({ res, key }); setFailure('') },
      (e) => {
        if (ctl.signal.aborted || e?.superseded) return
        failed += 1
        setFailure(e.message || 'Chưa kiểm được')
        if (failed < 2) timer = setTimeout(run, CHECK_AGAIN_MS)
      },
    )
    timer = setTimeout(run, 300)
    return () => { ctl.abort(); clearTimeout(timer) }
  }, [key, again, wanted])

  // A file opened by its code is not this tab's file until the citizen changes it: opening a mailed code leaves the tab's own file alone.
  const untouched = useRef(Boolean(opened))
  useEffect(() => {
    if (untouched.current && state === begun.current.file) return
    untouched.current = false
    remember(state)
  }, [state])

  useEffect(() => {
    const line = statusLine(before.current, state, precheck.fields, precheck.questions)
    before.current = state
    if (line) setSaid(line)
  }, [state])

  useEffect(() => {
    if (!moved.current) { moved.current = true; return }
    setSaid(`Bước ${state.step} trên 4: ${STEPS[state.step - 1]}`)
    heading.current?.focus()
  }, [state.step])

  // A reading belongs to what is on the screen. Another step or question, changed answers, a new result (a save included) or a
  // check under way can take its «Dừng» away, so it stops with them.
  useEffect(() => { voice.stop() }, [state.step, question, key, checked.res, pending])

  // What the citizen said in Hỏi đáp is read once for the page: the model's guesses and filled cells are suggestions to confirm. A model
  // that is down or a failed call gives no mark and no message; the steps go on as they would without it.
  useEffect(() => {
    const words = opened ? [] : saidInSession()
    // A file this tab already asked about, for as many sentences as there are now, is not asked again (two model calls each time).
    if (!words.length || (state.asked ?? 0) >= words.length) return undefined
    dispatch({ type: 'asked', count: words.length })
    const ctl = new AbortController()
    const ask = (name, then) => publicApi(`/precheck/${enc(serviceCode)}/${name}`, { method: 'POST', body: { said: words }, signal: ctl.signal })
      .then((res) => { if (!res?.down) dispatch(then(res)) }, () => {})
    ask('guess', (res) => ({ type: 'guess', guesses: res.guesses ?? [] }))
    ask('fill', (res) => ({ type: 'fill', values: res.values ?? [], from: 'loi-ke' }))
    return () => ctl.abort()
  }, [])

  useEffect(() => () => Object.values(cardsRef.current).forEach((c) => c.url && URL.revokeObjectURL(c.url)), [])

  const { questions, fields } = precheck
  const left = leftCount(fields, state)
  const rows = sheetRows(fields, state).map((r, i) => ({ ...r, required: fields[i].required }))
  const withAnswers = [...answerRows(questions, state), ...rows]
  const next = questions.find((x) => !Object.hasOwn(state.facts, x.id) && !Object.hasOwn(state.others, x.id))
  const q = questions[Math.min(question, questions.length - 1)]

  function closeView() {
    if (drawer.current?.open) drawer.current.close()
  }
  function go(step) {
    closeView()
    dispatch({ type: 'go', step })
  }
  function forward() {
    if (state.step === 1 && question < questions.length - 1) setQuestion(question + 1)
    else go(state.step + 1)
  }
  function backward() {
    if (state.step === 1) return setQuestion(Math.max(0, question - 1))
    if (state.step === 2) setQuestion(Math.max(0, questions.length - 1))
    go(state.step - 1)
  }
  function pick(id) {
    closeView()
    if (id.startsWith('q:')) {
      setQuestion(Math.max(0, questions.findIndex((x) => `q:${x.id}` === id)))
      return go(1)
    }
    setSelected(id)
    go(3)
  }
  function view() {
    setViewing(true)
    drawer.current?.showModal()
  }
  // Saves the file the citizen confirmed (POST) or the changes since the last save (PATCH); the code is kept for the page's life.
  async function store(email) {
    const sent = { ...body, ...(email && { email }) }
    const res = state.code
      ? await publicApi(`/checklists/${enc(state.code)}`, { method: 'PATCH', body: sent })
      : await publicApi('/checklists', { method: 'POST', body: { serviceCode, ...sent } })
    const now = JSON.stringify(confirmedBody({ ...state, code: res.code }))
    dispatch({ type: 'saved', code: res.code, questionCode: res.precheck?.questionCode })
    saveKey.current = now
    setSaved({ expiresAt: res.expiresAt, canEmail: Boolean(res.canEmail) })
    setChecked((c) => ({ res: afterSave(res, c, now), key: now }))
    return res
  }
  // Resolves true when it was saved, so a box that sends an address with it knows.
  async function save(email) {
    let ok = false
    await run('Đang lưu hồ sơ…', async () => {
      await store(email)
      ok = true
    })
    return ok
  }
  // "Gửi Sở": the file is saved first, since the server makes the question from it and checks it again later. A file that already
  // has a question (sent in another tab, or by a send whose answer was lost) sends nothing more.
  async function askOffice(lines) {
    const res = await store()
    const before = res.precheck?.questionCode
    const question = before ?? (await publicApi('/questions', { method: 'POST', body: { checklist: res.code, lines } })).code
    rememberCode(question, new Date().toISOString())
    dispatch({ type: 'sent', questionCode: question })
    return { file: res.code, question, before: Boolean(before) }
  }
  const send = (email) => publicApi(`/checklists/${enc(state.code)}/email`, { method: 'POST', body: { email } })

  const sheet = (list, size) => <PrecheckSheet rows={list} title={name} size={size} selected={state.step === 3 ? selected : null} onPick={pick} />
  const sideSheet = (
        <aside className="precheck-side" aria-label="Tờ khai">
          {state.step === 3 ? sheet(rows, 'large') : sheet(withAnswers, 'small')}
        </aside>
  )
  const readable = voice.speak && state.step === 1 && next?.id === q?.id && !pending
  const speech = checked.res.speech

  return (
    <div className="precheck" data-large={large ? '' : undefined}>
      <header className="precheck-head">
        <p className="check-kicker">Chuẩn bị hồ sơ</p>
        <h1>{name}</h1>
        <p className="check-promise">Đây là bản kiểm trước. Hồ sơ nộp trên Cổng Dịch vụ công vẫn là hồ sơ chính thức.</p>
      </header>

      <StepBar step={state.step} onGo={go} />

      <h2 className="precheck-title" ref={heading} tabIndex={-1}>{STEPS[state.step - 1]}</h2>
      <p className="sr-only" role="status">{said}</p>
      {stale && wanted && (
        <p className="check-error" role="alert">
          Kết quả chưa cập nhật được.{state.step === 4 ? ' Bạn vẫn lưu được hồ sơ.' : ''}
          {' '}<button type="button" className="btn" onClick={() => setAgain((n) => n + 1)}>Kiểm lại</button>
        </p>
      )}

      <div className="precheck-body" data-step={state.step}>
        {state.step === 3 && sideSheet}
        <div className="precheck-main">
          {state.step === 1 && q && (
            <FactStep question={q} index={Math.min(question, questions.length - 1)} total={questions.length} mark={Object.hasOwn(state.marks.facts, q.id) && state.marks.facts[q.id].state !== 'rejected' ? state.marks.facts[q.id] : undefined} dispatch={dispatch} voice={readable ? voice : null} speech={readable ? speech?.question : null} />
          )}
          {state.step === 1 && !q && <p>Thủ tục này không hỏi thêm về hoàn cảnh. Bạn đi tiếp được.</p>}
          {state.step === 2 && <PaperStep checklist={checklist} precheck={precheck} state={state} dispatch={dispatch} cards={cards} setCards={setCards} sourceRef={sourceRef} onChanged={() => setPapers((n) => n + 1)} />}
          {state.step === 3 && <FormStep fields={fields} rows={rows} left={left} selected={selected} onSelect={setSelected} dispatch={dispatch} focusSelected />}
          {state.step === 4 && (
            <ResultStep checklist={checklist} precheck={precheck} pending={pending} stale={stale} waiting={waitingCells(state)} onGo={go} code={state.code} questionCode={state.questionCode} dirty={dirty} saved={saved} onSave={save} onSend={send} onAsk={() => setAsking(true)} busy={busy} error={error} voice={voice.speak ? voice : null} speech={speech} />
          )}
          <button type="button" className="btn precheck-view" onClick={view}><Files aria-hidden="true" />Xem tờ khai</button>
          <div className="precheck-nav">
            <ActionBar>
              <button type="button" className="btn" disabled={state.step === 1 && question === 0} onClick={backward}><ArrowLeft aria-hidden="true" />Quay lại</button>
              {state.step < 4 && <button type="button" className="btn btn-primary" onClick={forward}>Tiếp tục<ArrowRight aria-hidden="true" /></button>}
            </ActionBar>
          </div>
        </div>
        {state.step !== 3 && sideSheet}
      </div>

      <AskOffice open={asking} serviceCode={serviceCode} name={name} situation={previewBody(body)} onSend={askOffice} onClose={() => setAsking(false)} fallback={heading} />

      <dialog className="precheck-drawer" ref={drawer} aria-label="Tờ khai" onClose={() => setViewing(false)}>
        <div className="precheck-drawer-bar">
          <button type="button" className="btn" onClick={closeView}><X aria-hidden="true" />Đóng</button>
        </div>
        {viewing && sheet(withAnswers, 'large')}
      </dialog>
    </div>
  )
}
