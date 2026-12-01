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
import { ArrowUp, ChatCircleDots, Check, PencilSimple, Prohibit, SealCheck } from '@phosphor-icons/react'
import { fmtDateTime } from '../../lib/helpers.js'
import { exchangeOf, holderRole, noteStep, progressSummary, REPLY_REMINDER, ROLE_LABEL, STEP_LABEL, stepLines } from '../../lib/trackView.js'
import { MAX_REPLY, SendError } from './HolderCard.js'

const STEP_ICON = { 'da-gui': Check, 'lam-ro': ChatCircleDots, soan: PencilSimple, duyet: SealCheck, 'da-tra-loi': Check, 'da-dong': Prohibit }
// The mark is a filled or an empty circle; the state is also said in words. A step a closed question never reached is not "to come".
const STATE_WORD = { done: 'đã xong', now: 'bước hiện tại', todo: 'chưa tới' }
// Who holds a step once it is not the current one (the current one names the holder of the question).
const STEP_ROLE = { 'da-gui': ROLE_LABEL.ban, 'lam-ro': 'Bạn và Sở', soan: ROLE_LABEL['chuyen-vien'], duyet: ROLE_LABEL['lanh-dao'], 'da-tra-loi': ROLE_LABEL.ban, 'da-dong': 'Sở' }

function Message({ m, step, last, view, who, you, large, onAnswer }) {
  const name = m.from === 'so' ? 'Sở hỏi' : `${who} ${m.kind === 'answer' ? 'trả lời' : 'viết thêm'}`
  // The last message of the Sở while it waits: the choices are on the holder card, so this only points there. In Chữ lớn the
  // card is another screen, which no link on this one reaches: a button goes to it.
  const pending = last && m.from === 'so' && step.state === 'now' && view.holder === 'cho-ban'
  return (
    <li className="track-msg" data-from={m.from}>
      <span className="track-msg__who">
        <b>{name}</b>
        {m.kind === 'ask' && <span>lượt {m.round}</span>}
        {m.after && <span>{m.after}</span>}
        <time dateTime={m.at}>{fmtDateTime(m.at)}</time>
      </span>
      <p>{m.text}</p>
      {m.picked && <span className="chip track-msg__picked" data-tone="info"><Check weight="bold" aria-hidden="true" />{who} chọn</span>}
      {pending && (large
        ? <p className="track-msg__pending">Đang chờ {you}. <button type="button" className="btn" onClick={onAnswer}>Trả lời câu hỏi của Sở</button></p>
        : <p className="track-msg__pending">Đang chờ {you}. <a href="#h-holder">Trả lời ở khung trên cùng</a></p>)}
    </li>
  )
}

/**
 * The progress of a question with the exchange inside its steps (DESIGN.md section 5, Progress): one timeline, so the citizen does
 * not match the Sở's questions to the steps. send(text, confirmed) asks first unless confirmed, then resolves to null once sent, { message, retry } when it was not, or { cancelled: true } when the citizen
 * did not confirm.
 * "Viết thêm cho Sở" opens a box in place on the current step (after the list when no step is current) while the question takes
 * messages, except while the Sở waits for an answer: the holder card holds the one box then. A box already open is never taken
 * away by a refresh: if the Sở starts waiting, what was written goes to the holder card's box (onHandOver); if the question stops
 * taking messages, the text stays, read-only, with a line saying so. `large` is Chữ lớn: "bác", no filter and no column of roles,
 * and onAnswer() opens the holder screen from the line under the Sở's waiting question.
 */
export default function TrackTimeline({ view, send, sending, onHandOver, onAnswer, large = false }) {
  const [filter, setFilter] = useState('all')
  const [unfolded, setUnfolded] = useState({})
  const [writing, setWriting] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState(null)
  const box = useRef(null)
  const opener = useRef(null)
  const waiting = view.holder === 'cho-ban'
  const canOpen = view.canWrite && !waiting
  useEffect(() => { if (writing) box.current?.focus() }, [writing])
  useEffect(() => {
    if (!writing || !waiting) return
    onHandOver(text.trim())
    setText('')
    setWriting(false)
  }, [writing, waiting])

  async function submit(e, confirmed = false) {
    e?.preventDefault()
    const body = text.trim()
    if (!body || sending || !view.canWrite) return
    const failed = await send(body, confirmed)
    // Cancelled in the confirm dialog: nothing was sent, the text stays in the box.
    if (failed?.cancelled) return
    setError(failed)
    if (failed) return
    // A note sent while drafting lands in the done clarify step, which is folded: open it, so what was sent stays in sight.
    setUnfolded((was) => ({ ...was, [noteStep(view)]: true }))
    setText('')
    setWriting(false)
    // The box is gone: the focus goes back to the button that opened it.
    requestAnimationFrame(() => opener.current?.focus())
  }

  const you = large ? 'bác' : 'bạn'
  const who = large ? 'Bác' : 'Bạn'
  const roleName = (name) => (large && name === ROLE_LABEL.ban ? 'Bác' : name)
  const exchange = exchangeOf(view)
  const summary = progressSummary(view)
  const here = view.steps.find((s) => s.state === 'now')?.key
  const closed = !view.canWrite
  const talkOnly = filter === 'talk' && exchange.count > 0
  const rows = view.steps.map((step) => ({ step, msgs: exchange.byStep[step.key] ?? [], lines: stepLines(step, view, you, { large }) }))
  const writable = canOpen || writing || error
  // The step that holds the opener or the box stays: the focus goes back to the opener after a send.
  const kept = talkOnly ? rows.filter((r) => r.msgs.length > 0 || r.lines.box || (r.step.key === here && writable)) : rows

  const write = writable && (
    <div className="track-write">
      {canOpen && !writing && <button ref={opener} type="button" className="btn" onClick={() => { setError(null); setWriting(true) }}><PencilSimple aria-hidden="true" />Viết thêm cho Sở</button>}
      {writing && (
        <form className="track-reply" onSubmit={submit}>
          <label htmlFor="more">Viết thêm cho Sở</label>
          <textarea id="more" ref={box} rows={3} value={text} maxLength={MAX_REPLY} readOnly={closed} aria-describedby="more-help" onChange={(e) => setText(e.target.value)} />
          <p id="more-help" className="help-line">{closed ? `Câu hỏi này không còn nhận tin nữa. Điều ${you} viết vẫn còn trong ô để ${you} chép lại.` : REPLY_REMINDER}</p>
          <div className="track-line">
            {!closed && <button type="submit" className="btn btn-primary" disabled={sending || !text.trim()} aria-busy={sending}><ArrowUp aria-hidden="true" />Gửi</button>}
            <button type="button" className="btn btn-ghost" onClick={() => { setWriting(false); setError(null) }}>Thôi</button>
          </div>
        </form>
      )}
      {/* Outside the box: a message refused because the question moved on is still said once the box is read-only or gone. */}
      <SendError error={error} kept={writing && !closed ? `Điều ${you} viết vẫn còn trong ô.` : ''} onRetry={() => submit(null, true)} />
    </div>
  )

  return (
    <section className={large ? 'track-progress' : 'card track-progress'} aria-labelledby="h-progress">
      <h2 id="h-progress">Tiến độ</h2>
      {(summary || (exchange.count > 0 && !large)) && (
        <div className="track-progress__bar">
          {summary && <p className="track-progress__summary">{summary}</p>}
          {exchange.count > 0 && !large && (
            <div className="track-filter" role="group" aria-label="Hiện">
              <button type="button" aria-pressed={!talkOnly} onClick={() => setFilter('all')}>Tất cả</button>
              <button type="button" aria-pressed={talkOnly} onClick={() => setFilter('talk')}>Chỉ trao đổi</button>
            </div>
          )}
        </div>
      )}
      <ol className="track-steps" aria-label="Các bước">
        {kept.map(({ step, msgs, lines }) => {
          const Icon = STEP_ICON[step.key] ?? Check
          const label = STEP_LABEL[step.key] ?? step.key
          const skipped = view.holder === 'da-dong' && step.state === 'todo'
          const holder = step.state === 'now' ? roleName(ROLE_LABEL[holderRole(view)] ?? STEP_ROLE[step.key]) : ''
          const firstAsk = msgs.find((m) => m.from === 'so')
          const at = step.state === 'todo' ? '' : step.key === 'lam-ro' && firstAsk ? firstAsk.at : step.at
          // A finished clarify step folds its messages behind a button; "Chỉ trao đổi" is asking for them, so it shows them all.
          const foldable = step.key === 'lam-ro' && step.state === 'done' && msgs.length > 0 && !talkOnly
          const folded = foldable && !unfolded[step.key]
          // The note under the current clarify step says what comes after the messages (who is reading, that the wait ran out).
          const notes = lines.notes.map((n) => <p key={n} className="track-step__note">{n}</p>)
          const clarifying = step.key === 'lam-ro' && step.state === 'now'
          return (
            <li key={step.key} className="track-step" data-state={step.state} data-wait={step.state === 'now' && waiting ? 'you' : undefined} data-closed={skipped || undefined} aria-current={step.state === 'now' ? 'step' : undefined}>
              {!large && <span className="track-step__role">{step.state === 'now' ? `Đang ở: ${holder}` : roleName(STEP_ROLE[step.key])}</span>}
              <span className="track-step__seal" aria-hidden="true">{step.state !== 'todo' && <Icon weight="bold" />}</span>
              <div className="track-step__body">
                <div className="track-step__line">
                  <span className="track-step__name">{label}<span className="visually-hidden">, {skipped ? 'câu hỏi đã đóng' : STATE_WORD[step.state]}</span></span>
                  {fmtDateTime(at) && <time className="track-step__time" dateTime={at}>{fmtDateTime(at)}</time>}
                </div>
                {holder && <span className="track-step__where">Đang ở: {holder}</span>}
                {!clarifying && notes}
                {foldable && <button type="button" className="track-step__fold" aria-expanded={!folded} onClick={() => setUnfolded((was) => ({ ...was, [step.key]: !was[step.key] }))}>{folded ? `Xem ${msgs.length} tin trao đổi` : 'Thu gọn'}</button>}
                {msgs.length > 0 && !folded && (
                  <ul className="track-msgs" aria-label={`Trao đổi ở bước ${label}`}>
                    {msgs.map((m, i) => <Message key={i} m={m} step={step} last={i === msgs.length - 1} view={view} who={who} you={you} large={large} onAnswer={onAnswer} />)}
                  </ul>
                )}
                {clarifying && notes}
                {lines.box && <p className="track-step__box">{lines.box}</p>}
                {step.key === here && write}
              </div>
            </li>
          )
        })}
      </ol>
      {!here && write}
    </section>
  )
}
