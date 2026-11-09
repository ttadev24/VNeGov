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

export const blank = () => ({
  '@type': 'GovernmentService', identifier: '', name: '', serviceType: '', provider: 'UBND cấp xã',
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'VND', description: '' },
  processingTime: 'P1D', 'x:processingTimeNote': '', documentsRequired: [{ name: '', required: true }], legislation: [],
  'x:jurisdiction': 'noi-cu-tru', 'x:fields': [], 'x:issuesCertificate': false,
})

// Same table as FLOWABLE_TYPE in app/server/designer.js (web/ and server/ may not import each other): change both together.
export const FLOWABLE_TYPE = { text: 'string', number: 'long', date: 'date', choice: 'enum', file: 'string' }

/** The draft's x:fields in the shape the citizen form reads, so the preview renders the real form component. */
export function fieldsAsForm(xFields) {
  if (!Array.isArray(xFields)) return { form: [], fileFields: [] }
  const form = xFields.map((f, i) => {
    const type = FLOWABLE_TYPE[f?.type] ?? 'string'
    const item = { id: f?.id || `truong-${i + 1}`, name: f?.label || '(chưa có nhãn)', type, required: f?.required === true, writable: true }
    if (type === 'enum') item.enumValues = (Array.isArray(f.options) ? f.options : []).map((o) => ({ id: o, name: o }))
    return item
  })
  const fileFields = xFields.flatMap((f, i) => (f?.type === 'file' ? [form[i].id] : []))
  return { form, fileFields }
}

export function feeText(price) {
  if (price === 0) return 'Miễn phí'
  if (typeof price === 'number' && Number.isFinite(price) && price > 0) return `${price.toLocaleString('vi-VN')} đồng`
  return 'Chưa rõ lệ phí'
}

export function deadlineText(iso) {
  if (!iso) return 'Chưa có thời hạn'
  const days = /^P(\d+)D$/.exec(iso)
  if (days && Number(days[1]) > 0) return `Giải quyết trong ${days[1]} ngày làm việc`
  const hours = /^PT(\d+)H$/.exec(iso)
  if (hours && Number(hours[1]) > 0) return `Giải quyết trong ${hours[1]} giờ làm việc`
  return `Thời hạn: ${iso}`
}
