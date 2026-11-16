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
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChatCircleDots } from '@phosphor-icons/react'
import { holderText, REPLY_REMINDER } from '../../lib/trackView.js'
import { useStepHistory } from '../../lib/useStepHistory.js'
import MicButton from '../MicButton.js'
import ReadAloud from '../ReadAloud.js'
import { MAX_REPLY, SendError } from '../track/HolderCard.js'
import TrackSteps from '../track/TrackSteps.js'
import TrackThread from '../track/TrackThread.js'
import TrackMail from '../track/TrackMail.js'
import Step from './Step.js'

const NEXT_LABEL = { progress: 'Xem tiến độ', thread: 'Xem trao đổi với Sở', end: 'Xem kết quả' }

/**
 * The screens of an open question, in order: the holder card, the progress (with the e-mail box), the exchange; an answered or
 * closed question has no holder card and ends on its answer or the reason it was closed. The exchange is left out when it would
 * draw nothing, except while it is on screen: a box open in it must be there to hand what was written to the holder card.
 */
function screensOf(view, at) {
  const ended = Boolean(view.answer) || view.holder === 'da-dong'
  const thread = view.messages.length > 0 || (view.canWrite && view.holder !== 'cho-ban') || at === 'thread'
  return [!ended && 'holder', 'progress', thread && 'thread', ended && 'end'].filter(Boolean)
}

/**
 * Tracking a question in the large-text mode (DESIGN.md section 7, Tracking in Chữ lớn): the same content as the normal page, one
 * task on each screen. The page keeps the data, the polling and every send, and hands them over: `reply` is the holder card's,
 * `thread` and `mail` those of TrackThread and TrackMail, `answerPanel` and `recent` the same elements the normal page draws.
 * `askReader` is null, or what ReadAloud needs to read the Sở's question. This flow keeps only which screen is shown.
 */
export default function LargeTrack({ view, answerPanel, recent, lookup, reply, thread, mail, askReader, stopReading, error, loading, onReset }) {
  const [at, setAt] = useState('holder')
  const screens = view ? screensOf(view, at) : []
  const ended = screens.includes('end')
  const waiting = view?.holder === 'cho-ban'
  // The screen the question calls for: its end once answered or closed, the holder card while the Sở waits for the citizen.
  const calls = ended ? 'end' : waiting ? 'holder' : null
  const shown = screens.includes(at) ? at : calls ?? screens[0]
  const index = screens.indexOf(shown)
  // The citizen moving to another screen silences what was being read. A jump the question makes by itself does not: the answer
  // that just arrived is read aloud on the screen it lands on.
  const go = (name) => { stopReading(); setAt(name) }
  const history = useStepHistory(() => go(screens[Math.max(index - 1, 0)]), Math.max(index, 0))
  useEffect(() => { setAt(calls ?? 'holder') }, [view?.code])
  useEffect(() => { if (calls) setAt(calls) }, [calls])
  // A new question from the Sở silences the reading of the one before.
  useEffect(() => stopReading, [view?.ask?.text])

  if (!view) {
    return (
      <Step title="Bác nhập mã theo dõi" notice={loading ? 'Đang tìm câu hỏi…' : undefined} onNext={lookup.submit} nextLabel="Xem tiến độ" nextDisabled={loading || !lookup.code.trim()} after={recent}>
        <p className="step-lead">Mã bác nhận khi gửi câu hỏi cho Sở. Không cần đăng nhập.</p>
        <div className="field">
          <label htmlFor="code">Mã theo dõi</label>
          <input id="code" className="step-input" value={lookup.code} maxLength={20} autoComplete="off" autoCapitalize="characters" placeholder="Ví dụ: HD-4F9K-2M7Q" onChange={(e) => lookup.setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && lookup.submit()} />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
      </Step>
    )
  }

  const next = screens[index + 1]
  // The first screen steps back to the code box; the others one screen back, as the browser's Back does.
  const nav = {
    position: index + 1, total: screens.length,
    onBack: index === 0 ? onReset : history.back, backLabel: index === 0 ? 'Xem mã khác' : 'Quay lại',
    ...(next && { onNext: () => go(next), nextLabel: NEXT_LABEL[next] }),
  }
  const question = <p className="step-rule"><span className="mono">{view.code}</span>: {view.question}</p>
  const holderLine = <p className="step-lead">{holderText(view, 'bác')}</p>

  if (shown === 'holder' && waiting) {
    const options = view.ask?.options ?? []
    // The answer's "Gửi" is the screen's primary; the way on to the progress stays, as a secondary button under it.
    const onward = next && <div className="step-links step-after"><button type="button" className="btn" onClick={() => go(next)}>{NEXT_LABEL[next]}</button></div>
    return (
      <Step key={shown} {...nav} title={holderText(view, 'bác')} onNext={reply.sendText} nextLabel="Gửi" nextDisabled={reply.sending || !reply.text.trim()} after={onward}>
        {question}
        {view.ask && (askReader
          ? <ReadAloud text={view.ask.text} speech={askReader.speech} reading={askReader.reading} className="track-ask" onRead={askReader.onRead} onPause={askReader.onPause} onResume={askReader.onResume} onStop={askReader.onStop} />
          : <p className="track-ask">{view.ask.text}</p>)}
        {options.length > 0 && (
          <ul className="track-choices" aria-label="Các lựa chọn">
            {options.map((o) => (
              <li key={o.value}><button type="button" className="btn" disabled={reply.sending} onClick={() => reply.choose(o.value)}>{o.label}</button></li>
            ))}
          </ul>
        )}
        <div className="step-mic">
          <MicButton large disabled={reply.sending} onStatus={reply.setNote} onText={(heard) => reply.setText(heard.slice(0, MAX_REPLY))} />
        </div>
        <div className="field">
          <label htmlFor="reply">{options.length > 0 ? 'Hoặc gõ câu trả lời' : 'Câu trả lời của bác'}</label>
          <input id="reply" ref={reply.boxRef} className="step-input" value={reply.text} maxLength={MAX_REPLY} autoComplete="off" aria-describedby="reply-help" onChange={(e) => reply.setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && reply.sendText()} />
          <p id="reply-help" className="help-line">{REPLY_REMINDER}</p>
        </div>
        {reply.note && <p className="mic-note" role="status">{reply.note}</p>}
        <SendError error={reply.error} kept="Câu trả lời của bác vẫn còn trong ô." onRetry={reply.retry} />
      </Step>
    )
  }

  if (shown === 'holder') {
    return (
      <Step key={shown} {...nav} title={holderText(view, 'bác')}>
        {question}
        {/* A reply refused because the question moved on is still said once the box is gone. */}
        <SendError error={reply.error} kept="" onRetry={reply.retry} />
      </Step>
    )
  }

  if (shown === 'progress') {
    return (
      <Step key={shown} {...nav} title="Tiến độ">
        {holderLine}
        <TrackSteps view={view} />
        <TrackMail view={view} mail={mail} />
      </Step>
    )
  }

  // While the question takes messages, TrackThread's own "Gửi" is the primary once its box opens, so the way on is a plain button.
  if (shown === 'thread') {
    return (
      <Step key={shown} {...nav} title="Trao đổi với Sở" nextPrimary={!view.canWrite}>
        {holderLine}
        <TrackThread view={view} send={thread.send} sending={thread.sending} onHandOver={(written) => { thread.onHandOver(written); setAt('holder') }} />
      </Step>
    )
  }

  // The answer panel and the closed state carry their own primary button.
  return (
    <Step key={shown} {...nav} title={holderText(view, 'bác')}>
      {question}
      {view.answer ? answerPanel : (
        <>
          {view.closedReason && <p className="step-lead">Lý do: {view.closedReason}</p>}
          <div className="step-links"><Link className="btn btn-primary" href="/hoi-dap"><ChatCircleDots aria-hidden="true" />Gửi câu hỏi mới</Link></div>
        </>
      )}
    </Step>
  )
}
