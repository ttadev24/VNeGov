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
import { useEffect, useId, useState } from 'react'
import Link from 'next/link'
import { Camera, ListChecks, Lock, PhoneCall, Plus, Power } from '@phosphor-icons/react'
import { askScreen, opensChecklist } from '../../lib/askScreen.js'
import { NO_ID_NUMBERS } from '../../lib/askParam.js'
import { ASK_BACK_REASON, choiceView } from '../../lib/blocks.js'
import { useOfficerScope } from '../answer/officerScope.js'
import { useStepHistory } from '../../lib/useStepHistory.js'
import MicButton from '../MicButton.js'
import ChoiceBlock from '../answer/blocks/ChoiceBlock.js'
import NoBasisCard from '../answer/NoBasisCard.js'
import OfficerAsk from '../answer/OfficerAsk.js'
import SessionReceipt from '../ask/SessionReceipt.js'
import Skeleton from '../ui/Skeleton.js'
import Step from './Step.js'

const CALL_REASON = 'Người dân gọi cán bộ hỗ trợ ở chế độ chữ lớn'

/** "Gọi cán bộ hỗ trợ": say or type the question, then send it to the Sở (the same Hỏi cán bộ as everywhere, no phone number). */
function CallScreen({ a, onBack }) {
  const asked = a.messages.findLast((m) => m.role === 'bot' && m.result?.serviceCode)
  const ward = asked?.result.ward?.code ?? asked?.wardCode
  const [text, setText] = useState(a.input)
  const [note, setNote] = useState('')
  return (
    <Step title="Gọi cán bộ hỗ trợ" onBack={onBack}>
      <p className="step-lead">Bấm micro và nói việc bác cần hỏi cán bộ, hoặc gõ vào ô dưới.</p>
      <div className="step-mic">
        <span className="contents" onClickCapture={a.onMicTap}>
          <MicButton large onStatus={setNote} onText={(heard) => setText(heard.slice(0, a.maxQuestion))} />
        </span>
      </div>
      <div className="field">
        <label htmlFor="call-input">Câu hỏi gửi cán bộ</label>
        <input id="call-input" className="step-input" value={text} maxLength={a.maxQuestion} autoComplete="off" aria-describedby="call-input-help" onChange={(e) => setText(e.target.value)} />
        <p id="call-input-help" className="help-line">{NO_ID_NUMBERS}</p>
      </div>
      {note && <p className="mic-note" role="status">{note}</p>}
      {text.trim() && <div className="step-links"><OfficerAsk primary question={text.trim()} serviceCode={asked?.result.serviceCode} wardCode={ward} facts={asked?.facts} reason={CALL_REASON} /></div>}
    </Step>
  )
}

/** The two ways out of an answer: start the next matter, or end the session and clear the device (the dialog that asks first is the page's). */
function SessionLinks({ session }) {
  return (
    <div className="step-links step-after">
      <button type="button" className="btn" onClick={session.onNew}><Plus aria-hidden="true" />Cuộc hỏi mới</button>
      <button type="button" className="btn btn-danger" onClick={session.onEnd}><Power aria-hidden="true" />Xong, xoá khỏi máy</button>
    </div>
  )
}

/**
 * Asking in the large-text mode: one task on each screen (DESIGN.md section 7, Asking in Chữ lớn). The page keeps the assistant's
 * logic and hands it over as `a`; what is on screen is derived from the chat (lib/askScreen.js), so this flow keeps only "the person
 * chose to ask again" and "the person chose to call an officer".
 */
export default function LargeAsk({ a }) {
  const [composing, setComposing] = useState(false)
  const [calling, setCalling] = useState(false)
  const questionId = useId()
  // A photo taken from the asking screen starts a turn of its own: show it, even when the person had chosen to ask again.
  const photoTurn = a.messages.at(-1)?.kind === 'papers' ? a.messages.at(-1).id : null
  useEffect(() => { if (photoTurn !== null) setComposing(false) }, [photoTurn])
  // Arriving from "Chụp thêm giấy tờ" or "Tải giấy tờ": the asking screen holds "Chụp giấy tờ", even after an earlier answer.
  useEffect(() => { if (a.camera.asked) setComposing(true) }, [a.camera.asked])
  const screen = askScreen({ messages: a.messages, busy: a.busy, composing })
  const m = a.messages.at(-1)
  const r = m?.result
  // Every screen but the first is one level deep. Back while the question is on its way does nothing: the reply must not be hidden.
  // The open "Hỏi cán bộ" dialog is one level deeper still: Back closes it, and the screen under it stays. While it cannot close
  // (a send is under way) the entry Back took is put back, so the next Back is still the dialog's.
  const { dialog } = useOfficerScope()
  const dialogOpen = Boolean(dialog?.closeFn)
  const history = useStepHistory(() => {
    if (dialog?.closeFn) { if (!dialog.closeFn()) history.keep() } else if (calling) setCalling(false)
    else if (screen !== 'searching') setComposing(true)
  }, (calling || screen !== 'ask' ? 1 : 0) + (dialogOpen ? 1 : 0))
  const askAgain = () => history.back()
  const { session } = a
  const submit = () => { setComposing(false); a.ask(a.input) }

  // After "Kết thúc và xoá": the receipt alone. Its "Cuộc hỏi mới" is the screen's one primary button, so the Step draws none.
  if (session.receipt) {
    return (
      <Step title="Đã kết thúc phiên hỏi">
        <SessionReceipt {...session.receipt} size="lg" onNew={session.onLeave} />
      </Step>
    )
  }

  if (calling) return <CallScreen a={a} onBack={() => history.back()} />

  if (screen === 'ask') {
    const hasReply = a.messages.some((x) => x.role === 'bot')
    const code = a.serviceCode
    const links = (
      <div className="step-links step-after">
        <button type="button" id={a.camera.id} className="btn" disabled={a.busy} onClick={a.camera.open}><Camera aria-hidden="true" />Chụp giấy tờ</button>
        <Link className="btn" href={code ? `/phieu?thu-tuc=${encodeURIComponent(code)}` : '/thu-tuc'}><ListChecks aria-hidden="true" />Lập phiếu chuẩn bị</Link>
        <button type="button" className="btn" onClick={() => setCalling(true)}><PhoneCall aria-hidden="true" />Gọi cán bộ hỗ trợ</button>
        {a.camera.note && <p className="paper-note"><Lock aria-hidden="true" />{a.camera.note}</p>}
      </div>
    )
    return (
      <Step title="Bác cần làm giấy tờ gì?" onBack={a.input ? () => a.setInput('') : hasReply ? () => setComposing(false) : undefined} onNext={submit} nextLabel="Hỏi" nextDisabled={a.busy || !a.input.trim()} after={links}>
        <div className="step-mic">
          <span className="contents" onClickCapture={a.onMicTap}>
            <MicButton large disabled={a.busy} onStatus={a.setMicNote} onText={a.onMicText} />
          </span>
        </div>
        <div className="field">
          <label htmlFor="ask-input">Hoặc gõ câu hỏi của bác</label>
          <input id="ask-input" className="step-input" ref={a.inputRef} value={a.input} maxLength={a.maxQuestion} autoComplete="off" aria-describedby="ask-input-help" onChange={(e) => a.onInput(e.target.value)} />
          <p id="ask-input-help" className="help-line">{NO_ID_NUMBERS}</p>
        </div>
        {a.micNote && <p className="mic-note" role="status">{a.micNote}</p>}
      </Step>
    )
  }

  if (screen === 'searching') {
    return (
      <Step title="Đang tìm căn cứ">
        <div aria-busy="true"><Skeleton lines={4} height={24} /></div>
        <p className="status" role="status">Xin bác chờ một chút.</p>
      </Step>
    )
  }

  if (screen === 'choice') {
    const choices = choiceView(r)
    return (
      <Step title={choices.options.length ? 'Bác chọn giúp' : 'Bác trả lời giúp'} onBack={askAgain} backLabel="Hỏi lại">
        {a.body(m, 'blk-choice-q')}
        {/* The question once more, hidden, for the typed box to be described by: the shown one carries the reading controls. */}
        <span id={questionId} hidden>{choices.text}</span>
        <ChoiceBlock quiet text={choices.text} options={choices.options} disabled={a.busy} onChoose={(o) => a.choose(m, o)}
          onType={choices.freeText ? (text) => a.typed(m, text) : undefined} describedBy={questionId} />
        {choices.officer && <div className="step-links"><OfficerAsk question={m.question} serviceCode={m.serviceCode} wardCode={m.wardCode} facts={m.facts} reason={ASK_BACK_REASON} /></div>}
      </Step>
    )
  }

  // The answer, the greeting and the no-basis reply are the cards of the normal mode (a.reply), each on one screen. A card without
  // its own primary button gets the screen's "Hỏi tiếp" as the primary.
  if (screen === 'answer') {
    const own = opensChecklist(r)
    return (
      <Step title="Câu trả lời" onBack={own ? askAgain : undefined} backLabel="Hỏi tiếp" onNext={own ? undefined : askAgain} nextLabel="Hỏi tiếp" after={<SessionLinks session={session} />}>
        {a.reply(m)}
      </Step>
    )
  }

  // A turn of photos: the paper cards, each reading in turn, then the reply. The reply's "Lập phiếu chuẩn bị" is the primary
  // when it has one; otherwise "Hỏi tiếp" is.
  // A question sent with the photos is asked when the person leaves this screen with "Hỏi tiếp", so the cards stay to be confirmed
  // first; its answer is the next screen.
  if (screen === 'papers') {
    const own = Boolean(m.reply) && opensChecklist(m.reply)
    const next = m.followUp ? () => { if (!a.askFollowUp(m)) askAgain() } : askAgain
    return (
      <Step title="Giấy bác vừa gửi" onBack={own ? next : undefined} backLabel="Hỏi tiếp" onNext={own ? undefined : next} nextLabel="Hỏi tiếp" nextDisabled={a.busy} after={a.busy ? undefined : <SessionLinks session={session} />}>
        {a.reply(m)}
      </Step>
    )
  }

  if (screen === 'greeting') {
    return <Step title={r.kind === 'ward-help' ? 'Tìm phường mới' : 'Chào bác'} onNext={askAgain} nextLabel="Hỏi câu khác">{a.reply(m)}</Step>
  }

  if (screen === 'error') {
    return <Step title="Chưa hỏi được" onBack={askAgain} backLabel="Hỏi lại">{a.reply(m)}</Step>
  }

  // No basis: the assistant has no sure answer, so the screen offers the officer with the question already filled in. A reply kind
  // this page does not know has no card of its own, so it gets the same card from its text.
  return (
    <Step title="Hỏi cán bộ giúp bác" onBack={askAgain} backLabel="Hỏi lại" after={<SessionLinks session={session} />}>
      {a.reply(m) ?? <NoBasisCard text={r?.text} question={m.question} serviceCode={m.serviceCode} wardCode={m.wardCode} facts={m.facts} />}
    </Step>
  )
}
