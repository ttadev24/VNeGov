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
import { useEffect, useRef } from 'react'
import { centreShift } from '../../../lib/reader.js'

const QUIET = '(prefers-reduced-motion: reduce)'

const byPage = (lines) => lines.reduce((pages, line) => {
  const last = pages.at(-1)
  if (last?.p === line.p) last.lines.push(line)
  else pages.push({ p: line.p, lines: [line] })
  return pages
}, [])

/**
 * Brings the lit rows, first to last, to the middle of the part of the screen where they can be read.
 * - 1024px and up: the pane scrolls by itself, and only the pane moves (the page stays still while the pointer rests on a
 *   card). The band is the pane clipped to the window below the sticky nav; the window moves only when too little of the
 *   pane is on screen to show the rows.
 * - Below: the page scrolls and the text is only shown when a card's lines were asked for. The band starts under the
 *   sticky nav, "Về thẻ" and page label, which the rows' scroll-margin-top clears.
 * Either way the band ends above the workshop's sticky action bar, which covers the bottom of the window.
 */
function reveal(rows) {
  const behavior = matchMedia(QUIET).matches ? 'auto' : 'smooth'
  const pane = rows[0].closest('.reader-pane')
  if (!pane) return
  const margin = parseFloat(getComputedStyle(rows[0]).scrollMarginTop) || 0
  const top = rows[0].getBoundingClientRect().top
  const bottom = rows.at(-1).getBoundingClientRect().bottom
  const floor = Math.min(innerHeight, document.querySelector('.action-bar[data-xuong]')?.getBoundingClientRect().top ?? innerHeight)
  if (getComputedStyle(pane).overflowY === 'visible') {
    window.scrollBy({ top: centreShift({ top, bottom, lo: margin, hi: floor }), behavior })
    return
  }
  const p = pane.getBoundingClientRect()
  // The pane is the readable height less the band kept for the sticky nav (--reader-offset also takes off the footer).
  const offset = floor - p.height
  const shown = Math.min(p.bottom, floor) - Math.max(p.top, offset)
  const page = shown < Math.min(bottom - top, p.height / 2) ? p.top - offset : 0
  if (page) window.scrollBy({ top: page, behavior })
  // The sticky "Trang N" label covers the pane's top, which the margin clears.
  const lo = Math.max(p.top - page, offset)
  const hi = Math.min(p.bottom - page, floor)
  const by = centreShift({ top: top - page - margin, bottom: bottom - page, lo, hi })
  if (by) pane.scrollBy({ top: by, behavior })
}

function Row({ line, tone, card, onPick }) {
  const n = <span className="reader-n" aria-hidden="true">{line.n}</span>
  if (!tone) return <div className="reader-row">{n}<span>{line.text}</span></div>
  return (
    <button type="button" className="reader-row reader-line" data-n={line.n} data-tone={tone} aria-label={`Chọn thẻ ${card}`} onClick={() => onPick(line.n)}>
      {n}<span>{line.text}</span>
    </button>
  )
}

/**
 * The extracted text, line by line under a sticky label per page. Lit lines are buttons that pick their card, named by
 * `card`. A new `seek` scrolls to the lit lines again: on a narrow screen the pane was hidden when the card was picked.
 */
export default function SourceText({ lines, lit, tone, card, selectedLine, seek, onPick }) {
  const box = useRef(null)
  useEffect(() => {
    if (selectedLine == null) return
    const rows = [...(box.current?.querySelectorAll('.reader-line') ?? [])]
    if (rows.length) reveal(rows)
  }, [selectedLine, seek])

  return (
    <div ref={box} className="reader-source">
      {byPage(lines).map((page) => (
        <div key={page.p}>
          <p className="reader-page">Trang {page.p}</p>
          {page.lines.map((line) => (
            <Row key={line.n} line={line} tone={lit.has(line.n) ? tone : null} card={card} onPick={onPick} />
          ))}
        </div>
      ))}
    </div>
  )
}
