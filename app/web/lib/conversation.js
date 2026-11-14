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

// Mirrored from app/server/conversation.js and areas.js (web/ and server/ do not import each other): the browser has to read a
// typed reply as the server will, so that a reply the server answers on its own is sent on its own.
const ABBREVIATIONS = { p: 'phuong', q: 'quan', x: 'xa', tt: 'thi tran', h: 'huyen', tp: 'thanh pho' }

function normalise(s) {
  return String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').replaceAll('Đ', 'd').toLowerCase()
    .replace(/\b(tt|tp|p|q|x|h)\.\s*/g, (_, a) => `${ABBREVIATIONS[a]} `)
    .replace(/\b([pq])\s?(?=\d)/g, (_, a) => `${ABBREVIATIONS[a]} `)
    .replace(/[^a-z0-9]+/g, ' ').trim()
}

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

// True when the text is made of these phrases only, longest first, with at least one core phrase.
function onlyOf(text, { core, filler, maxWords }) {
  const words = normalise(text).split(' ').filter(Boolean)
  if (!words.length || words.length > maxWords) return false
  const phrases = [...core.map((p) => ({ parts: p.split(' '), core: true })), ...filler.map((p) => ({ parts: p.split(' '), core: false }))]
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

/** A short turn that only greets, thanks or asks who the assistant is: the server answers it without the question before it. */
export const isGreeting = (text) => onlyOf(text, GREETING)

/** A reply that only says the person does not remember or know. */
export const isDontKnow = (text) => onlyOf(text, DONT_KNOW)

const PLACE_KIND = /^(phuong|xa|thi tran|thi xa|quan|huyen|thanh pho)( |$)/

/** The reply starts with the kind of its place ("Phường", "xa", "P.7", "Q.3"), as the server needs to find it. */
export const namesWardKind = (text) => PLACE_KIND.test(normalise(text))
