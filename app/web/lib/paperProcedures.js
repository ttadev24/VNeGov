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
const docsOf = (service) => (Array.isArray(service?.documentsRequired) ? service.documentsRequired : [])

/**
 * The published procedures a paper of `docType` is asked for, from the /public/services summaries. When none asks for it (or the
 * type is unknown) every procedure comes back with matched false, so the citizen can still pick one.
 */
export function proceduresFor(services, docType) {
  const list = Array.isArray(services) ? services : []
  const matched = docType ? list.filter((s) => docsOf(s).some((d) => d?.docType === docType)) : []
  return matched.length ? { matched: true, list: matched } : { matched: false, list }
}

// Elderly citizens often type without diacritics: "ket hon" finds "kết hôn".
const fold = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLocaleLowerCase('vi')

/** The procedures whose name or code holds every word of the query; a blank query keeps them all. */
export function searchProcedures(list, query) {
  const words = fold(query).split(/\s+/).filter(Boolean)
  return list.filter((s) => {
    const text = fold(`${s.name} ${s.code}`)
    return words.every((w) => text.includes(w))
  })
}
