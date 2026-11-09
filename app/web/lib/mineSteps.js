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
export const STATUS_LABEL = { 'dang-xu-ly': 'Đang xử lý', 'can-bo-sung': 'Cần bổ sung', 'da-duyet': 'Đã duyệt', 'tu-choi': 'Từ chối' }

// What the older-user mode says about a case, as a whole sentence.
export const STATUS_SENTENCE = {
  'dang-xu-ly': 'Cán bộ đang xử lý hồ sơ của bạn.',
  'can-bo-sung': 'Hồ sơ cần bạn bổ sung thêm.',
  'da-duyet': 'Hồ sơ của bạn đã được duyệt.',
  'tu-choi': 'Hồ sơ của bạn chưa được duyệt.',
}

/** A case that waits for the citizen comes first; within each group the newest comes first. The list given is not changed. */
export function orderRequests(requests) {
  const waiting = (r) => (r.status === 'can-bo-sung' ? 0 : 1)
  return [...requests].sort((a, b) => waiting(a) - waiting(b) || String(b.created_at).localeCompare(String(a.created_at)))
}
