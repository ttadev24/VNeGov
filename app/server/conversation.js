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

import { bareDistrict, normalise } from './areas.js'

// Each list is normalised (no diacritics); a phrase in `core` must be there, the `filler` words may stand around it.
const GREETING = {
  core: ['hi', 'hello', 'helo', 'hey', 'alo', 'xin chao', 'chao', 'cam on', 'thanks', 'thank you', 'ban la ai', 'tro ly la ai', 'em la ai',
    'ban lam duoc gi', 'ban giup duoc gi'],
  filler: ['ban', 'tro ly', 'em', 'anh', 'chi', 'a', 'nhe', 'nha', 'nhieu', 'rat', 'vay', 'the', 'oi', 'buoi sang', 'buoi chieu', 'buoi toi', 'moi nguoi',
    'xin', 'vang', 'da'],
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

const THANKS = /(^| )(cam on|thanks|thank you)( |$)/

/** A greeting that thanks the assistant. */
export const isThanks = (text) => isGreeting(text) && THANKS.test(normalise(text))

/** A reply that only says the person does not remember or know. */
export const isDontKnow = (text) => onlyOf(text, DONT_KNOW)

// What is left of a ward question once its places are taken out: which ward it is now, and nothing else.
const WHICH_WARD = {
  core: ['nao', 'gi', 'dau'],
  filler: ['phuong', 'xa', 'thi tran', 'cu', 'moi', 'cua', 'toi', 'minh', 'em', 'nha', 'nay', 'la', 'thuoc', 'bay gio', 'gio', 'hien nay',
    'hien tai', 'sau', 'sap nhap', 'sap xep', 'truoc day', 'truoc kia', 'o', 'tai', 'ten', 'doi', 'thanh', 'roi', 'vay', 'a', 'the', 'thi', 'da',
    'ban', 'oi', 'nhe', 'nhi', 'ha'],
  maxWords: 14,
}

/** The question, with its places already taken out, only asks which ward the place is now: the area data answers it. */
export const onlyAsksWhichWard = (text) => onlyOf(text, WHICH_WARD)

const KIND = '(?:phuong|xa|thi tran)'
// The person's own or former ward ("phường cũ", "phường trước đây", "xã mình").
const OWN_WARD = new RegExp(`(^| )${KIND} (cu|truoc day|truoc kia|cua toi|cua minh|cua em|toi|minh|em|nha toi)( |$)`)
// "Nhà tôi" is about one's own ward only when the change is asked about too: "Nhà tôi làm khai sinh ở phường nào?" is not.
const HOME = /(^| )nha (toi|minh)( |$)/
const CHANGE = /(^| )(sap nhap|sap xep|truoc day|truoc kia|nay la|nay thuoc|bay gio|hien nay)( |$)/
// Asking which ward it is now ("phường nào", "phường mới nào", "giờ thuộc đâu").
const WHICH = new RegExp(`(^| )${KIND}( (moi|cu))? nao( |$)|(^| )(nay|bay gio|hien nay|hien tai|gio) (thuoc|la|o) (dau|gi)( |$)`)

// The ward names of the instance of two words or more, without the kind word. One word ("Thạnh") or a number is also an
// ordinary word once diacritics go, so it never counts as a name written without its kind word. Neither does the bare name
// of an old district ("Gò Vấp" for Quận Gò Vấp), even when a new ward has the same name: it says where the old ward was.
const nameKeys = new WeakMap()
function namesOf(index) {
  if (!nameKeys.has(index)) {
    const districts = new Set(index.districts.map(bareDistrict).filter(Boolean))
    const keys = [...index.byKind.values()].flatMap((k) => k.keys).filter((k) => k.includes(' ') && !districts.has(k))
    nameKeys.set(index, { keys: new Set(keys), longest: Math.max(0, ...keys.map((k) => k.split(' ').length)) })
  }
  return nameKeys.get(index)
}
// A name right after "quận", "huyện", "thành phố" or "thị xã" is a district's.
const DISTRICT_BEFORE = / (quan|huyen|thanh pho|thi xa)$/
function namesAWard(norm, index) {
  const { keys, longest } = namesOf(index)
  const words = norm.split(' ')
  for (let i = 0; i < words.length; i++) {
    if (DISTRICT_BEFORE.test(` ${words.slice(Math.max(0, i - 2), i).join(' ')}`)) continue
    for (let n = 2; n <= longest && i + n <= words.length; n++) if (keys.has(words.slice(i, i + n).join(' '))) return true
  }
  return false
}

/**
 * A question about which ward one's own or old ward is now that names no ward of the instance: neither one findAreas
 * found (matches) nor a name written without its kind word ("Phường cũ của tôi là Bến Nghé, nay là phường nào?").
 */
export function asksWardChange(text, matches, index) {
  if (matches.some((m) => m.kind !== 'outside')) return false
  const norm = normalise(text)
  const own = OWN_WARD.test(norm) || (HOME.test(norm) && CHANGE.test(norm))
  return own && WHICH.test(norm) && !namesAWard(norm, index)
}
