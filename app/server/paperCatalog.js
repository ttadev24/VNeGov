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
import { readFileSync, readdirSync } from 'node:fs'

export const FORM_PREFIX = 'to-khai-'
/** The document types of app/data/doc-types.json. */
export const DOC_TYPES = JSON.parse(readFileSync(new URL('../data/doc-types.json', import.meta.url), 'utf8'))
/** The procedures whose declaration form this system prints (a layout in app/data/forms/), so a photo of one can be read field by field. */
export const FORM_CODES = readdirSync(new URL('../data/forms/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -'.json'.length))

/**
 * Any other paper issued or used in Việt Nam (a diploma of no listed kind, a receipt, a contract...): read only by the vision
 * path, with its printed title and labels and server-made field ids. Not in doc-types.json, so no rule or procedure can ask for it.
 */
export const GENERIC = { code: 'giay-to-khac', name: 'Giấy tờ khác', generic: true, fields: [] }

/** A procedure name as it reads inside a sentence or after "Tờ khai": "Cấp Giấy xác nhận…" becomes "cấp Giấy xác nhận…". */
export const inSentence = (name) => name.replace(/^\p{Lu}/u, (c) => c.toLocaleLowerCase('vi'))

/**
 * The paper types a photo can be read as: doc-types.json, plus the declaration form of each procedure whose layout is in
 * app/data/forms/ (formCodes), since only those forms are printed by this system and so can be checked field by field, then
 * GENERIC for any other paper. services are the procedures' JSON-LD documents.
 */
export function paperCatalog(docTypes, services, formCodes) {
  const forms = services
    .filter((s) => formCodes.includes(s.identifier))
    .map((s) => ({
      code: `${FORM_PREFIX}${s.identifier}`,
      name: `Tờ khai ${inSentence(s.name)}`,
      form: s.identifier,
      fields: (s['x:fields'] ?? []).map((f) => ({ id: f.id, label: f.label, type: f.type, required: f.required === true })),
    }))
  return [...docTypes, ...forms, GENERIC]
}

/** paperCatalog() of the procedures given, with the document types and form layouts this system ships. */
export const catalogOf = (services) => paperCatalog(DOC_TYPES, services, FORM_CODES)
