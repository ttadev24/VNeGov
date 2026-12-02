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
import { dateOf, mailOn } from './mail.js'

const enc = encodeURIComponent
/** The most mails along the way (nhan, hoi-them, nhac) one question gets; the last mail (tra-loi, dong) is not counted. */
export const MAX_MAILS = 10
const ALONG_THE_WAY = new Set(['nhan', 'hoi-them', 'nhac'])
const LAST_LINE = 'Nếu không phải bạn gửi câu hỏi này, hãy bỏ qua thư; mở link và bấm "Ngừng nhận email" để không nhận thêm.'

/** PUBLIC_URL without a trailing slash, read per call so a deployment can change it without a rebuild. */
export const publicUrlOf = (env = process.env) => (env.PUBLIC_URL || 'http://localhost:8000').replace(/\/+$/, '')

// Each mail is fixed text: only the code, the link and what the department wrote go in, never the citizen's question or messages.
const filled = (value) => typeof value === 'string' && value.trim() !== ''
// What each kind cannot go without: a mail with a gap where the question, the date or the reason should be is not sent.
const NEEDS = {
  'hoi-them': ({ ask }) => filled(ask?.text) && Array.isArray(ask.options),
  nhac: ({ expiresAt }) => filled(expiresAt) && !Number.isNaN(Date.parse(expiresAt)),
  dong: ({ reason }) => filled(reason),
}

const KINDS = {
  nhan: ({ code }) => ({
    subject: `Sở đã nhận câu hỏi ${code}`,
    lines: ['Sở đã nhận câu hỏi của bạn.', `Hãy giữ mã ${code} để tìm lại câu hỏi.`],
  }),
  'hoi-them': ({ code, ask }) => ({
    subject: `Sở hỏi thêm về câu hỏi ${code}`,
    lines: [
      'Sở cần bạn cho biết thêm để trả lời câu hỏi của bạn:',
      '',
      ask.text,
      ...(ask.options.length ? ['', 'Bạn có thể chọn một trong các ý:', ...ask.options.map((label) => `- ${label}`)] : []),
      '',
      'Hãy mở câu hỏi để trả lời Sở.',
    ],
  }),
  nhac: ({ code, expiresAt }) => ({
    subject: `Sở vẫn chờ bạn trả lời về câu hỏi ${code}`,
    lines: ['Sở vẫn đang chờ bạn trả lời phần Sở hỏi thêm.', `Sở chờ bạn trả lời đến ngày ${dateOf(expiresAt)}.`],
  }),
  'tra-loi': ({ code }) => ({
    subject: `Câu hỏi ${code} đã có câu trả lời`,
    lines: ['Sở đã trả lời câu hỏi của bạn.', 'Hãy mở câu hỏi để đọc câu trả lời.'],
  }),
  dong: ({ code, reason }) => ({
    subject: `Sở đã đóng câu hỏi ${code}`,
    lines: ['Sở đã đóng câu hỏi của bạn.', `Lý do: ${reason}`],
  }),
}

/** The plain-text mail of one kind for a question: its code, the link to the track page and the closing sentence. Throws on a missing part. */
export function questionMail({ kind, code, publicUrl, ask, expiresAt, reason }) {
  const make = KINDS[kind]
  if (!make) throw new Error(`no question mail of kind ${kind}`)
  if (NEEDS[kind] && !NEEDS[kind]({ ask, expiresAt, reason })) throw new Error(`question mail ${kind} is missing its part`)
  const { subject, lines } = make({ code, ask, expiresAt, reason })
  return { subject, text: [...lines, '', `Mã câu hỏi: ${code}`, `Mở câu hỏi: ${publicUrl}/theo-doi?ma=${code}`, '', LAST_LINE].join('\n') }
}

const sameMail = (m, kind, wait) => m?.kind === kind && m?.wait === wait

/**
 * Sends the mail of one kind for one wait at most once, even across restarts and parallel runs. The mark goes into the row before
 * the send: the PATCH matches only the array of marks this run read, so a run that wrote any mark since changes nothing and sends
 * nothing (PostgREST cannot append to an array, and a guard on this mark alone would let one run overwrite another's mark).
 * A mail along the way that the day has no unit for is marked all the same and dropped, so it is not tried again all day. The last
 * mail (tra-loi, dong) is tried again by the sweep: no unit writes no mark, and a failed send takes its mark back. Never throws;
 * logs carry no address.
 */
export async function sendOnce({ gw, token, row, kind, wait, mailer, budget, publicUrl = publicUrlOf(), extra = {}, log, env = process.env }) {
  let taken = false
  let markedMails = null
  try {
    const mails = Array.isArray(row.mails) ? row.mails : []
    if (!row.notify_email || !mailOn(env) || mails.some((m) => sameMail(m, kind, wait))) return false
    const alongTheWay = ALONG_THE_WAY.has(kind)
    if (alongTheWay && mails.filter((m) => ALONG_THE_WAY.has(m.kind)).length >= MAX_MAILS) return false
    const message = questionMail({ kind, code: row.code, publicUrl, ...extra })
    taken = budget.takeDaily()
    if (!taken && !alongTheWay) {
      log?.warn({ kind, sent: false, reason: 'daily-max' }, 'question mail not sent')
      return false
    }
    const next = [...mails, { kind, wait }]
    const [marked] = await gw(token, `/data/questions?id=eq.${enc(row.id)}&notify_email=not.is.null&mails=eq.${enc(JSON.stringify(mails))}`, {
      method: 'PATCH', prefer: 'return=representation', body: { mails: next },
    })
    if (!marked) {
      if (taken) budget.releaseDaily()
      taken = false
      // A warning: a guard the platform reads differently from this code would otherwise stop every mail without a sound.
      log?.warn({ kind, sent: false, reason: 'marked' }, 'question mail already handled')
      return false
    }
    if (!taken) {
      log?.warn({ kind, sent: false, reason: 'daily-max' }, 'question mail not sent')
      return false
    }
    markedMails = alongTheWay ? null : next
    // The address the row holds now: the citizen may have changed it since the row was read.
    await mailer.send({ to: marked.notify_email ?? row.notify_email, ...message })
    log?.info({ kind, sent: true }, 'question mail sent')
    return true
  } catch (err) {
    if (taken) budget.releaseDaily()
    // Not the error itself, whose message may quote the address: its class and code say what went wrong.
    log?.warn({ kind, sent: false, errName: err?.name, errCode: err?.code }, 'question mail not sent')
    if (markedMails) await unmark({ gw, token, row, markedMails, log })
    return false
  }
}

// Only the marks this run wrote are taken back: a run that changed them since leaves them as they are.
async function unmark({ gw, token, row, markedMails, log }) {
  try {
    await gw(token, `/data/questions?id=eq.${enc(row.id)}&mails=eq.${enc(JSON.stringify(markedMails))}`, { method: 'PATCH', body: { mails: markedMails.slice(0, -1) } })
  } catch (err) {
    log?.warn({ kind: markedMails.at(-1).kind, errName: err?.name, status: err?.status }, 'question mail mark not taken back')
  }
}
