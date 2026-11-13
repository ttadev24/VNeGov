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
import Link from 'next/link'
import { ArrowSquareOut, ListChecks, Paperclip } from '@phosphor-icons/react'
import { actionHref } from '../../../lib/blocks.js'
import OfficerAsk from '../OfficerAsk.js'

const REASON = 'Người dân muốn hỏi cán bộ sau câu trả lời'

/**
 * The row of next steps the server chose. Reading aloud is the bar under the answer text, so the `read` action draws nothing here.
 * An action whose address is missing (no procedure, no portal link) is left out rather than drawn dead.
 */
export default function ActionsBlock({ items, question, serviceCode, wardCode, facts }) {
  const ctx = { serviceCode }
  return (
    <div className="blk-actions">
      {items.map((a) => {
        if (a.kind === 'ask-officer') return <OfficerAsk key={a.kind} question={question} context={{ ...(serviceCode && { serviceCode }), ...(wardCode && { wardCode }), ...(facts && { facts }), reason: REASON }} />
        const href = actionHref(a, ctx)
        if (!href) return null
        if (a.kind === 'checklist') return <Link key={a.kind} className="btn btn-primary" href={href}><ListChecks aria-hidden="true" />Tính hồ sơ của tôi</Link>
        if (a.kind === 'upload') return <Link key={a.kind} className="btn" href={href}><Paperclip aria-hidden="true" />Tải giấy tờ</Link>
        if (a.kind === 'portal') return <a key={a.kind} className="btn" href={href} target="_blank" rel="noopener noreferrer"><ArrowSquareOut aria-hidden="true" />Cổng Dịch vụ công</a>
        return null
      })}
    </div>
  )
}
