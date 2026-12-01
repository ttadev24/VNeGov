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
import { Question } from '@phosphor-icons/react'
import OfficerAsk from './OfficerAsk.js'
import SuggestionChips from './SuggestionChips.js'

const REASON = 'Trợ lý chưa có căn cứ để trả lời'
const NOTE_LABEL = 'Tham khảo, chưa có căn cứ pháp lý. Hãy hỏi cán bộ để chắc chắn.'

/**
 * The assistant has no sure answer (DESIGN.md section 5, No-basis card): it says so, shows its general note under a label that it
 * is no legal basis, offers questions it can answer (a tap asks one) and the officer, with the question already filled in.
 * Without onAsk the questions are not offered (a screen that has nowhere to ask them). Only the newest turn offers the officer; an older one keeps just the sent line.
 */
export default function NoBasisCard({ text, question, serviceCode, wardCode, facts, note = null, suggestions = [], onAsk, disabled = false, officer = true }) {
  return (
    <article className="notice-card">
      <p className="notice-title"><Question aria-hidden="true" weight="bold" />Chưa có câu trả lời chắc chắn</p>
      <p>{text}</p>
      {note && (
        <div className="nobasis-note">
          <span className="chip" data-tone="warn">{NOTE_LABEL}</span>
          <p>{note}</p>
        </div>
      )}
      {onAsk && <SuggestionChips questions={suggestions} onAsk={onAsk} disabled={disabled} />}
      <div className="blk-actions"><OfficerAsk primary offer={officer} question={question} serviceCode={serviceCode} wardCode={wardCode} facts={facts} reason={REASON} /></div>
    </article>
  )
}
