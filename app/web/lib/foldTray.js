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

const windowSize = () => ({ width: globalThis.innerWidth ?? Infinity, height: globalThis.innerHeight ?? Infinity })

/**
 * The move that takes the box `from` onto the tray `to`, both { left, top, width, height } in the window's coordinates: how far
 * its centre goes and how small it gets, never larger than it is. null when there is no tray: none given, one with no size (not
 * shown), or one whose centre is outside the window `view`.
 */
export function trayMove(from, to, view = windowSize()) {
  if (!from?.width || !from.height || !to?.width || !to.height) return null
  const x = to.left + to.width / 2
  const y = to.top + to.height / 2
  if (x < 0 || y < 0 || x > view.width || y > view.height) return null
  return {
    x: x - (from.left + from.width / 2),
    y: y - (from.top + from.height / 2),
    scale: Math.min(1, to.width / from.width, to.height / from.height),
  }
}

/** The two frames of the flight; with no move the copy fades where it is. */
export const foldFrames = (move) => [
  { transform: 'none', opacity: 1 },
  { transform: move ? `translate(${move.x}px, ${move.y}px) scale(${move.scale})` : 'none', opacity: 0 },
]
