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
import { HttpError } from './forms.js'

// Same as app/web/lib/roles.js CV_ROLE/LD_ROLE: change both together.
export const CV = 'chuyen-vien-so'
export const LD = 'lanh-dao-so'
const NO_ROLE = 'Tài khoản không có quyền này'

const holding = (...allowed) => async (req) => {
  const roles = req.user?.roles ?? []
  if (!allowed.some((r) => roles.includes(r))) throw new HttpError(403, NO_ROLE)
}

// Rows are read with the service token, so these guards are the access rule. Use them as { preHandler: staffAny }.
/** Either department role: read endpoints. */
export const staffAny = holding(CV, LD)
/** Chuyên viên Sở only: the Xưởng writes. */
export const cvOnly = holding(CV)
/** Lãnh đạo Sở only: approval, operation and MCP access. */
export const ldOnly = holding(LD)
