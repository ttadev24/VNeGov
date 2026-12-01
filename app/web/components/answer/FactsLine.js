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
import { CiteChip } from './CiteChip.js'

/** The facts line of the answer card: label and short figure of each fact from factsLine, a figure's chip right after it. */
export default function FactsLine({ items, openCite, quoteId, onToggle }) {
  return (
    <dl className="facts-line">
      {items.map((f) => (
        <div key={f.key}>
          <dt>{f.label}</dt>
          <dd>{f.value}{f.cite && <CiteChip n={f.cite} open={openCite === f.cite} controls={quoteId} onToggle={onToggle} />}</dd>
        </div>
      ))}
    </dl>
  )
}
