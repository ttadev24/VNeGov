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
import { publish, CODE, JURISDICTIONS } from '../designer.js'

const enc = encodeURIComponent

export default async function designerRoutes(app, { gw, bffToken, sync }) {
  // Procedure designer. Rows are read and written with the service token; this role check is the access rule.
  const designerOnly = { preHandler: async (req) => { if (!req.user.roles.includes('designer')) throw new HttpError(403, 'Chỉ người thiết kế thủ tục được dùng chức năng này') } }

  app.get('/api/designer/services', designerOnly, async () =>
    gw(await bffToken(), '/data/services?select=code,name,status,process_key,updated_by,updated_at,jsonld,draft&order=code'))

  // Legislation picker: articles in force whose law number, article or title contain every word of q (all of them without q).
  app.get('/api/designer/articles', designerOnly, async (req) => {
    const svc = await bffToken()
    const [articles, laws] = await Promise.all([gw(svc, '/data/law_articles?select=id,law_slug,number,title,replaced_by&order=id'), gw(svc, '/data/laws?select=slug,number')])
    const lawNumber = new Map(laws.map((l) => [l.slug, l.number]))
    const words = String(req.query.q ?? '').slice(0, 100).toLocaleLowerCase('vi').split(/\s+/).filter(Boolean)
    return articles.filter((a) => !a.replaced_by && lawNumber.has(a.law_slug)).map((a) => ({
      id: a.id, law: lawNumber.get(a.law_slug), article: a.number == null ? 'Phụ lục' : `Điều ${a.number}`, title: a.title,
    })).filter((a) => words.every((w) => `${a.law} ${a.article} ${a.title}`.toLocaleLowerCase('vi').includes(w))).slice(0, 30)
  })

  // Saves a draft into `draft`; a published version stays live in `jsonld` until the draft is published.
  // A code never seen before gets a row with status 'nhap'. ?new=1 refuses an existing code. Full validation happens at publish.
  app.put('/api/designer/services/:code', designerOnly, async (req) => {
    const s = req.body
    const { code } = req.params
    const svc = await bffToken()
    const errors = []
    if (!CODE.test(code) || s?.identifier !== code) errors.push('Mã thủ tục không hợp lệ hoặc không khớp đường dẫn')
    if (typeof s?.name !== 'string' || !s.name.trim()) errors.push('Thiếu tên thủ tục')
    if (!JURISDICTIONS.includes(s?.['x:jurisdiction'])) errors.push('Nơi nộp phải là "noi-cu-tru" hoặc "bat-ky"')
    const exists = !errors.length && (await gw(svc, `/data/services?select=code&code=eq.${enc(code)}`)).length > 0
    if (exists && req.query.new) errors.push(`Mã thủ tục ${code} đã tồn tại`)
    if (errors.length) throw Object.assign(new HttpError(400, 'Bản nháp chưa hợp lệ'), { errors })
    const edit = { draft: s, updated_by: req.user.username, updated_at: new Date().toISOString() }
    if (exists) await gw(svc, `/data/services?code=eq.${enc(code)}`, { method: 'PATCH', body: edit })
    // shortcut: two designers creating the same new code at once — the second insert fails (502); fine for one designer.
    else await gw(svc, '/data/services', { method: 'POST', body: [{ code, name: s.name, jsonld: s, jurisdiction: s['x:jurisdiction'], status: 'nhap', ...edit }] })
    return { code, saved: true }
  })

  app.post('/api/designer/services/:code/publish', designerOnly, async (req) => {
    const svc = await bffToken()
    const [row] = CODE.test(req.params.code) ? await gw(svc, `/data/services?code=eq.${enc(req.params.code)}&select=jsonld,draft`) : []
    if (!row) throw new HttpError(404, 'Không tìm thấy thủ tục')
    return publish(svc, row.draft ?? row.jsonld, req.user.username, { gw, sync })
  })
}
