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
import { durationText, fmtDate } from './helpers.js'

// Mirrors what PUT /api/designer/services/:code accepts (app/server/routes/designer.js).
const CODE = /^[a-z0-9.\-]{3,40}$/
const JURISDICTIONS = ['noi-cu-tru', 'bat-ky']
export const autosaveReady = (s) =>
  CODE.test(s?.identifier ?? '') && typeof s?.name === 'string' && s.name.trim() !== '' && JURISDICTIONS.includes(s['x:jurisdiction'])

/** 'wait' until delay ms passed since the last change; then 'save', or 'queue' when a save is already running. */
export const nextSave = ({ changedAt, now, delay, saving }) => (now - changedAt < delay ? 'wait' : saving ? 'queue' : 'save')

const PART_WORDS = { 'thu-tuc': 'thủ tục', 'quy-tac': 'quy tắc', 'quy-trinh': 'quy trình' }

/** The one line a card of the board shows once its part is done. `count` is the rules or the workflow steps the part holds. */
export function reviewLine(id, { service, count = 0 } = {}) {
  switch (id) {
    case 'thong-tin':
      return `${service?.name ?? ''} · ${durationText(service?.processingTime)} · ${service?.offers?.price ?? ''} đồng`
    case 'to-khai':
    case 'giay-to':
      return `${service?.documentsRequired?.length ?? 0} giấy tờ · ${service?.['x:fields']?.length ?? 0} mục người dân khai`
    case 'quy-tac':
      return count > 0 ? `${count} quy tắc` : 'Chưa có quy tắc'
    case 'quy-trinh':
      return count > 0 ? `${count} bước` : 'Chưa có quy trình'
    default:
      return ''
  }
}

/** The effective day of the whole bundle in words: 'từ ngày dd/mm/yyyy', or 'từ ngày duyệt' when left empty. */
export const effectiveText = (day) => (day ? `từ ngày ${fmtDate(day)}` : 'từ ngày duyệt')

/** The line under the submit question: which parts go and from when. `parts` is the check's list. */
export const submitText = (parts, day) =>
  `Gồm: ${parts.filter((p) => p.changed).map((p) => PART_WORDS[p.kind] ?? p.kind).join(', ')}. Cả gói có hiệu lực ${effectiveText(day)}.`

/** True when the check lists parts and none changed: there is nothing to submit. */
export const nothingChanged = (parts) => parts.length > 0 && parts.every((p) => !p.changed)

/** The first step that still holds an edit no save has taken (null when none): the procedure, a blocked rule set, an open reading. */
export const unsavedStep = ({ unsaved, blocked, reading }) => (unsaved ? 'thong-tin' : blocked ? 'quy-tac' : reading !== null ? 'to-khai' : null)

// Said while the page or a part keeps its saves back because the assistant may be writing the same draft.
export const HELD_LINE = 'Chưa lưu: trợ lý đang ghi phần này, bản của bạn lưu sau khi xong.'
// Said instead while the officer's own run waits for their answer: nothing writes, but the run may write once it goes on.
export const HELD_WAIT_LINE = 'Chưa lưu: trợ lý đang chờ bạn trả lời, bản của bạn lưu sau khi lượt chạy xong.'
// Said of a part whose chart the assistant replaced while the officer had an edit not saved: it never saves by itself.
export const BEHIND_LINE = 'Trợ lý đã ghi một bản quy trình mới. Bản bạn đang sửa chưa lưu; «Mở bản đang mở» lấy bản của trợ lý và bỏ bản này.'

/**
 * The one line of the save status, with its retry when it has one. A failed read-back of what the assistant wrote comes
 * first: until it lands the page holds its writes, so its «Thử lại» is the way out, ahead of a save that waits on it.
 * `failed` is { retry } of the save that failed (its owner gives no retry while it is held); `saved` is the time of the
 * last save in words; `waits` says the run that holds the saves waits for the officer's answer.
 */
export function saveStatus({ reloadError, onReload, failed, busy, saving, notice, readOnly, dirty, reading, behind, held, waits, ready, blocked, saved }) {
  if (reloadError) return { alert: true, text: `Chưa đọc lại được phần trợ lý vừa ghi, nên bản nháp chưa tự lưu. ${reloadError}`, retry: onReload }
  if (failed) return { alert: true, text: 'Chưa lưu được bản nháp. Bản đang soạn vẫn còn trên màn hình.', retry: failed.retry ?? null }
  if (busy) return { text: busy }
  if (saving) return { text: 'Đang lưu…' }
  if (notice) return { text: notice }
  if (!readOnly) {
    if (dirty && reading) return { text: 'Chưa lưu, đang đọc tài liệu. Áp dụng hoặc đóng khung đọc để tiếp tục tự lưu.' }
    if (behind) return { text: BEHIND_LINE }
    if (held) return { text: waits ? HELD_WAIT_LINE : HELD_LINE }
    if (dirty && !ready) return { text: 'Chưa lưu, đang chờ mã thủ tục hợp lệ' }
  }
  if (blocked) return { text: 'Chưa lưu, quy tắc chưa đủ thông tin' }
  if (saved) return { text: `Đã tự lưu ${saved}` }
  return { text: '' }
}
