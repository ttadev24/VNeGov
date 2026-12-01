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
import { PencilSimple, Robot } from '@phosphor-icons/react'
import { wordDiff } from '../../lib/wordDiff.js'

/** The submitted answer against the last AI draft, word by word, so the leader sees how much of it a person wrote (spec 7.2, màn 10). */
export default function AiDraftDiff({ aiDraft, text }) {
  if (!aiDraft) return <p className="so-note"><PencilSimple aria-hidden="true" />Chuyên viên tự viết câu trả lời này, không dùng nháp AI.</p>
  const runs = wordDiff(aiDraft, text)
  if (runs.every((r) => r.op === 'same')) return <p className="so-note"><Robot aria-hidden="true" />Câu trả lời giữ nguyên nháp AI, chuyên viên không sửa chữ nào.</p>
  return (
    <section className="word-diff" aria-labelledby="h-ai-diff">
      <h3 id="h-ai-diff" className="word-diff-title"><Robot aria-hidden="true" />So với nháp AI</h3>
      <p className="word-diff-legend">Nháp AI so với bản trình: <ins>chữ chuyên viên thêm</ins> <del>chữ chuyên viên bỏ</del></p>
      <p className="word-diff-text">
        {runs.map((r, i) => {
          const gap = i > 0 ? ' ' : ''
          if (r.op === 'add') return <span key={i}>{gap}<ins><span className="visually-hidden">thêm: </span>{r.text}</ins></span>
          if (r.op === 'del') return <span key={i}>{gap}<del><span className="visually-hidden">bỏ: </span>{r.text}</del></span>
          return <span key={i}>{gap}{r.text}</span>
        })}
      </p>
    </section>
  )
}
