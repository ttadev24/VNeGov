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
const prompt = { type: 'string', minLength: 1, maxLength: 500 }

export const tools = [
  {
    name: 'phac_quy_trinh', title: 'Phác quy trình', access: 'draft', usesModel: true,
    input: { type: 'object', properties: { fileIds: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 5 }, prompt }, required: ['fileIds', 'prompt'], additionalProperties: false },
  },
  {
    name: 'sua_quy_trinh', title: 'Sửa quy trình theo yêu cầu', access: 'draft', usesModel: true,
    input: { type: 'object', properties: { prompt }, required: ['prompt'], additionalProperties: false },
  },
]
