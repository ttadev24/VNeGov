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
import { ArrowSquareOut, Camera, DownloadSimple } from '@phosphor-icons/react'
import { fee } from '../../lib/serviceRow.js'
import { readMode, shouldAutoRead } from '../../lib/autoRead.js'
import { useSpeech } from '../../lib/useSpeech.js'
import ReadAloud from '../ReadAloud.js'
import { STATUS } from '../checklist/ChecklistItems.js'
import { deadlineText, formButtonText, itemDetail, sourceText } from '../../lib/checklistView.js'
import Step from './Step.js'
import ActionBar from '../ui/ActionBar.js'

const enc = encodeURIComponent

/**
 * The preparation sheet in the large-text mode: one paper on each screen, then a last screen with the fee, the deadline and the
 * code. It shows the same data as /phieu (`view` is the server's checklist), so the two never disagree.
 */
export default function LargeChecklist({ view, name, code, serviceCode, speech, onPrefill, prefilling, prefilled = false, error, busy }) {
  const [page, setPage] = useState(0)
  const voice = useSpeech()
  const readable = voice.speak && speech?.length > 0
  const total = view.items.length + 1
  const item = view.items[page]
  const last = page === total - 1
  // The summary screen reads itself once it is reached, unless the person turned automatic reading off; a browser that wants a tap
  // first shows "Bấm Đọc to để nghe". Leaving the screen silences it.
  useEffect(() => {
    if (!last || !readable) return undefined
    if (shouldAutoRead(readMode('always'), false)) voice.read(speech)
    return voice.stop
  }, [last, readable, code])
  const notice = busy || undefined
  const nav = { onBack: page > 0 ? () => setPage(page - 1) : undefined, onNext: last ? undefined : () => setPage(page + 1), position: page + 1, total }

  if (item) {
    const { label, tone, Icon } = STATUS[item.status] ?? STATUS.missing
    const detail = itemDetail(item, { prefilled })
    return (
      <Step title={item.name} notice={notice} {...nav}>
        <p className="big-state"><span className="chip" data-tone={tone}><Icon aria-hidden="true" />{label}</span></p>
        {detail && <p className="step-lead">{detail}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        {item.docType === 'to-khai' && (
          <div className="step-links">
            <button type="button" className="btn" disabled={prefilling} onClick={onPrefill}><DownloadSimple aria-hidden="true" />{formButtonText({ prefilled, prefilling })}</button>
          </div>
        )}
      </Step>
    )
  }

  const { fee: cost, time, place } = view
  const deadline = deadlineText(time)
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
        <div><dt>Mã phiếu</dt><dd className="mono">{code}</dd></div>
      </dl>
      {view.notes?.length > 0 && <ul className="step-notes" aria-label="Lưu ý">{view.notes.map((n) => <li key={n.text}>{n.text}</li>)}</ul>}
      {view.extraPapers?.length > 0 && (
        <section className="step-extra" aria-labelledby="step-extra-title">
          <h2 id="step-extra-title">Giấy bạn đã thêm</h2>
          <p>Phiếu chưa tính các giấy này vì thủ tục chưa cần chúng theo những gì bạn đã trả lời.</p>
          <ul>{view.extraPapers.map((p) => <li key={`${p.docType}:${p.source}`}><b>{p.name}</b><span>{sourceText(p.source)}</span></li>)}</ul>
        </section>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="step-links">
        {view.portalUrl && <ActionBar><a className="btn btn-primary" href={view.portalUrl} target="_blank" rel="noopener noreferrer"><ArrowSquareOut aria-hidden="true" />Nộp trên Cổng Dịch vụ công<span className="sr-only"> (mở trang mới)</span></a></ActionBar>}
        <Link className="btn" href={`/hoi-dap?dinh-kem=1&thu-tuc=${enc(serviceCode)}&chup=1`}><Camera aria-hidden="true" />Chụp thêm giấy tờ</Link>
      </div>
    </Step>
  )
}
