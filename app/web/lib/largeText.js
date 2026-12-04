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
export const LARGE_KEY = 'vnegov.chu-lon'
// Chữ lớn is turned off for now (2026-12-03) while the citizen pages are redone after the design team's mockups: no button, and a
// choice kept on the device or asked by ?chu-lon=1 opens the normal layout. Set it back to true to offer the mode again.
export const LARGE_OFFERED = false
// The citizen pages the mode applies to. Hỏi đáp, the sheet and the tracking page draw their own one-task screens; the others,
// and the law pages under /id/ a citation chip opens, keep their layout with 64px buttons and larger text, and keep the button
// that turns the mode off (DESIGN.md section 7).
export const LARGE_PATHS = ['/hoi-dap', '/thu-tuc', '/phieu', '/theo-doi', '/nguon', '/do-thi']
export const isLargePath = (path) => LARGE_PATHS.includes(path) || path.startsWith('/id/')
export const bigTextPath = (path) => path === '/' || isLargePath(path)

export function isLarge(storage = globalThis.localStorage) {
  try {
    return storage?.getItem(LARGE_KEY) === '1'
  } catch {
    return false
  }
}

export function setLarge(on, storage = globalThis.localStorage) {
  try {
    if (on) storage?.setItem(LARGE_KEY, '1')
    else storage?.removeItem(LARGE_KEY)
  } catch { /* the choice lasts until the page closes */ }
}

// ?cao-tuoi= is the name printed QR codes carry; they keep working.
const PARAMS = ['chu-lon', 'cao-tuoi']

/** ?chu-lon=1 asks for the mode, =0 for the normal layout (a shared QR must not trap anyone); anything else is not a request. The old ?cao-tuoi= counts the same. */
export function readLargeParam(search) {
  const params = new URLSearchParams(search)
  for (const name of PARAMS) {
    const value = params.get(name)
    if (value === '1') return true
    if (value === '0') return false
  }
  return null
}

/** The address without the mode parameters, so sharing the page does not carry the choice along. Other parameters and the hash stay. */
export function withoutLargeParam(href) {
  const url = new URL(href, 'http://local.invalid')
  for (const name of PARAMS) url.searchParams.delete(name)
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(href) ? url.toString() : `${url.pathname}${url.search}${url.hash}`
}
