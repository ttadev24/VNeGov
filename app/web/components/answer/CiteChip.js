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
import { citationHref } from '../../lib/helpers.js'
import { citeLabel } from '../../lib/blocks.js'

/** The numbered chip of one basis line; it opens and closes that line's excerpt (CiteQuote) in place. */
export function CiteChip({ n, open, controls, onToggle }) {
  if (!citeLabel(n)) return null
  return (
    <button type="button" className="cite" aria-expanded={open} aria-controls={open ? controls : undefined} aria-label={`Căn cứ số ${n}`} onClick={() => onToggle(n)}>
      {citeLabel(n)}
    </button>
  )
}

/**
 * The number and law of a basis line (a link to the source) and its verbatim excerpt, opened under the chip that names it. A
 * link of a basis path has no number and brings its address as `href`.
 */
export function CiteQuote({ id, item }) {
  const href = item.href ?? citationHref(item.uri)
  return (
    <div id={id} className="cite-quote">
      <span className="cite-quote-law">{item.n != null && `Căn cứ ${item.n}: `}{href ? <a href={href}>{item.label}</a> : item.label}</span>
      {item.quote && <q>{item.quote}</q>}
    </div>
  )
}
