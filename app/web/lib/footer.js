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
import { PUBLIC_NAV } from './nav.js'

export const REPO_URL = 'https://github.com/ttadev24/VNeGov'
export const DOCS_URL = 'https://ttadev24.github.io/VNeGov/'

const linkOf = ({ href, label }) => ({ href, label })

// The link columns of the citizen footer (DESIGN.md section 4): the pages of the top bar, then the open-data menu by itself.
export const FOOTER_COLUMNS = [
  { title: 'Người dân', links: PUBLIC_NAV.filter((item) => !item.children).map(linkOf) },
  ...PUBLIC_NAV.filter((item) => item.children).map((item) => ({ title: item.label, links: item.children.map(linkOf) })),
]

// The project's own places on the web: two cards (the source code and the docs site) and two small links. `icon` is an export
// name of @phosphor-icons/react.
export const PROJECT_CARDS = [
  { href: REPO_URL, title: 'Mã nguồn trên GitHub', icon: 'GithubLogo' },
  { href: DOCS_URL, title: 'Tài liệu dự án', icon: 'BookOpenText' },
]
export const PROJECT_LINKS = [
  { href: `${REPO_URL}/issues`, label: 'Báo lỗi' },
  { href: `${REPO_URL}/blob/main/LICENSE`, label: 'Giấy phép' },
]

// The address as a card prints it: no scheme, no trailing slash.
export const shownUrl = (href) => href.replace(/^https:\/\//, '').replace(/\/$/, '')

// Hỏi đáp is an app frame as high as the window, and Chữ lớn keeps one task per screen: neither has the footer.
export const showsFooter = (path, large) => !large && path !== '/hoi-dap' && !path.startsWith('/hoi-dap/')
