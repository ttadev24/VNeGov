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
import { useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, Copy } from '@phosphor-icons/react'
import { fmtDateTime } from '../../lib/helpers.js'
import { dueLine, exchangeOf, isEnded } from '../../lib/trackView.js'

// The code, with "Sao chép mã"; the copy is said next to the button.
function CodeLine({ code, onLeave }) {
  const [copied, setCopied] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied('Đã sao chép mã.')
    } catch {
      setCopied('Trình duyệt không cho sao chép; hãy chép mã bằng tay.')
    }
  }
  return (
    <div className="track-dossier__code">
      <span className="track-meta">Mã theo dõi</span>
      <b className="mono track-code">{code}</b>
      <div className="track-dossier__tools">
        <button type="button" className="btn btn-sm" onClick={copy}><Copy aria-hidden="true" />Sao chép mã</button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onLeave}><ArrowCounterClockwise aria-hidden="true" />Xem mã khác</button>
      </div>
      <span className="track-meta" role="status">{copied}</span>
    </div>
  )
}

/**
 * The file of the question (DESIGN.md section 5, Dossier): the code, the question cut to 3 lines, and when it was sent, the deadline
 * and how many rounds the Sở asked. onLeave goes back to the code box.
 */
export default function TrackDossier({ view, onLeave }) {
  const [open, setOpen] = useState(false)
  const [cut, setCut] = useState(false)
  const question = useRef(null)
  // Whether the clamp really hides lines is known only once the text is painted at its width, so it is measured then and again
  // when the width changes; an open question is not measured, as nothing is cut.
  useEffect(() => {
    const el = question.current
    if (!el || open) return undefined
    const measure = () => setCut(el.scrollHeight > el.clientHeight)
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [view.question, open])
  const sent = fmtDateTime(view.steps?.find((s) => s.key === 'da-gui')?.at)
  const due = dueLine(view)
  const { rounds, count } = exchangeOf(view)
  // The exchange is deleted after the question ended: the count is then unknown, not zero.
  const purged = isEnded(view) && count === 0 && view.steps?.some((s) => s.key === 'lam-ro')
  return (
    <section className="card track-dossier" aria-labelledby="h-dossier">
      <h2 id="h-dossier" className="track-dossier__title">Hồ sơ câu hỏi</h2>
      <CodeLine code={view.code} onLeave={onLeave} />
      <p ref={question} className="track-dossier__q" data-open={open || undefined}>{view.question}</p>
      {cut && <button type="button" className="track-dossier__more" aria-expanded={open} onClick={() => setOpen((was) => !was)}>{open ? 'Thu gọn' : 'Xem cả câu hỏi'}</button>}
      <dl className="track-facts">
        {sent && <><dt>Gửi lúc</dt><dd>{sent}</dd></>}
        {due.value && <><dt>{due.label}</dt><dd>{due.value}{due.note && <small>{due.note}</small>}</dd></>}
        {!purged && <><dt>Sở hỏi thêm</dt><dd>{rounds > 0 ? `${rounds} lượt` : 'Không'}</dd></>}
      </dl>
    </section>
  )
}
