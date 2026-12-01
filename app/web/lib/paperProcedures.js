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
/** A documentsRequired entry that is a note to read ("x:kind": "note"), not a paper to bring. A paper without a type is still a paper. */
export const isNote = (d) => d?.['x:kind'] === 'note'
const list = (docs) => (Array.isArray(docs) ? docs : [])
/** The papers of a documentsRequired list, without its notes. */
export const papersOf = (docs) => list(docs).filter((d) => !isNote(d))
/** The notes of a documentsRequired list. */
export const notesOf = (docs) => list(docs).filter(isNote)
