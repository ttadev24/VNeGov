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
import { useEffect, useId, useRef, useState } from 'react'
import { Dialog } from 'radix-ui'
import { CheckCircle, EnvelopeSimple, PaperPlaneTilt, Sparkle, Warning, X, XCircle } from '@phosphor-icons/react'
import { api, publicApi } from '../../../../lib/api.js'
import { canClose, clarifyPrimary, optionLabels, showRuleSuggestion, waitNote } from '../../../../lib/clarifyView.js'
import { reasonText } from '../../../../lib/queue.js'
import { refreshSoCounts } from '../../../../lib/soCounts.js'
import { useBusy } from '../../../../lib/useBusy.js'
import { useNow } from '../../../../lib/useNow.js'
import DueChip from '../../../../components/so/DueChip.js'
import AskedBefore from '../../../../components/so/AskedBefore.js'
import Exchange, { Situation } from '../../../../components/so/Exchange.js'
import SourceChip from '../../../../components/so/SourceChip.js'
import ErrorBlock from '../../../../components/ui/ErrorBlock.js'

const MAX_MESSAGE = 1000
const MAX_LABEL = 80
const REASON_MIN = 10
const REASON_MAX = 500
const AI_IDLE = { state: 'idle', list: [], error: '' }

// Said before sending, so the server never has to refuse the choices typed.
function optionProblem(labels) {
  if (labels.length === 1) return 'Cần từ 2 lựa chọn trở lên, hoặc để trống ô này.'
  if (labels.some((l) => l.length > MAX_LABEL)) return `Mỗi lựa chọn tối đa ${MAX_LABEL} ký tự.`
  return ''
}

// "Thủ tục liên quan": the published procedures, as the drafting screen's "Thêm căn cứ" lists them. Choosing one fills
// context.serviceCode, so the rule suggestion and the facts follow it.
function ServicePicker({ code, canAct, disabled, onPick }) {
  const uid = useId()
  const [services, setServices] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    publicApi('/services').then(setServices, (e) => { if (!e.superseded) setError(e.message) })
  }, [])
  const name = services?.find((s) => s.code === code)?.name
  if (!canAct) return <p className="so-note">Thủ tục liên quan: {code ? `${code}${name ? `: ${name}` : ''}` : 'chưa chọn'}</p>
  return (
    <div className="so-field">
      <label htmlFor={`${uid}-s`}>Thủ tục liên quan</label>
      <select id={`${uid}-s`} value={code} disabled={!services || disabled} onChange={(e) => e.target.value && onPick(e.target.value)}>
        <option value="" disabled={Boolean(code)}>{services ? 'Chưa chọn thủ tục' : 'Đang tải danh sách thủ tục…'}</option>
        {code && services && !name && <option value={code}>{code}</option>}
        {(services ?? []).map((s) => <option key={s.code} value={s.code}>{s.code}: {s.name}</option>)}
      </select>
      {error && <p className="error" role="alert">Chưa tải được danh sách thủ tục: {error}. Vẫn hỏi người dân được, chỉ không có gợi ý từ quy tắc.</p>}
    </div>
  )
}

// One proposed question with where it came from; "Dùng" pours it into the compose box, nothing goes to the citizen yet.
function Suggestion({ from, text, options, canAct, disabled, onUse }) {
  return (
    <li className="clarify-suggest">
      <span className="chip">{from}</span>
      <p>{text}</p>
      {options.length > 0 && <ul className="clarify-options" aria-label="Các lựa chọn gợi ý">{options.map((o) => <li key={o} className="chip">{o}</li>)}</ul>}
      {canAct && <button type="button" className="btn" disabled={disabled} onClick={onUse}>Dùng</button>}
    </li>
  )
}

// "Đóng câu hỏi" asks for the reason the citizen then reads (10 to 500 characters).
function CloseDialog({ open, onOpenChange, onSubmit }) {
  const uid = useId()
  const [reason, setReason] = useState('')
  const [state, setState] = useState({ busy: false, error: '' })
  const length = reason.trim().length
  const problem = length < REASON_MIN ? `Cần ít nhất ${REASON_MIN} ký tự.` : length > REASON_MAX ? `Tối đa ${REASON_MAX} ký tự.` : ''

  async function send() {
    if (problem) return
    setState({ busy: true, error: '' })
    try {
      await onSubmit(reason.trim())
      setReason('')
      setState({ busy: false, error: '' })
      onOpenChange(false)
    } catch (e) {
      setState({ busy: false, error: e.message })
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !state.busy && onOpenChange(next)}>
      <Dialog.Portal>
        <Dialog.Overlay className="so-dialog-overlay" />
        <Dialog.Content className="so-dialog">
          <Dialog.Title>Đóng câu hỏi</Dialog.Title>
          <Dialog.Description>Người dân chưa trả lời trong hạn chờ. Người dân sẽ đọc lý do này trên trang theo dõi.</Dialog.Description>
          <form onSubmit={(event) => { event.preventDefault(); send() }} className="so-dialog-form">
            <div className="so-field">
              <label htmlFor={`${uid}-r`}>Lý do đóng</label>
              <textarea id={`${uid}-r`} rows={4} value={reason} maxLength={REASON_MAX} onChange={(e) => setReason(e.target.value)} aria-describedby={`${uid}-h`} required />
              <small id={`${uid}-h`}>{length}/{REASON_MAX} ký tự. {problem}</small>
            </div>
            {state.error && <ErrorBlock message={`Chưa đóng được: ${state.error}`} kept="Lý do vẫn còn trong ô." onRetry={send} />}
            <div className="so-actions-row so-actions-end">
              <Dialog.Close asChild><button type="button" className="btn" disabled={state.busy}>Hủy</button></Dialog.Close>
              <button type="submit" className="btn btn-primary" disabled={Boolean(problem) || state.busy}><XCircle aria-hidden="true" />{state.busy ? 'Đang đóng…' : 'Đóng câu hỏi'}</button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/**
 * The Clarify pane (DESIGN.md section 5): the question in the clarification stage, its procedure, the exchange, the suggestions,
 * the compose box and its buttons, one primary at a time. `row` is GET /api/questions/:id; `onChanged(status)` runs after the
 * server moved or wrote to the question. Only a specialist acts; the leader reads.
 */
export default function ClarifyPane({ row, me, onChanged, onDirty }) {
  const uid = useId()
  const now = useNow()
  const canAct = me.isCv
  const { busy, error, run } = useBusy()
  const [text, setText] = useState('')
  const [optionsText, setOptionsText] = useState('')
  // A rule suggestion that was used: its options come from the rule's fact and are sent by factId only, never as typed labels.
  const [rule, setRule] = useState(null)
  const [ai, setAi] = useState(AI_IDLE)
  const [closing, setClosing] = useState(false)
  // The last action, kept by name so "Thử lại" runs this render's version of it: a retried send posts the text as it is now.
  const [last, setLast] = useState(null)
  const [moved, setMoved] = useState(false)
  const textRef = useRef(null)
  // Text typed for the citizen and not sent yet, so the desk asks before a click takes it away.
  const typed = Boolean(text.trim() || optionsText.trim())
  useEffect(() => {
    onDirty?.(typed)
    return () => onDirty?.(false)
  }, [typed, onDirty])

  const labels = rule ? [] : optionLabels(optionsText)
  const problem = rule ? '' : optionProblem(labels)
  const primary = clarifyPrimary({ status: row.status, messages: row.messages, draftText: text })
  const note = waitNote(row)
  const serviceCode = row.context?.serviceCode ?? ''
  const ruleShown = Boolean(row.suggestion) && showRuleSuggestion(row)

  const takeRule = () => {
    setText(row.suggestion.text)
    setOptionsText('')
    setRule({ factId: row.suggestion.factId, options: row.suggestion.options })
  }
  const takeAi = (s) => {
    setText(s.text)
    setOptionsText(s.options.join('\n'))
    setRule(null)
  }
  // A 409 means the question moved on elsewhere (another officer, the citizen, the sweep): retrying cannot help, so the screen
  // reads the question again and says so. Returns false when that happened.
  async function call(path, options) {
    try {
      await api(path, options)
      return true
    } catch (e) {
      if (e.status !== 409) throw e
      setMoved(true)
      await onChanged(row.status)
      return false
    }
  }
  const pickService = (code) => run('Đang đổi thủ tục…', async () => {
    if (!await call(`/questions/${row.id}/service`, { method: 'PUT', body: { serviceCode: code } })) return
    // The fact a used rule suggestion named belongs to the procedure that was there before.
    setRule(null)
    await onChanged(row.status)
  })
  async function askAi() {
    setAi({ ...AI_IDLE, state: 'loading' })
    try {
      const { suggestions } = await api(`/questions/${row.id}/suggest-ai`, { method: 'POST' })
      setAi({ ...AI_IDLE, state: suggestions.length ? 'ready' : 'none', list: suggestions })
    } catch (e) {
      if (e.superseded) setAi(AI_IDLE)
      else if (e.status === 409) {
        setAi(AI_IDLE)
        setMoved(true)
        await onChanged(row.status)
      } else if (e.status === 503) setAi({ ...AI_IDLE, state: 'off' })
      else setAi({ ...AI_IDLE, state: 'error', error: e.message })
    }
  }
  const send = () => run('Đang gửi cho người dân…', async () => {
    const body = rule ? { text: text.trim(), factId: rule.factId } : { text: text.trim(), ...(labels.length ? { options: labels } : {}) }
    if (!await call(`/questions/${row.id}/ask-citizen`, { method: 'POST', body })) return
    setText('')
    setOptionsText('')
    setRule(null)
    setAi(AI_IDLE)
    refreshSoCounts()
    await onChanged('cho-dan')
    // Ready for the next message: the officer can still write while the citizen is asked.
    textRef.current?.focus()
  })
  const clear = () => run('Đang mở bản soạn…', async () => {
    if (!await call(`/questions/${row.id}/clear`, { method: 'POST' })) return
    refreshSoCounts()
    await onChanged('dang-soan')
  })
  const perform = (action) => {
    setLast(action)
    setMoved(false)
    if (action.kind === 'send') send()
    else if (action.kind === 'clear') clear()
    else pickService(action.code)
  }
  const close = async (reason) => {
    if (!await call(`/questions/${row.id}/close`, { method: 'POST', body: { reason } })) return
    refreshSoCounts()
    await onChanged('da-dong')
  }

  return (
    <section className="card clarify-pane" aria-labelledby={`${uid}-q`} aria-busy={Boolean(busy)}>
      <p className="so-label">Câu hỏi của người dân</p>
      <h2 id={`${uid}-q`} className="so-question">{row.question}</h2>
      <p className="so-sub">
        <span className="so-code">{row.code}</span>
        {row.status === 'cho-dan' ? <span className="chip">Hạn trả lời: tạm dừng</span> : <DueChip dueAt={row.dueAt} now={now} />}
        <SourceChip source={row.source} />
      </p>
      {reasonText(row.context?.reason) && <p className="so-note">Lý do chuyển lên: {reasonText(row.context.reason)}</p>}
      <AskedBefore askedBefore={row.askedBefore} />
      {note && <p className="so-banner" role="status">{note}</p>}
      {row.notifies && <p className="so-note"><EnvelopeSimple aria-hidden="true" />Người dân nhận thông báo qua email</p>}
      <ServicePicker code={serviceCode} canAct={canAct} disabled={Boolean(busy)} onPick={(code) => perform({ kind: 'service', code })} />
      {row.precheck && <Situation precheck={row.precheck} facts={row.facts} />}
      <Exchange messages={row.messages} facts={row.precheck ? [] : row.facts} title="Trao đổi với người dân" />

      {canAct && (
        <>
          <div className="clarify-suggestions" aria-labelledby={`${uid}-sg`} role="group">
            <h3 id={`${uid}-sg`}>Gợi ý câu hỏi</h3>
            {(ruleShown || ai.list.length > 0) && (
              <ul className="so-suggest">
                {ruleShown && <Suggestion from="Từ quy tắc" text={row.suggestion.text} options={row.suggestion.options.map((o) => o.label)} canAct disabled={Boolean(busy)} onUse={takeRule} />}
                {ai.list.map((s, i) => <Suggestion key={i} from="AI gợi ý" text={s.text} options={s.options} canAct disabled={Boolean(busy)} onUse={() => takeAi(s)} />)}
              </ul>
            )}
            {ai.state === 'off' && <p className="so-note" role="status"><span className="chip" data-tone="warn"><Warning aria-hidden="true" />Không có gợi ý AI</span>Trợ lý AI đang tạm dừng. Hãy tự viết câu hỏi.</p>}
            {ai.state === 'none' && <p className="so-note" role="status">AI chưa gợi ý được câu nào. Hãy tự viết câu hỏi.</p>}
            {ai.state === 'error' && <p className="error" role="alert">Chưa lấy được gợi ý AI: {ai.error}</p>}
            <p>
              <button type="button" className="btn" disabled={Boolean(busy) || ai.state === 'loading'} onClick={askAi}>
                <Sparkle aria-hidden="true" />{ai.state === 'loading' ? 'Đang hỏi AI…' : 'AI gợi ý câu hỏi'}
              </button>
            </p>
          </div>

          <div className="so-field">
            <label htmlFor={`${uid}-t`}>Câu hỏi cho người dân</label>
            <textarea ref={textRef} id={`${uid}-t`} rows={3} maxLength={MAX_MESSAGE} value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          {rule
            ? (
              <div className="so-field">
                <p className="so-label" id={`${uid}-ro`}>Lựa chọn từ quy tắc</p>
                <ul className="clarify-options" aria-labelledby={`${uid}-ro`}>{rule.options.map((o) => <li key={o.value} className="chip">{o.label}</li>)}</ul>
                <small>Lựa chọn của quy tắc không sửa được. Lựa chọn người dân bấm được ghi thành dữ kiện.</small>
                <p><button type="button" className="btn btn-ghost" onClick={() => setRule(null)}><X aria-hidden="true" />Bỏ lựa chọn từ quy tắc</button></p>
              </div>
            )
            : (
              <div className="so-field">
                <label htmlFor={`${uid}-o`}>Lựa chọn (không bắt buộc)</label>
                <textarea id={`${uid}-o`} rows={2} value={optionsText} onChange={(e) => setOptionsText(e.target.value)} aria-describedby={`${uid}-oh`} />
                <small id={`${uid}-oh`}>Từ 2 đến 4 lựa chọn, mỗi dòng một lựa chọn hoặc cách nhau bằng dấu phẩy. Người dân bấm một lựa chọn hoặc tự gõ câu trả lời. {problem}</small>
                {labels.length > 1 && <ul className="clarify-options" aria-label="Người dân sẽ thấy các lựa chọn">{labels.map((l) => <li key={l} className="chip">{l}</li>)}</ul>}
              </div>
            )}
          {moved && <p className="so-note" role="status">Câu hỏi vừa đổi ở nơi khác nên màn đã tải lại. Hãy xem lại rồi làm tiếp.</p>}
          {error && <ErrorBlock message={error} kept="Câu bạn đang gõ vẫn còn trên màn hình." onRetry={() => last && perform(last)} />}
          <div role="status" className="so-note">{busy}</div>
          <div className="so-actions-row">
            <button type="button" className={primary === 'send' ? 'btn btn-primary' : 'btn'} disabled={Boolean(busy) || !text.trim() || Boolean(problem)} onClick={() => perform({ kind: 'send' })}>
              <PaperPlaneTilt aria-hidden="true" />Gửi cho người dân
            </button>
            <button type="button" className={primary === 'clear' ? 'btn btn-primary' : 'btn'} disabled={Boolean(busy)} onClick={() => perform({ kind: 'clear' })}>
              <CheckCircle aria-hidden="true" />Đã rõ, soạn trả lời
            </button>
            {canClose(row) && (
              <button type="button" className="btn btn-ghost clarify-close" disabled={Boolean(busy)} onClick={() => setClosing(true)}>
                <XCircle aria-hidden="true" />Đóng câu hỏi
              </button>
            )}
          </div>
          <CloseDialog open={closing} onOpenChange={setClosing} onSubmit={close} />
        </>
      )}
      {!canAct && <p className="so-note">Chuyên viên Sở làm rõ câu hỏi này; Lãnh đạo Sở chỉ xem.</p>}
    </section>
  )
}
