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
import { HttpError } from '../forms.js'
import { designerAny } from '../designer.js'
import { parseAsOf } from '../asOf.js'
import { lawImpact } from '../lawImpact.js'
import { parseRef } from '../package.js'
import { cachedPackages } from '../sources.js'

const LAW_SLUG = /^[a-z0-9-]{1,80}$/

function slugFrom(value, what) {
  if (typeof value !== 'string' || !value) throw new HttpError(400, `Thiếu ${what}`)
  if (!LAW_SLUG.test(value)) throw new HttpError(400, `Mã luật không hợp lệ: ${what}`)
  return value
}

// A cached catalog is another instance's data: an entry whose ref does not parse is skipped, as in the Kho, not thrown.
function catalogEntry(d) {
  if (d === null || typeof d !== 'object') return null
  try {
    return { code: parseRef(d.ref).code, name: d.name, layer: d.layer, version: d.version, legislation: d.legislation }
  } catch {
    return null
  }
}

// latestUpdates() answers { code: { status } }: the status of the newest law update per code. Until the update tables exist
// (Task 7) it answers nothing, so every procedure reads as not yet drafted.
export default async function lawUpdateRoutes(app, { gw, bffToken, evidence, sources, now = () => new Date(), latestUpdates = async () => ({}) }) {
  app.get('/api/law-impact', designerAny, async (req) => {
    const from = slugFrom(req.query.from, 'luật cũ (from)')
    const to = slugFrom(req.query.to, 'luật mới (to)')
    const asOf = parseAsOf(req.query.asOf, now())
    const svc = await bffToken()
    // No read here may fail into an empty list: "no procedure is affected" would be read as safe.
    const [laws, services, packages, catalogs, updates] = await Promise.all([
      gw(svc, '/data/laws?select=slug'),
      gw(svc, '/data/services?select=code,name,status,jsonld,draft&order=code'),
      gw(svc, '/data/packages?select=code,name,layer,version,legislation&order=code,version'),
      sources.catalogs(),
      latestUpdates(),
    ])
    for (const [slug, what] of [[from, 'cũ'], [to, 'mới']]) {
      if (!laws.some((l) => l.slug === slug)) throw new HttpError(404, `Không tìm thấy luật ${what}: ${slug}`)
    }
    const entries = catalogs.filter((s) => s.enabled).flatMap((s) => cachedPackages(s).map(catalogEntry).filter(Boolean))
    return { ...lawImpact({ fromLaw: from, toLaw: to, crosswalk: evidence.crosswalk, services, packages, catalogs: entries, updates }), asOf }
  })
}
