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
import { ask, REFERRAL } from '../assistant.js'
import { buildAreaIndex } from '../areas.js'
import { serviceSummary } from '../catalog.js'
import { instance } from '../instance.js'
import { speechFor } from '../speech.js'
import { parseAsOf } from '../asOf.js'
import { todayVN } from '../lawTime.js'
import { serviceText, sourceIdOf, buildGraph } from '../rag.js'
import { citedLawSlugs } from '../knowledge.js'

const csvRows = (file) => readFileSync(new URL(`../../data/${file}`, import.meta.url), 'utf8').trim().split('\n').slice(1).map((line) => line.split(','))
// areas-vn-names.csv leaves TP.HCM out, so another instance takes the TP.HCM names from areas-hcm.csv, under the default instance name.
const HCM_NAMES = [...new Set(csvRows('areas-hcm.csv').flatMap((r) => [r[1], r[5]]))].map((name) => ({ name, province: 'TP.HCM' }))
const OUTSIDE_NAMES = [...csvRows('areas-vn-names.csv').map(([name, province]) => ({ name, province })), ...HCM_NAMES]
// The instance's own wards are in the area table, so they are not "outside"; filtered per call because the instance reads the environment.
export const outsideRows = () => OUTSIDE_NAMES.filter((r) => r.province !== instance().name)
const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
// What a caller with nobody to forward to is told when the assistant has no grounds to answer.
const NOT_FORWARDED = 'Tôi chưa có căn cứ để trả lời câu hỏi này.'
const validTurn = (t) => ['user', 'assistant'].includes(t?.role) && typeof t.content === 'string' && t.content.length <= 500

// The text of each procedure in the chunks as of `asOf`, when the version in force that day is not the one running: the
// chunks were cut from the running version. A version that cannot be read or has no text keeps the running text, and its
// code is listed as unread so the answer never passes that text off as the dated one.
async function datedTexts(chunks, asOf, versionAt, log) {
  const codes = [...new Set(chunks.filter((c) => c.source_kind === 'service').map((c) => sourceIdOf(c.source_id)))]
  const found = await Promise.all(codes.map(async (code) => {
    try {
      const version = await versionAt(code, asOf)
      if (!version || version.running) return { code }
      const { ref, effectiveFrom, layered } = version
      return { code, text: serviceText({ jsonld: version.service }), version: { code, ref, effectiveFrom, ...(layered === undefined ? {} : { layered }) } }
    } catch (err) {
      log.error({ err, code, asOf }, 'procedure version for the asked day unreadable; the running text is kept')
      return { code, unread: true }
    }
  }))
  return {
    texts: new Map(found.filter((f) => f.text !== undefined).map((f) => [f.code, f.text])),
    versions: found.flatMap((f) => (f.version ? [f.version] : [])),
    unread: found.filter((f) => f.unread).map((f) => f.code),
  }
}

// A split procedure becomes one chunk holding the whole dated text, in the place of its first part: a part left from the
// running version would mix two versions in one answer.
function withTexts(chunks, texts) {
  const placed = new Set()
  return chunks.flatMap((c) => {
    const code = c.source_kind === 'service' ? sourceIdOf(c.source_id) : null
    if (!texts.has(code)) return [c]
    if (placed.has(code)) return []
    placed.add(code)
    return [{ ...c, source_id: code, text: texts.get(code) }]
  })
}

// One answering path for the citizen's /public/ask and the MCP's /internal/mcp/ask, so both pass the same ward lookup, retrieval and citation check.
// `speech: false` leaves out the signed sentences, which only the web page reads aloud.
// `refer: false` still answers 'referred' but stores nothing for officers (no citizen is behind the question to follow up with), so the text must not claim it was forwarded.
export function createAnswerer({ gw, bffToken, chat, retrieve, signer, store, log, now = () => new Date() }) {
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
      const [areas, legacy, laws, items, serviceLinks] = await Promise.all([
        gw(svc, '/data/areas?select=code,name'),
        gw(svc, '/data/legacy_areas?select=code,name,district,province,new_code,is_default'),
        gw(svc, '/data/laws?select=slug,number,title,effective_from,effective_to'),
        // Loaded with the laws, so a new answer and a law ending reach retrieval at the same refresh. Without the list retrieval
        // drops every knowledge item (fail closed), so a failed read hides answers and never serves one whose law ended.
        gw(svc, '/data/knowledge_items?select=id,citations&replaced_by=is.null').catch((err) => {
          log.warn({ err }, 'knowledge item list unreadable; knowledge items are left out of the answers')
          return []
        }),
        gw(svc, '/data/services?select=code,legislation:jsonld->legislation&status=eq.xuat-ban').catch((err) => {
          log.warn({ err }, 'service links unreadable; retrieval does not follow links')
          return []
        }),
      ])
      const itemLaws = new Map(items.map((i) => [i.id, citedLawSlugs(i)]))
      const loaded = { index: buildAreaIndex(legacy, areas, outsideRows()), laws: new Map(laws.map((l) => [l.slug, l])), itemLaws, graph: buildGraph(serviceLinks, items) }
      if (areas.length && laws.length) knowledge = loaded
      return loaded
    } catch (err) {
      // A failed refresh keeps answering from the list already held (it only ever hides more laws); the first load has none to fall back on.
      if (!stale) throw err
      log.warn({ err }, 'law list refresh failed; keeping the previous list')
      return stale
    }
  }

  return async function answerQuestion(req, { speech = true, refer = true } = {}) {
    const { question, history = [], wardCode } = req.body ?? {}
    if (typeof question !== 'string' || !question.trim() || question.length > 500) throw new HttpError(400, 'Hãy nhập câu hỏi (tối đa 500 ký tự)')
    if (!Array.isArray(history) || history.length > 6 || !history.every(validTurn)) throw new HttpError(400, 'Lịch sử hội thoại không hợp lệ')
    if (wardCode !== undefined && (typeof wardCode !== 'string' || !/^\d{5}$/.test(wardCode))) throw new HttpError(400, 'Mã phường/xã không hợp lệ')
    // One clock reading for the day asked and for today, so a question near midnight cannot be read as another day.
    const at = now()
    // Read before anything is fetched: a bad day is refused, never answered for another day.
    const asOf = parseAsOf(req.body?.asOf, at)
    const svc = await bffToken()
    const { index, laws, itemLaws, graph } = await loadKnowledge(svc)
    // Today keeps the path it always had: the running procedure is the version in force today.
    const dated = asOf !== todayVN(at)
    let found = { versions: [], unread: [] }
    // Laws not in force on the asked day (today when none is given) are left out of the sources; the day is read per question, never fixed at start-up.
    const sources = async (query) => {
      const chunks = await retrieve(svc, query, 6, gw, laws, asOf, () => { unknownLaw = true }, { itemLaws, graph })
      if (!dated) return chunks
      found = await datedTexts(chunks, asOf, store.versionAt, req.log)
      return withTexts(chunks, found.texts)
    }
    try {
      const asked = await ask({ question: question.trim(), history, wardCode }, {
        index,
        laws,
        chat,
        retrieve: sources,
        refer: refer ? (q) => gw(svc, '/data/referred_questions', { method: 'POST', body: { question: q } }) : async () => {},
      })
      const result = !refer && asked.text === REFERRAL ? { ...asked, text: NOT_FORWARDED } : asked
      const answer = dated ? { ...result, asOf, serviceVersions: found.versions, serviceVersionsUnread: found.unread } : { ...result, asOf }
      // Signed sentences of the text the person sees: the server decides what may be spoken, the browser only asks for it.
      return speech && result.text ? { ...answer, speech: speechFor(result.text, signer) } : answer
    } catch (err) {
      if (speech && err instanceof HttpError && err.status === 503) err.speech = speechFor(err.message, signer) // the busy notice is read aloud too
      throw err
    }
  }
}

export default async function publicRoutes(app, { gw, bffToken, evidence, answerQuestion, catalog: { publishedServices }, status }) {
  // Loaded and checked once at start-up (loadEvidence), so every answer is the same object.
  app.get('/public/evidence', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async () => evidence)

  app.get('/public/services', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (_req, reply) => {
    reply.header('Cache-Control', 'no-store')
    return (await publishedServices(await bffToken())).map(serviceSummary)
  })

  // The instance tag of the web shell: which province this instance serves.
  app.get('/public/instance', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (_req, reply) => {
    reply.header('Cache-Control', 'no-store')
    const { id, shortCode, place } = instance()
    return { id, code: shortCode, place }
  })

  // The portal's system status: names and states only, checked at most every 30 seconds whatever the traffic.
  app.get('/public/status', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (_req, reply) => {
    reply.header('Cache-Control', 'no-store')
    return status.read()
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

  app.post('/public/ask', { bodyLimit: 2048, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, (req) => answerQuestion(req))
}
