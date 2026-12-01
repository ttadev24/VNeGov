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
import { Check, Warning, X } from '@phosphor-icons/react'
import { checkItems } from '../../lib/draftChecks.js'

/** The three checks of a draft as chips; `checks` null means the draft has not been through the checker yet. */
export default function CheckChips({ checks }) {
  const items = checkItems(checks)
  return (
    <ul className="chips so-checks" aria-label="Kết quả máy kiểm">
      {items.length === 0 && <li className="chip" data-tone="warn"><Warning aria-hidden="true" />Chưa qua máy kiểm, hãy lưu để kiểm</li>}
      {items.map((c) => (
        <li key={c.key} className="chip" data-tone={c.ok ? 'ok' : 'late'}>{c.ok ? <Check weight="bold" aria-hidden="true" /> : <X weight="bold" aria-hidden="true" />}{c.text}</li>
      ))}
    </ul>
  )
}
