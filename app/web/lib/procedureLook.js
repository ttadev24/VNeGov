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
// The icon and tile tint of a procedure on the citizen pages (DESIGN.md section 5, Home page), picked from its name; the
// first rule that matches wins, so "Chứng thực bản sao" is a stamp and not copies.
const LOOKS = [
  [/khai sinh/i, 'Baby', 'blue'],
  [/kết hôn/i, 'Heart', 'pink'],
  [/hôn nhân/i, 'UsersThree', 'purple'],
  [/chứng thực/i, 'Stamp', 'green'],
  [/trích lục|bản sao/i, 'Copy', 'amber'],
]

export function procedureLook(name = '') {
  const hit = LOOKS.find(([rule]) => rule.test(name))
  return hit ? { icon: hit[1], tone: hit[2] } : { icon: 'FileText', tone: 'blue' }
}

// The groups of the procedure directory (DESIGN.md section 5, Procedures), from the name and from where the papers are filed.
export const GROUPS = [
  { key: 'ho-tich', label: 'Hộ tịch', icon: 'UsersThree', tone: 'blue' },
  { key: 'chung-thuc', label: 'Chứng thực', icon: 'Stamp', tone: 'purple' },
  { key: 'noi-cu-tru', label: 'Nơi cư trú', icon: 'MapPin', tone: 'green' },
  { key: 'bat-ky', label: 'Nộp ở đâu cũng được', short: 'Bất kỳ đâu', icon: 'Buildings', tone: 'amber' },
]

export function groupsOf(service) {
  const name = service?.name ?? ''
  const keys = []
  if (/chứng thực/i.test(name)) keys.push('chung-thuc')
  else if (/khai sinh|kết hôn|hôn nhân|hộ tịch|khai tử|giám hộ|nhận cha|thay đổi.*cải chính/i.test(name)) keys.push('ho-tich')
  if (service?.jurisdiction === 'noi-cu-tru' || service?.jurisdiction === 'bat-ky') keys.push(service.jurisdiction)
  return keys
}

// Folded to plain letters, so "ket hon" finds "Kết hôn" (đ is not a combining mark, so it is mapped by hand).
export const fold = (text = '') => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim()

export function matches(service, query) {
  const q = fold(query)
  return !q || fold(service.name).includes(q) || service.code.includes(q)
}

export const SORTS = [
  { key: 'mac-dinh', label: 'Mặc định' },
  { key: 'ten', label: 'Tên A đến Z' },
  { key: 'ma', label: 'Mã thủ tục' },
]

export function sorted(services, how) {
  if (how === 'ten') return [...services].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  if (how === 'ma') return [...services].sort((a, b) => a.code.localeCompare(b.code))
  return services
}

// The question a procedure row of Hỏi đáp asks for the citizen: what most people want to know first.
export const askAbout = (name) => `${name} cần giấy tờ gì?`

// A procedure's everyday name, short enough for one line: up to its first comma and before " từ ", without the leading "Cấp giấy"
// ("Cấp Giấy xác nhận tình trạng hôn nhân" reads "Xác nhận tình trạng hôn nhân").
export function shortName(name) {
  const cut = name.split(',')[0].split(' từ ')[0].replace(/^cấp giấy\s+/i, '').trim()
  return cut.charAt(0).toUpperCase() + cut.slice(1)
}

// The order people most often come for, after the design team's mockup; the rest keep the list's order.
const FIRST = [/khai sinh/i, /kết hôn/i, /hôn nhân/i]
const rank = (name) => { const i = FIRST.findIndex((r) => r.test(name)); return i < 0 ? FIRST.length : i }

/** Up to four procedures of the public list for the hero and the welcome, the common ones first. */
export const popularOf = (list) => list.map((s, i) => ({ s, i })).sort((a, b) => rank(a.s.name) - rank(b.s.name) || a.i - b.i).slice(0, 4).map(({ s }) => s)
