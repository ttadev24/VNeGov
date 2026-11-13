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
/**
 * The sheet with the papers of this tab laid over it. The server rebuilds a saved sheet from what it stored when the sheet was made,
 * so a declaration form downloaded afterwards is ticked here, in the browser, without storing anything.
 */
export function withConfirmed(checklist, confirmed) {
  const items = checklist.items.map((item) => {
    const hit = item.status !== 'have' && item.docType && confirmed.find((c) => c.docType === item.docType)
    return hit ? { ...item, status: 'have', source: hit.source } : item
  })
  const required = items.filter((i) => i.required === 'yes')
  return { ...checklist, items, requiredDone: required.filter((i) => i.status === 'have').length, requiredTotal: required.length }
}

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
