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
/**
 * Which of the five screens of the older-user asking flow to show: ask | ward | searching | answer | refer.
 * It is derived from the chat, so the flow keeps no second copy of what the assistant said. `composing` is the person's choice
 * to ask again ("Hỏi tiếp", or Back from a reply) and wins over everything.
 */
export function askScreen({ messages, busy, composing }) {
  if (composing) return 'ask'
  if (busy) return 'searching'
  const last = messages.at(-1)
  if (last?.role !== 'bot') return 'ask'
  if (last.error) return 'refer'
  switch (last.result?.kind) {
    case 'choose-ward':
    case 'ask-district':
      return 'ward'
    case 'answer':
      return 'answer'
    default: // `no-basis`, or a kind this page does not know: the apology screen is better than an empty one
      return 'refer'
  }
}
