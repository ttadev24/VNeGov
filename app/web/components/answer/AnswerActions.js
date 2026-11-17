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
import { ListChecks } from '@phosphor-icons/react'
import Link from 'next/link'
import { ReadBar } from '../ReadAloud.js'
import { checklistHref } from '../../lib/blocks.js'
import OfficerAsk from './OfficerAsk.js'
import ActionBar from '../ui/ActionBar.js'
import { useLargeText } from '../LargeTextContext.js'

const REASON = 'Người dân muốn hỏi cán bộ sau câu trả lời'

/**
 * The actions row of the answer card: "Lập phiếu chuẩn bị" when the answer has a procedure, the read-aloud buttons when the server
 * can read, and "Hỏi cán bộ" as a small link, offered only while `officer` (this is the newest turn; `latest` can be an older answer), after that only its sent line stays. The ID-number reminder is in the dialog it opens.
 */
export default function AnswerActions({ items, read, speechTotal, question, serviceCode, wardCode, facts, latest = true, officer = true }) {
  const has = (kind) => items.some((a) => a.kind === kind)
  const checklist = checklistHref(items, serviceCode)
  // In Chữ lớn the answer fills the phone screen, so its main button rides in the action bar (DESIGN.md section 5).
  const large = useLargeText()
  // In the chat only the newest answer has the primary button; an older one keeps the action as a secondary button.
  const primary = checklist && <Link className={latest ? 'btn btn-primary' : 'btn'} href={checklist}><ListChecks aria-hidden="true" />Lập phiếu chuẩn bị</Link>
  return (
    <div className="answer-actions">
      {primary && (large ? <ActionBar>{primary}</ActionBar> : primary)}
      {read && <ReadBar total={speechTotal} reading={read.reading} onRead={read.onRead} onPause={read.onPause} onResume={read.onResume} onStop={read.onStop} />}
      {has('ask-officer') && <OfficerAsk offer={officer} question={question} serviceCode={serviceCode} wardCode={wardCode} facts={facts} reason={REASON} />}
    </div>
  )
}
