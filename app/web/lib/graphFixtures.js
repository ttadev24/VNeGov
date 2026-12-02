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

export const old = (id, name, extra = {}) => ({ id, name, href: `/id/legacy-area/${id}`, hit: false, district: 'Quận 1', splitInto: 1, ...extra })
export const area = (id, name, extra = {}) => ({ id, name, href: `/id/area/${id}`, hit: false, code: id, ...extra })
export const art = (id) => ({ id, name: `Điều ${id}`, href: `/id/law/x/dieu-${id}` })
export const SERVICES = [
  { id: 's1', name: 'Khai sinh', code: '1.001193', href: '/id/service/s1', articleCount: 2, documents: [{ id: 'luat', code: '60/2014/QH13', title: 'Luật Hộ tịch', articles: [art('1'), art('2')] }] },
  { id: 's2', name: 'Kết hôn', code: '1.000894', href: '/id/service/s2', articleCount: 2, documents: [{ id: 'luat', code: '60/2014/QH13', title: 'Luật Hộ tịch', articles: [art('2'), art('3')] }, { id: 'nd', code: '123/2015/NĐ-CP', title: 'Nghị định', articles: [art('9')] }] },
]
export const ONE = { merges: [{ area: area('a1', 'Phường Thủ Dầu Một'), olds: [old('o1', 'Phường Phú Cường', { hit: true }), old('o2', 'Phường Hiệp Thành'), old('o3', 'Phường Phú Thọ')] }], services: SERVICES }
export const MANY = { services: SERVICES, merges: [
  { area: area('a1', 'Phường Vũng Tàu'), olds: [old('o1', 'Phường 1', { hit: true }), old('o2', 'Phường 2'), old('o3', 'Phường 3')] },
  { area: area('a2', 'Phường Hạnh Thông'), olds: [old('o4', 'Phường 1', { hit: true }), old('o5', 'Phường 5')] },
] }
export const SPLIT = { services: SERVICES, merges: [
  { area: area('a1', 'Xã Dầu Tiếng'), olds: [old('o1', 'Xã An Lập', { hit: true, splitInto: 2 }), old('o2', 'Xã Thanh Tuyền')] },
  { area: area('a2', 'Xã Long Hòa'), olds: [old('o1', 'Xã An Lập', { hit: true, splitInto: 2 }), old('o3', 'Xã Định Hiệp')] },
] }

const doc = (id) => ({ id, code: id, title: `Văn bản ${id}`, articles: [art(id)] })
const service = (id, documents) => ({ id, name: `Thủ tục ${id}`, code: `9.${id}`, href: `/id/service/${id}`, articleCount: documents.length, documents })
export const SPREAD = { merges: [{ area: area('a1', 'Phường Mới'), olds: [old('o1', 'Phường Cũ')] }], services: [
  service('s1', [doc('A'), doc('B')]),
  service('s2', [doc('C')]),
  service('s3', [doc('B')]),
  service('s4', [doc('B')]),
] }
