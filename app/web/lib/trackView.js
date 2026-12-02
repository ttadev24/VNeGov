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
import { fmtDateTime } from './helpers.js'
import { dueLabel } from './due.js'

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
  // So-doc with no answer of the citizen to read: the officer is looking at the question, not at an answer.
  'so-xem': () => 'Chuyên viên Sở đang xem câu hỏi',
  'so-soan': () => 'Chuyên viên Sở đang soạn',
  'so-duyet': () => 'Lãnh đạo Sở đang duyệt',
  'da-tra-loi': () => 'Đã có câu trả lời',
  'da-dong': () => 'Sở đã đóng câu hỏi',
  'gop-lam-ro': (you) => `Sở đang làm rõ một câu hỏi giống câu của ${you}`,
}
const ENDED = ['da-tra-loi', 'da-dong']
const REFRESH_MS = 5000

// The citizen answered the Sở: the last message is theirs and a Sở message comes before it. A note sent before the Sở asked
// anything is not an answer to read.
const answeredSo = (view) => {
  const messages = view?.messages ?? []
  return messages.at(-1)?.from === 'dan' && messages.some((m) => m.from === 'so')
}

// A holder the page does not know yet reads as being drafted, as the server does for a status it cannot place.
const holderOf = (view) => {
  if (view?.holder === 'so-doc') return answeredSo(view) ? 'so-doc' : 'so-xem'
  return view?.holder in HOLDER_TEXT ? view.holder : 'so-soan'
}

const ROLE_OF = { 'cho-ban': 'ban', 'so-doc': 'chuyen-vien', 'so-xem': 'chuyen-vien', 'so-soan': 'chuyen-vien', 'gop-lam-ro': 'chuyen-vien', 'so-duyet': 'lanh-dao' }
export const ROLE_LABEL = { ban: 'Bạn', 'chuyen-vien': 'Chuyên viên Sở', 'lanh-dao': 'Lãnh đạo Sở' }

/** 'ban' | 'chuyen-vien' | 'lanh-dao' | null: whose turn the question is, for the strip of roles on the holder card. */
export const holderRole = (view) => ROLE_OF[holderOf(view)] ?? null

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

/** True once the question is answered or closed: nothing more will happen to it. */
export const isEnded = (view) => ENDED.includes(view?.holder)

/** How long until the page asks the server again: every 5 seconds while the question is open and the tab is in view, otherwise never. */
export const refreshMs = (view, hidden) => (hidden || isEnded(view) ? null : REFRESH_MS)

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

const MINUTE = 60e3
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const cap = (word) => word.charAt(0).toUpperCase() + word.slice(1)
const stepOf = (view, key) => (view?.steps ?? []).find((s) => s.key === key)

/** A span in the words the page uses: 'dưới 1 phút', '35 phút', '1 giờ 18 phút', '2 giờ', '1 ngày 4 giờ'. Whole units, rounded down; a day drops the minutes. */
export function fmtSpan(ms) {
  const minutes = Math.floor(ms / MINUTE)
  if (!(minutes >= 1)) return 'dưới 1 phút'
  if (minutes < 60) return `${minutes} phút`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return minutes % 60 ? `${hours} giờ ${minutes % 60} phút` : `${hours} giờ`
  const days = Math.floor(hours / 24)
  return hours % 24 ? `${days} ngày ${hours % 24} giờ` : `${days} ngày`
}

// "sau dưới 1 phút" does not read as Vietnamese; an answer that quick is "chưa tới 1 phút sau".
const answeredAfter = (ms) => (ms >= MINUTE ? `sau ${fmtSpan(ms)}` : 'chưa tới 1 phút sau')

/**
 * Puts the messages in the steps of the progress. Every Sở message and what follows it belongs to the clarify step, a citizen
 * message before the first Sở message (or any message when the question has no clarify step) to the sent step. A round is a run of
 * Sở messages with no citizen message between them. The first citizen message after a Sở message is the answer, with the time it took ('sau 30 phút').
 */
export function exchangeOf(view) {
  const messages = view?.messages ?? []
  const clarify = stepOf(view, 'lam-ro') ? 'lam-ro' : 'da-gui'
  const byStep = {}
  let rounds = 0
  let asked = null
  let lastWasSo = false
  for (const m of messages) {
    let entry
    if (m.from === 'so') {
      if (!lastWasSo) rounds += 1
      asked = m
      entry = { from: 'so', text: m.text, at: m.at, kind: 'ask', round: rounds }
    } else if (asked && lastWasSo) {
      const gap = new Date(m.at).getTime() - new Date(asked.at).getTime()
      entry = { from: 'dan', text: m.text, at: m.at, kind: 'answer', ...(Number.isNaN(gap) ? {} : { after: answeredAfter(gap) }) }
    } else {
      entry = { from: 'dan', text: m.text, at: m.at, kind: 'more' }
    }
    if (m.picked) entry.picked = true
    lastWasSo = m.from === 'so'
    const key = asked ? clarify : 'da-gui'
    ;(byStep[key] ??= []).push(entry)
  }
  return { byStep, rounds, count: messages.length }
}

/** The step a message the citizen sends now lands in, by the rule of exchangeOf: the clarify step once the Sở has asked, else the sent step. */
export const noteStep = (view) => (stepOf(view, 'lam-ro') && view.messages?.some((m) => m.from === 'so') ? 'lam-ro' : 'da-gui')

/** The line of the dossier about the deadline: how long is left, that it waits for the citizen, or when the question was answered or closed. */
export function dueLine(view, now = new Date(), you = 'bạn') {
  const holder = view?.holder
  if (holder === 'da-tra-loi') return { label: 'Trả lời lúc', value: fmtDateTime(stepOf(view, 'da-tra-loi')?.at), note: '' }
  if (holder === 'da-dong') return { label: 'Đóng lúc', value: fmtDateTime(stepOf(view, 'da-dong')?.at), note: '' }
  const base = { label: 'Hạn trả lời', value: fmtDateTime(view?.dueAt) }
  // The server adds the time spent waiting for the citizen to the deadline, so it does not run down while they wait.
  if (holder === 'cho-ban') return { ...base, note: `tạm dừng trong lúc chờ ${you}` }
  const left = new Date(view?.dueAt).getTime() - now.getTime()
  if (Number.isNaN(left)) return { ...base, note: '' }
  if (left < 0) return { ...base, note: 'quá hạn' }
  // Days as the Sở's queue counts them (due.js), so the citizen and the officer read the same number.
  if (left >= DAY) return { ...base, note: dueLabel(view.dueAt, now).text.replace(/^Còn/, 'còn') }
  const hours = Math.floor(left / HOUR)
  return { ...base, note: hours >= 1 ? `còn ${hours} giờ` : 'còn dưới 1 giờ' }
}

/** The line giving why the Sở closed the question, trimmed; '' when the officer left no reason, so no empty "Lý do:" is drawn. */
export const reasonLine = (view) => (view?.closedReason?.trim() ? `Lý do: ${view.closedReason.trim()}` : '')

const LINES_NONE = { notes: [], box: '' }
const lines = (...notes) => ({ notes, box: '' })

function clarifyLines(step, view, you, exchange) {
  const shown = exchange.byStep['lam-ro'] ?? []
  if (step.state === 'done') {
    if (shown.length) {
      const first = shown.find((m) => m.from === 'so')
      return lines(`${exchange.rounds} lượt hỏi, trao đổi từ ${fmtDateTime(first.at)} đến ${fmtDateTime(shown.at(-1).at)}`)
    }
    return isEnded(view) ? { notes: [], box: 'Nội dung trao đổi đã được xoá sau khi câu hỏi có kết quả.' } : LINES_NONE
  }
  if (step.state !== 'now') return LINES_NONE
  if (view.holder === 'gop-lam-ro') {
    return { notes: [], box: `Sở đang hỏi thêm người gửi câu kia. Trao đổi đó là của người khác nên không hiện ở đây. Câu trả lời cho câu kia cũng sẽ là câu trả lời cho ${you}.` }
  }
  if (view.holder !== 'so-doc') return LINES_NONE
  if (answeredSo(view)) return lines(`Chuyên viên đang đọc câu trả lời mới nhất của ${you}. Có thể Sở hỏi thêm.`)
  if (view.messages?.at(-1)?.from === 'so') return lines(`Sở chưa nhận được trả lời của ${you} trong thời hạn chờ. ${cap(you)} vẫn có thể viết thêm cho Sở.`)
  return lines(`Chuyên viên đang xem câu hỏi và sẽ hỏi thêm ${you} nếu cần.`)
}

/**
 * What the progress writes under a step: `notes` are lines of plain text, `box` the sentence for the dashed box ('' when there is
 * none). `you` is how the sentences name the citizen; `large` is Chữ lớn, where the answer is on the next screen, not above.
 */
export function stepLines(step, view, you = 'bạn', { large = false } = {}) {
  switch (step.key) {
    case 'da-gui':
      return lines(`${cap(you)} gửi câu hỏi.`, ...(view.holder === 'gop-lam-ro' ? [`Sở gộp câu của ${you} với một câu giống.`] : []))
    case 'lam-ro':
      return clarifyLines(step, view, you, exchangeOf(view))
    case 'soan': {
      if (view.holder === 'da-dong') return LINES_NONE
      if (step.state === 'now') return fmtDateTime(view.dueAt) ? lines(`Dự kiến trả lời trước ${fmtDateTime(view.dueAt)}.`) : LINES_NONE
      if (step.state !== 'todo') return LINES_NONE
      return lines(view.holder === 'so-nhan' ? `Một chuyên viên sẽ nhận câu hỏi, hỏi thêm ${you} nếu cần, rồi soạn trả lời.` : 'Sau khi đủ thông tin, chuyên viên soạn trả lời.')
    }
    case 'duyet':
      return step.state === 'todo' && view.holder !== 'da-dong' ? lines(`Lãnh đạo Sở duyệt trước khi gửi ${you}.`) : LINES_NONE
    case 'da-tra-loi':
      return step.state === 'todo' ? lines(`${cap(you)} nhận câu trả lời ở trang này.`) : lines(large ? 'Câu trả lời ở màn kế tiếp.' : 'Câu trả lời ở phía trên.')
    case 'da-dong':
      return reasonLine(view) ? lines(reasonLine(view)) : LINES_NONE
    default:
      return LINES_NONE
  }
}

/** The summary line of the progress: '' once the exchange is gone from a question that is over. */
export function progressSummary(view) {
  const { rounds, count } = exchangeOf(view)
  if (count > 0) return rounds > 0 ? `${rounds} lượt Sở hỏi, ${count} tin trao đổi.` : `${count} tin trao đổi.`
  return isEnded(view) && stepOf(view, 'lam-ro') ? '' : 'Chưa có trao đổi nào.'
}

/** The small line under the sentence of the holder card: which step the question is at, or when it was answered or closed. */
export function holderSub(view) {
  if (view?.holder === 'da-tra-loi') return stepTime('Trả lời lúc', stepOf(view, 'da-tra-loi'))
  if (view?.holder === 'da-dong') return stepTime('Đóng lúc', stepOf(view, 'da-dong'))
  if (view?.holder === 'so-nhan') return 'Đang chờ một chuyên viên nhận câu hỏi.'
  const steps = view?.steps ?? []
  const at = steps.findIndex((s) => s.state === 'now')
  return at >= 0 ? `Bước ${at + 1}/${steps.length}` : ''
}

const stepTime = (label, step) => (fmtDateTime(step?.at) ? `${label} ${fmtDateTime(step.at)}` : '')

export const FILE_STEP_LABEL = { 'da-gui': 'Đã gửi Sở', soan: 'Đang soạn', 'da-duyet': 'Đã duyệt', 'kiem-lai': 'Máy đã kiểm lại' }

/** 'PCB' or 'HD' for a code typed loosely (spaces, case, missing dashes); null for anything else. */
export function codeKind(raw) {
  const text = typeof raw === 'string' ? raw.replace(/[\s-]/g, '').toUpperCase() : ''
  return text.startsWith('PCB') && text.length > 3 ? 'PCB' : text.startsWith('HD') && text.length > 2 ? 'HD' : null
}
