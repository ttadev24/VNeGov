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
 * Where the open cluster pane stands after a read of the desk. A cluster goes by the id of its oldest open question, which changes
 * when that question leaves, so the pane is found by what it holds: the cluster of the picked question, else one holding a question
 * the pane held. `pane` is { picked, members }, `openIds` the open questions, `dirty` whether the slip holds unsaved text.
 * Returns { close: true } when none of its questions is open and nothing is unsaved; else { close: false, cluster (null when no
 * cluster read holds them), picked, members, left (the picked question is no longer open) }. Unsaved text keeps its question
 * picked, even out of the queue; without it the first open question of the pane is shown.
 */
export function settlePane({ picked, members }, clusters, openIds, dirty) {
  const cluster = clusters.find((c) => c.rows.includes(picked)) ?? clusters.find((c) => c.rows.some((id) => members.includes(id))) ?? null
  const remaining = (cluster ? cluster.rows : members).filter((id) => openIds.has(id))
  if (!remaining.length && !openIds.has(picked) && !dirty) return { close: true }
  const shown = openIds.has(picked) || dirty ? picked : remaining[0]
  return { close: false, cluster, picked: shown, members: cluster ? cluster.rows : members, left: !openIds.has(shown) }
}
