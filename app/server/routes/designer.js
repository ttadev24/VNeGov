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
import { HttpError, refuse } from '../forms.js'
import { staffAny, cvOnly } from '../roles.js'
import { CODE, JURISDICTIONS, THU_TUC_KEYS, citationStatus } from '../designer.js'
import { lawInForce } from '../lawTime.js'
import { fold } from '../paperQuestions.js'
import { parseAsOf } from '../asOf.js'
import { KIND_ORDER } from '../bundles.js'
import { withStates } from '../serviceList.js'

const enc = encodeURIComponent

const SNAPSHOT_KEYS = ['@type', 'identifier', 'name', ...THU_TUC_KEYS]

/**
 * What «Tra mã» answers: the bundled snapshot of a code, else the row the province already has, with the status of every
 * article it cites on `asOf`. null when there is neither.
 */
export async function lookupService({ gw, token, snapshots, code, asOf }) {
  const [articles, laws, [row]] = await Promise.all([
    gw(token, '/data/law_articles?select=id,law_slug,number,title,replaced_by'),
    gw(token, '/data/laws?select=slug,number,effective_from,effective_to'),
    gw(token, `/data/services?code=eq.${enc(code)}&select=status,draft,jsonld`),
  ])
  const current = row && (row.draft ?? row.jsonld)
  const snapshot = snapshots.get(code)
  if (!snapshot && !row) return null
  const found = snapshot
    ? { source: 'snapshot', locked: false, ref: null, reviewed: false, service: Object.fromEntries(SNAPSHOT_KEYS.filter((k) => Object.hasOwn(snapshot, k)).map((k) => [k, structuredClone(snapshot[k])])) }
    : { source: 'row', locked: false, ref: null, reviewed: false, service: current }
  // A row is validated only at publish, so its legislation may hold anything; only string ids can be matched.
  // The articles of a code that has a row are the row's own (its draft), not the snapshot's: the officer may have changed them.
  const legislation = (row ? current : found.service)?.legislation
  const ids = Array.isArray(legislation) ? legislation.filter((id) => typeof id === 'string') : []
  return {
    // A snapshot holds the national values: the page fills exactly the keys it carries. A row has none to fill from.
    code, ...found, nationalFields: found.source === 'snapshot' ? Object.keys(found.service).filter((k) => k !== '@type') : [],
    citations: citationStatus(ids, articles, laws, asOf),
    existing: Boolean(row), status: row?.status ?? null, ...(row ? { current } : {}),
  }
}

/**
 * Writes `service` into the procedure's `draft`; a code that has no row yet (`exists` false) gets one with status
 * 'nhap'. The caller has checked the code, the name and the place of submission.
 */
export async function storeDraft({ gw, token, code, service, user, exists }) {
  const edit = { draft: service, draft_by: user.username, updated_by: user.username, updated_at: new Date().toISOString() }
  if (exists) await gw(token, `/data/services?code=eq.${enc(code)}`, { method: 'PATCH', body: edit })
  // shortcut: two designers creating the same new code at once — the second insert fails (502); fine for one designer.
  else await gw(token, '/data/services', { method: 'POST', body: [{ code, name: service.name, jsonld: service, jurisdiction: service['x:jurisdiction'], status: 'nhap', ...edit }] })
}

/** What the Xưởng refuses in a saved procedure draft before it reads the platform: the code, the name and the place of submission. */
export function serviceDraftErrors(code, s) {
  const errors = []
  if (!CODE.test(code) || s?.identifier !== code) errors.push('Mã thủ tục không hợp lệ hoặc không khớp đường dẫn')
  if (typeof s?.name !== 'string' || !s.name.trim()) errors.push('Thiếu tên thủ tục')
  if (!JURISDICTIONS.includes(s?.['x:jurisdiction'])) errors.push('Nơi nộp phải là "noi-cu-tru" hoặc "bat-ky"')
  return errors
}

export default async function designerRoutes(app, { gw, bffToken, snapshots, now = () => new Date() }) {
  // Each row also carries the one state the list shows: a returned or waiting part outranks the version in use.
  app.get('/api/designer/services', { preHandler: staffAny }, async () => {
    const svc = await bffToken()
    const [rows, open] = await Promise.all([
      gw(svc, '/data/services?select=code,name,status,updated_by,updated_at,jsonld,draft&order=code'),
      gw(svc, `/data/drafts?status=in.(cho-duyet,tra-ve)&kind=in.(${KIND_ORDER.join(',')})&select=ref,status`),
    ])
    return withStates(rows, open)
  })

  // Legislation picker: articles in force on ?asOf= (today without it) whose law name, law number, article or title contain every word of q, accents ignored (all of them without q).
  // A law that takes effect later is not offered: a service may not cite it yet.
  app.get('/api/designer/articles', { preHandler: staffAny }, async (req) => {
    const asOf = parseAsOf(req.query.asOf, now())
    const svc = await bffToken()
    const [articles, laws] = await Promise.all([gw(svc, '/data/law_articles?select=id,law_slug,number,title,replaced_by&order=id'), gw(svc, '/data/laws?select=slug,number,title,effective_from,effective_to')])
    const law = new Map(laws.filter((l) => lawInForce(l, asOf)).map((l) => [l.slug, l]))
    const terms = fold(String(req.query.q ?? '').slice(0, 100)).split(/\s+/).filter(Boolean)
    // A bare number must equal a whole token of the law number, the article or the title («123» finds 123/2015/NĐ-CP, not 2123); one that is an article number also lifts it.
    const words = terms.filter((w) => !/^\d+$/.test(w))
    const asked = new Set(terms.filter((w) => /^\d+$/.test(w)))
    const rows = articles.filter((a) => !a.replaced_by && law.has(a.law_slug)).map((a) => ({
      id: a.id, law: law.get(a.law_slug).number, article: a.number == null ? 'Phụ lục' : `Điều ${a.number}`, title: a.title, asked: asked.has(String(a.number)),
      hay: fold(`${law.get(a.law_slug).title} ${law.get(a.law_slug).number} Điều ${a.number ?? ''} ${a.title}`),
    })).filter((a) => {
      const tokens = new Set(a.hay.split(/[\s/.-]+/))
      return words.every((w) => a.hay.includes(w)) && [...asked].every((n) => tokens.has(n))
    })
    // A number in the question that is an article number lifts that article; the sort is stable, so the rest keep their order.
    return rows.sort((x, y) => y.asked - x.asked).slice(0, 30).map(({ asked: _a, hay: _h, ...a }) => a)
  })

  // Fills a new draft from a procedure code: the bundled snapshot, else the procedure the province already has; needs no network.
  // A code the province already has is reported with its row, which the page opens instead (Q12).
  app.get('/api/designer/lookup/:code', {
    preHandler: staffAny,
    config: { rateLimit: { max: 30, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } },
  }, async (req) => {
    const { code } = req.params
    if (!CODE.test(code)) throw new HttpError(400, 'Mã thủ tục không hợp lệ')
    const asOf = parseAsOf(req.query.asOf, now())
    const found = await lookupService({ gw, token: await bffToken(), snapshots, code, asOf })
    if (!found) throw new HttpError(404, `Mã ${code} chưa có trong danh mục quốc gia. Bạn vẫn dựng được: nhập tên thủ tục và nơi nộp ở dưới.`)
    return found
  })

  // Saves a draft into `draft`; a published version stays live in `jsonld` until a submitted draft is approved.
  // A code never seen before gets a row with status 'nhap'. ?new=1 refuses an existing code. Full validation happens when the draft is submitted for approval.
  app.put('/api/designer/services/:code', { preHandler: cvOnly }, async (req) => {
    const s = req.body
    const { code } = req.params
    const svc = await bffToken()
    const errors = serviceDraftErrors(code, s)
    const exists = !errors.length && (await gw(svc, `/data/services?select=code&code=eq.${enc(code)}`)).length > 0
    if (exists && req.query.new) errors.push(`Mã thủ tục ${code} đã tồn tại`)
    if (errors.length) throw refuse(errors, 'Bản nháp chưa hợp lệ')
    await storeDraft({ gw, token: svc, code, service: s, user: req.user, exists })
    return { code, saved: true }
  })
}
