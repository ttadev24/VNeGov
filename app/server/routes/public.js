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
import { ask, lawLabel } from '../assistant.js'
import { buildAreaIndex } from '../areas.js'
import { serviceSummary } from '../catalog.js'
import { instance } from '../instance.js'
import { speechFor } from '../speech.js'
import { parseAsOf } from '../asOf.js'
import { todayVN } from '../lawTime.js'
import { serviceText, sourceIdOf, buildGraph } from '../rag.js'
import { citedLawSlugs } from '../knowledge.js'
import { answerPath, pathText } from '../basisPath.js'
import { withShownTitles } from '../basisSources.js'
import { versionAt } from '../versions.js'
import { mailOn } from '../mail.js'
import { DOC_TYPES as docTypes, FORM_CODES as formCodes, FORM_PREFIX, GENERIC, paperCatalog } from '../paperCatalog.js'

const csvRows = (file) => readFileSync(new URL(`../../data/${file}`, import.meta.url), 'utf8').trim().split('\n').slice(1).map((line) => line.split(','))
// areas-vn-names.csv leaves TP.HCM out, so another instance takes the TP.HCM names from areas-hcm.csv, under the default instance name.
const HCM_NAMES = [...new Set(csvRows('areas-hcm.csv').flatMap((r) => [r[1], r[5]]))].map((name) => ({ name, province: 'TP.HCM' }))
const OUTSIDE_NAMES = [...csvRows('areas-vn-names.csv').map(([name, province]) => ({ name, province })), ...HCM_NAMES]
// The instance's own wards are in the area table, so they are not "outside"; filtered per call because the instance reads the environment.
export const outsideRows = () => OUTSIDE_NAMES.filter((r) => r.province !== instance().name)
const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const SERVICE_CODE = /^\d\.\d{6}$/
const ENTRY_CITATION = /^hoi-dap:(KT-\d{4,6})(#p\d+)?$/
const MAX_FACTS = 10
const MAX_FACT_VALUE = 60
const FACT_ID = /^[a-z0-9-]{1,40}$/
const validFacts = (f) => f !== null && typeof f === 'object' && !Array.isArray(f) && Object.keys(f).length <= MAX_FACTS
  && Object.entries(f).every(([id, v]) => FACT_ID.test(id) && typeof v === 'string' && v.length <= MAX_FACT_VALUE)
const MAX_WARD_REPLY = 100
// A signed turn is base64url of { t: up to 500 characters (3 bytes each), e } plus a 43-character signature: about 2.3 KB.
const MAX_TURN_TOKEN = 3000
const NOT_QUESTIONS = new Set(['greeting', 'ward-help'])
const USAGE_BY_KIND = { answer: 'tra-loi-ngay', 'no-basis': 'khong-can-cu', clarify: 'hoi-lai' }
const MAX_TURN = 500
// A user turn carries its words; an assistant turn only the token the server signed on its answer, never words from the browser.
const validTurn = (t) => (t?.role === 'user' && typeof t.content === 'string' && t.content.length <= MAX_TURN)
  || (t?.role === 'assistant' && typeof t.token === 'string' && t.token.length <= MAX_TURN_TOKEN)
const TURN_KINDS = new Set(['answer', 'clarify', 'no-basis'])

// The papers read in the chat come back with a follow-up: types and fields, never a photo. The same catalogue as /public/papers/reply.
const MAX_PAPERS = 10
const MAX_PAPER_FIELDS = 20
const MAX_PAPER_VALUE = 200
const PAPER_FIELD_ID = /^[\w.-]{1,64}$/
// A generic paper comes back with the title and labels its reading gave (paperVision.js caps them the same way).
const MAX_PAPER_NAME = 120
const MAX_PAPER_LABEL = 80
const printed = (text, max) => typeof text === 'string' && text.trim() !== '' && text.length <= max
const validPaper = (p) => p !== null && typeof p === 'object' && typeof p.docType === 'string' && Array.isArray(p.fields) && p.fields.length <= MAX_PAPER_FIELDS
  && (p.docType !== GENERIC.code || printed(p.name, MAX_PAPER_NAME))
  && p.fields.every((f) => f !== null && typeof f === 'object' && typeof f.id === 'string' && PAPER_FIELD_ID.test(f.id) && typeof f.value === 'string' && f.value.length <= MAX_PAPER_VALUE
    && (p.docType !== GENERIC.code || printed(f.label, MAX_PAPER_LABEL)))
// A type the catalogue could hold: a document type, the declaration of a procedure whose form this system prints, or any other paper.
const knownPaperType = (code) => code === GENERIC.code || docTypes.some((t) => t.code === code) || (code.startsWith(FORM_PREFIX) && formCodes.includes(code.slice(FORM_PREFIX.length)))

// The text of each procedure in the chunks as of `asOf`: the chunks were cut from the running version, which may not be
// the one in force that day. A version that cannot be read or has no text keeps the running text and is not listed, so
// the answer never passes that text off as the dated one.
async function datedTexts(chunks, asOf, readVersion, log) {
  const codes = [...new Set(chunks.filter((c) => c.source_kind === 'service').map((c) => sourceIdOf(c.source_id)))]
  const found = await Promise.all(codes.map(async (code) => {
    try {
      const version = await readVersion(code, asOf)
      if (!version) return {}
      const text = serviceText({ jsonld: version.jsonld })
      return text ? { code, text, version: { code, effectiveFrom: version.effectiveFrom } } : {}
    } catch (err) {
      log.error({ err, code, asOf }, 'procedure version for the asked day unreadable; the running text is kept')
      return {}
    }
  }))
  return {
    texts: new Map(found.filter((f) => f.text !== undefined).map((f) => [f.code, f.text])),
    versions: found.flatMap((f) => (f.version ? [f.version] : [])),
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
export function createAnswerer({ gw, bffToken, chat, retrieve, signer, turnSigner, log, now = () => new Date() }) {
  // Public assistant. Ward lookup data and law names are loaded once, after the platform has them.
  let knowledge = null
  // The lists (areas, laws, knowledge items, service links) are reloaded on a later question at most once per RELOAD_MS, so a law
  // the seed adds after the server listens, a new answer or a newly published service reaches retrieval within that time.
  const RELOAD_MS = 30_000
  let loadedAt = 0
  async function loadKnowledge(svc) {
    const at = now().getTime()
    if (knowledge && at - loadedAt < RELOAD_MS) return knowledge
    const stale = knowledge
    loadedAt = at
    try {
      const [areas, legacy, laws, items, serviceLinks] = await Promise.all([
        gw(svc, '/data/areas?select=code,name'),
        gw(svc, '/data/legacy_areas?select=code,name,district,province,new_code,is_default'),
        gw(svc, '/data/laws?select=slug,number,title,effective_from,effective_to'),
        // Loaded with the laws, so a new answer and a law ending reach retrieval at the same refresh. Without the list retrieval
        // drops every knowledge item (fail closed), so a failed read hides answers and never serves one whose law ended.
        gw(svc, '/data/knowledge_items?select=id,citations&replaced_by=is.null').catch((err) => {
          log.warn({ err }, 'knowledge item list unreadable; knowledge items are left out of the answers')
          return null
        }),
        gw(svc, '/data/services?select=code,legislation:jsonld->legislation&status=eq.xuat-ban').catch((err) => {
          log.warn({ err }, 'service links unreadable; retrieval does not follow links')
          return null
        }),
      ])
      const itemLaws = new Map((items ?? []).map((i) => [i.id, citedLawSlugs(i)]))
      const loaded = { index: buildAreaIndex(legacy, areas, outsideRows()), laws: new Map(laws.map((l) => [l.slug, l])), itemLaws, graph: serviceLinks && items ? buildGraph(serviceLinks, items) : stale?.graph }
      if (areas.length && laws.length) knowledge = loaded
      return loaded
    } catch (err) {
      // A failed refresh keeps answering from the list already held (it only ever hides more laws); the first load has none to fall back on.
      if (!stale) throw err
      log.warn({ err }, 'law list refresh failed; keeping the previous list')
      return stale
    }
  }

  // Counts only (kind, procedure, ward), never the question; a failed write must not cost the citizen the answer.
  async function recordUsage(svc, kinds, { serviceCode, wardCode }) {
    const rows = kinds.map((kind) => ({ kind, ...(serviceCode && { service_code: serviceCode }), ...(wardCode && { ward_code: wardCode }) }))
    try {
      await gw(svc, '/data/usage_events', { method: 'POST', body: rows, prefer: 'return=minimal' })
    } catch (err) {
      log.warn({ err, kinds }, 'usage event not recorded')
    }
  }

  // Rules and the published procedure of one code, read on demand (a pair of small keyed reads); an unreadable one means no
  // rule question and no data blocks, so the plain answer still goes out.
  async function rulesFor(svc, code) {
    try {
      return (await gw(svc, `/data/service_rules?service_code=eq.${code}&select=body`))[0]?.body ?? null
    } catch (err) {
      log.warn({ err, code }, 'service rules unreadable; the answer is given without rule questions')
      return null
    }
  }
  async function serviceFor(svc, code) {
    try {
      return (await gw(svc, `/data/services?code=eq.${code}&status=eq.xuat-ban&select=jsonld`))[0]?.jsonld ?? null
    } catch (err) {
      log.warn({ err, code }, 'procedure unreadable; the answer is given without data blocks')
      return null
    }
  }

  // Published procedure names for suggested questions and for checking the model's options, read only for a greeting, a
  // question with no basis or a question back; unreadable means no procedure is suggested or offered.
  async function catalog(svc) {
    try {
      return await gw(svc, '/data/services?select=code,name&status=eq.xuat-ban&order=code')
    } catch (err) {
      log.warn({ err }, 'procedure list unreadable; the reply goes out without procedures to suggest')
      return []
    }
  }

  // Published procedures as JSON-LD, read only for "what is this paper for"; null when unreadable, so the answer says the list
  // could not be read rather than that no procedure asks for the paper.
  async function paperServices(svc) {
    try {
      return (await gw(svc, '/data/services?select=jsonld&status=eq.xuat-ban&order=code')).map((r) => r.jsonld)
    } catch (err) {
      log.warn({ err }, 'procedure list unreadable; what a paper is for is not answered')
      return null
    }
  }

  // The papers as the model reads them: the catalogue's name and field labels in place of the codes. A field the catalogue does not
  // list, or with nothing in it, is left out. A declaration whose procedure is no longer published is left out too: the tab kept it
  // from before, and the question is still answered with the other papers. A generic paper has no catalogue entry to name it, so
  // it keeps the printed title and labels the browser sent, whitespace collapsed like the values. The type and field ids stay,
  // so the server can find a paper's printed expiry and the procedures that ask for it.
  async function namedPapers(svc, sent) {
    const forms = [...new Set(sent.map((p) => p.docType).filter((c) => c.startsWith(FORM_PREFIX)).map((c) => c.slice(FORM_PREFIX.length)))]
    const services = (await Promise.all(forms.map((code) => serviceFor(svc, code)))).filter(Boolean)
    const catalogue = paperCatalog(docTypes, services, formCodes)
    // Whitespace collapsed, so a value, title or label cannot pass for a line of its own in the user message.
    const oneLine = (text) => text.replace(/\s+/g, ' ').trim()
    return sent.flatMap((p) => {
      const type = catalogue.find((t) => t.code === p.docType)
      if (!type) return []
      const fields = p.fields.flatMap((f) => {
        const label = type.generic ? oneLine(f.label) : type.fields.find((d) => d.id === f.id)?.label
        const text = oneLine(f.value)
        return label && text ? [{ id: f.id, label, value: text }] : []
      })
      return [{ name: type.generic ? oneLine(p.name) : type.name, docType: p.docType, fields }]
    })
  }

  // The basis path of an answer, with viaOffice when it rests on an approved entry. The entries it cites are read only
  // here, and a path that cannot be built never costs the citizen the answer.
  async function pathOf(svc, result, at) {
    if (result.kind !== 'answer') return {}
    try {
      const ids = [...new Set((result.citations ?? []).flatMap((c) => ENTRY_CITATION.exec(c.id)?.[1] ?? []))]
      const rows = ids.length ? await gw(svc, `/data/knowledge_items?id=in.${encodeURIComponent(`(${ids.join(',')})`)}&replaced_by=is.null&select=id,title,approved_at,citations`) : []
      const entries = await withShownTitles({ gw, svc, log, entries: rows.map((r) => ({ id: r.id, title: r.title, approvedAt: r.approved_at, citations: r.citations })) })
      const path = answerPath({ result, knowledge: new Map(entries.map((entry) => [entry.id, entry])), now: at })
      if (!path) return {}
      return { path, ...(path.some((step) => step.kind === 'knowledge') && { viaOffice: true }) }
    } catch (err) {
      log.warn({ err }, 'basis path not built; the answer goes out without it')
      return {}
    }
  }

  // The path is read aloud from its own signed sentences; one that cannot be made ready stays silent.
  function spokenPath(path) {
    if (!path) return {}
    try {
      return { pathSpeech: speechFor(pathText(path), signer) }
    } catch (err) {
      log.warn({ err }, 'basis path not made ready for reading aloud')
      return {}
    }
  }

  async function answerQuestion(req, { speech = true } = {}) {
    const { question, history: sent = [], wardCode, serviceCode, prevServiceCode, facts = {}, clarifyRounds = 0 } = req.body ?? {}
    if (typeof question !== 'string' || !question.trim() || question.length > 500) throw new HttpError(400, 'Hãy nhập câu hỏi (tối đa 500 ký tự)')
    if (!Array.isArray(sent) || sent.length > 6 || !sent.every(validTurn)) throw new HttpError(400, 'Lịch sử hội thoại không hợp lệ')
    if (wardCode !== undefined && (typeof wardCode !== 'string' || !/^\d{5}$/.test(wardCode))) throw new HttpError(400, 'Mã phường/xã không hợp lệ')
    if (serviceCode !== undefined && (typeof serviceCode !== 'string' || !SERVICE_CODE.test(serviceCode))) throw new HttpError(400, 'Mã thủ tục không hợp lệ')
    if (prevServiceCode !== undefined && (typeof prevServiceCode !== 'string' || !SERVICE_CODE.test(prevServiceCode))) throw new HttpError(400, 'Mã thủ tục không hợp lệ')
    if (!validFacts(facts)) throw new HttpError(400, 'Thông tin bổ sung không hợp lệ')
    if (![0, 1, 2].includes(clarifyRounds)) throw new HttpError(400, 'Số lần hỏi lại không hợp lệ')
    // Only true means the question is the message sent with photos; anything else is dropped like replyTo.
    const withPhotos = req.body?.withPhotos === true
    const sentPapers = req.body?.papers ?? []
    if (!Array.isArray(sentPapers) || sentPapers.length > MAX_PAPERS || !sentPapers.every(validPaper) || !sentPapers.every((p) => knownPaperType(p.docType))) throw new HttpError(400, 'Giấy tờ đã đọc không hợp lệ')
    // An assistant turn counts only with a token this server signed; a forged, altered or expired one is left out, not refused,
    // so a restart (new key) does not break the question that follows.
    const history = sent.flatMap((t) => {
      if (t.role === 'user') return [{ role: 'user', content: t.content }]
      const content = turnSigner.verify(t.token)
      return content ? [{ role: 'assistant', content }] : []
    })
    // Only 'ward' means anything; any other value is dropped, so an old or odd client still gets an answer.
    const replyTo = req.body?.replyTo === 'ward' ? 'ward' : undefined
    // The bare reply to the ward question, read only with replyTo 'ward'; anything else is dropped the same way.
    const reply = typeof req.body?.wardReply === 'string' ? req.body.wardReply.trim() : ''
    const wardReply = replyTo && reply && reply.length <= MAX_WARD_REPLY ? reply : undefined
    // One clock reading for the day asked and for today, so a question near midnight cannot be read as another day.
    const at = now()
    // Read before anything is fetched: a bad day is refused, never answered for another day.
    const asOf = parseAsOf(req.body?.asOf, at)
    const svc = await bffToken()
    const papers = await namedPapers(svc, sentPapers)
    const { index, laws, itemLaws, graph } = await loadKnowledge(svc)
    // Today keeps the path it always had: the running procedure is the version in force today.
    const dated = asOf !== todayVN(at)
    let found = { versions: [] }
    // Laws not in force on the asked day (today when none is given) are left out of the sources; the day is read per question, never fixed at start-up.
    const sources = async (query) => {
      const chunks = await retrieve(svc, query, 6, gw, laws, asOf, undefined, { itemLaws, graph })
      if (!dated) return chunks
      found = await datedTexts(chunks, asOf, (code, day) => versionAt({ gw, svc, code, asOf: day }), req.log)
      return withTexts(chunks, found.texts)
    }
    try {
      const asked = await ask({ question: question.trim(), history, wardCode, serviceCode, prevServiceCode, facts, clarifyRounds, replyTo, wardReply, papers, withPhotos }, {
        index,
        laws,
        chat,
        retrieve: sources,
        rulesFor: (code) => rulesFor(svc, code),
        serviceFor: (code) => serviceFor(svc, code),
        catalog: () => catalog(svc),
        paperServices: () => paperServices(svc),
        now: () => at,
      })
      const result = asked
      // A question counts once, on its first round; a re-sent question after a clarify only adds its own outcome.
      // A greeting is not a question, and "không nhớ" answers the assistant's own question about the ward.
      const counted = clarifyRounds === 0 && !NOT_QUESTIONS.has(result.kind)
      const kinds = [...(counted ? ['hoi'] : []), ...(USAGE_BY_KIND[result.kind] ? [USAGE_BY_KIND[result.kind]] : [])]
      if (kinds.length) await recordUsage(svc, kinds, { serviceCode: result.serviceCode ?? serviceCode, wardCode: result.ward?.code ?? wardCode })
      // "Today" in a path is the real day, whatever day the question asks about.
      const explained = await pathOf(svc, result, at)
      const answer = { ...result, ...explained, asOf, ...(dated && { serviceVersions: found.versions }) }
      // Signed sentences of the text the person sees: the server decides what may be spoken, the browser only asks for it.
      if (!speech || !result.text) return answer
      // The signed turn, like the signed sentences, is for the web page only; the MCP takes no history.
      const turn = TURN_KINDS.has(result.kind) ? { turn: turnSigner.sign(result.text.slice(0, MAX_TURN)) } : {}
      return { ...answer, ...turn, speech: speechFor(result.text, signer), ...spokenPath(explained.path) }
    } catch (err) {
      if (speech && err instanceof HttpError && err.status === 503) err.speech = speechFor(err.message, signer) // the busy notice is read aloud too
      throw err
    }
  }
  // The paper reply labels old wards with this same cached lookup rather than reading the areas a second way.
  answerQuestion.areaIndex = async () => (await loadKnowledge(await bffToken())).index
  return answerQuestion
}

export default async function publicRoutes(app, { gw, bffToken, evidence, answerQuestion, catalog: { publishedServices }, status, providerInfo, paperProvider, paperMaxFiles, env = process.env }) {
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

  // Which provider and model the assistant answers with, so the page can say when questions go to Claude, and whether paper photos
  // go to a cloud service (a flag, never a model name) and how many files one turn takes. mailOn tells the ask form, before any
  // question exists, whether to show the email box.
  app.get('/public/assistant', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (_req, reply) => {
    reply.header('Cache-Control', 'no-store')
    return { ...providerInfo(), paperCloud: paperProvider() === 'anthropic', paperMaxFiles: paperMaxFiles(), mailOn: mailOn(env) }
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

  // The reader's names of the loaded laws, for the citation chips of the web (DESIGN.md section 5); the same lawLabel as the
  // assistant's citations. Read again at most once a minute, so a law the seed adds shows its name within that time.
  const LAWS_MS = 60_000
  let lawNames = null
  let lawsAt = 0
  app.get('/public/laws', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (_req, reply) => {
    reply.header('Cache-Control', 'public, max-age=60')
    if (lawNames && Date.now() - lawsAt < LAWS_MS) return lawNames
    const rows = await gw(await bffToken(), '/data/laws?select=slug,number,title')
    lawNames = rows.map((law) => ({ slug: law.slug, label: lawLabel(law, law.slug) }))
    lawsAt = Date.now()
    return lawNames
  })

  // Largest valid body in UTF-8 bytes (Vietnamese is up to 3 per character): history 6 turns x at most 3000 (a signed answer token)
  // = 18000, question 500 x 3 = 1500, facts 10 x (40 + 60 x 3) = 2200, plus JSON syntax and the other fields: about 22 KB. The papers
  // read in the chat get the rest of 32 KB, about 10 KB: a catalogue paper has up to 13 fields and a generic one up to 15 labelled
  // fields (labels up to 80 characters), so ten full papers can pass it while the few short values of real papers fit. A body past
  // the limit is refused whole by Fastify, never cut, and the page then says the question with its papers is too large to send.
  app.post('/public/ask', { bodyLimit: 32768, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, (req) => answerQuestion(req))
}
