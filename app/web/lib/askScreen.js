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
import { checklistHref } from './blocks.js'

/**
 * Which screen of the large-text asking flow to show: ask | searching | choice | answer | greeting | ask-officer | error | papers.
 * It is derived from the chat, so the flow keeps no second copy of what the assistant said. `composing` is the person's choice
 * to ask again ("Hỏi tiếp", or Back from a reply) and wins over everything.
 * The assistant asking back (a rule's question, the model's, a ward, a district, the old ward's name) is the one choice screen; a
 * hello and the way out of a ward question are the greeting; a question it cannot answer (`no-basis`) is the screen that offers
 * the officer. A turn of photos is its own screen from the moment it is sent, since each card shows its file being read.
 */
export function askScreen({ messages, busy, composing }) {
  if (composing) return 'ask'
  const last = messages.at(-1)
  if (last?.role === 'bot' && last.kind === 'papers') return 'papers'
  if (busy) return 'searching'
  if (last?.role !== 'bot') return 'ask'
  if (last.error) return 'error'
  switch (last.result?.kind) {
    case 'clarify':
    case 'choose-ward':
    case 'ask-district':
    case 'ask-ward':
      return 'choice'
    case 'greeting':
    case 'ward-help':
      return 'greeting'
    case 'answer':
      return 'answer'
    case 'stopped': // the person stopped it: back to asking, not an officer offer for a question that was never answered
      return 'ask'
    default: // `no-basis`, or a kind this page does not know: offering the officer is better than an empty screen
      return 'ask-officer'
  }
}

/**
 * The answer card has its own primary button, "Lập phiếu chuẩn bị", when it offers the checklist of a procedure (AnswerActions);
 * otherwise the screen's "Hỏi tiếp" is the primary, so a screen always has one.
 */
export const opensChecklist = (result) => Boolean(
  checklistHref((Array.isArray(result?.blocks) ? result.blocks : []).find((b) => b.type === 'actions')?.items, result?.serviceCode),
)
