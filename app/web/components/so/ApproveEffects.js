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
import { CalendarCheck, EyeSlash, Graph, LinkSimple, ListChecks, TreeStructure, UserSound } from '@phosphor-icons/react'
import { effectsFor } from '../../lib/approvals.js'

const ICONS = { CalendarCheck, EyeSlash, Graph, LinkSimple, ListChecks, TreeStructure, UserSound }

/** What pressing Duyệt does, said before it is pressed (screen 10). `today` is the Vietnam day, used when a procedure names none. */
export default function ApproveEffects({ item, today }) {
  return (
    <section className="so-effects-box" aria-labelledby="h-effects">
      <h3 id="h-effects">Ba việc sẽ xảy ra khi bấm Duyệt và phát hành</h3>
      <ul className="so-effects">
        {effectsFor(item, today).map((e) => {
          const Icon = ICONS[e.icon]
          return <li key={e.title} className="card so-effect"><Icon aria-hidden="true" /><b>{e.title}</b><span>{e.note}</span></li>
        })}
      </ul>
    </section>
  )
}
