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
import { filingSteps, stepKey, stepReady } from '../../lib/filingSteps.js'
import { useStepHistory } from '../../lib/useStepHistory.js'
import { useSpeak } from '../../lib/useSpeak.js'
import MicButton from '../MicButton.js'
import Step from './Step.js'
import FieldStep from './FieldStep.js'
import Listen from './Listen.js'

const shown = (field, value) => {
  if (value === undefined || value === null || value === '') return 'Chưa điền'
  if (field.type === 'enum') return field.enumValues?.find((o) => o.id === value)?.name ?? String(value)
  return typeof value === 'string' && value.includes('/') && /\.[a-z]{2,4}$/i.test(value) ? value.split('/').pop() : String(value)
}

/**
 * The older-user version of filing (design mục 5.4): choose the procedure, tell the story, choose the ward, one screen per field,
 * review, sent. The page keeps the logic (open, draft, submit) and hands it over as `f`; the steps come from lib/filingSteps.js.
 */
export default function FilingFlow({ f }) {
  const speak = useSpeak()
  const [key, setKey] = useState('story')
  const [editing, setEditing] = useState(false) // "Sửa" from the review: Tiếp returns there instead of walking the steps again
  const [micNote, setMicNote] = useState('')
  const [drafted, setDrafted] = useState(false)
  const [draftNote, setDraftNote] = useState('') // the assistant could not fill the form in
  const typedByPerson = useRef(new Set())

  // Whether the ward was already known when this procedure was chosen decides, for the whole filing, if there is a ward step.
  const presetWard = useRef(false)
  const wasSelected = useRef(false)
  if (f.selected && !wasSelected.current) { presetWard.current = Boolean(f.wardCode); wasSelected.current = true }
  if (!f.selected) wasSelected.current = false

  const steps = f.selected ? filingSteps({ serviceChosen: true, wardKnown: presetWard.current, fields: f.selected.form }) : []
  const index = Math.max(0, steps.findIndex((s) => stepKey(s) === key))
  const step = steps[index]
  const total = steps.length - 1 // "done" is not a step to count

  useEffect(() => { // a different procedure starts again at the story
    setKey('story')
    setEditing(false)
    setDrafted(false)
    setDraftNote('')
    typedByPerson.current = new Set()
  }, [f.selected?.code])

  // The history follows the screen: one entry per level (choosing the procedure is the first), none once the filing is sent.
  const stepBack = () => (index > 0 ? setKey(stepKey(steps[index - 1])) : f.setSelected(null))
  const history = useStepHistory(stepBack, f.selected && !f.sent ? index + 1 : 0)
  const goBack = () => history.back()
  const next = () => {
    if (editing) { setEditing(false); return setKey('review') }
    setKey(stepKey(steps[index + 1]))
  }

  const problem = f.error && <p className="error" role="alert">{f.error}</p>

  if (!f.authenticated) {
    return (
      <Step title="Nộp hồ sơ">
        <p>Bạn cần đăng nhập để nộp hồ sơ. Nếu chưa có tài khoản, hãy bấm Gọi cán bộ hỗ trợ ở phía dưới.</p>
        <button type="button" className="primary" onClick={() => f.signIn()}>Đăng nhập để nộp hồ sơ</button>
      </Step>
    )
  }

  if (f.sent) {
    return (
      <Step title="Đã gửi hồ sơ">
        <p>Cán bộ sẽ xử lý hồ sơ của bạn. Bạn xem tiến độ ở mục Hồ sơ của tôi.</p>
        <Link href="/ho-so" className="primary">Xem hồ sơ của tôi</Link>
      </Step>
    )
  }

  if (!f.selected) {
    return (
      <Step title="Bạn muốn làm thủ tục nào?" notice={f.busy}>
        {problem}
        {!f.services.length && !f.busy && <p>Chưa có thủ tục nào được công bố.</p>}
        <div className="step-choices">
          {f.services.map((s) => (
            <button key={s.code} type="button" className="secondary" disabled={Boolean(f.busy)} onClick={() => f.choose(s)}>
              <span>{s.name}<small className="note"> {f.fee(s)}{f.days(s.processingTime) && ` · ${f.days(s.processingTime)} ngày`}</small></span>
            </button>
          ))}
        </div>
      </Step>
    )
  }

  const position = index + 1
  const firstField = steps.findIndex((s) => s.kind === 'field')
  // What the assistant did with the story is said once, on the first field screen.
  const base = { position, total, onBack: goBack, notice: f.busy || (index === firstField ? draftNote || (drafted && f.note) : '') }

  if (step.kind === 'story') {
    // A draft that fails is not a failed filing: the person is told on the next screen and fills the fields themselves.
    const tell = async () => {
      if (f.story.trim()) {
        await f.run('Trợ lý đang điền…', () => f.draft(f.selected, f.story).then(() => { setDrafted(true); setDraftNote('') }, () => setDraftNote('Chưa điền sẵn được, bạn hãy tự điền nhé.')))
      }
      next()
    }
    return (
      <Step {...base} title="Bạn cần làm việc gì?" onNext={tell} nextDisabled={Boolean(f.busy)}>
        {problem}
        <div className="step-mic">
          <MicButton large disabled={Boolean(f.busy)} onStatus={setMicNote} onText={(text) => f.setStory(text)} />
        </div>
        <div className="field">
          <label htmlFor="story-input">Hoặc gõ ở đây, trợ lý sẽ điền sẵn giúp bạn</label>
          <textarea id="story-input" className="step-input" rows={3} maxLength={2000} value={f.story} onChange={(e) => f.setStory(e.target.value)} />
        </div>
        {micNote && <p className="mic-note" role="status">{micNote}</p>}
        <button type="button" className="link" onClick={next}>Bỏ qua, tôi tự điền</button>
      </Step>
    )
  }

  if (step.kind === 'ward') {
    return (
      <Step {...base} title="Bạn nộp hồ sơ ở phường/xã nào?" onNext={next} nextDisabled={!stepReady(step, { values: f.values, wardCode: f.wardCode })}>
        <div className="field">
          <label htmlFor="ward-input">Phường/xã</label>
          <select id="ward-input" className="step-input" value={f.wardCode} onChange={(e) => f.setWardCode(e.target.value)}>
            <option value="" disabled>Chọn phường/xã…</option>
            {f.areas.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}
          </select>
        </div>
      </Step>
    )
  }

  if (step.kind === 'field') {
    const { field } = step
    const value = f.values[field.id]
    const skippable = !field.required && (value === undefined || value === '')
    return (
      <Step {...base} title={field.name} onNext={next} nextLabel={skippable ? 'Bỏ qua' : 'Tiếp'} nextDisabled={!stepReady(step, { values: f.values, wardCode: f.wardCode })}>
        <Listen key={field.id} speech={field.speech} speak={speak} />
        <FieldStep
          key={field.id}
          field={field}
          value={value}
          isFile={f.selected.fileFields?.includes(field.id)}
          drafted={drafted && !typedByPerson.current.has(field.id)}
          onChange={(v) => { typedByPerson.current.add(field.id); f.setValues((cur) => ({ ...cur, [field.id]: v })) }}
        />
      </Step>
    )
  }

  // review
  const edit = (to) => { setEditing(true); setKey(to) }
  const wardName = f.areas.find((a) => a.code === f.wardCode)?.name
  return (
    <Step {...base} title="Xem lại hồ sơ của bạn" onNext={f.submit} nextLabel="Gửi hồ sơ" nextDisabled={Boolean(f.busy)}>
      {problem}
      <dl className="review">
        {steps.some((s) => s.kind === 'ward') && (
          <div><dt>Phường/xã</dt><dd>{wardName ?? 'Chưa chọn'}</dd><button type="button" className="secondary" onClick={() => edit('ward')}>Sửa</button></div>
        )}
        {steps.filter((s) => s.kind === 'field').map((s) => (
          <div key={s.field.id}><dt>{s.field.name}</dt><dd>{shown(s.field, f.values[s.field.id])}</dd><button type="button" className="secondary" onClick={() => edit(stepKey(s))}>Sửa</button></div>
        ))}
      </dl>
    </Step>
  )
}
