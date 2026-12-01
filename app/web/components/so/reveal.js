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
 * True when the pane sits under the list instead of beside it (DESIGN.md section 4: a two-column screen narrower than 700px).
 * Opening an item there must bring the pane into view, or the click seems to do nothing.
 */
export function isStacked(list, pane) {
  if (!list || !pane) return false
  return pane.getBoundingClientRect().top >= list.getBoundingClientRect().bottom
}

/** Scrolls the pane to the top of the window, without motion when the device asks for none. */
export function scrollToPane(pane) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  pane?.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' })
}
