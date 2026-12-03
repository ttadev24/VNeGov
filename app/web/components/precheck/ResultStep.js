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
import { useState } from 'react'
import Link from 'next/link'
import { DownloadSimple, EnvelopeSimple, FloppyDisk, PaperPlaneTilt } from '@phosphor-icons/react'
import { useLawLabels } from '../../lib/useLawLabels.js'
import { useMailOn } from '../../lib/useMailOn.js'
import { useMailSend } from '../../lib/useMailSend.js'
import CiteLink from '../ui/CiteLink.js'
import { WhyPath } from '../basis/BasisPath.js'
import { openKey, shownPaths } from '../../lib/basisPath.js'
import { ReadBar } from '../ReadAloud.js'
import KeepSheet from '../checklist/KeepSheet.js'
import Skeleton from '../ui/Skeleton.js'
import { ASKED_ID } from './AskOffice.js'
import CheckSeal from './CheckSeal.js'
import { relabelPending } from '../../lib/precheck.js'

const WAIT_FOR_CODE = 'Lưu hồ sơ trước để bản PDF có mã'

/** The address that gets a mail when the machine checks the file again (DESIGN.md section 5, Keep and carry). It is sent once, in the save, and kept nowhere here. */
function Notify({ onSave, busy }) {
  const [on, setOn] = useState(false)
  const [email, setEmail] = useState('')
  const [done, setDone] = useState(false)
  async function submit(e) {
    e.preventDefault()
    setDone(false)
    if (await onSave(email.trim())) { setDone(true); setEmail(''); setOn(false) }
  }
  return (
    <div className="precheck-notify">
      <label className="precheck-check"><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />Báo cho tôi qua email khi máy kiểm lại</label>
      {on && (
        <form onSubmit={submit}>
          <label htmlFor="precheck-notify-address">Địa chỉ email</label>
          <div className="check-mail-row">
            <input id="precheck-notify-address" type="email" required maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button type="submit" className="btn" disabled={busy}>Nhận thư báo</button>
          </div>
        </form>
      )}
      <div role="status">{done && <p className="check-mail-result">Máy sẽ gửi thư khi kiểm lại hồ sơ này.</p>}</div>
    </div>
  )
}

/**
 * Step 4: the Check stamp, what lies under it (DESIGN.md section 5, Check stamp; design 5.6) and the three buttons. The primary button
 * is "Hỏi cán bộ Sở" for a file without grounds that has not asked yet and "Lưu hồ sơ, lấy mã" for any other. "Tải PDF" and
 * "Gửi email" wait for the code. `onAsk` opens "Cán bộ Sở sẽ thấy"; a file with a `questionCode` shows the sent line instead.
 */
export default function ResultStep({ checklist, precheck, pending, stale, waiting = [], onGo, code, questionCode, dirty, saved, onSave, onSend, onAsk, busy, error, voice, speech }) {
  const labels = useLawLabels()
  const mailOn = useMailOn()
  const mail = useMailSend(onSend)
  const { result } = precheck
  const { outcome, unknown } = result
  const missing = relabelPending(result.missing, waiting)
  const bring = checklist.items.filter((i) => i.required === 'yes' && i.docType !== 'to-khai')
  const asking = outcome === 'chua-du-can-cu' && !questionCode
  const canEmail = mailOn || saved?.canEmail
  // «Vì sao?» of the papers on screen. A result said to be out of date shows none: its paths may not fit the answers as they are.
  const onScreen = [...(outcome === 'du' ? bring : []), ...missing.filter((m) => m.kind === 'paper')].map((p) => p.key)
  const paths = stale ? [] : shownPaths(precheck.paths, onScreen)
  const opened = openKey(paths)
  function why(key, paper) {
    const steps = paths.find((p) => p.key === key)?.steps
    if (!steps) return null
    const id = `path:${key}`
    const pieces = speech?.paths?.[key]
    const read = voice && pieces?.length > 0
      ? { speech: pieces, reading: voice.reading?.id === id ? voice.reading : null, ...voice.handlers(pieces, id) }
      : null
    return <WhyPath paper={paper} open={key === opened} steps={steps} labels={labels} read={read} />
  }

  if (pending) return <div role="status" aria-busy="true"><p>Đang kiểm hồ sơ…</p><Skeleton lines={3} height={72} /></div>

  const saveButton = (
    <button type="button" className={asking ? 'btn' : 'btn btn-primary'} disabled={Boolean(busy)} onClick={() => onSave()}>
      <FloppyDisk aria-hidden="true" />{code && dirty ? 'Lưu thay đổi' : 'Lưu hồ sơ, lấy mã'}
    </button>
  )

  return (
    <div className="precheck-result">
      {stale && <p className="help-line">Dấu và danh sách dưới đây là của lần kiểm trước, chưa tính các thay đổi gần nhất.</p>}
      <CheckSeal result={result} />
      {voice && speech?.result?.length > 0 && <ReadBar total={speech.result.length} reading={voice.reading?.id?.startsWith('path:') ? null : voice.reading} {...voice.handlers(speech.result)} />}

      {outcome === 'du' && (
        <section aria-labelledby="precheck-bring">
          <p className="precheck-not-decision">Đây không phải quyết định của cơ quan nào.</p>
          <h3 id="precheck-bring">Giấy mang theo</h3>
          <ul>
            <li>Tờ khai đã điền (tải ở nút «Tải PDF» sau khi lưu)</li>
            {bring.map((i) => <li key={i.key}>{i.title ?? i.name}{why(i.key, i.title ?? i.name)}</li>)}
          </ul>
          {checklist.place && <p>Nơi nộp: {checklist.place}</p>}
        </section>
      )}

      {missing.length > 0 && (
        <section aria-labelledby="precheck-missing">
          <h3 id="precheck-missing">Còn thiếu</h3>
          <ul className="precheck-todo">
            {missing.map((m) => (
              <li key={`${m.kind}:${m.key}`}>
                <span>{m.text}</span>
                {m.basis && <CiteLink slug={m.basis} labels={labels} />}
                <button type="button" className="btn" onClick={() => onGo(m.step)}>{`Về bước ${m.step}`}<span className="sr-only">{`: ${m.text}`}</span></button>
                {m.kind === 'paper' && why(m.key, m.text)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {unknown.length > 0 && (
        <section aria-labelledby="precheck-unknown-result">
          <h3 id="precheck-unknown-result">Chưa đủ căn cứ</h3>
          <p className="help-line">Máy không có căn cứ để kết luận những điều dưới đây. Cán bộ Sở sẽ xem được các câu này, còn họ tên và số giấy tờ thì không.</p>
          <ul>
            {unknown.map((u) => (u.kind === 'other'
              ? <li key={`o:${u.fact}`}><b>{u.question}</b> {u.text}</li>
              : <li key={`p:${u.source}`}>{`Giấy «${u.name}», máy chưa biết loại`}</li>))}
          </ul>
        </section>
      )}

      {questionCode && (
        <p className="precheck-asked" id={ASKED_ID} tabIndex={-1}>
          <span>Đã gửi Sở, mã <b className="mono">{questionCode}</b>.</span>
          <Link href={`/theo-doi?ma=${encodeURIComponent(code)}`} prefetch={false}>Theo dõi hồ sơ</Link>
        </p>
      )}

      <div className="precheck-actions">
        {/* Waits for a save under way: asking saves too, and two first saves would make two files. */}
        {asking && <button type="button" className="btn btn-primary" disabled={Boolean(busy)} onClick={onAsk}><PaperPlaneTilt aria-hidden="true" />Hỏi cán bộ Sở</button>}
        {saveButton}
        {code
          ? <a className="btn" href={`/public/checklists/${encodeURIComponent(code)}/pdf`} target="_blank" rel="noopener noreferrer"><DownloadSimple aria-hidden="true" />Tải PDF</a>
          : <button type="button" className="btn" disabled aria-describedby="precheck-wait"><DownloadSimple aria-hidden="true" />Tải PDF</button>}
        {canEmail && (
          <button type="button" className="btn" ref={mail.toggle} disabled={!code} aria-describedby={code ? undefined : 'precheck-wait'} aria-expanded={code ? mail.open : undefined} onClick={() => mail.setOpen(!mail.open)}>
            <EnvelopeSimple aria-hidden="true" />Gửi email
          </button>
        )}
      </div>
      {!code && <p className="help-line" id="precheck-wait">{WAIT_FOR_CODE}</p>}
      {code && dirty && <p className="help-line">Hồ sơ đã đổi sau lần lưu. Bản PDF và mã mở lại vẫn là lần lưu gần nhất cho tới khi bạn bấm «Lưu thay đổi».</p>}
      {error && <p className="check-error" role="alert">{error}</p>}

      {code && canEmail && mail.open && (
        <form className="check-mail" onSubmit={mail.send}>
          <label htmlFor="precheck-mail-address">Địa chỉ email</label>
          <div className="check-mail-row">
            <input id="precheck-mail-address" ref={mail.input} type="email" autoComplete="email" required maxLength={254} value={mail.email} aria-describedby="precheck-mail-help" onChange={(e) => mail.setEmail(e.target.value)} />
            <button type="submit" className="btn" disabled={busy || mail.sending}>{mail.sending ? 'Đang gửi…' : 'Gửi'}</button>
          </div>
          <p className="help-line" id="precheck-mail-help">Địa chỉ chỉ dùng để gửi thư này, VNeGov không lưu lại. Thư có kèm bản PDF.</p>
        </form>
      )}
      {code && canEmail && <div role="status">{mail.sentTo && <p className="check-mail-result">{`Đã gửi tới ${mail.sentTo}. Chưa thấy thư thì xem hộp thư rác.`}</p>}</div>}
      {code && canEmail && mail.failure && <p className="check-mail-result check-mail-error" role="alert">{mail.failure}</p>}

      {code && saved && (
        <>
          <KeepSheet code={code} expiresAt={saved.expiresAt} onSend={onSend} busy={Boolean(busy)} />
          <p className="help-line">Hồ sơ này chỉ là bản kiểm trước, không thay hồ sơ nộp trên Cổng Dịch vụ công.</p>
          {saved.canEmail && <Notify onSave={onSave} busy={Boolean(busy)} />}
        </>
      )}
    </div>
  )
}
