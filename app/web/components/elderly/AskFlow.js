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
import { citationHref } from '../../lib/helpers.js'
import { askScreen } from '../../lib/askScreen.js'
import { useStepHistory } from '../../lib/useStepHistory.js'
import MicButton from '../MicButton.js'
import Step from './Step.js'

const callOfficer = () => window.dispatchEvent(new Event('vnegov:support'))

/**
 * The older-user version of asking: five screens, one task each (design mục 5.3). The page keeps the assistant's logic and hands it
 * over as `a`; what is on screen is derived from the chat (lib/askScreen.js), so this flow keeps only "the person chose to ask again".
 */
export default function AskFlow({ a }) {
  const [composing, setComposing] = useState(false)
  const screen = askScreen({ messages: a.messages, busy: a.busy, composing })
  const m = a.messages.at(-1)
  const pushed = useRef(0) // history entries this flow added and the browser has not yet taken back
  const previous = useRef('ask')

  const history = useStepHistory(() => { pushed.current = Math.max(0, pushed.current - 1); setComposing(true) })
  useEffect(() => {
    if (previous.current === 'ask' && screen !== 'ask') { history.push(); pushed.current += 1 }
    previous.current = screen
  }, [screen])

  // To the asking screen: through history when this flow pushed an entry (so Back and this button agree), directly otherwise.
  const askAgain = () => (pushed.current > 0 ? history.back() : setComposing(true))
  const submit = () => { setComposing(false); a.ask(a.input) }

  if (screen === 'ask') {
    const hasReply = a.messages.some((x) => x.role === 'bot')
    return (
      <Step title="Bạn muốn hỏi gì?" onBack={a.input ? () => a.setInput('') : hasReply ? () => setComposing(false) : undefined} onNext={submit} nextDisabled={a.busy || !a.input.trim()}>
        <div className="step-mic">
          <span className="contents" onClickCapture={a.onMicTap}>
            <MicButton large disabled={a.busy} onStatus={a.setMicNote} onPhase={a.setMicPhase} onText={a.onMicText} />
          </span>
        </div>
        <div className="field">
          <label htmlFor="ask-input">Hoặc gõ câu hỏi của bạn</label>
          <input id="ask-input" className="step-input" ref={a.inputRef} value={a.input} maxLength={a.maxQuestion} autoComplete="off" onChange={(e) => a.onInput(e.target.value)} />
        </div>
        {a.micNote && <p className="mic-note" role="status">{a.micNote}</p>}
      </Step>
    )
  }

  if (screen === 'searching') {
    return <Step title="Đang tìm căn cứ…"><p className="status" role="status">Xin bạn chờ một chút.</p></Step>
  }

  const r = m?.result
  if (screen === 'ward') {
    const choices = r.kind === 'choose-ward'
      ? r.candidates.map((c) => ({ key: c.code, label: c.name, act: () => a.chooseWard(m, c.code) }))
      : [...r.districts.map((d) => ({ key: `d-${d}`, label: d, act: () => a.chooseDistrict(m, d) })), ...(r.newCandidates ?? []).map((c) => ({ key: c.code, label: c.name, act: () => a.chooseWard(m, c.code) }))]
    return (
      <Step title="Bạn ở phường/xã nào?" onBack={askAgain} backLabel="Hỏi lại">
        {a.body(m, '')}
        <div className="step-choices">{choices.map((c) => <button key={c.key} type="button" className="secondary" disabled={a.busy} onClick={c.act}>{c.label}</button>)}</div>
      </Step>
    )
  }

  if (screen === 'answer') {
    return (
      <Step title="Câu trả lời" onBack={askAgain} backLabel="Hỏi tiếp" onNext={r.serviceCode ? () => a.startFiling(m) : undefined} nextLabel="Tạo hồ sơ">
        {a.body(m, 'answer')}
        {r.citations?.length > 0 && (
          <details className="basis">
            <summary>Căn cứ</summary>
            <ul className="chips">
              {r.citations.map((c) => (
                <li key={c.id ?? c.uri}>{citationHref(c.uri) ? <a className="chip" href={citationHref(c.uri)}>{c.label}</a> : <span className="chip">{c.label}</span>}</li>
              ))}
            </ul>
          </details>
        )}
      </Step>
    )
  }

  // refer: the assistant has no sure answer, or something failed. A person is the way forward.
  return (
    <Step title="Chưa có câu trả lời chắc chắn" onBack={askAgain} backLabel="Hỏi lại">
      {m?.error ? <p className="error" role="alert">{m.error}</p> : r?.text && a.body(m, 'answer')}
      <p>Bạn có thể nhờ cán bộ hỗ trợ trực tiếp.</p>
      <button type="button" className="primary" onClick={callOfficer}>Gọi cán bộ hỗ trợ</button>
    </Step>
  )
}
