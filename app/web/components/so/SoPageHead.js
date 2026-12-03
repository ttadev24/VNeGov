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

/**
 * The head of a Department screen (DESIGN.md section 5, Page head): the page's h1 (`id` lets a page focus it) over one lead, and
 * at its right what the page holds now or the controls of its view (`children`). No banner: the work starts under it.
 */
export default function SoPageHead({ id, title, lede, children }) {
  return (
    <header className="so-pagehead" aria-labelledby={id}>
      <div className="so-pagehead-copy">
        <h1 id={id} tabIndex={-1}>{title}</h1>
        {lede && <p className="so-pagehead-lede">{lede}</p>}
      </div>
      {children && <div className="so-pagehead-side">{children}</div>}
    </header>
  )
}
