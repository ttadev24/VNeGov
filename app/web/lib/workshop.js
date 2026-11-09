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

export const blank = () => ({
  '@type': 'GovernmentService', identifier: '', name: '', serviceType: '', provider: 'UBND cấp xã',
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'VND', description: '' },
  processingTime: 'P1D', 'x:processingTimeNote': '', documentsRequired: [{ name: '', required: true }], legislation: [],
  'x:jurisdiction': 'noi-cu-tru', 'x:fields': [], 'x:issuesCertificate': false,
})

// Same table as FLOWABLE_TYPE in app/server/designer.js (web/ and server/ may not import each other): change both together.
export const FLOWABLE_TYPE = { text: 'string', number: 'long', date: 'date', choice: 'enum', file: 'string' }

const trimmed = (v) => (typeof v === 'string' ? v.trim() : '')

// A draft is checked only on save, so mid-edit it can hold repeated ids and options. The form keys, labels and file inputs
// all go by id: typed ids keep theirs (first one wins), every other field takes the first free `-N` suffix.
function uniqueIds(xFields) {
  const typed = xFields.map((f) => trimmed(f?.id))
  const used = new Set()
  const kept = typed.map((id) => id !== '' && !used.has(id) && used.add(id))
  return typed.map((id, i) => {
    if (kept[i]) return id
    const base = id || `truong-${i + 1}`
    let candidate = base
    for (let n = 2; used.has(candidate); n++) candidate = `${base}-${n}`
    used.add(candidate)
    return candidate
  })
}

const optionValues = (options) => [...new Set((Array.isArray(options) ? options : []).map(trimmed).filter((o) => o !== ''))]

/** The draft's x:fields in the shape the citizen form reads, so the preview renders the real form component. */
export function fieldsAsForm(xFields) {
  if (!Array.isArray(xFields)) return { form: [], fileFields: [] }
  const ids = uniqueIds(xFields)
  const form = xFields.map((f, i) => {
    const type = Object.hasOwn(FLOWABLE_TYPE, f?.type) ? FLOWABLE_TYPE[f.type] : 'string'
    const item = { id: ids[i], name: trimmed(f?.label) || '(chưa có nhãn)', type, required: f?.required === true, writable: true }
    if (type === 'enum') item.enumValues = optionValues(f.options).map((o) => ({ id: o, name: o }))
    return item
  })
  const fileFields = xFields.flatMap((f, i) => (f?.type === 'file' ? [ids[i]] : []))
  return { form, fileFields }
}

export function feeText(price) {
  if (price === 0) return 'Miễn phí'
  if (typeof price === 'number' && Number.isFinite(price) && price > 0) return `${price.toLocaleString('vi-VN')} đồng`
  return 'Chưa rõ lệ phí'
}

export function deadlineText(iso) {
  if (typeof iso !== 'string' || iso.trim() === '') return 'Chưa có thời hạn'
  // durationText hands back what it cannot read unchanged; a zero length is no deadline either.
  const words = durationText(iso)
  if (words === iso || !/[1-9]/.test(iso)) return `Thời hạn: ${iso}`
  return `Giải quyết trong ${words}`
}
