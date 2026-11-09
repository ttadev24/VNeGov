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
import { fmtDate } from '../../lib/helpers.js'
import { STATUS_LABEL, STATUS_SENTENCE, orderRequests } from '../../lib/mineSteps.js'
import { stepKey, stepReady } from '../../lib/filingSteps.js'
import { setSupportContext } from '../../lib/support.js'
import { useStepHistory } from '../../lib/useStepHistory.js'
import { useSpeak } from '../../lib/useSpeak.js'
import Documents from '../Documents.js'
import Step from './Step.js'
import FieldStep from './FieldStep.js'
import Listen from './Listen.js'

const ASKED_BACK = ['can-bo-sung', 'tu-choi'] // the cases whose officer comment is shown, as on the normal page

/**
 * The older-user version of "Hồ sơ của tôi" (design mục 5.4): my cases as large cards, one case in detail, and a supplement one
 * field per screen. The page keeps the logic (load, openSupplement, sendSupplement) and hands it over as `m`.
 */
export default function MineFlow({ m }) {
  const speak = useSpeak()
  const [openId, setOpenId] = useState(null) // the case shown in detail
  const [key, setKey] = useState('') // the step of a supplement
  const pushed = useRef(0)
  const depthBefore = useRef(0)

  const request = m.requests.find((r) => r.id === openId)
  const supSteps = m.task ? [...m.task.form.filter((f) => f.writable).map((field) => ({ kind: 'field', field })), { kind: 'review' }] : []
  const index = Math.max(0, supSteps.findIndex((s) => stepKey(s) === key))
  const view = m.task ? 'supplement' : request ? 'detail' : 'list'

  useEffect(() => { if (supSteps.length) setKey(stepKey(supSteps[0])) }, [m.task?.id])
  // The support dialog quotes the case the person is looking at.
  useEffect(() => {
    setSupportContext({ requestId: request?.id ?? null })
    return () => setSupportContext({ requestId: null })
  }, [request?.id])

  const stepBack = () => {
    if (view === 'supplement') return index > 0 ? setKey(stepKey(supSteps[index - 1])) : m.setTask(null)
    if (view === 'detail') setOpenId(null)
  }
  const history = useStepHistory(() => { pushed.current = Math.max(0, pushed.current - 1); stepBack() })
  const goBack = () => (pushed.current > 0 ? history.back() : stepBack())
  // Every step forward (a case, its supplement, each field) is one history entry.
  const depth = (request ? 1 : 0) + (m.task ? 1 : 0) + (m.task ? index : 0)
  useEffect(() => {
    if (depth > depthBefore.current) { history.push(); pushed.current += 1 }
    depthBefore.current = depth
  }, [depth])

  const problem = m.error && <p className="error" role="alert">{m.error}</p>

  if (!m.authenticated) {
    return (
      <Step title="Hồ sơ của tôi">
        <p>Bạn cần đăng nhập để xem hồ sơ và giấy tờ của mình. Nếu chưa có tài khoản, hãy bấm Gọi cán bộ hỗ trợ ở phía dưới.</p>
        <button type="button" className="primary" onClick={() => m.signIn()}>Đăng nhập để xem hồ sơ</button>
      </Step>
    )
  }

  if (view === 'supplement') {
    const step = supSteps[index]
    const position = index + 1
    const base = { position, total: supSteps.length, onBack: goBack, notice: m.busy }
    if (step.kind === 'field') {
      const { field } = step
      const value = m.values[field.id]
      return (
        <Step {...base} title={field.name} onNext={() => setKey(stepKey(supSteps[index + 1]))} nextDisabled={!stepReady(step, { values: m.values, wardCode: '' })}>
          {index === 0 && m.task.lastComment && (
            <div className="officer-comment">
              <p className="comment">Cán bộ yêu cầu: {m.task.lastComment}</p>
              <Listen speech={m.task.lastCommentSpeech} speak={speak} />
            </div>
          )}
          <Listen speech={field.speech} speak={speak} />
          <FieldStep field={field} value={value} isFile={m.fileFields.includes(field.id)} onChange={(v) => m.setValues((cur) => ({ ...cur, [field.id]: v }))} />
        </Step>
      )
    }
    return (
      <Step {...base} title="Xem lại phần bổ sung" onNext={() => m.sendSupplement()} nextLabel="Gửi bổ sung" nextDisabled={Boolean(m.busy)}>
        {problem}
        <dl className="review">
          {supSteps.filter((s) => s.kind === 'field').map((s) => (
            <div key={s.field.id}><dt>{s.field.name}</dt><dd>{String(m.values[s.field.id] ?? '') || 'Chưa điền'}</dd><button type="button" className="secondary" onClick={() => setKey(stepKey(s))}>Sửa</button></div>
          ))}
        </dl>
      </Step>
    )
  }

  if (view === 'detail') {
    const waiting = request.status === 'can-bo-sung' && m.supplements.get(request.process_instance_id)
    return (
      <Step title={request.title} onBack={goBack} onNext={waiting ? () => m.openSupplement(waiting) : undefined} nextLabel="Bổ sung hồ sơ" notice={m.busy}>
        {problem}
        <p><span className="stamp" data-status={STATUS_LABEL[request.status]}>{STATUS_LABEL[request.status] ?? request.status}</span></p>
        <p className="status-sentence">{STATUS_SENTENCE[request.status] ?? ''}</p>
        <p className="doc-meta">Nộp ngày {fmtDate(request.created_at)} · {m.wardNames.get(request.ward_code) ?? request.ward_code}</p>
        {request.comment && ASKED_BACK.includes(request.status) && (
          <div className="officer-comment">
            <p className={`comment${request.status === 'tu-choi' ? ' warn' : ''}`}>Ý kiến của cán bộ: {request.comment}</p>
            <Listen speech={request.commentSpeech} speak={speak} />
          </div>
        )}
        <div data-slot="tien-do" /> {/* the progress path of feat/tien-do-ho-so goes here */}
      </Step>
    )
  }

  // the list
  const list = orderRequests(m.requests)
  return (
    <Step title="Hồ sơ của tôi" notice={m.busy}>
      {problem}
      {m.guest && <p className="note">Phiên khách, hồ sơ tự xóa sau 24 giờ.</p>}
      {!list.length && !m.busy && <p>Bạn chưa nộp hồ sơ nào. <Link href="/thu-tuc">Tạo hồ sơ</Link></p>}
      <div className="step-choices">
        {list.map((r) => (
          <button key={r.id} type="button" className={`case-card${r.status === 'can-bo-sung' ? ' needs-you' : ''}`} onClick={() => setOpenId(r.id)}>
            <span className="case-title">{r.title}</span>
            <span className="stamp" data-status={STATUS_LABEL[r.status]}>{STATUS_LABEL[r.status] ?? r.status}</span>
            <span className="doc-meta">Nộp ngày {fmtDate(r.created_at)}</span>
          </button>
        ))}
      </div>
      <h3 className="after">Giấy tờ đã cấp</h3>
      <Documents trial={m.guest} />
    </Step>
  )
}
