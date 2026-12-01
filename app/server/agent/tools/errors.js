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
import { readMessage } from '../../readErrors.js'
import { KIND_ORDER } from '../../bundles.js'

const MESSAGES = {
  'in-review': () => 'Thủ tục có phần đang chờ duyệt',
  'file-expired': () => 'Tệp đã hết hạn giữ, hãy thả lại tệp',
  'no-workflow': () => 'Thủ tục chưa có quy trình đang soạn.',
  'no-steps': () => 'Mô hình không phác được bước nào. Bạn thử lại sau.',
  'draft-changed': () => 'Quy trình đã được sửa trong lúc trợ lý đang làm, nên trợ lý không ghi đè. Bạn gửi lại yêu cầu nhé.',
}

/** A refusal a run shows in its trace: a code and a Vietnamese sentence. A code of the document reader keeps its sentence. */
export class ToolError extends Error {
  constructor(code, params = {}) {
    super(Object.hasOwn(MESSAGES, code) ? MESSAGES[code](params) : readMessage(code, params))
    this.name = 'ToolError'
    this.code = code
    this.params = params
  }
}

/** Every tool that suggests or writes calls this first: while one part waits for the leader, the agent changes nothing. */
export async function refuseInReview(ctx, token) {
  const waiting = await ctx.gw(token, `/data/drafts?ref=eq.${encodeURIComponent(ctx.code)}&status=eq.cho-duyet&kind=in.(${KIND_ORDER.join(',')})&select=id&limit=1`)
  if (waiting.length) throw new ToolError('in-review')
}
