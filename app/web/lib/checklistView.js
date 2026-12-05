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
import { durationText } from './helpers.js'

const SOURCE_TEXT = { 'tai-xuong': 'Tải từ phiếu này', 'tu-danh-dau': 'Bạn tự đánh dấu' }

/** "anh-2" -> "Đọc từ ảnh 2"; "tai-xuong" -> "Tải từ phiếu này"; "tu-danh-dau" -> "Bạn tự đánh dấu". */
export function sourceText(source) {
  const photo = /^anh-(\d+)$/.exec(source ?? '')
  if (photo) return `Đọc từ ảnh ${photo[1]}`
  return SOURCE_TEXT[source] ?? ''
}

const SHORT_KINDS = { nd: 'NĐ', tt: 'TT', nq: 'NQ' }

/** "nd-123-2015" -> "NĐ 123/2015": the short name a decree, circular or resolution has without the loaded labels; else the slug. */
function shortLaw(law) {
  const m = /^(nd|tt|nq)-(\d+)-(\d{4})(?:-|$)/.exec(law)
  return m ? `${SHORT_KINDS[m[1]]} ${m[2]}/${m[3]}` : law
}

/**
 * "luat-ho-tich-2014/dieu-18" -> "Luật Hộ tịch 2014, Điều 18": a cited law or article as a person reads it (DESIGN.md section 5).
 * The name comes from labels (GET /public/laws, see useLawLabels); without it, the short form of shortLaw.
 */
export function citeLabel(slug, labels) {
  const [law, part] = String(slug).split('/')
  const article = /^dieu-(\d+)$/.exec(part ?? '')
  const tail = article ? `Điều ${article[1]}` : part === 'phu-luc' ? 'Phụ lục' : part
  return `${labels?.get(law) ?? shortLaw(law)}${tail ? `, ${tail}` : ''}`
}

/** Where the cited article is opened: the linked-data page of the law. */
export const citeHref = (slug) => `/id/law/${slug}`

/** The sentence the ring and the screen reader share. */
export function progressText({ requiredDone, requiredTotal }) {
  if (!requiredTotal) return 'Không có giấy bắt buộc'
  return requiredDone >= requiredTotal ? `Đủ ${requiredTotal} giấy bắt buộc` : `Đã có ${requiredDone} trên ${requiredTotal} giấy bắt buộc`
}

const SHORT_DEADLINE = 40

/**
 * The deadline of a sheet as a short figure and the legal note under it. `time` is the checklist's { iso, text }; text is the
 * procedure's x:processingTimeNote, often several sentences, so only a short one is the figure itself. An ISO duration the
 * page cannot read is never shown raw.
 */
export function deadlineText(time) {
  const text = (time?.text ?? '').trim()
  if (text && text.length <= SHORT_DEADLINE) return { figure: text, note: '' }
  const read = durationText(time?.iso)
  const figure = read && read !== time?.iso ? read : ''
  return { figure: figure || (text ? '' : 'Chưa rõ'), note: text }
}

/**
 * The line under a paper of the sheet; a paper that is missing says nothing, its chip already does. The declaration form is said to be prefilled only when `prefilled` (confirmed values will
 * fill it, see paperSession fillsForm); otherwise the citizen learns it downloads blank and how to get it prefilled.
 */
export function itemDetail(item, { prefilled = false } = {}) {
  if (item.status === 'have') return sourceText(item.source)
  if (item.status === 'maybe') return item.condition ?? ''
  if (item.docType !== 'to-khai') return ''
  return prefilled ? 'Điền sẵn từ thông tin bạn đã xác nhận' : 'Tờ khai tải về để trống. Chụp giấy tờ của bạn trước thì máy điền sẵn tờ khai.'
}

/** The label of the declaration form's download button. */
export function formButtonText({ prefilled = false, prefilling = false } = {}) {
  if (prefilling) return 'Đang tạo…'
  return prefilled ? 'Tải tờ khai điền sẵn' : 'Tải tờ khai'
}

/**
 * The main button of the Next step card (DESIGN.md section 5): what it says and whether it opens a page (`link`) or does
 * something here (`button`). null when the step has no button: a missing paper that can be photographed (the papers are
 * photographed in Hỏi đáp), or a procedure with no portal link at the last step.
 */
export function nextAction(next, { serviceCode = '', portalUrl = '', prefilled = false, prefilling = false } = {}) {
  const chat = `/hoi-dap?dinh-kem=1&thu-tuc=${encodeURIComponent(serviceCode)}`
  switch (next?.action) {
    case 'retake': return { label: 'Chụp lại giấy tờ', kind: 'link', href: chat }
    case 'tick': return { label: 'Tôi có sẵn', kind: 'button' }
    case 'form': return { label: formButtonText({ prefilled, prefilling }), kind: 'button' }
    case 'portal': return { label: 'Nộp trên Cổng Dịch vụ công', kind: 'link', href: portalUrl }
    default: return null
  }
}

const EXPIRY_DAY = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' })

/** "2026-12-16T03:00:00Z" -> "giữ đến 16/12/2026" on the Vietnamese calendar; a value that is no date gives ''. */
export function expiryText(iso) {
  const at = new Date(iso ?? NaN)
  return Number.isNaN(at.getTime()) ? '' : `giữ đến ${EXPIRY_DAY.format(at)}`
}
