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
import { randomBytes } from 'node:crypto'

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const SHAPES = { PCB: [4, 2], HD: [4, 4] }

// 32 symbols divide 256 evenly, so masking a random byte keeps every symbol equally likely.
export function newCode(prefix, groups) {
  const bytes = randomBytes(groups.reduce((a, b) => a + b, 0))
  let at = 0
  const parts = groups.map((n) => Array.from({ length: n }, () => ALPHABET[bytes[at++] & 31]).join(''))
  return [prefix, ...parts].join('-')
}

// What a person types or reads aloud: spaces, case and the look-alikes O, I, L do not matter.
export function normalizeCode(input) {
  if (typeof input !== 'string') return null
  const flat = input.replace(/[\s-]/g, '').toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1')
  for (const [prefix, groups] of Object.entries(SHAPES)) {
    if (!flat.startsWith(prefix)) continue
    const body = flat.slice(prefix.length)
    if (body.length !== groups.reduce((a, b) => a + b, 0) || ![...body].every((c) => ALPHABET.includes(c))) return null
    const parts = []
    let at = 0
    for (const n of groups) {
      parts.push(body.slice(at, at + n))
      at += n
    }
    return [prefix, ...parts].join('-')
  }
  return null
}
