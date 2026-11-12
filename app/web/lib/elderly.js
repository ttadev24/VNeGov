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
export const ELDERLY_KEY = 'vnegov.elderly' // the 3D character reads the same key (lib/character.js)
export const ELDERLY_PATHS = ['/hoi-dap', '/thu-tuc', '/ho-so'] // the citizen pages that have an older-user layout
export const isElderlyPath = (path) => ELDERLY_PATHS.includes(path)
// Where the header offers Chữ lớn (S4): the citizen pages, and / which sends the older-user mode on to Hỏi đáp (D35).
export const bigTextPath = (path) => path === '/' || isElderlyPath(path)

// Kept on this device only. Blocked storage means the mode is off after a reload; the page that asked for it can still hold it in memory.
export function isElderly(storage = globalThis.localStorage) {
  try {
    return storage?.getItem(ELDERLY_KEY) === '1'
  } catch {
    return false
  }
}

export function setElderly(on, storage = globalThis.localStorage) {
  try {
    if (on) storage?.setItem(ELDERLY_KEY, '1')
    else storage?.removeItem(ELDERLY_KEY)
  } catch { /* the choice lasts until the page closes */ }
}

/** ?cao-tuoi=1 asks for the mode, =0 for the normal layout (a shared QR must not trap anyone); anything else is not a request. */
export function readElderlyParam(search) {
  const value = new URLSearchParams(search).get('cao-tuoi')
  return value === '1' ? true : value === '0' ? false : null
}

/** The address without the cao-tuoi parameter, so sharing the page does not carry the choice along. Other parameters and the hash stay. */
export function withoutElderlyParam(href) {
  const url = new URL(href, 'http://local.invalid')
  url.searchParams.delete('cao-tuoi')
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(href) ? url.toString() : `${url.pathname}${url.search}${url.hash}`
}
