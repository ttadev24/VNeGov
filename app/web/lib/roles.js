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
// Same as app/server/roles.js CV/LD: change both together.
export const CV_ROLE = 'chuyen-vien-so'
export const LD_ROLE = 'lanh-dao-so'

// 'cv' wins when both roles are held, as in the server guards; the server stays the authority, this only decides which buttons are drawn.
export function workshopAccess(roles) {
  if (!Array.isArray(roles)) return null
  if (roles.includes(CV_ROLE)) return 'cv'
  return roles.includes(LD_ROLE) ? 'ld' : null
}
