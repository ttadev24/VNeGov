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
import { Check, GitBranch } from '@phosphor-icons/react'

/**
 * The papers: a tick for those always needed, a branch for those that depend on the person's case; the words say it too.
 * `bare` draws the list alone, for a folded group that already names it.
 */
export default function DocsBlock({ items, bare = false }) {
  const list = (
    <ul className="blk-docs">
      {items.map((d, i) => (
        <li key={`${i}-${d.name}`} data-need={d.required ? 'yes' : 'maybe'}>
          <span className="blk-dot" aria-hidden="true">{d.required ? <Check weight="bold" /> : <GitBranch weight="bold" />}</span>
          <span className="blk-doc-text">
            <span className="blk-doc-name">{d.name}</span>
            <span className="chip blk-doc-tag">{d.required ? 'Bắt buộc' : 'Tuỳ trường hợp'}</span>
            {d.condition && <small>{d.condition}</small>}
          </span>
        </li>
      ))}
    </ul>
  )
  if (bare) return list
  return (
    <section className="blk" aria-label="Giấy tờ cần chuẩn bị">
      <h3 className="blk-title">Giấy tờ</h3>
      {list}
    </section>
  )
}
