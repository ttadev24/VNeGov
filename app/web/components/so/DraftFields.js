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
import { X } from '@phosphor-icons/react'
import { addCitation, removeCitation } from '../../lib/draftCitations.js'
import CiteAdder from './CiteAdder.js'

const MAX_TITLE = 200
const MAX_TEXT = 2000

/** What the server takes for a draft: citations go by id only, it rebuilds their label and address. */
export const draftBody = (d) => ({ title: d.title, text: d.text, citations: d.citations.map((c) => ({ id: c.id })), ...(d.serviceCode ? { serviceCode: d.serviceCode } : {}) })

/**
 * The body of an answer: title, text and the sources it cites. `draft` is { title, text, citations }; onChange gets the new one.
 * `loading` while the AI writes the text: the text and its sources are placeholders until it comes back. `afterText` is drawn
 * right under the text once it is there.
 */
export default function DraftFields({ draft, onChange, readOnly, loading = false, afterText = null }) {
  const set = (patch) => onChange({ ...draft, ...patch })
  return (
    <>
      <div className="so-field">
        <label htmlFor="draft-title">Tiêu đề mục tri thức</label>
        <input id="draft-title" value={draft.title} maxLength={MAX_TITLE} readOnly={readOnly} onChange={(e) => set({ title: e.target.value })} />
      </div>
      {loading ? (
        <div className="so-field" aria-busy="true">
          <span className="so-label">Câu trả lời cho người dân</span>
          <span className="skeleton" style={{ '--sk-h': '240px' }} />
        </div>
      ) : (
        <div className="so-field">
          <label htmlFor="draft-text">Câu trả lời cho người dân</label>
          <textarea id="draft-text" rows={10} value={draft.text} maxLength={MAX_TEXT} readOnly={readOnly} aria-describedby="draft-text-count" onChange={(e) => set({ text: e.target.value })} />
          <p id="draft-text-count" className="help-line">{draft.text.length}/{MAX_TEXT} ký tự</p>
        </div>
      )}
      {!loading && afterText}
      <div className="so-field">
        <span className="so-label" id="draft-cites">Căn cứ đã trích</span>
        {loading && <span className="skeleton" aria-busy="true" style={{ '--sk-h': '24px', '--sk-w': '50%' }} />}
        {!loading && (draft.citations.length === 0
          ? <p className="so-empty">Chưa trích căn cứ nào.</p>
          : (
            <ul className="chips" aria-labelledby="draft-cites">
              {draft.citations.map((c, i) => (
                <li key={c.id} className="chip so-cite-chip">
                  <b className="cite" aria-hidden="true">{i + 1}</b>{c.label || c.id}
                  {!readOnly && (
                    <button type="button" className="so-chip-x" aria-label={`Bỏ căn cứ ${i + 1}: ${c.label || c.id}`} onClick={() => set({ citations: removeCitation(draft.citations, c.id) })}><X aria-hidden="true" /></button>
                  )}
                </li>
              ))}
            </ul>
          ))}
        {!readOnly && !loading && <CiteAdder onAdd={(c) => set({ citations: addCitation(draft.citations, c) })} />}
      </div>
    </>
  )
}
