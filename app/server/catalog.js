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
// Citizens read the published `jsonld` of a service, never its `draft`.
const SERVICE_COLUMNS = 'code,name,jsonld,jurisdiction,process_key'

export const serviceSummary = (r) => ({
  code: r.code, name: r.name, jurisdiction: r.jurisdiction, documentsRequired: r.jsonld.documentsRequired ?? [],
  price: r.jsonld.offers?.price ?? null, processingTime: r.jsonld.processingTime ?? null, processKey: r.process_key,
})

export function createCatalog(gw) {
  const publishedServices = (token, filter = '') => gw(token, `/data/services?select=${SERVICE_COLUMNS}&status=eq.xuat-ban${filter}&order=code`)
  return { publishedServices }
}
