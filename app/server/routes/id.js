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
import { HttpError } from '../forms.js'
import { instance } from '../instance.js'
import { parseAsOf } from '../asOf.js'
import { areaLd, legacyAreaLd, serviceLd, articleLd, knowledgeLd, graphLd, provinceLd } from '../ld.js'

// Linked data: /id/... answers JSON-LD to machines and the SPA page to browsers. Public, read-only.
const ID_PARAM = { code: /^[0-9A-Za-z.-]{1,20}$/, lawSlug: /^[a-z0-9-]{1,80}$/, article: /^(dieu-\d{1,4}|phu-luc(-[a-z0-9]{1,10})?)$/, item: /^KT-\d{4,6}$/ }
const idLimit = { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }
const wantsLd = (req) => req.query.format === 'jsonld' || String(req.headers.accept ?? '').includes('application/ld+json')
const sendLd = (reply, node) => reply.type('application/ld+json').send(JSON.stringify(node))

export default async function idRoutes(app, { gw, bffToken }) {
  const rows = async (path) => gw(await bffToken(), `/data/${path}`)
  // A knowledge table that is not there yet (404) is the same as having no rows; other failures still surface.
  const optionalRows = (path) => rows(path).catch((e) => { if (e.status === 404) return []; throw e })

  const ID_LOADERS = {
    '/id/area/:code': async ({ code }) => {
      if (code === instance().provinceCode) return provinceLd()
      const [area] = await rows(`areas?code=eq.${code}`)
      return area && areaLd(area, await rows(`legacy_areas?new_code=eq.${code}`))
    },
    '/id/legacy-area/:code': async ({ code }) => {
      const found = await rows(`legacy_areas?code=eq.${code}`)
      return found.length ? legacyAreaLd(found[0], found.map((r) => ({ code: r.new_code }))) : null
    },
    '/id/service/:code': async ({ code }) => {
      const [service] = await optionalRows(`services?code=eq.${code}&status=eq.xuat-ban`)
      return service && serviceLd(service)
    },
    '/id/law/:lawSlug/:article': async ({ lawSlug, article }, query) => {
      // Checked first so a bad day is a 400 even for an article that does not exist.
      const asOf = parseAsOf(query.asOf)
      const [found] = await optionalRows(`law_articles?id=eq.${lawSlug}/${article}`)
      const [law] = found ? await optionalRows(`laws?slug=eq.${lawSlug}`) : []
      return law && articleLd(found, law, asOf)
    },
    '/id/hoi-dap/:item': async ({ item }) => {
      const [found] = await optionalRows(`knowledge_items?id=eq.${item}`)
      return found && knowledgeLd(found)
    },
  }

  for (const [path, load] of Object.entries(ID_LOADERS)) {
    app.get(path, idLimit, async (req, reply) => {
      reply.header('Vary', 'Accept')
      if (!wantsLd(req)) return reply.sendFile('id.html')
      const node = Object.entries(req.params).every(([k, v]) => ID_PARAM[k].test(v)) ? await load(req.params, req.query) : null
      if (!node) throw new HttpError(404, 'Không tìm thấy')
      return sendLd(reply, node)
    })
  }

  app.get('/id/graph.jsonld', idLimit, async (_req, reply) => {
    const [areas, legacy, services, articles, laws, items] = await Promise.all([
      rows('areas'), rows('legacy_areas'), optionalRows('services?status=eq.xuat-ban'), optionalRows('law_articles'), optionalRows('laws'), optionalRows('knowledge_items'),
    ])
    return sendLd(reply, graphLd({ areas, legacy, services, articles, laws, items }))
  })
}
