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
import Link from 'next/link'
import { NAV_ICONS } from './icons.js'

export default function Sidebar({ groups, path, onNavigate }) {
  return (
    <div className="side">
      <Link className="side-brand" href="/" onClick={onNavigate}><span className="side-mark" aria-hidden="true">V</span>VNeGov</Link>
      {groups.map((g) => (
        <nav key={g.label} className="side-group" aria-label={g.label}>
          <p className="side-label">{g.label}</p>
          {g.items.map((item) => {
            const Icon = NAV_ICONS[item.icon]
            return (
              <Link key={item.path} className="nav-item" href={item.path} onClick={onNavigate} aria-current={path === item.path ? 'page' : undefined}>
                <Icon aria-hidden="true" />{item.label}
              </Link>
            )
          })}
        </nav>
      ))}
      <p className="side-foot"><span>Mã nguồn mở Apache-2.0</span><span>github.com/ttadev24/VNeGov</span></p>
    </div>
  )
}
