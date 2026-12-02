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
import { checkBundle } from '../../bundles.js'

async function check(_input, ctx) {
  const { parts, blockers } = await checkBundle({ gw: ctx.gw, token: await ctx.bffToken(), code: ctx.code, now: ctx.now?.(), user: ctx.user })
  // A procedure with nothing to send has no failed check either, which must not read as ready.
  const changed = parts.some((p) => p.changed)
  const summary = blockers.length ? `Còn ${blockers.length} việc trước khi trình.`
    : changed ? 'Không còn việc nào trước khi trình.' : 'Chưa có thay đổi nào để trình.'
  return { summary, data: { blockers, changed }, sources: [] }
}

export const tools = [
  { name: 'kiem_goi', title: 'Kiểm gói trước khi trình', access: 'read', usesModel: false, input: { type: 'object', properties: {}, additionalProperties: false }, run: check },
]
