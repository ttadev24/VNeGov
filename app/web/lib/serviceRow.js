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
import { papersOf } from './paperProcedures.js'

// fee and days stay exported on their own because the older-user flow (FilingFlow) receives them as props.
export const fee = (s) => (s.price === null ? 'Chưa rõ lệ phí' : s.price === 0 ? 'Miễn phí' : `${s.price.toLocaleString('vi-VN')} đồng`)
export const days = (iso) => /^P(\d+)D$/.exec(iso ?? '')?.[1]

/** The fee and, when the deadline is whole days, the days: "Miễn phí · giải quyết trong 5 ngày". */
export const serviceTail = (s) => `${fee(s)}${days(s.processingTime) ? ` · giải quyết trong ${days(s.processingTime)} ngày` : ''}`

/** "Mã 1.001193 · Miễn phí · giải quyết trong 5 ngày": the line above a procedure's name. */
export const serviceLine = (s) => `Mã ${s.code} · ${serviceTail(s)}`

/** "Giấy tờ: a; b", or null when the procedure asks for no documents; a note among them is not a paper. */
export const documentsLine = (s) => {
  const papers = papersOf(s.documentsRequired)
  return papers.length > 0 ? `Giấy tờ: ${papers.map((d) => d.name).join('; ')}` : null
}
