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
import { useId } from 'react'
import Link from 'next/link'
import { ListChecks, Paperclip, Warning } from '@phosphor-icons/react'
import PlacePill from './blocks/PlacePill.js'
import SuggestionChips from './SuggestionChips.js'
import { checklistHref } from '../../lib/blocks.js'

const listOf = (v) => (Array.isArray(v) ? v : [])

/**
 * The reply to a turn of photos (DESIGN.md section 5, Papers in the chat): the old-place pills, the short lead, the warnings the
 * server found, the actions, then the suggested questions. Every block comes from the server's own checks (POST
 * /public/papers/reply); the lead names no fee, deadline or article of law, so the card has no citation chip and no basis.
 * `latest` gives "Lập phiếu chuẩn bị" the primary button, as on the newest answer; onUpload opens the file picker again.
 */
export default function PaperReplyCard({ reply, latest = true, onAsk, onUpload, disabled = false }) {
  const titleId = useId()
  const blocks = listOf(reply.blocks)
  const places = blocks.filter((b) => b.type === 'place' && b.old && b.now)
  const issues = listOf(blocks.find((b) => b.type === 'paper-issues')?.items).filter((i) => typeof i?.text === 'string' && i.text)
  const actions = listOf(blocks.find((b) => b.type === 'actions')?.items)
  const checklist = checklistHref(actions, reply.serviceCode)
  const suggestions = listOf(reply.suggestions).filter((q) => typeof q === 'string' && q.trim()).slice(0, 4)
  return (
    <article className="answer-card paper-reply">
      {places.map((b) => <PlacePill key={`${b.old}>${b.now}`} old={b.old} now={b.now} />)}
      <p className="answer-text">{reply.text}</p>
      {issues.length > 0 && (
        <div className="paper-issues" role="group" aria-labelledby={titleId}>
          <p id={titleId} className="paper-issues-title"><Warning aria-hidden="true" />Cần xem lại</p>
          <ul>{issues.map((i, n) => <li key={n}>{i.text}</li>)}</ul>
        </div>
      )}
      <div className="answer-actions">
        {checklist && <Link className={latest ? 'btn btn-primary' : 'btn'} href={checklist}><ListChecks aria-hidden="true" />Lập phiếu chuẩn bị</Link>}
        {actions.some((a) => a.kind === 'upload') && <button type="button" className="btn" disabled={disabled} onClick={onUpload}><Paperclip aria-hidden="true" />Tải giấy tờ</button>}
      </div>
      <SuggestionChips questions={suggestions} onAsk={onAsk} disabled={disabled} />
    </article>
  )
}
