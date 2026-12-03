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
import { CV_ROLE, LD_ROLE } from './roles.js'

// Who a role-gated page is for, in the words its sign-in prompt uses.
const STAFF_WHO = 'Chuyên viên hoặc lãnh đạo Sở'
const LEADER_WHO = 'Lãnh đạo Sở'
const STAFF = [CV_ROLE, LD_ROLE]

// The public top bar and the phone's bottom bar (DESIGN.md section 4). `icon` is an export name of @phosphor-icons/react.
// "Dữ liệu mở" is one entry with a menu on the top bar and a link to its first page on the bottom bar. `short` is the word the
// bottom bar shows when the label would wrap there at 360px.
export const PUBLIC_NAV = [
  { href: '/hoi-dap', label: 'Hỏi đáp', icon: 'ChatCircleText' },
  { href: '/thu-tuc', label: 'Thủ tục', icon: 'FilePlus' },
  { href: '/theo-doi', label: 'Theo dõi câu hỏi', short: 'Theo dõi', icon: 'ListMagnifyingGlass' },
  { href: '/nguon', label: 'Dữ liệu mở', icon: 'Books', children: [
    { href: '/nguon', label: 'Nguồn', icon: 'Books' },
    { href: '/do-thi', label: 'Đồ thị', icon: 'Graph' },
  ] },
]

// The links of the top bar from 1024px (DESIGN.md section 4, Shell), each with the icon of the premium mockup (`topIcon`, shown from
// 1280px): the bottom bar of a phone keeps the four of PUBLIC_NAV. A wide
// link shows from 1280px only; a normal one is left out in Chữ lớn, where the bar keeps one row of 64px controls.
export const TOP_NAV = [
  { href: '/', label: 'Trang chủ', topIcon: 'House', wide: true, normal: true },
  { href: '/hoi-dap', label: 'Hỏi đáp', topIcon: 'ChatCircleText' },
  { href: '/thu-tuc', label: 'Thủ tục', topIcon: 'FileText' },
  { href: '/phieu', label: 'Phiếu chuẩn bị', topIcon: 'ClipboardText', normal: true },
  { href: '/theo-doi', label: 'Theo dõi', topIcon: 'Clock' },
  { ...PUBLIC_NAV.find((item) => item.children), label: 'Nguồn dữ liệu', topIcon: 'Database' },
]

// The department rail (DESIGN.md section 4), Điều hành first: the overview opens the day. `roles` lists who may open the page; `who` is how the gate names them.
export const SO_NAV = [
  { href: '/so/dieu-hanh', label: 'Điều hành', icon: 'ChartLineUp', roles: STAFF, who: STAFF_WHO },
  { href: '/so/hang-viec', label: 'Hàng việc', icon: 'Tray', roles: STAFF, who: STAFF_WHO },
  { href: '/so/duyet', label: 'Chờ duyệt', icon: 'SealCheck', roles: [LD_ROLE], who: LEADER_WHO },
  { href: '/so/tri-thuc', label: 'Kho tri thức', icon: 'BookBookmark', roles: STAFF, who: STAFF_WHO },
  { href: '/thiet-ke', label: 'Xưởng', icon: 'PenNib', roles: STAFF, who: STAFF_WHO },
  { href: '/truy-cap-mcp', label: 'Truy cập AI', icon: 'PlugsConnected', roles: [LD_ROLE], who: LEADER_WHO },
]

const allowed = (item, roles) => item.roles.some((r) => roles.includes(r))

export function visibleSoNav(roles) {
  return SO_NAV.filter((item) => allowed(item, roles))
}

const within = (path, href) => path === href || path.startsWith(`${href}/`)

// The department shell wraps these paths (app/(so)): the pages of SO_NAV and anything else under /so/.
export const isSoPath = (path) => SO_NAV.some((i) => within(path, i.href)) || within(path, '/so')

// Every page of the department says who it is for instead of hiding (D36): signed out it asks to sign in, signed in without
// the role it names the missing one. null: the page opens. A page under /so/ that SO_NAV does not list yet needs a department role.
export function pathGate(path, roles, signedIn) {
  if (!isSoPath(path)) return null
  const item = SO_NAV.find((i) => within(path, i.href)) ?? { roles: STAFF, who: STAFF_WHO }
  if (allowed(item, roles)) return null
  return { kind: signedIn ? 'role' : 'login', who: item.who }
}
