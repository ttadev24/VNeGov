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
const MAX_TEXT = 200
const DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/
// A date in words ("ngày 20 tháng 09 năm 2019") is what a paper prints; the server reads it too.
const WORDS_DATE = /(?:^|[\s,])(?:ngay\s+)?(\d{1,2})\s+thang\s+(\d{1,2})\s+nam\s+(\d{4})$/
const bare = (text) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')

function realDate(text) {
  const m = DATE.exec(text) ?? WORDS_DATE.exec(bare(text))
  if (!m) return false
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(Date.UTC(y, mo - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d
}

/**
 * What is wrong with `text` typed in a cell of the declaration, in a sentence for the citizen; '' when nothing is. The server refuses
 * the whole file for one such cell, so a value like this is never sent: the cell keeps its last good value until the text is right.
 */
export function cellProblem(field, text) {
  const value = String(text ?? '').trim()
  if (!value) return ''
  if (value.length > MAX_TEXT) return `Tối đa ${MAX_TEXT} ký tự.`
  if (field.type === 'date' && !realDate(value)) return 'Ngày chưa đúng. Gõ theo dạng 12/03/1990.'
  if (field.type === 'choice' && !field.options.includes(value)) return 'Hãy chọn một trong các lựa chọn.'
  return ''
}
