// ============================================================================
// VNeGov — Chính Quyền Số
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
import { MarkAi } from '../paper/Marks.js'

/** A rule as «Nếu … thì …». Nothing in it can be pressed, so a button may hold it; `children` is for the basis or the quote. */
export default function RuleCard({ when, then, ai = false, from = null, children }) {
  const body = (
    <>
      <span className="rule-card-row"><span className="rule-card-k">Nếu</span> {when}</span>
      <span className="rule-card-row"><span className="rule-card-k">thì</span> {then}</span>
    </>
  )
  return (
    <span className="rule-card">
      {ai ? <MarkAi>{body}</MarkAi> : body}
      {from && <span className="chip">Từ câu trả lời {from}</span>}
      {children}
    </span>
  )
}
