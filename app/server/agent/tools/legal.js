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
// An empty list is a normal input: a run may have no announcement file and the catalogue may name no article.
const strings = { type: 'array', items: { type: 'string' } }

export const tools = [
  {
    name: 'tra_dieu_luat', title: 'Tra điều luật', access: 'read', usesModel: false,
    input: { type: 'object', properties: { ids: strings }, required: ['ids'], additionalProperties: false },
  },
  {
    name: 'trich_can_cu', title: 'Trích căn cứ từ quyết định công bố', access: 'read', usesModel: false,
    input: { type: 'object', properties: { fileIds: strings }, required: ['fileIds'], additionalProperties: false },
  },
]
