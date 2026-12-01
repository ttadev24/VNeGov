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
import nodemailer from 'nodemailer'
import { resultText } from './precheck.js'

const STATUS = { have: 'Đã có', missing: 'Chưa có', maybe: 'Có thể cần' }
const ZONE = 'Asia/Ho_Chi_Minh'
const VN_OFFSET_MS = 7 * 3_600_000

const filled = (value) => typeof value === 'string' && value.trim() !== ''

/** True when the deployment has an SMTP host and a sender (MAIL_FROM, or SMTP_USER which stands in for it), so the checklist may be sent by e-mail. Read per call. */
export const mailOn = (env = process.env) => filled(env.SMTP_HOST) && (filled(env.MAIL_FROM) || filled(env.SMTP_USER))

// One plain address, nothing a mail library could read as a list, a display name, a group or an extra header.
const FORBIDDEN = /[\s,;<>"\\():\x00-\x1f\x7f]/

export function validAddress(value) {
  if (typeof value !== 'string' || value.length < 3 || value.length > 254 || FORBIDDEN.test(value)) return false
  const parts = value.split('@')
  // A domain with no dot is a host on the sender's own network, never a mailbox a citizen can give.
  return parts.length === 2 && parts[0].length >= 1 && parts[0].length <= 64 && /^[^.]+(\.[^.]+)+$/.test(parts[1])
}

export const dateOf = (iso) => (iso ? new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso)) : null)

const progressOf = ({ requiredDone, requiredTotal }) => requiredTotal === 0 ? 'Thủ tục này không có giấy bắt buộc.'
  : requiredDone >= requiredTotal ? `Đã đủ ${requiredTotal} giấy bắt buộc.`
  : `Đã có ${requiredDone} trên ${requiredTotal} giấy bắt buộc.`

const dots = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')

// The amount is worded as the procedure page words it (web/lib/serviceRow.js fee): "Miễn phí" for 0, "4.000 đồng" otherwise.
// The exemption note, when there is one, goes on its own line. Only a fee with no amount falls back to the text.
const feeLines = ({ text, amount, currency, exemptNote } = {}) => {
  const worded = typeof amount === 'number' ? (amount === 0 ? 'Miễn phí' : `${dots(amount)} ${(currency ?? 'VND') === 'VND' ? 'đồng' : currency}`) : text
  return [worded ? `Lệ phí: ${worded}` : null, exemptNote].filter(Boolean)
}

const timeOf = ({ text, iso } = {}) => {
  const days = /^P(\d+)D$/.exec(iso ?? '')
  return text || (days ? `${days[1]} ngày làm việc` : '')
}

const section = (title, lines) => (lines.length ? ['', `${title}:`, ...lines.map((l) => `- ${l}`)] : [])

/**
 * The fixed plain-text mail for a stored sheet. Every part comes from the sheet, the procedure's name and the link:
 * nothing the sender typed, and no address, can end up in it.
 */
export function sheetMail({ code, name, checklist, expiresAt, publicUrl }) {
  const until = dateOf(expiresAt)
  const facts = [...feeLines(checklist.fee), ...[['Thời hạn', timeOf(checklist.time)], ['Nơi nộp', checklist.place]].filter(([, v]) => v).map(([label, value]) => `${label}: ${value}`)]
  const lines = [
    name,
    '',
    progressOf(checklist),
    `Việc tiếp theo: ${(checklist.next?.text ?? '').replace(/\.$/, '')}`,
    '',
    ...checklist.items.map((i) => `- [${STATUS[i.status] ?? STATUS.maybe}] ${i.title}`),
    ...section('Lưu ý', (checklist.notes ?? []).map((n) => n.text)),
    ...section('Cần xem lại', (checklist.issues ?? []).map((i) => i.text)),
    ...(facts.length ? ['', ...facts] : []),
    '',
    `Mở lại phiếu: ${publicUrl}/phieu?ma=${code}`,
    ...(until ? [`Phiếu được giữ đến ${until}.`] : []),
    'Phiếu chỉ để chuẩn bị, không thay hồ sơ nộp.',
    '',
    'Ai đó đã nhập địa chỉ này trên VNeGov. Nếu không phải bạn, hãy bỏ qua thư. Địa chỉ được giữ cùng phiếu đến khi phiếu hết hạn và chỉ dùng cho thư về phiếu này.',
  ]
  return { subject: `Phiếu chuẩn bị ${code}: ${name}`, text: lines.join('\n') }
}

/** The fixed mail for a saved file whose pre-check result changed: the procedure, the result, what is left and the link. Only the machine's reading, never a decision. */
export function recheckMail({ code, name, result, publicUrl, expiresAt }) {
  const until = dateOf(expiresAt)
  const lines = [
    name,
    '',
    `Kết quả kiểm trước: ${resultText(result)}.`,
    ...section('Việc còn thiếu', (result.missing ?? []).map((m) => m.text)),
    '',
    `Xem lại hồ sơ: ${publicUrl}/phieu?ma=${code}`,
    ...(until ? [`Hồ sơ được giữ đến ${until}.`] : []),
    'Đây là kết quả kiểm trước của máy, không phải quyết định của cơ quan nào.',
    '',
    'Ai đó đã nhập địa chỉ này trên VNeGov. Nếu không phải bạn, hãy bỏ qua thư. Địa chỉ được giữ cùng hồ sơ đến khi hồ sơ hết hạn và chỉ dùng cho thư về hồ sơ này (và thư trả lời nếu người nhập hỏi cán bộ).',
  ]
  return { subject: `Kết quả kiểm trước của hồ sơ ${code}: ${resultText(result)}`, text: lines.join('\n') }
}

/** Sends one plain mail over SMTP. The transport is built on the first send so a deployment without SMTP never builds it. */
export function createMailer({ env = process.env, transport } = {}) {
  let ready = transport
  const connect = () => ready ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT) || 587,
    secure: Number(env.SMTP_PORT) === 465,
    // Without this an attacker on the path can strip STARTTLS and read the mail; plain SMTP stays possible only on port 25 (a relay on the same network).
    requireTLS: (Number(env.SMTP_PORT) || 587) !== 25,
    ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS ?? '' } } : {}),
    connectionTimeout: 10000,
    socketTimeout: 15000,
  })
  return {
    async send({ to, subject, text, attachments }) {
      if (!validAddress(to)) throw new Error('mail address is not valid')
      await connect().sendMail({ from: env.MAIL_FROM || env.SMTP_USER, to, subject, text, ...(attachments && { attachments }) })
    },
  }
}

const dayOf = (date) => new Date(date.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10)

/** The most mails a day, sheets and questions together (MAIL_DAILY_MAX, default 200). */
export const dailyMax = (env = process.env) => {
  const max = Number(env.MAIL_DAILY_MAX)
  return Number.isFinite(max) && max > 0 ? max : 200
}

/**
 * Counts mails in memory per day in Vietnam: at most dailyMax in all and perCode for one sheet. A refused mail is not counted, and a
 * failed one is released. A question keeps its own cap in its row, so its mails take only from the day (takeDaily).
 */
export function mailBudget({ dailyMax, perCode = 3, now = () => new Date() }) {
  let day = null
  let total = 0
  const perSheet = new Map()
  const startDay = () => {
    const today = dayOf(now())
    if (today !== day) {
      day = today
      total = 0
      perSheet.clear()
    }
  }
  return {
    take(code) {
      startDay()
      const used = perSheet.get(code) ?? 0
      if (total >= dailyMax || used >= perCode) return false
      total += 1
      perSheet.set(code, used + 1)
      return true
    },
    // A send that failed gives its unit back, so a mail server that is down does not lock the sheet or eat the day's allowance.
    // The unit is taken before the send, which keeps two sends at once from both passing the limit.
    release(code) {
      const used = perSheet.get(code) ?? 0
      if (dayOf(now()) !== day || used === 0) return
      total -= 1
      perSheet.set(code, used - 1)
    },
    takeDaily() {
      startDay()
      if (total >= dailyMax) return false
      total += 1
      return true
    },
    releaseDaily() {
      if (dayOf(now()) !== day || total === 0) return
      total -= 1
    },
  }
}
