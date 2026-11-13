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
import { useState } from 'react'
import Link from 'next/link'
import { Camera, ListChecks, PhoneCall } from '@phosphor-icons/react'
import { answerPages, askScreen } from '../../lib/askScreen.js'
import { NO_ID_NUMBERS } from '../../lib/askParam.js'
import { choiceView } from '../../lib/blocks.js'
import { useStepHistory } from '../../lib/useStepHistory.js'
import MicButton from '../MicButton.js'
import ChoiceBlock from '../answer/blocks/ChoiceBlock.js'
import PlacePill from '../answer/blocks/PlacePill.js'
import FactsBlock from '../answer/blocks/FactsBlock.js'
import DocsBlock from '../answer/blocks/DocsBlock.js'
import StepsBlock from '../answer/blocks/StepsBlock.js'
import TableBlock from '../answer/blocks/TableBlock.js'
import BasisBlock from '../answer/blocks/BasisBlock.js'
import ActionsBlock from '../answer/blocks/ActionsBlock.js'
import NoBasisCard from '../answer/NoBasisCard.js'
import OfficerAsk from '../answer/OfficerAsk.js'
import Step from './Step.js'

const TITLE = { text: 'Câu trả lời', facts: 'Số liệu cần biết', docs: 'Giấy tờ cần mang', steps: 'Các bước làm', table: 'Bảng tóm tắt', basis: 'Căn cứ pháp lý', actions: 'Việc tiếp theo' }
const CALL_REASON = 'Người dân gọi cán bộ hỗ trợ ở chế độ chữ lớn'

/** One screen of an answer: its short text, or one of the blocks the server built. */
function AnswerPage({ m, a, kind }) {
  const r = m.result
  const block = (type) => r.blocks.find((b) => b.type === type)
  if (kind === 'text') return <>{r.blocks?.filter((b) => b.type === 'place').map((b, i) => <PlacePill key={i} old={b.old} now={b.now} />)}{a.body(m, 'answer')}</>
  const b = block(kind)
  switch (kind) {
    case 'facts': return <FactsBlock items={b.items} uid={m.id} />
    case 'docs': return <DocsBlock items={b.items} />
    case 'steps': return <StepsBlock items={b.items} />
    case 'table': return <TableBlock columns={b.columns} rows={b.rows} />
    case 'basis': return <BasisBlock items={b.items} uid={m.id} />
    default: return <ActionsBlock items={b.items} question={m.question} serviceCode={r.serviceCode} wardCode={r.ward?.code ?? m.wardCode} facts={m.facts} />
  }
}

/** The answer one block at a time. The page is keyed by the message, so a new answer starts at its first screen. */
function AnswerPages({ m, a, onAskMore }) {
  const [page, setPage] = useState(0)
  const pages = answerPages(m.result)
  const last = page === pages.length - 1
  return (
    <Step title={TITLE[pages[page]]} position={page + 1} total={pages.length > 1 ? pages.length : 0}
      onBack={page > 0 ? () => setPage(page - 1) : onAskMore} backLabel={page > 0 ? 'Quay lại' : 'Hỏi tiếp'}
      onNext={pages.length > 1 ? (last ? onAskMore : () => setPage(page + 1)) : undefined} nextLabel={last ? 'Hỏi tiếp' : 'Tiếp'}>
      <AnswerPage m={m} a={a} kind={pages[page]} />
    </Step>
  )
}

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
      {text.trim() && <div className="step-links"><OfficerAsk primary question={text.trim()} serviceCode={asked?.result.serviceCode} wardCode={ward} facts={asked?.facts} reason={CALL_REASON} reminder={false} /></div>}
    </Step>
  )
}

/**
 * Asking in the large-text mode: one task on each screen (design mục 6.5, màn 6). The page keeps the assistant's logic and hands it
 * over as `a`; what is on screen is derived from the chat (lib/askScreen.js), so this flow keeps only "the person chose to ask
 * again" and "the person chose to call an officer".
 */
export default function LargeAsk({ a }) {
  const [composing, setComposing] = useState(false)
  const [calling, setCalling] = useState(false)
  const screen = askScreen({ messages: a.messages, busy: a.busy, composing })
  const m = a.messages.at(-1)
  const r = m?.result
  // Every screen but the first is one level deep. Back while the question is on its way does nothing: the reply must not be hidden.
  const history = useStepHistory(() => { if (calling) setCalling(false); else if (screen !== 'searching') setComposing(true) }, calling || screen !== 'ask' ? 1 : 0)
  const askAgain = () => history.back()
  const submit = () => { setComposing(false); a.ask(a.input) }

  if (calling) return <CallScreen a={a} onBack={() => history.back()} />

  if (screen === 'ask') {
    const hasReply = a.messages.some((x) => x.role === 'bot')
    const code = a.serviceCode
    return (
      <Step title="Bác cần làm giấy tờ gì?" onBack={a.input ? () => a.setInput('') : hasReply ? () => setComposing(false) : undefined} onNext={submit} nextLabel="Hỏi" nextDisabled={a.busy || !a.input.trim()}>
        <p className="step-lead">Bấm nút micro và nói, hoặc chọn bên dưới.</p>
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
        <div className="step-links">
          <Link className="btn" href={code ? `/doc-giay?thu-tuc=${encodeURIComponent(code)}&chup=1` : '/doc-giay?chup=1'}><Camera aria-hidden="true" />Chụp giấy tờ</Link>
          <Link className="btn" href={code ? `/phieu?thu-tuc=${encodeURIComponent(code)}` : '/thu-tuc'}><ListChecks aria-hidden="true" />Xem giấy cần mang</Link>
          <button type="button" className="btn" onClick={() => setCalling(true)}><PhoneCall aria-hidden="true" />Gọi cán bộ hỗ trợ</button>
        </div>
      </Step>
    )
  }

  if (screen === 'searching') {
    return <Step title="Đang tìm căn cứ…"><p className="status" role="status">Xin bác chờ một chút.</p></Step>
  }

  if (screen === 'choice') {
    const choices = choiceView(r)
    return (
      <Step title="Bác chọn giúp" onBack={askAgain} backLabel="Hỏi lại">
        {a.body(m, 'blk-choice-q')}
        <ChoiceBlock quiet text={choices.text} options={choices.options} disabled={a.busy} onChoose={(o) => a.choose(m, o)} />
      </Step>
    )
  }

  if (screen === 'answer') return <AnswerPages key={m.id} m={m} a={a} onAskMore={askAgain} />

  if (screen === 'error') {
    return <Step title="Chưa hỏi được" onBack={askAgain} backLabel="Hỏi lại">{a.reply(m)}</Step>
  }

  // No basis: the assistant has no sure answer, so the screen offers the officer with the question already filled in.
  return (
    <Step title="Hỏi cán bộ giúp bác" onBack={askAgain} backLabel="Hỏi lại">
      <NoBasisCard text={r?.text} question={m.question} serviceCode={m.serviceCode} wardCode={m.wardCode} facts={m.facts} />
    </Step>
  )
}
