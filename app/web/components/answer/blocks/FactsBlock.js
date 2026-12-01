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
import { citeLabel } from '../../../lib/blocks.js'

/** The figures strip. A figure the server tied to a citation carries its chip, which jumps to that line of the basis. */
export default function FactsBlock({ items, uid }) {
  return (
    <dl className="blk-facts">
      {items.map((f) => (
        <div key={f.key} className="blk-fact">
          <dt>{f.label}</dt>
          <dd>
            {f.value}
            {citeLabel(f.cite) && <a className="cite" href={`#basis-${uid}-${f.cite}`} aria-label={`Căn cứ số ${f.cite}`}>{citeLabel(f.cite)}</a>}
          </dd>
        </div>
      ))}
    </dl>
  )
}
