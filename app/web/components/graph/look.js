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
import { Article, Bank, ClipboardText, FileText, MapPin, MapPinArea, Scales } from '@phosphor-icons/react'
import { TYPES, byName } from '../../lib/graphEntities.js'

/** The tile tone of each kind of entity, the same on the filters, bubbles, dots, lines, key and panel of /do-thi. */
export const TYPE_TONE = { area: 'blue', service: 'pink', agency: 'green', doc: 'purple', paper: 'amber', article: 'purple' }
const ICON = { service: FileText, agency: Bank, doc: Scales, paper: ClipboardText, article: Article }

/** The icon of an entity (`{ type, sub }`); an old ward is a pin, a new one a pin with its area. */
export const iconOf = (n) => (n.type === 'area' ? (n.sub === 'old' ? MapPin : MapPinArea) : ICON[n.type])

/** `ids` as [kind, entities by name] pairs, kinds in the order of TYPES, only those in `types` and only kinds with one. */
export const groupByType = (ids, eg, types = new Set(TYPES)) => TYPES.filter((t) => types.has(t))
  .map((t) => [t, ids.map((id) => eg.nodes.get(id)).filter((n) => n?.type === t).sort(byName)])
  .filter(([, list]) => list.length)
