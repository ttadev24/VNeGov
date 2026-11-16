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
import { Camera, DownloadSimple, EnvelopeSimple, Printer } from '@phosphor-icons/react'
import { fee } from '../../lib/serviceRow.js'
import { readMode, shouldAutoRead } from '../../lib/autoRead.js'
import { useSpeech } from '../../lib/useSpeech.js'
import { useMailSend } from '../../lib/useMailSend.js'
import ReadAloud from '../ReadAloud.js'
import { STATUS } from '../checklist/ChecklistItems.js'
import { NextButton, PortalLink } from '../checklist/NextStep.js'
import { deadlineText, expiryText, formButtonText, itemDetail, nextAction, sourceText } from '../../lib/checklistView.js'
import Step from './Step.js'
import ActionBar from '../ui/ActionBar.js'

const enc = encodeURIComponent

/**
 * The preparation sheet in the large-text mode: first the next step with the notes, then one paper on each screen, then a last
 * screen with the fee, the deadline, the code and the e-mail box. It shows the same data as /phieu (`view` is the server's
 * checklist), so the two never disagree; the words come from checklistView.js and the buttons from NextStep.js.
 */
export default function LargeChecklist({ view, name, code, serviceCode, speech, expiresAt, canEmail = false, onPrefill, prefilling, prefilled = false, onTick, onUntick, onSeen, onSend, error, busy }) {
  const [page, setPage] = useState(0)
  const voice = useSpeech()
  const mail = useMailSend(onSend)
  const readable = voice.speak && speech?.length > 0
  const total = view.items.length + 2
  const item = view.items[page - 1]
  const last = page === total - 1
  // The summary screen reads itself once it is reached, unless the person turned automatic reading off; a browser that wants a tap
  // first shows "Bấm Đọc to để nghe". Leaving the screen silences it.
  useEffect(() => {
    if (!last || !readable) return undefined
    if (shouldAutoRead(readMode('always'), false)) voice.read(speech)
    return voice.stop
  }, [last, readable, code])
  const notice = busy || undefined
  const working = Boolean(busy)

  if (page === 0) {
    const { next, portalUrl } = view
    const action = nextAction(next, { serviceCode, portalUrl, prefilled, prefilling })
    // The step's own button is the screen's primary; "Tiếp" only takes that place when the step has no button.
    const nav = { onNext: () => setPage(1), nextPrimary: !action, position: 1, total }
    return (
      <Step title={next.text} notice={notice} {...nav}>
        {next.detail && <p className="step-lead">{next.detail}</p>}
        {next.hint && <p className="help-line">{next.hint}</p>}
        {next.step === 'submit' && !portalUrl && <p className="help-line">Hãy tra cứu thủ tục này trên Cổng Dịch vụ công.</p>}
        {view.notes?.length > 0 && <ul className="step-notes" aria-label="Lưu ý">{view.notes.map((n) => <li key={n.text}>{n.text}</li>)}</ul>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="step-links">
          {action && <ActionBar><NextButton next={next} action={action} onPrefill={onPrefill} onTick={onTick} prefilling={prefilling} busy={working} /></ActionBar>}
          {next.step === 'review' && <button type="button" className="btn" disabled={working} onClick={onSeen}>Tôi đã xem lại</button>}
          {portalUrl && next.action !== 'portal' && <PortalLink href={portalUrl} />}
        </div>
      </Step>
    )
  }

  const nav = { onBack: () => setPage(page - 1), onNext: last ? undefined : () => setPage(page + 1), position: page + 1, total }

  if (item) {
    const { label, tone, Icon } = STATUS[item.status] ?? STATUS.missing
    const detail = itemDetail(item, { prefilled })
    const title = item.title ?? item.name
    return (
      <Step title={title} notice={notice} {...nav}>
        {title !== item.name && <p className="step-rule">{item.name}</p>}
        <p className="big-state"><span className="chip" data-tone={tone}><Icon aria-hidden="true" />{label}</span></p>
        {detail && <p className="step-lead">{detail}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="step-links">
          {item.docType === 'to-khai' && (
            <button type="button" className="btn" disabled={prefilling || working} onClick={onPrefill}><DownloadSimple aria-hidden="true" />{formButtonText({ prefilled, prefilling })}</button>
          )}
          {item.status !== 'have' && <button type="button" className="btn" disabled={working} onClick={() => onTick(item.key)}>Tôi có sẵn</button>}
          {item.source === 'tu-danh-dau' && <button type="button" className="btn" disabled={working} onClick={() => onUntick(item.key)}>Bỏ đánh dấu</button>}
        </div>
      </Step>
    )
  }

  const { fee: cost, time, place } = view
  const deadline = deadlineText(time)
  const expiry = expiryText(expiresAt)
  return (
    <Step title={name || 'Hồ sơ cần chuẩn bị'} notice={notice} {...nav}>
      {readable
        ? <ReadAloud text={view.summary} speech={speech} reading={voice.reading} className="step-lead" {...voice.handlers(speech)} />
        : <p className="step-lead">{view.summary}</p>}
      <p className="step-lead">Phiếu chỉ để chuẩn bị, không thay hồ sơ nộp.</p>
      <dl className="step-facts">
        <div><dt>Lệ phí</dt><dd>{fee({ price: cost?.amount ?? null })}</dd></div>
        <div><dt>Thời hạn</dt>{deadline.figure && <dd>{deadline.figure}</dd>}{deadline.note && <dd className="step-note">{deadline.note}</dd>}</div>
        <div><dt>Nơi nộp</dt><dd>{place || 'Chưa rõ'}</dd></div>
        <div><dt>Mã phiếu</dt><dd className="mono">{code}{expiry && <span className="step-note"> · {expiry}</span>}</dd></div>
      </dl>
      {view.notes?.length > 0 && <ul className="step-notes" aria-label="Lưu ý">{view.notes.map((n) => <li key={n.text}>{n.text}</li>)}</ul>}
      {view.extraPapers?.length > 0 && (
        <section className="step-extra" aria-labelledby="step-extra-title">
          <h2 id="step-extra-title">Giấy bạn đã thêm</h2>
          <p>Phiếu chưa tính các giấy này vì thủ tục chưa cần chúng theo những gì bạn đã trả lời.</p>
          <ul>{view.extraPapers.map((p) => <li key={p.docType}><b>{p.name}</b><span>{sourceText(p.source)}</span></li>)}</ul>
        </section>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="step-links">
        {view.portalUrl && <ActionBar><PortalLink href={view.portalUrl} primary /></ActionBar>}
        <Link className="btn" href={`/hoi-dap?dinh-kem=1&thu-tuc=${enc(serviceCode)}&chup=1`}><Camera aria-hidden="true" />Chụp thêm giấy tờ</Link>
        {canEmail && (
          <button type="button" className="btn" ref={mail.toggle} aria-expanded={mail.open} aria-controls={mail.open ? 'step-mail' : undefined} disabled={working || mail.sending} onClick={() => mail.setOpen(!mail.open)}>
            <EnvelopeSimple aria-hidden="true" />Gửi phiếu vào email
          </button>
        )}
        {canEmail && mail.open && (
          <form className="step-mail" id="step-mail" onSubmit={mail.send}>
            <div className="field">
              <label htmlFor="step-mail-address">Địa chỉ email</label>
              <input id="step-mail-address" className="step-input" ref={mail.input} type="email" autoComplete="email" required maxLength={254} value={mail.email} aria-describedby="step-mail-help" onChange={(e) => mail.setEmail(e.target.value)} />
            </div>
            <p className="help-line" id="step-mail-help">Địa chỉ chỉ dùng để gửi thư này, VNeGov không lưu lại.</p>
            <button type="submit" className="btn" disabled={working || mail.sending}>{mail.sending ? 'Đang gửi…' : 'Gửi'}</button>
          </form>
        )}
        {canEmail && <div role="status">{mail.sentTo && <p className="step-lead">{`Đã gửi tới ${mail.sentTo}. Chưa thấy thư thì xem hộp thư rác.`}</p>}</div>}
        {canEmail && mail.failure && <p className="error" role="alert">{mail.failure} Bạn có thể thử lại hoặc bấm In phiếu.</p>}
        <button type="button" className="btn btn-ghost" onClick={() => window.print()}><Printer aria-hidden="true" />In phiếu</button>
      </div>
    </Step>
  )
}
