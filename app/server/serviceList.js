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
// What the Xưởng list shows for a procedure: the part that needs the officer first, else the version in use.
const RANK = ['tra-ve', 'cho-duyet']

export function listState(row, open) {
  const mine = open.filter((d) => d.ref === row.code).map((d) => d.status)
  const first = RANK.find((s) => mine.includes(s))
  if (first) return first
  return row.draft || row.status === 'nhap' ? 'nhap' : row.status
}

export const withStates = (rows, open) => rows.map((row) => ({ ...row, state: listState(row, open) }))
