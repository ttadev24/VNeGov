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
// The sources a drafted answer cites, as { id, label }. The server keeps the ids only and rebuilds each label and address, so a
// label here is what the screen shows until the draft is saved.

/** An article found by the article finder ("nd-123-2015/dieu-22"). */
export const articleCitation = (id, label) => ({ id: `article:${id}`, label })

/** A published procedure, named as the server names it (app/server/assistant.js citation()). */
export const serviceCitation = (service) => ({ id: `service:${service.code}`, label: `Thủ tục ${service.name}` })

/** The list with `citation` added at the end; the same list when that source is already cited. */
export const addCitation = (citations, citation) => (citations.some((c) => c.id === citation.id) ? citations : [...citations, citation])

/** The list without the source `id`. */
export const removeCitation = (citations, id) => citations.filter((c) => c.id !== id)
