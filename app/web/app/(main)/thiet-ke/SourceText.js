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

const QUIET = '(prefers-reduced-motion: reduce)'

const byPage = (lines) => lines.reduce((pages, line) => {
  const last = pages.at(-1)
  if (last?.p === line.p) last.lines.push(line)
  else pages.push({ p: line.p, lines: [line] })
  return pages
}, [])

function Row({ line, tone, onPick }) {
  const n = <span className="reader-n" aria-hidden="true">{line.n}</span>
  if (!tone) return <div className="reader-row">{n}<span>{line.text}</span></div>
  return (
    <button type="button" className="reader-row reader-line" data-n={line.n} data-tone={tone} aria-label={`Chọn thẻ của dòng ${line.n}`} onClick={() => onPick(line.n)}>
      {n}<span>{line.text}</span>
    </button>
  )
}

/** The extracted text, line by line under a sticky label per page. Lit lines are buttons that pick their card. */
export default function SourceText({ lines, lit, tone, selectedLine, onPick }) {
  const box = useRef(null)
  useEffect(() => {
    if (selectedLine == null) return
    const row = box.current?.querySelector(`[data-n="${selectedLine}"]`)
    row?.scrollIntoView({ block: 'center', behavior: matchMedia(QUIET).matches ? 'auto' : 'smooth' })
  }, [selectedLine])

  return (
    <div ref={box} className="reader-source">
      {byPage(lines).map((page) => (
        <div key={page.p}>
          <p className="reader-page">Trang {page.p}</p>
          {page.lines.map((line) => (
            <Row key={line.n} line={line} tone={lit.has(line.n) ? tone : null} onPick={onPick} />
          ))}
        </div>
      ))}
    </div>
  )
}
