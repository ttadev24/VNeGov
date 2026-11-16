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
import { fmtDateTime } from './helpers.js'

export const STEP_LABEL = {
  'da-gui': 'Đã gửi', 'lam-ro': 'Làm rõ', soan: 'Chuyên viên Sở soạn', duyet: 'Lãnh đạo Sở duyệt', 'da-tra-loi': 'Đã trả lời', 'da-dong': 'Sở đã đóng câu hỏi',
}

/** The help line under every box the citizen writes to the Sở in. */
export const REPLY_REMINDER = 'Không ghi số căn cước, số giấy tờ hay số điện thoại.'

// Each sentence takes the word for the citizen: "bạn", or "bác" in Chữ lớn.
const HOLDER_TEXT = {
  'so-nhan': () => 'Sở đã nhận câu hỏi',
  'cho-ban': (you) => `Sở đang chờ ${you} trả lời`,
  'so-doc': (you) => `Chuyên viên Sở đang đọc câu trả lời của ${you}`,
  'so-soan': () => 'Chuyên viên Sở đang soạn',
  'so-duyet': () => 'Lãnh đạo Sở đang duyệt',
  'da-tra-loi': () => 'Đã có câu trả lời',
  'da-dong': () => 'Sở đã đóng câu hỏi',
  'gop-lam-ro': (you) => `Sở đang làm rõ một câu hỏi giống câu của ${you}`,
}
// The colour of the card's bar; the sentence always says the same in words.
const HOLDER_TONE = { 'cho-ban': 'warn', 'so-doc': 'info', 'so-soan': 'info', 'so-duyet': 'info', 'gop-lam-ro': 'info', 'da-tra-loi': 'ok' }
const ENDED = ['da-tra-loi', 'da-dong']
const REFRESH_MS = 5000

// A holder the page does not know yet reads as being drafted, as the server does for a status it cannot place.
const holderOf = (view) => (view?.holder in HOLDER_TEXT ? view.holder : 'so-soan')

/**
 * The one sentence saying who holds the question now; while the Sở drafts, with the time it expects to answer by. `you` is how the
 * sentence names the citizen.
 */
export function holderText(view, you = 'bạn') {
  const holder = holderOf(view)
  const said = HOLDER_TEXT[holder](you)
  const due = holder === 'so-soan' ? fmtDateTime(view.dueAt) : ''
  return due ? `${said}, dự kiến trả lời trước ${due}` : said
}

/** 'warn' | 'info' | 'ok' | undefined (neutral) for the bar of the holder card. */
export const holderTone = (view) => HOLDER_TONE[holderOf(view)]

/** True once the question is answered or closed: nothing more will happen to it. */
export const isEnded = (view) => ENDED.includes(view?.holder)

/** How long until the page asks the server again: every 5 seconds while the question is open and the tab is in view, otherwise never. */
export const refreshMs = (view, hidden) => (hidden || isEnded(view) ? null : REFRESH_MS)

/**
 * The line under a step of the progress: the time a passed step happened; for Làm rõ when the Sở asked and, while it waits,
 * "đang chờ bạn"; for the current drafting step the time the Sở expects to answer by; '' for a step not reached.
 */
export function stepNote(step, view) {
  if (step.state === 'todo') return ''
  if (step.key === 'lam-ro') {
    const asked = fmtDateTime(step.at)
    const waiting = step.state === 'now' && view.holder === 'cho-ban'
    return [asked && `Sở hỏi ${asked}`, waiting && 'đang chờ bạn'].filter(Boolean).join(', ')
  }
  if (step.state === 'now' && step.key === 'soan') {
    const due = fmtDateTime(view.dueAt)
    return due ? `Dự kiến trả lời trước ${due}` : ''
  }
  return fmtDateTime(step.at)
}

const fromSo = (view) => (view?.messages ?? []).filter((m) => m.from === 'so').length

/** How many messages of the Sở arrived between two loads of the same question; 0 on a first load or once the exchange was purged. */
export function newFromSo(before, after) {
  if (!before || before.code !== after?.code) return 0
  return Math.max(0, fromSo(after) - fromSo(before))
}

/** What the page's status line reads after a load: the Sở's new messages and a change of holder, each once; '' when nothing changed. */
export function trackNews(before, after) {
  if (!before || before.code !== after?.code) return ''
  const count = newFromSo(before, after)
  const news = count === 1 ? 'Sở vừa gửi một tin mới.' : count > 1 ? `Sở vừa gửi ${count} tin mới.` : ''
  const moved = before.holder !== after.holder ? `${holderText(after)}.` : ''
  return [news, moved].filter(Boolean).join(' ')
}
