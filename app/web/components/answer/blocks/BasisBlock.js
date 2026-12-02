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
import { ShieldCheck } from '@phosphor-icons/react'
import { citationHref } from '../../../lib/helpers.js'
import { citeLabel } from '../../../lib/blocks.js'

/**
 * The legal basis: each line has the number of its chip, the law (a link to the source) and the passage the figure comes from.
 * `bare` draws the lines and the note alone, for a folded group that already names them.
 */
export default function BasisBlock({ items, uid, bare = false, figures = true }) {
  const body = (
    <>
      <ol>
        {items.map((c) => {
          const href = citationHref(c.uri)
          return (
            <li key={c.id} id={`basis-${uid}-${c.n}`}>
              <b className="cite" aria-hidden="true">{citeLabel(c.n)}</b>
              <span>
                {href ? <a href={href}>{c.label}</a> : c.label}
                {c.quote && <q>{c.quote}</q>}
              </span>
            </li>
          )
        })}
      </ol>
      {figures && <p className="blk-note"><ShieldCheck aria-hidden="true" />Mọi con số đã được máy đối chiếu với căn cứ</p>}
    </>
  )
  if (bare) return <div className="blk-basis" data-bare="">{body}</div>
  return (
    <aside className="blk-basis" aria-label="Căn cứ">
      <h3 className="blk-title">Căn cứ</h3>
      {body}
    </aside>
  )
}
