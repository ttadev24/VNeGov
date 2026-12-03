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
import { CaretRight } from '@phosphor-icons/react'

/**
 * A folded group (DESIGN.md section 5, Folded group): a native details row with its title and count, closed at first. A group
 * that holds one thing rather than a list has no count. `defaultOpen` opens it when it is first drawn; keep it the same
 * afterwards, or it takes back what the reader chose.
 */
export default function Disclosure({ title, count, defaultOpen, icon: Icon, children }) {
  return (
    <details className="fold" open={defaultOpen}>
      <summary>
        <CaretRight className="fold-caret" aria-hidden="true" weight="bold" />
        {Icon && <Icon className="fold-icon" aria-hidden="true" />}
        <span className="fold-title">{title}</span>
        {count != null && <span className="fold-count">{count}<span className="visually-hidden"> mục</span></span>}
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  )
}
