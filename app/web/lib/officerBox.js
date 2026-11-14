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
import { MIN_OFFICER_QUESTION } from './askParam.js'
import { isGreeting } from './conversation.js'

/**
 * "Hỏi cán bộ" under the question box. The state lives with the box, not with its text: the person may edit or clear the box
 * while a question is on its way or after it was sent, and neither the request nor its tracking code may be lost.
 * sending: the question on its way; sent: the last question sent and its code; filed: every question sent from this box.
 */
export const OFFICER_IDLE = { sending: null, sent: null, filed: [], error: null }

// The same question with other spaces or capitals is the same question: it is not filed twice.
const same = (text) => text.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi')

/** events: { type: 'send', question } | { type: 'sent', question, code } | { type: 'failed', message, status } */
export function officerStep(state, event) {
  switch (event.type) {
    case 'send':
      return state.sending ? state : { ...state, sending: event.question, error: null }
    case 'sent':
      return { ...state, sending: null, sent: { question: event.question, code: event.code }, filed: [...state.filed, same(event.question)] }
    case 'failed':
      // A refusal of the question itself (400) does not pass on a retry; a busy or unreachable server may.
      return { ...state, sending: null, error: { message: event.message, retry: event.status !== 400 } }
    default:
      return state
  }
}

/** What the row shows for the text in the box: the button, the code of the last question sent, the error of the last send. */
export function officerRow(typed, state) {
  const text = typed.trim()
  const button = text.length >= MIN_OFFICER_QUESTION && !isGreeting(text) && !state.sending && !state.filed.includes(same(text))
  return { button, sending: Boolean(state.sending), sent: state.sent && { code: state.sent.code }, error: state.error }
}
