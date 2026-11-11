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
// Who a role-gated page is for, in the words its sign-in prompt uses.
const WARD_WHO = 'cán bộ xã, phường'
const DESIGNER_WHO = 'Sở hoặc Bộ'

// The sidebar of DESIGN.md section 5. `icon` is an export name of @phosphor-icons/react; `role` lists who may see the item.
export const NAV_GROUPS = [
  { label: 'Người dân', items: [
    { path: '/', label: 'Tổng quan', icon: 'SquaresFour' },
    { path: '/hoi-dap', label: 'Hỏi đáp', icon: 'ChatCircleText' },
    { path: '/thu-tuc', label: 'Thủ tục', icon: 'FilePlus' },
    { path: '/ho-so', label: 'Hồ sơ của tôi', icon: 'FolderOpen' },
  ] },
  { label: 'Xã, phường', items: [
    { path: '/can-bo', label: 'Hàng đợi hồ sơ', icon: 'Tray', role: WARD_ROLES, who: WARD_WHO },
  ] },
  { label: 'Sở và Bộ', items: [
    { path: '/thiet-ke', label: 'Xưởng thủ tục', icon: 'PenNib', role: DESIGNER_ROLES, who: DESIGNER_WHO },
    { path: '/kho', label: 'Kho thủ tục', icon: 'Package', role: DESIGNER_ROLES, who: DESIGNER_WHO },
    { path: '/cap-nhat-luat', label: 'Cập nhật luật', icon: 'Scales', role: DESIGNER_ROLES, who: DESIGNER_WHO },
    { path: '/truy-cap-mcp', label: 'Truy cập AI', icon: 'PlugsConnected', role: DESIGNER_ROLES, who: DESIGNER_WHO },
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

// Every app is listed on the portal (D32), so a role-gated page says who it is for instead of hiding (D36):
// signed out it asks to sign in, signed in without the role it says which role is missing. null: the page opens.
export function pathGate(path, roles, signedIn) {
  const item = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.path === path)
  if (!item || allowed(item, roles)) return null
  return { kind: signedIn ? 'role' : 'login', who: item.who }
}
