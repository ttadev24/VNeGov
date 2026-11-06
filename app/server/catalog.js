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
import { HttpError } from './forms.js'

const enc = encodeURIComponent

// Citizens read the published `jsonld` of a service, never its `draft`.
const SERVICE_COLUMNS = 'code,name,jsonld,jurisdiction,process_key'

// A process with no candidate starter groups is open to everyone; otherwise one of the user's roles must match.
export const canStart = (links, roles) => {
  const groups = links.filter((l) => l.type === 'candidate')
  return !groups.length || groups.some((l) => roles.includes(l.group))
}

export const serviceSummary = (r) => ({
  code: r.code, name: r.name, jurisdiction: r.jurisdiction, documentsRequired: r.jsonld.documentsRequired ?? [],
  price: r.jsonld.offers?.price ?? null, processingTime: r.jsonld.processingTime ?? null, processKey: r.process_key,
})

export function createCatalog(gw) {
  const startForm = async (svc, processId) =>
    (await gw(svc, `/workflow/form/form-data?processDefinitionId=${enc(processId)}`)).formProperties
  const publishedServices = (token, filter = '') => gw(token, `/data/services?select=${SERVICE_COLUMNS}&status=eq.xuat-ban${filter}&order=code`)
  const latestDefinition = async (svc, key) => {
    const { data } = await gw(svc, `/workflow/repository/process-definitions?key=${enc(key)}&latest=true&suspended=false`)
    if (!data[0]) throw new HttpError(404, 'Thủ tục chưa được triển khai')
    return data[0]
  }
  async function publishedService(token, code) {
    const [row] = typeof code === 'string' && /^[0-9A-Za-z.-]{1,40}$/.test(code) ? await publishedServices(token, `&code=eq.${enc(code)}`) : []
    if (!row?.process_key) throw new HttpError(404, 'Không tìm thấy thủ tục')
    return row
  }

  // Returns the definition when the user may start it; hidden processes answer 403 on every route.
  async function startableDefinition(svc, user, processId) {
    const [def, links] = await Promise.all([
      gw(svc, `/workflow/repository/process-definitions/${enc(String(processId))}`),
      gw(svc, `/workflow/repository/process-definitions/${enc(String(processId))}/identitylinks`),
    ])
    if (!canStart(links, user.roles)) throw new HttpError(403, 'Bạn không được khởi tạo quy trình này')
    return def
  }

  return { startForm, publishedServices, latestDefinition, publishedService, startableDefinition }
}
