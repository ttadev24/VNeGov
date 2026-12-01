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
import { useId, useState } from 'react'
import { idPath, markSegments } from '../../lib/sourceText.js'
import { useSourceText } from './SourcePanel.js'

// The excerpt of one cited source, with the part the answer repeats marked, so the leader reads it without leaving the page.
function Excerpt({ id, number, citation, text }) {
  const state = useSourceText(citation.id)
  const href = idPath(citation.id)
  const label = citation.label || citation.id
  return (
    <div id={id} className="cite-quote so-cite-quote" aria-busy={state.status === 'loading'}>
      <span className="cite-quote-law">Căn cứ {number}: {href ? <a href={href} target="_blank" rel="noreferrer">{label}</a> : label}</span>
      {state.status === 'loading' && <span className="skeleton" style={{ '--sk-h': '48px' }} />}
      {state.status === 'error' && <p className="so-source-error" role="alert">Chưa mở được đoạn trích của căn cứ này. Hãy mở nguyên văn để đối chiếu.</p>}
      {state.status === 'ready' && (
        <p className="so-source-text">{markSegments(state.text, text).map((s, i) => (s.mark ? <mark key={i}>{s.text}</mark> : <span key={i}>{s.text}</span>))}</p>
      )}
    </div>
  )
}

/**
 * The sources an answer cites as citation chips (DESIGN.md section 5, Citation chip): each chip opens its excerpt in place, one
 * at a time; tapping the open chip again closes it. `text` is the answer, which decides what is marked in the excerpt.
 */
export default function CiteExcerpts({ citations, text }) {
  const uid = useId()
  const [openId, setOpenId] = useState(null)
  if (citations.length === 0) return <p className="so-note">Bản trình chưa trích căn cứ nào.</p>
  const open = citations.findIndex((c) => c.id === openId)
  return (
    <div className="so-cites">
      <ul className="chips" aria-label="Căn cứ đã trích">
        {citations.map((c, i) => (
          <li key={c.id}>
            <button type="button" className="chip so-cite-toggle" aria-expanded={c.id === openId} aria-controls={c.id === openId ? `${uid}-q` : undefined} onClick={() => setOpenId(c.id === openId ? null : c.id)}>
              <span className="cite" aria-hidden="true">{i + 1}</span>{c.label || c.id}
            </button>
          </li>
        ))}
      </ul>
      {open >= 0 && <Excerpt key={openId} id={`${uid}-q`} number={open + 1} citation={citations[open]} text={text} />}
    </div>
  )
}
