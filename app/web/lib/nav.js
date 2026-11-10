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
import { BO_ROLE, SO_ROLE } from './roles.js'

const WARD_ROLES = ['mot-cua', 'cong-chuc', 'lanh-dao']
const DESIGNER_ROLES = [SO_ROLE, BO_ROLE]

// The sidebar of DESIGN.md section 5. `icon` is an export name of @phosphor-icons/react; `role` lists who may see the item.
export const NAV_GROUPS = [
  { label: 'Người dân', items: [
    { path: '/', label: 'Tổng quan', icon: 'SquaresFour' },
    { path: '/hoi-dap', label: 'Hỏi đáp', icon: 'ChatCircleText' },
    { path: '/thu-tuc', label: 'Thủ tục', icon: 'FilePlus' },
    { path: '/ho-so', label: 'Hồ sơ của tôi', icon: 'FolderOpen' },
  ] },
  { label: 'Xã, phường', items: [
    { path: '/can-bo', label: 'Hàng đợi hồ sơ', icon: 'Tray', role: WARD_ROLES },
  ] },
  { label: 'Sở và Bộ', items: [
    { path: '/thiet-ke', label: 'Xưởng thủ tục', icon: 'PenNib', role: DESIGNER_ROLES },
    { path: '/kho', label: 'Kho thủ tục', icon: 'Package', role: DESIGNER_ROLES },
    { path: '/cap-nhat-luat', label: 'Cập nhật luật', icon: 'Scales', role: DESIGNER_ROLES },
  ] },
  { label: 'Minh bạch', items: [
    { path: '/nguon', label: 'Nguồn dữ liệu', icon: 'Books' },
    { path: '/do-thi', label: 'Đồ thị liên kết', icon: 'Graph' },
  ] },
]

export const CITIZEN_TABS = NAV_GROUPS[0].items

const allowed = (item, roles) => !item.role || item.role.some((r) => roles.includes(r))

export function visibleGroups(roles) {
  return NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => allowed(i, roles)) })).filter((g) => g.items.length)
}

// A role-gated view does not exist for anyone else: the page says "not found" rather than showing that it exists.
export function isHiddenPath(path, roles) {
  return NAV_GROUPS.some((g) => g.items.some((i) => i.path === path && !allowed(i, roles)))
}
