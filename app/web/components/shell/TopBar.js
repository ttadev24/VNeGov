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
import { TextAa } from '@phosphor-icons/react'
import HeadNav from './HeadNav.js'
import NavSearch from './NavSearch.js'
import MobileSheet from './MobileSheet.js'

// The VNeGov mark: a seal ring with a check, the same sign as a valid signature (D13), never an agency's seal.
const Mark = () => (
  <svg className="head-mark" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
    <circle cx="20" cy="20" r="19" />
    <circle cx="20" cy="20" r="14.5" />
    <path d="m13.5 20.5 4.5 4.5 8.5-9.5" />
  </svg>
)

// The header bar (S3). `account` is the sign-in block drawn by Shell, which owns the session. `bigText` is the older-user
// switch (S4), present only where that mode applies.
export default function TopBar({ groups, path, account, menu, bigText }) {
  return (
    <header className="top-bar">
      {menu && <MobileSheet groups={groups} path={path} />}
      <Link className="head-brand" href="/" aria-label="VNeGov, trang chủ"><Mark /><span><b>VNeGov</b><small>Chính quyền số</small></span></Link>
      {menu && <HeadNav groups={groups} path={path} />}
      <NavSearch pages={groups.flatMap((g) => g.items.map(({ path: p, label }) => ({ path: p, label })))} />
      {bigText && (
        <button type="button" className="btn btn-ghost head-big" aria-label="Chữ lớn" aria-pressed={bigText.on} onClick={bigText.toggle}>
          <TextAa aria-hidden="true" /><span>Chữ lớn</span>
        </button>
      )}
      <div className="top-account">{account}</div>
    </header>
  )
}
