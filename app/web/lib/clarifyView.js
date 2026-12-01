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
import { fmtDate } from './helpers.js'

// What the Clarify pane shows and which of its buttons leads (DESIGN.md section 5, Clarify pane).
export const SENDER = { so: 'Sở', dan: 'Người dân' }

/** One primary button at a time: sending once the compose box has text, otherwise "Đã rõ, soạn trả lời". */
export const clarifyPrimary = ({ draftText }) => (typeof draftText === 'string' && draftText.trim() ? 'send' : 'clear')

/** The server closes only a question whose citizen let the wait run out; any other state answers 409. */
export const canClose = ({ status, waitExpired }) => status === 'lam-ro' && Boolean(waitExpired)

/**
 * The state line of the pane: who holds the question while the department waits, that the wait ran out, or that the citizen
 * answered (the newest message is theirs); '' for a question in lam-ro with nothing new from the citizen.
 */
export function waitNote({ status, remindAt, expiresAt, waitExpired, messages }) {
  if (status === 'cho-dan') {
    const remind = fmtDate(remindAt)
    const expires = fmtDate(expiresAt)
    return remind && expires
      ? `Đang chờ người dân trả lời. Nhắc ngày ${remind}, hết hạn chờ ngày ${expires}.`
      : 'Đang chờ người dân trả lời.'
  }
  if (status === 'lam-ro' && waitExpired) return 'Người dân chưa trả lời trong hạn chờ.'
  if (status === 'lam-ro' && messages?.at(-1)?.from === 'dan') return 'Người dân đã trả lời.'
  return ''
}

const MAX_OPTIONS = 4
/**
 * The choices the officer typed, without blanks or repeats; the server takes at most four. One per line, or separated by commas
 * when all sit on one line, so a choice poured in from a suggestion keeps a comma of its own.
 */
export function optionLabels(text) {
  const raw = text ?? ''
  const labels = raw.split(raw.includes('\n') ? '\n' : ',').map((l) => l.trim()).filter(Boolean)
  return [...new Set(labels)].slice(0, MAX_OPTIONS)
}

/**
 * The rule suggestion names the next missing fact; while the department waits for the answer to its newest message, that fact
 * is the one just asked, so the suggestion would repeat it.
 */
export const showRuleSuggestion = ({ status, messages }) => !(status === 'cho-dan' && messages.at(-1)?.from === 'so')
