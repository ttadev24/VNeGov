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
// Same as app/server/designer.js SO_ROLE/BO_ROLE: change both together.
export const SO_ROLE = 'designer'
export const BO_ROLE = 'designer-bo'
export const BO_WORKSHOP_BANNER = 'Bạn xem Xưởng với vai Bộ: chỉ xem và chạy thử, không lưu hay xuất bản.'
export const BO_STORE_BANNER = 'Bạn xem Kho với vai Bộ: chỉ xem và so sánh gói, không cài, lấy về, nâng cấp hay sửa nguồn.'
// A draft gets its default flow from its first save, which the Bộ role cannot make: it is told who can.
export const BO_NO_FLOW = 'Thủ tục này chưa có luồng; người của Sở cần lưu nháp trước'

// 'so' wins when both roles are held, as in the server guards; the server stays the authority, this only decides which buttons are drawn.
export function workshopAccess(roles) {
  if (!Array.isArray(roles)) return null
  if (roles.includes(SO_ROLE)) return 'so'
  return roles.includes(BO_ROLE) ? 'bo' : null
}

export const LAW_UPDATE_SO_BANNER = 'Bạn xem bản cập nhật với vai Sở: Bộ là người duyệt và phát hành.'

/**
 * Who writes on /cap-nhat-luat: 'bo' wherever the server's boOnly lets the person through (any holder of designer-bo, even
 * one who is also Sở), 'so' for a Sở who only reads, null otherwise.
 */
export function lawUpdateAccess(roles) {
  if (!Array.isArray(roles)) return null
  if (roles.includes(BO_ROLE)) return 'bo'
  return roles.includes(SO_ROLE) ? 'so' : null
}
