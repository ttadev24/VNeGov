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
import { useEffect, useState } from 'react'
import { ArrowSquareOut, Info } from '@phosphor-icons/react'
import { idPath, markSegments, sourceText } from '../../lib/sourceText.js'

/** The text of a cited source, fetched from its public /id/ page: { status: 'loading' | 'ready' | 'error', text, message }. */
export function useSourceText(id) {
  const [state, setState] = useState({ status: 'loading' })
  useEffect(() => {
    let alive = true
    setState({ status: 'loading' })
    sourceText(id).then(
      (text) => alive && setState({ status: 'ready', text }),
      (e) => alive && setState({ status: 'error', message: e.message }),
    )
    return () => { alive = false }
  }, [id])
  return state
}

// One cited source: its text, with the part the draft quotes marked.
function Source({ number, citation, draftText }) {
  const state = useSourceText(citation.id)
  const href = idPath(citation.id)
  return (
    <li className="so-source" aria-busy={state.status === 'loading'}>
      <p className="so-source-head">
        <span className="cite" aria-hidden="true">{number}</span>
        <b>{citation.label || citation.id}</b>
        {href && <a className="so-source-open" href={href} target="_blank" rel="noreferrer" aria-label={`Mở nguyên văn căn cứ ${number}`}><ArrowSquareOut aria-hidden="true" /></a>}
      </p>
      {state.status === 'loading' && <span className="skeleton" style={{ '--sk-h': '48px' }} />}
      {state.status === 'error' && <p className="so-source-error" role="alert">{state.message}. Căn cứ vẫn được giữ trong nháp, hãy mở nguyên văn để đối chiếu.</p>}
      {state.status === 'ready' && (
        <p className="so-source-text">{markSegments(state.text, draftText).map((s, i) => (s.mark ? <mark key={i}>{s.text}</mark> : <span key={i}>{s.text}</span>))}</p>
      )}
    </li>
  )
}

// While the AI writes the draft its sources are not known yet: placeholders of a source card, not the empty sentence.
const SourcesLoading = () => (
  <ol className="so-source-list" aria-busy="true" aria-label="Đang truy xuất nguồn">
    {[0, 1, 2].map((i) => (
      <li key={i} className="so-source">
        <span className="skeleton" style={{ '--sk-h': '20px', '--sk-w': '70%' }} />
        <span className="skeleton" style={{ '--sk-h': '64px' }} />
      </li>
    ))}
  </ol>
)

/** The sources a draft cites, numbered as the draft lists them. `draftText` decides what is marked; `loading` while the AI drafts. */
export default function SourcePanel({ citations, draftText, loading = false }) {
  let list = <ol className="so-source-list">{citations.map((c, i) => <Source key={c.id} number={i + 1} citation={c} draftText={draftText} />)}</ol>
  if (loading) list = <SourcesLoading />
  else if (citations.length === 0) list = <p className="so-empty">Nháp chưa trích nguồn nào. Máy kiểm sẽ không cho trình khi chưa có căn cứ.</p>
  return (
    <aside className="so-sources" aria-labelledby="h-sources">
      <h2 id="h-sources">Nguồn đã truy xuất</h2>
      {list}
      <p className="so-note"><Info aria-hidden="true" />Đoạn nào AI không dùng thì không được trích. Phần được tô và gạch dưới là phần nháp nhắc lại từ nguồn.</p>
    </aside>
  )
}
