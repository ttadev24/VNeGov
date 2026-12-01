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
import { useId } from 'react'

/**
 * What the citizen typed before the question reached the Sở, word for word, so the officer is not left with one summarised
 * sentence. `askedBefore` is the field of GET /api/questions/:id: null for a question that came with no earlier words, and
 * `papers` already holds readable names. The line about the summary stays honest: the citizen read and could edit it.
 */
export default function AskedBefore({ askedBefore }) {
  const uid = useId()
  if (!askedBefore) return null
  const { turns, papers, summarized } = askedBefore
  return (
    <section className="so-asked" aria-labelledby={`${uid}-h`}>
      <h3 id={`${uid}-h`}>Nguyên văn người dân hỏi</h3>
      {summarized && <p className="so-note">Câu hỏi do AI tóm tắt, người dân đã đọc lại trước khi gửi.</p>}
      {turns.length > 0 && (
        <ol className="so-thread">
          {turns.map((t, i) => <li key={i} className="so-msg">{t}</li>)}
        </ol>
      )}
      {papers.length > 0 && <p className="so-note">Người dân có ảnh: {papers.join(', ')}</p>}
    </section>
  )
}
