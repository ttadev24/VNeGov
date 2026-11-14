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

import { normalise } from './areas.js'

// Each list is normalised (no diacritics); a phrase in `core` must be there, the `filler` words may stand around it.
const GREETING = {
  core: ['hi', 'hello', 'helo', 'hey', 'alo', 'xin chao', 'chao', 'cam on', 'thanks', 'thank you', 'ban la ai', 'tro ly la ai', 'em la ai',
    'ban lam duoc gi', 'ban giup duoc gi'],
  filler: ['ban', 'tro ly', 'em', 'anh', 'chi', 'a', 'nhe', 'nha', 'nhieu', 'rat', 'vay', 'the', 'oi', 'buoi sang', 'buoi chieu', 'buoi toi', 'moi nguoi'],
  maxWords: 8,
}
const DONT_KNOW = {
  core: ['khong nho', 'khong biet', 'chua biet', 'khong ro', 'chua ro', 'quen', 'ko nho', 'ko biet', 'k nho', 'k biet', 'kg nho', 'kg biet',
    'hong nho', 'hong biet', 'hok nho', 'hok biet'],
  filler: ['toi', 'minh', 'em', 'a', 'roi', 'nua', 'cung', 'lam', 'that', 'su', 'mat', 'luon', 'ten', 'phuong', 'xa', 'quan', 'huyen', 'cu', 'do',
    'nhe', 'nha', 'oi'],
  maxWords: 10,
}

const toWords = (text) => normalise(text).split(' ').filter(Boolean)

// True when the text is made of these phrases only, longest first, with at least one core phrase: a question that merely
// starts with "chào bạn" or "không biết" is still a question.
function onlyOf(text, { core, filler, maxWords }) {
  const words = toWords(text)
  if (!words.length || words.length > maxWords) return false
  const phrases = [...core.map((p) => ({ p, core: true })), ...filler.map((p) => ({ p, core: false }))]
    .map(({ p, core: c }) => ({ parts: p.split(' '), core: c }))
    .sort((a, b) => b.parts.length - a.parts.length)
  let hasCore = false
  for (let i = 0; i < words.length;) {
    const phrase = phrases.find(({ parts }) => parts.every((w, j) => words[i + j] === w))
    if (!phrase) return false
    hasCore ||= phrase.core
    i += phrase.parts.length
  }
  return hasCore
}

/** A short turn that only greets, thanks or asks who the assistant is. */
export const isGreeting = (text) => onlyOf(text, GREETING)

/** A reply that only says the person does not remember or know. */
export const isDontKnow = (text) => onlyOf(text, DONT_KNOW)

const KIND = '(?:phuong|xa|thi tran)'
// The person's own or former ward ("phường cũ", "xã mình"), or the 2025 merger itself.
const OWN_OR_OLD = new RegExp(`(^| )${KIND} (cu|cua toi|cua minh|cua em|toi|minh|em|nha toi)( |$)|(^| )(truoc day|truoc kia|sap nhap|sap xep)( |$)`)
// Asking which ward it is now ("phường nào", "phường mới nào", "giờ thuộc đâu").
const WHICH = new RegExp(`(^| )${KIND}( (moi|cu))? nao( |$)|(^| )(nay|bay gio|hien nay|hien tai|gio) (thuoc|la|o) (dau|gi)( |$)`)

/** A question about which ward one's own or old ward is now that names no ward of the instance (matches from findAreas). */
export function asksWardChange(text, matches) {
  if (matches.some((m) => m.kind !== 'outside')) return false
  const norm = normalise(text)
  return OWN_OR_OLD.test(norm) && WHICH.test(norm)
}
