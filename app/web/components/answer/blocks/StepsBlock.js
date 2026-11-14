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
/**
 * The steps of the procedure in order; a step may carry a note ("không tính vào hạn").
 * `bare` draws the list alone in one column (`.step-list`), for a folded group that already names it.
 */
export default function StepsBlock({ items, bare = false }) {
  const list = (
    <ol className={bare ? 'step-list' : 'blk-steps'}>
      {items.map((s, i) => (
        <li key={`${i}-${s.title}`}>
          <span className="blk-step-n" aria-hidden="true">{i + 1}</span>
          <b>{s.title}</b>
          {s.note && <small>{s.note}</small>}
        </li>
      ))}
    </ol>
  )
  if (bare) return list
  return (
    <section className="blk" aria-label="Các bước giải quyết">
      <h3 className="blk-title">Các bước giải quyết</h3>
      {list}
    </section>
  )
}
