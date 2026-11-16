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
import nodemailer from 'nodemailer'

const STATUS = { have: 'Đã có', missing: 'Chưa có', maybe: 'Có thể cần' }
const ZONE = 'Asia/Ho_Chi_Minh'
const VN_OFFSET_MS = 7 * 3_600_000

/** True when the deployment has an SMTP host, so the checklist may be sent by e-mail. Read per call. */
export const mailOn = (env = process.env) => typeof env.SMTP_HOST === 'string' && env.SMTP_HOST.trim() !== ''

// One plain address, nothing a mail library could read as a list, a display name, a group or an extra header.
const FORBIDDEN = /[\s,;<>"\\():\x00-\x1f\x7f]/

export function validAddress(value) {
  if (typeof value !== 'string' || value.length < 3 || value.length > 254 || FORBIDDEN.test(value)) return false
  const parts = value.split('@')
  return parts.length === 2 && parts[0].length >= 1 && parts[0].length <= 64 && parts[1].length >= 1
}

const dateOf = (iso) => (iso ? new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso)) : null)

const progressOf = ({ requiredDone, requiredTotal }) => requiredTotal === 0 ? 'Thủ tục này không có giấy bắt buộc.'
  : requiredDone >= requiredTotal ? `Đã đủ ${requiredTotal} giấy bắt buộc.`
  : `Đã có ${requiredDone} trên ${requiredTotal} giấy bắt buộc.`

const feeOf = ({ text, amount, currency, exemptNote } = {}) => {
  const base = text || (amount != null ? `${amount} ${currency ?? 'VND'}` : '')
  return [base, exemptNote].filter(Boolean).join(' ')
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
  const facts = [['Lệ phí', feeOf(checklist.fee)], ['Thời hạn', timeOf(checklist.time)], ['Nơi nộp', checklist.place]].filter(([, v]) => v)
  const lines = [
    name,
    '',
    progressOf(checklist),
    `Việc tiếp theo: ${(checklist.next?.text ?? '').replace(/\.$/, '')}`,
    '',
    ...checklist.items.map((i) => `- [${STATUS[i.status] ?? STATUS.maybe}] ${i.title}`),
    ...section('Lưu ý', (checklist.notes ?? []).map((n) => n.text)),
    ...section('Cần xem lại', (checklist.issues ?? []).map((i) => i.text)),
    ...(facts.length ? ['', ...facts.map(([label, value]) => `${label}: ${value}`)] : []),
    '',
    `Mở lại phiếu: ${publicUrl}/phieu?ma=${code}`,
    ...(until ? [`Phiếu được giữ đến ${until}.`] : []),
    'Phiếu chỉ để chuẩn bị, không thay hồ sơ nộp.',
    '',
    'Ai đó đã nhập địa chỉ này trên VNeGov. Nếu không phải bạn, hãy bỏ qua thư; chúng tôi không lưu địa chỉ của bạn và không gửi thêm thư nào.',
  ]
  return { subject: `Phiếu chuẩn bị ${code}: ${name}`, text: lines.join('\n') }
}

/** Sends one plain mail over SMTP. The transport is built on the first send so a deployment without SMTP never builds it. */
export function createMailer({ env = process.env, transport } = {}) {
  let ready = transport
  const connect = () => ready ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT) || 587,
    secure: Number(env.SMTP_PORT) === 465,
    ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS ?? '' } } : {}),
    connectionTimeout: 10000,
    socketTimeout: 15000,
  })
  return {
    async send({ to, subject, text }) {
      if (!validAddress(to)) throw new Error('mail address is not valid')
      await connect().sendMail({ from: env.MAIL_FROM || env.SMTP_USER, to, subject, text })
    },
  }
}

const dayOf = (date) => new Date(date.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10)

/** Counts mails in memory per day in Vietnam: at most dailyMax in all and perCode for one sheet. A refused mail is not counted. */
export function mailBudget({ dailyMax, perCode = 3, now = () => new Date() }) {
  let day = null
  let total = 0
  const perSheet = new Map()
  return {
    take(code) {
      const today = dayOf(now())
      if (today !== day) {
        day = today
        total = 0
        perSheet.clear()
      }
      const used = perSheet.get(code) ?? 0
      if (total >= dailyMax || used >= perCode) return false
      total += 1
      perSheet.set(code, used + 1)
      return true
    },
  }
}
