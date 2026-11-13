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
import { durationText } from './helpers.js'

/** "anh-2" -> "Đọc từ ảnh 2"; "tai-xuong" -> "Tải từ phiếu này". */
export function sourceText(source) {
  const photo = /^anh-(\d+)$/.exec(source ?? '')
  if (photo) return `Đọc từ ảnh ${photo[1]}`
  return source === 'tai-xuong' ? 'Tải từ phiếu này' : ''
}

/** "nd-123-2015/dieu-22" -> "ND-123-2015, Điều 22": the slug of a law article as a person reads it. */
export function citeLabel(slug) {
  const [law, part] = String(slug).split('/')
  const article = /^dieu-(\d+)$/.exec(part ?? '')
  const tail = article ? `Điều ${article[1]}` : part === 'phu-luc' ? 'Phụ lục' : part
  return `${law.toUpperCase()}${tail ? `, ${tail}` : ''}`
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
 * The line under a paper of the sheet. The declaration form is said to be prefilled only when `prefilled` (confirmed values will
 * fill it, see paperSession formValues); otherwise the citizen learns it downloads blank and how to get it prefilled.
 */
export function itemDetail(item, { prefilled = false } = {}) {
  if (item.status === 'have') return sourceText(item.source)
  if (item.status === 'maybe') return item.condition ?? ''
  if (item.docType !== 'to-khai') return 'Chưa có trong phiếu'
  return prefilled ? 'Điền sẵn từ thông tin bạn đã xác nhận' : 'Tờ khai tải về để trống. Chụp giấy tờ của bạn trước thì máy điền sẵn tờ khai.'
}

/** The label of the declaration form's download button. */
export function formButtonText({ prefilled = false, prefilling = false } = {}) {
  if (prefilling) return 'Đang tạo…'
  return prefilled ? 'Tải tờ khai điền sẵn' : 'Tải tờ khai'
}
