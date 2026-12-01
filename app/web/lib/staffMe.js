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
import { kc } from './api.js'
import { CV_ROLE, LD_ROLE } from './roles.js'

/** Who is signed in, as the token says: the server stays the authority, this only decides which buttons are drawn. */
export function staffMe() {
  const roles = kc.tokenParsed?.realm_access?.roles ?? []
  return { username: kc.tokenParsed?.preferred_username, name: kc.tokenParsed?.name, isCv: roles.includes(CV_ROLE), isLd: roles.includes(LD_ROLE) }
}
