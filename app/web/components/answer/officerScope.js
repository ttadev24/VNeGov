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
'use client'
import { createContext, useContext } from 'react'

/**
 * What a "Hỏi cán bộ" needs from the page around it to hand the Sở the citizen's recent words (lib/officerDraft.js). Hỏi đáp
 * provides { messages, marks, markSent(atId) }: the chat, the ids marked at each question sent, and the call that adds a mark. It
 * also holds dialog: { closeFn, setCloseFn }, where the open dialog leaves a function that closes it (returning whether it did), so
 * the page's Back button can close it instead of stepping the flow back.
 */
export const OfficerPage = createContext(null)

/** The card a "Hỏi cán bộ" sits in: { at } is the id of its message, so an older card's question stops at that card. */
export const OfficerTurn = createContext(null)

const NO_MESSAGES = []
const ignore = () => {}

/**
 * Both scopes with safe defaults: on a page without the provider the dialog still opens, with no earlier words to send. Whatever
 * else the page puts in its value passes through.
 */
export function useOfficerScope() {
  const page = useContext(OfficerPage)
  const turn = useContext(OfficerTurn)
  return { messages: NO_MESSAGES, marks: NO_MESSAGES, markSent: ignore, ...page, at: turn?.at }
}
