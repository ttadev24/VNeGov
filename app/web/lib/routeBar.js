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

// The bar starts a little way in so the click shows at once, creeps towards BAR_STOP, and only the new page fills it.
export const BAR_START = 0.1
export const BAR_STOP = 0.9
export const BAR_TICK_MS = 300
// A click whose page never comes (a handler that cancels it, a failed fetch) must not leave the bar on screen.
export const BAR_GIVE_UP_MS = 10000
// Matches the fill and fade of .route-bar in shell.css.
export const BAR_FADE_MS = 500

/** Whether a click on a link opens another page of this site in this tab, the case where the bar shows. */
export function startsRoute(click, link, here) {
  if (click.button !== 0 || click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return false
  if ((link.target && link.target !== '_self') || link.download) return false
  let to, from
  try {
    to = new URL(link.href)
    from = new URL(here)
  } catch {
    return false
  }
  if (to.origin !== from.origin) return false
  // Only the anchor changes, or nothing: the page stays and nothing loads.
  return to.pathname !== from.pathname || to.search !== from.search
}

/** The next position of the bar while the page loads: a smaller step each time, never past BAR_STOP. */
export function trickle(p) {
  return Math.min(BAR_STOP, p + (BAR_STOP - p) * 0.15)
}
