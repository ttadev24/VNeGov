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
import Link from 'next/link'
import { MapTrifold } from '@phosphor-icons/react'
import SuggestionChips from './SuggestionChips.js'

/**
 * The reply to a hello, or the way out of a ward question the person cannot answer (DESIGN.md section 5, Greeting): one sentence,
 * the questions to tap and the links (the ward map). It has no "Hỏi cán bộ" and no basis: it answers no question.
 */
export default function GreetingCard({ text, suggestions, links, onAsk, disabled = false }) {
  return (
    <article className="greeting-card">
      <p className="greeting-text">{text}</p>
      <SuggestionChips questions={suggestions} onAsk={onAsk} disabled={disabled} />
      {links.length > 0 && (
        <div className="greeting-links">
          {links.map((l) => <Link key={l.href} className="btn" href={l.href}><MapTrifold aria-hidden="true" />{l.label}</Link>)}
        </div>
      )}
    </article>
  )
}
