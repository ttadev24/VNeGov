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
// What the frame draws while the sign-in is checked (DESIGN.md section 6: a page never goes white because a side service is off).
// `local` is true once the large-text flag and the viewed day are read; `auth` is starting | ready | failed.

/** A check-sso that neither answers nor fails (a realm that refuses this origin leaves its iframe silent) fails after this. */
export const AUTH_WAIT_MS = 15_000

/** 'blank' draws nothing yet, 'page' draws the page, 'error' says the login service is down (the Sở only). */
export function shellView({ group, local, auth }) {
  if (!local) return 'blank'
  if (group === 'public') return 'page'
  return auth === 'ready' ? 'page' : auth === 'failed' ? 'error' : 'blank'
}
