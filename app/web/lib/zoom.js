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
 * The scale the whole page is drawn at (DESIGN.md section 4, Scale: `zoom` on the root, 0.85 from 1024px). getBoundingClientRect
 * gives lengths as drawn on screen, while a style, scrollTop and clientHeight take lengths before the zoom: a measure written back
 * into a style is divided by the zoom first.
 */
export function pageZoom(root = globalThis.document?.documentElement) {
  const zoom = root?.currentCSSZoom
  return typeof zoom === 'number' && zoom > 0 ? zoom : 1
}

/** A length measured on screen, as the length a style or a scroll position takes. */
export const layoutPx = (px, zoom = pageZoom()) => px / zoom

/** A measured rectangle (getBoundingClientRect) in the lengths a style takes. */
export function layoutRect(rect, zoom = pageZoom()) {
  const out = {}
  for (const key of ['left', 'top', 'width', 'height', 'right', 'bottom']) out[key] = rect[key] / zoom
  return out
}
