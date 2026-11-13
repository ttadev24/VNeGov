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
import MicButton from '../MicButton.js'
import Step from './Step.js'

/**
 * Tracking a question in the large-text mode: one task on each screen. Which one follows the question's state, so nothing is
 * kept here: the code box, the Sở asking for more (answer by voice), the answer, or the four steps of the question.
 * The page keeps the data and hands over the pieces: `steps` and `answerPanel` are the same elements the normal layout draws.
 */
export default function LargeTrack({ view, steps, answerPanel, askedMore, lookup, reply, error, loading, onReset }) {
  if (!view) {
    return (
      <Step title="Bác nhập mã theo dõi" notice={loading ? 'Đang tìm câu hỏi…' : undefined} onNext={lookup.submit} nextLabel="Xem tiến độ" nextDisabled={loading || !lookup.code.trim()}>
        <p className="step-lead">Mã bác nhận khi gửi câu hỏi cho Sở. Không cần đăng nhập.</p>
        <div className="field">
          <label htmlFor="code">Mã theo dõi</label>
          <input id="code" className="step-input" value={lookup.code} maxLength={20} autoComplete="off" autoCapitalize="characters" placeholder="Ví dụ: HD-4F9K-2M7Q" onChange={(e) => lookup.setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && lookup.submit()} />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
      </Step>
    )
  }

  if (view.answer) {
    return (
      <Step title="Sở đã trả lời" onBack={onReset} backLabel="Xem mã khác">
        {answerPanel}
      </Step>
    )
  }

  if (askedMore) {
    return (
      <Step title="Cán bộ hỏi thêm" onBack={onReset} backLabel="Xem mã khác" onNext={reply.submit} nextLabel="Gửi" nextDisabled={reply.sending || !reply.text.trim()}>
        <p className="step-lead">{askedMore.text}</p>
        <div className="step-mic">
          <MicButton large disabled={reply.sending} onStatus={reply.setNote} onText={reply.onHeard} />
        </div>
        <div className="field">
          <label htmlFor="reply">Câu trả lời của bác</label>
          <input id="reply" className="step-input" value={reply.text} maxLength={reply.max} autoComplete="off" onChange={(e) => reply.setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && reply.submit()} />
        </div>
        {reply.note && <p className="mic-note" role="status">{reply.note}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </Step>
    )
  }

  return (
    <Step title="Câu hỏi của bác" onBack={onReset} backLabel="Xem mã khác">
      <p className="step-lead"><strong>{view.code}</strong>: {view.question}</p>
      {steps}
      {error && <p className="error" role="alert">{error}</p>}
    </Step>
  )
}
