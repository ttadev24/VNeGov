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
const LEDGER = { 'hop-le': 0, 'het-han': 2, 'da-thu-hoi': 2 }
const SIGNATURE = { 'hop-le': 0, 'canh-bao': 1, 'khong-hop-le': 2 }
const LABELS = ['HỢP LỆ', 'CẦN LƯU Ý', 'KHÔNG HỢP LỆ']

// No ledger part (a file that is not in this ledger) adds nothing. A signature that was not checked is a warning, never
// green. A value this page does not know counts as the worst.
const rank = (levels, value, absent) => (value == null ? absent : levels[value] ?? 2)

export function overall(ledgerStatus, signatureVerdict) {
  const level = Math.max(rank(LEDGER, ledgerStatus, 0), rank(SIGNATURE, signatureVerdict, 1))
  return { level, label: LABELS[level] }
}
