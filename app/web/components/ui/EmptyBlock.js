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

/** The empty state of DESIGN.md section 6: one sentence saying why and what next, and one button (a link or an action). */
export default function EmptyBlock({ text, action }) {
  return (
    <div className="empty-block">
      <p>{text}</p>
      {action?.href && <Link className="btn" href={action.href}>{action.label}</Link>}
      {action?.onClick && <button type="button" className="btn" onClick={action.onClick}>{action.label}</button>}
    </div>
  )
}
