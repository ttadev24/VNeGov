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
import { readFileSync } from 'node:fs'
import { HttpError } from '../forms.js'
import { ask } from '../assistant.js'
import { buildAreaIndex } from '../areas.js'
import { serviceSummary } from '../catalog.js'
import { instance } from '../instance.js'
import { speechFor } from '../speech.js'
import { parseAsOf } from '../asOf.js'

const csvRows = (file) => readFileSync(new URL(`../../data/${file}`, import.meta.url), 'utf8').trim().split('\n').slice(1).map((line) => line.split(','))
// areas-vn-names.csv leaves TP.HCM out, so another instance takes the TP.HCM names from areas-hcm.csv, under the default instance name.
const HCM_NAMES = [...new Set(csvRows('areas-hcm.csv').flatMap((r) => [r[1], r[5]]))].map((name) => ({ name, province: 'TP.HCM' }))
const OUTSIDE_NAMES = [...csvRows('areas-vn-names.csv').map(([name, province]) => ({ name, province })), ...HCM_NAMES]
// The instance's own wards are in the area table, so they are not "outside"; filtered per call because the instance reads the environment.
export const outsideRows = () => OUTSIDE_NAMES.filter((r) => r.province !== instance().name)
const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const validTurn = (t) => ['user', 'assistant'].includes(t?.role) && typeof t.content === 'string' && t.content.length <= 500

export default async function publicRoutes(app, { gw, bffToken, evidence, chat, retrieve, signer, catalog: { publishedServices }, now = () => new Date() }) {
  // Loaded and checked once at start-up (loadEvidence), so every answer is the same object.
  app.get('/public/evidence', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async () => evidence)

  app.get('/public/services', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (_req, reply) => {
    reply.header('Cache-Control', 'no-store')
    return (await publishedServices(await bffToken())).map(serviceSummary)
  })

  // Ward picker for the filing form. shortcut: cached for the process lifetime; areas change only with a seed at start-up.
  let areaList = null
  app.get('/public/areas', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async () => {
    if (areaList) return areaList
    // Centre coordinates feed the ward map of the Studio; they are already public at /id/area.
    const rows = (await gw(await bffToken(), '/data/areas?select=code,name,lat,lon')).map(({ code, name, lat, lon }) => ({ code, name, lat: finite(lat), lon: finite(lon) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }))
    if (rows.length) areaList = rows
    return rows
  })

  // Public assistant. Ward lookup data and law names are loaded once, after the platform has them.
  let knowledge = null
  // shortcut: cached for the process lifetime; areas and laws change only with a seed at start-up, which runs after the server
  // listens, so a question can cache the list before the seed adds a law. Retrieval reports a law it does not know, and the
  // list is then reloaded on a later question, at most once per RELOAD_MS. Reload on designer edits when they can change laws.
  const RELOAD_MS = 30_000
  let loadedAt = 0
  let unknownLaw = false
  async function loadKnowledge(svc) {
    const at = now().getTime()
    if (knowledge && !(unknownLaw && at - loadedAt >= RELOAD_MS)) return knowledge
    const stale = knowledge
    loadedAt = at
    unknownLaw = false
    try {
      const [areas, legacy, laws] = await Promise.all([
        gw(svc, '/data/areas?select=code,name'),
        gw(svc, '/data/legacy_areas?select=code,name,district,province,new_code,is_default'),
        gw(svc, '/data/laws?select=slug,number,title,effective_from,effective_to'),
      ])
      const loaded = { index: buildAreaIndex(legacy, areas, outsideRows()), laws: new Map(laws.map((l) => [l.slug, l])) }
      if (areas.length && laws.length) knowledge = loaded
      return loaded
    } catch (err) {
      // A failed refresh keeps answering from the list already held (it only ever hides more laws); the first load has none to fall back on.
      if (!stale) throw err
      app.log.warn({ err }, 'law list refresh failed; keeping the previous list')
      return stale
    }
  }

  app.post('/public/ask', { bodyLimit: 2048, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const { question, history = [], wardCode } = req.body ?? {}
    if (typeof question !== 'string' || !question.trim() || question.length > 500) throw new HttpError(400, 'Hãy nhập câu hỏi (tối đa 500 ký tự)')
    if (!Array.isArray(history) || history.length > 6 || !history.every(validTurn)) throw new HttpError(400, 'Lịch sử hội thoại không hợp lệ')
    if (wardCode !== undefined && (typeof wardCode !== 'string' || !/^\d{5}$/.test(wardCode))) throw new HttpError(400, 'Mã phường/xã không hợp lệ')
    // Read before anything is fetched: a bad day is refused, never answered for another day.
    const asOf = parseAsOf(req.body?.asOf, now())
    const svc = await bffToken()
    const { index, laws } = await loadKnowledge(svc)
    try {
      const result = await ask({ question: question.trim(), history, wardCode }, {
        index,
        laws,
        chat,
        // Laws not in force on the asked day (today when none is given) are left out of the sources; the day is read per question, never fixed at start-up.
        retrieve: (query) => retrieve(svc, query, 6, gw, laws, asOf, () => { unknownLaw = true }),
        refer: (q) => gw(svc, '/data/referred_questions', { method: 'POST', body: { question: q } }),
      })
      // Signed sentences of the text the person sees: the server decides what may be spoken, the browser only asks for it.
      return result.text ? { ...result, asOf, speech: speechFor(result.text, signer) } : { ...result, asOf }
    } catch (err) {
      if (err instanceof HttpError && err.status === 503) err.speech = speechFor(err.message, signer) // the busy notice is read aloud too
      throw err
    }
  })
}
