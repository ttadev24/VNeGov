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
import { randomUUID } from 'node:crypto'
import { HttpError, refuse } from '../forms.js'
import { CODE, boOnly, designerAny } from '../designer.js'
import { parseAsOf } from '../asOf.js'
import { lawImpact } from '../lawImpact.js'
import { buildItems, checkNote, decide, proposalFromCrosswalk, resultingLegislation } from '../lawUpdates.js'
import { MODEL, mapArticle, scoreMapping } from '../lawMapping.js'
import { aiDraft, createJobs } from '../lawUpdateJobs.js'
import { lawInForce } from '../lawTime.js'
import { excerptOf } from '../layers.js'
import { NATIONAL, compareVersions, formatRef, parseRef } from '../package.js'
import { signRelease } from '../releaseRequest.js'
import { cachedPackages } from '../sources.js'

const LAW_SLUG = /^[a-z0-9-]{1,80}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const OLD_ARTICLE = /^[a-z0-9-]{1,80}\/dieu-\d{1,4}$/
// Any article id, «dieu-N» or a part such as «phu-luc»: a citation that is not one names nothing and never enters a filter.
const ARTICLE_ID = /^[a-z0-9-]{1,80}\/[a-z0-9-]{1,80}$/
const SEMVER = /^\d+\.\d+\.\d+$/
const SOURCES = ['ai', 'bang-doi-chieu']
const ACTIONS = ['chap-nhan', 'sua', 'bac']
const MAX_TEXT = 2000
const MAX_TARGETS = 3
const LIST_MAX = 50
const UPDATE_COLUMNS = 'id,from_law,to_law,effective_from,status,source,model,expected_items,created_by,created_at,approved_by,approved_at,published'
const ITEM_COLUMNS = 'id,update_id,old_article,proposal,decision,final,review'
const NOTE_COLUMNS = 'id,update_id,code,note_old,note_final,desc_old,desc_final,check_result'
const NOT_FOUND = 'Không tìm thấy bản cập nhật'
const APPROVED = 'Bản cập nhật đã duyệt: không sửa được nữa'
const LOST_RACE = 'Dòng này vừa được người khác quyết định; hãy tải lại rồi quyết định lại'
const NOT_CONNECTED = 'Instance này chưa nối Nguồn quốc gia để phát hành'
const LOCAL = 'Thủ tục do tỉnh quản lý: tỉnh tự cập nhật trong Xưởng'
const PUBLISH_TIMEOUT_MS = 10_000
// The national source answers with a few short fields; anything longer is not read.
const MAX_ANSWER = 16_384
const MAX_ANSWER_ERROR = 500
const enc = encodeURIComponent
const inList = (values) => enc(`(${values.map((v) => `"${v}"`).join(',')})`)
const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
// A draft starts a background job; a reviewer decides many lines in a row.
const limited = (max) => ({ rateLimit: { max, timeWindow: '1 minute', hook: 'preHandler', keyGenerator: (req) => req.user.username } })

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

const badBody = (what) => new HttpError(400, `Yêu cầu không hợp lệ: ${what}`)
function optionalText(value, what) {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.length > MAX_TEXT) throw badBody(`${what} phải là chữ, tối đa ${MAX_TEXT} ký tự`)
  return value
}

// Only the keys decide() reads, each of the expected type: the body is untrusted.
function decisionPayload(body) {
  if (!isRecord(body) || !ACTIONS.includes(body.action)) throw badBody('hành động phải là chap-nhan, sua hoặc bac')
  const payload = { note: optionalText(body.note, 'ghi chú'), reason: optionalText(body.reason, 'lý do') }
  if (body.to !== undefined) {
    if (!Array.isArray(body.to) || body.to.length > MAX_TARGETS) throw badBody(`điều mới là danh sách tối đa ${MAX_TARGETS} mục`)
    payload.to = body.to.map((t) => {
      if (!isRecord(t) || !Number.isInteger(t.article) || t.article < 1 || t.article > 9999) throw badBody('mỗi điều mới cần số điều')
      return { article: t.article, quote_new: optionalText(t.quote_new, 'đoạn trích') ?? '' }
    })
  }
  return { action: body.action, payload }
}

const trailLength = (value) => (Array.isArray(value) ? value.length : 0)
// PostgREST filters that hold only while the trail at `path` still has exactly n entries. Entries are only ever added in
// front, so its length is a version number: a write that read an older trail matches no row.
const sameLength = (path, n) => `${path}->${n}=is.null${n > 0 ? `&${path}->${n - 1}=not.is.null` : ''}`

const articleNumber = (id) => Number(id.slice(id.lastIndexOf('-') + 1))
const lawOf = (id) => id.slice(0, id.indexOf('/'))
const idOf = (entry) => (typeof entry === 'string' ? entry : entry?.id)
const legislationOf = (jsonld) => (Array.isArray(jsonld?.legislation) ? jsonld.legislation : [])
// The article ids these procedures cite; anything else is reported by noteCheck, never sent to the gateway.
const citedIds = (jsonlds) => jsonlds.flatMap(legislationOf).map(idOf).filter((id) => typeof id === 'string' && ARTICLE_ID.test(id))

// The newest held national row of the code, by version number (the gateway orders versions as text).
function newestNational(code, packages) {
  const held = packages.filter((p) => p.code === code && p.layer === 'quoc-gia' && SEMVER.test(p.version ?? ''))
  return held.toSorted((a, b) => compareVersions(a.version, b.version)).at(-1) ?? null
}

const noNationalBase = (code) => `Không đọc được dữ liệu quốc gia của thủ tục ${code}: kéo lại gói quốc gia (tải lại, thay thế) rồi thử lại.`

/**
 * The text a procedure's note is checked with. A national procedure: its national base (`bases`, see nationalBases). A
 * procedure the province runs alone: its running service, else its draft, else the newest held package that keeps the
 * service. A procedure known only from a source catalog has none here.
 */
function procedureData(code, services, packages, national, bases) {
  if (national) return bases.get(code) ?? null
  const row = services.find((s) => s.code === code)
  if (isRecord(row?.jsonld) && row.status === 'xuat-ban') return row.jsonld
  if (isRecord(row?.draft)) return row.draft
  if (isRecord(row?.jsonld)) return row.jsonld
  const kept = packages.filter((p) => p.code === code && isRecord(p.service))
  return kept.at(-1)?.service ?? null
}

/**
 * The check of one procedure's note after the decided lines are applied (D9). It fails closed: no service data, an
 * undecided citation, a cited article this instance does not hold, or a cited law not in force on the update's date each
 * stops it, besides the amounts and deadlines of checkNote.
 */
function noteCheck({ note, jsonld, update, items, articles, laws, missing = 'Instance này không có dữ liệu của thủ tục' }) {
  if (!jsonld) return { ok: false, problems: [{ kind: 'missing', value: missing }], legislation: [], dropped: [] }
  const given = legislationOf(jsonld)
  const ids = given.filter((e) => typeof idOf(e) === 'string' && ARTICLE_ID.test(idOf(e)))
  const invalid = given.map(idOf).filter((id) => typeof id === 'string' && !ARTICLE_ID.test(id))
  const newArticles = articles.filter((a) => a.law_slug === update.to_law && Number.isInteger(a.number))
  const result = resultingLegislation(ids, items, newArticles, update.from_law)
  const problems = [...invalid, ...result.unresolved].map((id) => ({ kind: 'unresolved', value: id }))
  const byId = new Map(articles.map((a) => [a.id, a]))
  const citedTexts = []
  for (const { id } of result.legislation) {
    const article = byId.get(id)
    if (!article) problems.push({ kind: 'article-missing', value: id })
    else citedTexts.push(article.text)
    const law = laws.find((l) => l.slug === lawOf(id))
    // Strict like the national source: a law without a start day is not in force, so approve passes nothing it refuses.
    if (!law?.effective_from || !lawInForce(law, update.effective_from)) problems.push({ kind: 'law-not-in-force', value: lawOf(id) })
  }
  const text = `${note.desc_final ?? note.desc_old ?? ''} ${note.note_final ?? note.note_old ?? ''}`
  const checked = checkNote({ text, citedTexts, price: jsonld.offers?.price, verificationTime: jsonld['x:verificationTime'] })
  const all = [...new Map([...problems, ...checked.problems].map((p) => [`${p.kind} ${p.value}`, p])).values()]
  return { ok: all.length === 0, problems: all, legislation: result.legislation, dropped: result.dropped }
}

const PROBLEM = { amount: 'số tiền', time: 'thời hạn', price: 'lệ phí', verification: 'thời hạn xác minh', unresolved: 'căn cứ chưa quyết định', 'article-missing': 'điều luật không có trên instance', 'law-not-in-force': 'luật không còn hiệu lực vào ngày áp dụng' }
const problemText = (p) => (p.kind === 'missing' ? p.value : `${PROBLEM[p.kind] ?? p.kind} ${p.value}`)

// The configured address when it is an http(s) URL, else null: a value that does not parse is no source.
function sourceUrl(value) {
  if (typeof value !== 'string' || !value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? value.replace(/\/+$/, '') : null
  } catch {
    return null
  }
}

// D12: the next major of the newest national version this instance knows, from what it holds and what the sources list.
function nextMajor(code, packages, entries) {
  const versions = [...packages, ...entries].filter((p) => p.code === code && p.layer === 'quoc-gia' && SEMVER.test(p.version ?? '')).map((p) => p.version)
  const newest = versions.toSorted(compareVersions).at(-1)
  return newest ? `${Number(newest.split('.')[0]) + 1}.0.0` : null
}

// The answer is another service's data: at most MAX_ANSWER bytes are read, and a body that does not parse is no answer.
async function answerOf(res) {
  if (Number(res.headers.get('content-length')) > MAX_ANSWER) {
    await res.body?.cancel()
    return null
  }
  const parts = []
  let size = 0
  if (res.body) {
    for await (const chunk of res.body) {
      size += chunk.length
      if (size > MAX_ANSWER) return null
      parts.push(chunk)
    }
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString('utf8'))
  } catch {
    return null
  }
}

export default async function lawUpdateRoutes(app, opts) {
  const { gw, bffToken, evidence, sources, store, chat, now = () => new Date() } = opts
  const jobs = opts.lawUpdateJobs ?? createJobs({ log: app.log })
  const doFetch = opts.fetch ?? fetch
  const pki = opts.pki ?? (() => null)
  // Read on every call, like packageStore: the address is configuration, not state of this module.
  const nationalUrl = () => sourceUrl(opts.nationalSourceUrl ?? process.env.NATIONAL_SOURCE_URL)
  // R4: the page offers «Phát hành» only when a release can be signed and sent, by a publisher whose chain the national
  // source can follow; an instance with a root of its own signs with a chain no other instance trusts. Only a boolean leaves.
  const connected = () => Boolean(nationalUrl() && pki()?.signer && pki()?.federated === true)
  const caps = opts.lawUpdateCaps ?? (async () => ({ nationalSource: connected() }))
  const at = () => now().toISOString()

  // { code: { status } }: the newest update of this pair of laws that lists the code among its procedures.
  const gatewayLatest = async ({ from, to }) => {
    const svc = await bffToken()
    const updates = await gw(svc, `/data/law_updates?from_law=eq.${enc(from)}&to_law=eq.${enc(to)}&select=id,status,created_at`)
    if (!updates.length) return {}
    const notes = await gw(svc, `/data/law_update_notes?update_id=in.${inList(updates.map((u) => u.id))}&select=update_id,code`)
    const byId = new Map(updates.map((u) => [u.id, u]))
    const latest = {}
    for (const { update_id: id, code } of notes) {
      const u = byId.get(id)
      if (u && (!Object.hasOwn(latest, code) || String(u.created_at) > String(latest[code].created_at))) latest[code] = u
    }
    return Object.fromEntries(Object.entries(latest).map(([code, u]) => [code, { status: u.status }]))
  }
  const latestUpdates = opts.latestUpdates ?? gatewayLatest

  // shortcut: one lock per update in this process, so two writes on one update never interleave here. Across BFF processes
  // only part is guarded: a decision and a note edit are refused when their trail grew meanwhile (sameLength), and approve
  // and publish only move the status they read; nothing stops a second process deciding a line of an update another one
  // has just approved. Move the read-modify-write into SQL if the BFF scales out.
  const locks = new Map()
  const locked = (id, fn) => {
    const before = locks.get(id) ?? Promise.resolve()
    const run = before.then(fn, fn)
    const tail = run.catch(() => {})
    locks.set(id, tail)
    tail.then(() => { if (locks.get(id) === tail) locks.delete(id) })
    return run
  }

  // No read here may fail into an empty list: "no procedure is affected" would be read as safe.
  async function readImpact(svc, from, to, { withService = false } = {}) {
    const [laws, services, packages, catalogs, updates] = await Promise.all([
      gw(svc, '/data/laws?select=slug,effective_from,effective_to'),
      gw(svc, '/data/services?select=code,name,status,jsonld,draft&order=code'),
      gw(svc, `/data/packages?select=code,name,layer,version,legislation${withService ? ',service' : ''}&order=code,version`),
      sources.catalogs(),
      latestUpdates({ from, to }),
    ])
    for (const [slug, what] of [[from, 'cũ'], [to, 'mới']]) {
      if (!laws.some((l) => l.slug === slug)) throw new HttpError(404, `Không tìm thấy luật ${what}: ${slug}`)
    }
    const entries = catalogs.filter((s) => s.enabled).flatMap((s) => cachedPackages(s).map(catalogEntry).filter(Boolean))
    const impact = lawImpact({ fromLaw: from, toLaw: to, crosswalk: evidence.crosswalk, services, packages, catalogs: entries, updates })
    // The same rule as lawImpact: a national package held or listed makes the code national, cited or not.
    const nationalCodes = new Set([...packages, ...entries].filter((p) => p.layer === 'quoc-gia').map((p) => p.code))
    const bases = withService ? await nationalBases(nationalCodes, packages) : new Map()
    // A note flagged at approve stays national: a package gone by publish must not turn it into the province's own (S4).
    const isNational = (note) => nationalCodes.has(note.code) || note.check_result?.national === true
    const dataOf = (note) => procedureData(note.code, services, packages, isNational(note), bases)
    const missingOf = (note) => (isNational(note) ? noNationalBase(note.code) : undefined)
    return { impact, laws, services, packages, entries, isNational, dataOf, missingOf }
  }

  /**
   * D18: a national procedure is checked and released from the national layer alone, the values the newest held national
   * package keeps (D3); the province's composed service carries its own fee and extra citations, so it is never used. A
   * row held before those values were kept (migration 011) has them read from its held copy, signature checked, never
   * downloaded: a copy that is missing, corrupt or of another version gives no base, so the check fails closed. A key
   * store still starting is a 503, not a refusal.
   */
  async function nationalBases(codes, packages) {
    const bases = new Map()
    for (const code of codes) {
      const newest = newestNational(code, packages)
      if (!newest) continue
      if (isRecord(newest.service)) {
        bases.set(code, newest.service)
        continue
      }
      let found = null
      try {
        found = await store.lookup(code, { heldOnly: true })
      } catch (err) {
        if (err?.status === 503) throw err
        app.log.warn({ code, cause: err?.status ?? err?.name }, 'held national copy unreadable')
      }
      const version = found?.source === 'national' && typeof found.ref === 'string' ? parseRef(found.ref).version : null
      if (version === newest.version && isRecord(found.service)) bases.set(code, found.service)
    }
    return bases
  }

  const readArticles = (svc, update, ids = []) => {
    const slugs = [...new Set([update.from_law, update.to_law, ...ids.filter((id) => ARTICLE_ID.test(id)).map(lawOf)])].filter((s) => LAW_SLUG.test(s))
    return gw(svc, `/data/law_articles?law_slug=in.${inList(slugs)}&select=id,law_slug,number,title,text`)
  }

  async function readUpdate(svc, id) {
    if (!UUID.test(id)) throw new HttpError(404, NOT_FOUND)
    const [update] = await gw(svc, `/data/law_updates?id=eq.${enc(id)}&select=${UPDATE_COLUMNS}`)
    if (!update) throw new HttpError(404, NOT_FOUND)
    return update
  }
  const readItems = (svc, id) => gw(svc, `/data/law_update_items?update_id=eq.${enc(id)}&select=${ITEM_COLUMNS}`)
  const readNotes = (svc, id) => gw(svc, `/data/law_update_notes?update_id=eq.${enc(id)}&select=${NOTE_COLUMNS}&order=code`)
  const writable = (update) => { if (update.status !== 'nhap') throw new HttpError(409, APPROVED) }
  const sortItems = (items) => [...items].sort((a, b) => articleNumber(a.old_article) - articleNumber(b.old_article))

  // Lines and notes are inserted with ignore-duplicates, so continuing a draft never fails on what is already there.
  const insertRows = (svc, table, rows, conflict) => rows.length
    ? gw(svc, `/data/${table}?on_conflict=${conflict}`, { method: 'POST', prefer: 'resolution=ignore-duplicates,return=minimal', body: rows })
    : null

  // What the draft is made of now: the old articles the affected procedures cite, and their notes.
  async function draftParts(svc, update) {
    const { impact, laws, dataOf } = await readImpact(svc, update.from_law, update.to_law, { withService: true })
    const cited = [...new Map(impact.procedures.flatMap((p) => p.cites.map((c) => [c.id, c.article])))]
      .sort((a, b) => a[1] - b[1]).map(([id]) => id)
    const notes = impact.procedures.map((p) => {
      const jsonld = dataOf(p)
      const text = (v) => (typeof v === 'string' ? v : null)
      return { update_id: update.id, code: p.code, note_old: text(jsonld?.['x:processingTimeNote']), desc_old: text(jsonld?.offers?.description) }
    })
    return { impact, laws, cited, notes }
  }

  // Fills the lines still missing: all at once from the crosswalk, or one by one by the model in the background.
  async function fill(svc, update, missing, articles, impact, slot) {
    const items = (ids) => ids.map((id) => ({ update_id: update.id, ...id }))
    if (update.source === 'bang-doi-chieu') {
      const built = buildItems({ impact, crosswalk: evidence.crosswalk, articles }).filter((i) => missing.includes(i.old_article))
      await insertRows(svc, 'law_update_items', items(built), 'update_id,old_article')
      return
    }
    const newArticles = articles.filter((a) => a.law_slug === update.to_law && Number.isInteger(a.number))
    const byId = new Map(articles.map((a) => [a.id, a]))
    // An old article this instance does not hold still gets its line, with the error, so the draft can end.
    const map = async (article) => byId.has(article.id)
      ? mapArticle({ oldArticle: byId.get(article.id), newArticles, chat, model: update.model ?? MODEL })
      : { source: 'ai', to: [], quote_old: '', note: '', checks: { old: false, new: [] }, error: 'Instance này không có văn bản của điều luật cũ', model: update.model ?? MODEL }
    slot.run(async () => aiDraft({
      articles: missing.map((id) => ({ id })),
      map,
      insert: async (line) => insertRows(await bffToken(), 'law_update_items', items([line]), 'update_id,old_article'),
      model: update.model ?? MODEL,
      log: app.log,
    }))
  }

  app.get('/api/law-impact', designerAny, async (req) => {
    const from = slugFrom(req.query.from, 'luật cũ (from)')
    const to = slugFrom(req.query.to, 'luật mới (to)')
    const asOf = parseAsOf(req.query.asOf, now())
    const { impact } = await readImpact(await bffToken(), from, to)
    return { ...impact, asOf }
  })

  app.get('/api/law-updates', designerAny, async () => {
    const rows = await gw(await bffToken(), `/data/law_updates?select=${UPDATE_COLUMNS}&order=created_at.desc&limit=${LIST_MAX}`)
    return rows
  })

  app.get('/api/law-updates/:id', designerAny, async (req) => {
    const svc = await bffToken()
    const update = await readUpdate(svc, req.params.id)
    const [rawItems, notes, { laws, isNational, dataOf, missingOf }] = await Promise.all([
      readItems(svc, update.id), readNotes(svc, update.id), readImpact(svc, update.from_law, update.to_law, { withService: true }),
    ])
    const items = sortItems(rawItems)
    const jsonlds = new Map(notes.map((n) => [n.code, dataOf(n)]))
    const articles = await readArticles(svc, update, citedIds([...jsonlds.values()]))
    const crosswalk = evidence.crosswalk
    const pairs = crosswalk?.from === update.from_law && crosswalk?.to === update.to_law
    return {
      update,
      drafting: items.length < update.expected_items,
      running: jobs.running(update.id),
      items,
      // Checked again on every read: a stored result goes stale as soon as a line's decision changes.
      // The stored verdict is left out for the same reason; only who edited what, and when, is kept from it.
      notes: notes.map(({ check_result: stored, ...n }) => ({
        ...n,
        trail: Array.isArray(stored?.trail) ? stored.trail : [],
        national: isNational({ ...n, check_result: stored }),
        check: noteCheck({ note: n, jsonld: jsonlds.get(n.code), update, items, articles, laws, missing: missingOf({ ...n, check_result: stored }) }),
      })),
      score: update.source === 'ai' && pairs ? scoreMapping(items, crosswalk) : { correct: null, total: null, rate: null, rows: [] },
      newArticles: articles.filter((a) => a.law_slug === update.to_law && Number.isInteger(a.number))
        .sort((a, b) => a.number - b.number).map(({ number, title, text }) => ({ number, title, text })),
      caps: { nationalSource: (await caps()).nationalSource === true },
    }
  })

  app.post('/api/law-updates', { ...boOnly, config: limited(6) }, async (req, reply) => {
    const body = isRecord(req.body) ? req.body : {}
    const from = slugFrom(body.from, 'luật cũ (from)')
    const to = slugFrom(body.to, 'luật mới (to)')
    if (!SOURCES.includes(body.source)) throw badBody('nguồn phải là ai hoặc bang-doi-chieu')
    const svc = await bffToken()
    const id = randomUUID()
    const draft = { id, from_law: from, to_law: to, source: body.source, model: body.source === 'ai' ? MODEL : null, created_by: req.user.username }
    const { impact, laws, cited, notes } = await draftParts(svc, draft)
    // D9: the update applies from the day the new law takes effect, never earlier. A law without that day fails closed.
    const effectiveFrom = laws.find((l) => l.slug === to).effective_from
    if (typeof effectiveFrom !== 'string' || !effectiveFrom) throw new HttpError(409, `Luật ${to} chưa có ngày hiệu lực: chưa soạn được bản cập nhật`)
    const update = { ...draft, effective_from: effectiveFrom }
    if (!cited.length) throw new HttpError(409, `Không có thủ tục nào trích ${from}`)
    const articles = await readArticles(svc, update)
    // Built before anything is written, so a missing crosswalk refuses the draft instead of leaving it empty.
    if (body.source === 'bang-doi-chieu') buildItems({ impact, crosswalk: evidence.crosswalk, articles })
    const slot = body.source === 'ai' ? jobs.claim(id) : null
    try {
      // shortcut: three inserts, not one transaction; a failure between them leaves a draft with fewer lines or notes,
      // which the page shows as still drafting and resume completes. Move to an RPC if that is seen in practice.
      await gw(svc, '/data/law_updates', { method: 'POST', prefer: 'return=minimal', body: { ...update, expected_items: cited.length } })
      await insertRows(svc, 'law_update_notes', notes, 'update_id,code')
      await fill(svc, update, cited, articles, impact, slot)
    } catch (err) {
      slot?.release()
      throw err
    }
    return reply.code(201).send({ id, status: 'nhap', count: cited.length })
  })

  app.post('/api/law-updates/:id/resume', { ...boOnly, config: limited(6) }, async (req) => locked(req.params.id, async () => {
    const svc = await bffToken()
    const update = await readUpdate(svc, req.params.id)
    writable(update)
    if (jobs.running(update.id)) throw new HttpError(409, 'Bản cập nhật này đang được soạn')
    const items = await readItems(svc, update.id)
    if (items.length >= update.expected_items) throw new HttpError(409, 'Bản cập nhật đã soạn xong')
    const { impact, cited, notes } = await draftParts(svc, update)
    // shortcut: the draft stores only how many lines it expects, so it continues only while the procedures still cite the
    // same old articles; otherwise a new draft is the honest answer.
    const have = new Set(items.map((i) => i.old_article))
    if (cited.length !== update.expected_items || [...have].some((a) => !cited.includes(a))) {
      throw new HttpError(409, 'Các thủ tục đã trích điều luật khác từ khi soạn: hãy soạn bản cập nhật mới')
    }
    const missing = cited.filter((a) => !have.has(a))
    const slot = update.source === 'ai' ? jobs.claim(update.id) : null
    try {
      await insertRows(svc, 'law_update_notes', notes, 'update_id,code')
      await fill(svc, update, missing, await readArticles(svc, update), impact, slot)
    } catch (err) {
      slot?.release()
      throw err
    }
    return { id: update.id, missing: missing.length }
  }))

  app.post('/api/law-updates/:id/items/:old/decision', { ...boOnly, config: limited(60) }, async (req) => {
    const { old } = req.params
    if (!OLD_ARTICLE.test(old)) throw new HttpError(404, 'Không tìm thấy dòng này')
    const { action, payload } = decisionPayload(req.body)
    return locked(req.params.id, async () => {
      const svc = await bffToken()
      const update = await readUpdate(svc, req.params.id)
      writable(update)
      const articles = await readArticles(svc, update)
      const context = {
        by: req.user.username,
        oldArticle: articles.find((a) => a.id === old),
        newArticles: articles.filter((a) => a.law_slug === update.to_law && Number.isInteger(a.number)),
      }
      const where = `update_id=eq.${enc(update.id)}&old_article=eq.${enc(old)}`
      for (let attempt = 0; attempt < 2; attempt++) {
        const [item] = await gw(svc, `/data/law_update_items?${where}&select=${ITEM_COLUMNS}`)
        if (!item) throw new HttpError(404, 'Không tìm thấy dòng này')
        const next = decide(item, action, payload, { ...context, at: at() })
        const rows = await gw(svc, `/data/law_update_items?${where}&${sameLength('review', trailLength(item.review))}`, {
          method: 'PATCH', prefer: 'return=representation', body: { decision: next.decision, final: next.final, review: next.review },
        })
        if (rows?.length) return rows[0]
      }
      throw new HttpError(409, LOST_RACE)
    })
  })

  app.put('/api/law-updates/:id/notes/:code', { ...boOnly, config: limited(60) }, async (req) => {
    const { code } = req.params
    if (!CODE.test(code)) throw new HttpError(404, 'Không tìm thấy thủ tục trong bản cập nhật')
    const body = isRecord(req.body) ? req.body : {}
    const edit = {}
    for (const key of ['note_final', 'desc_final']) {
      if (body[key] === null) edit[key] = null
      else if (body[key] !== undefined) edit[key] = optionalText(body[key], key)
    }
    if (!Object.keys(edit).length) throw badBody('cần note_final hoặc desc_final')
    return locked(req.params.id, async () => {
      const svc = await bffToken()
      const update = await readUpdate(svc, req.params.id)
      writable(update)
      const where = `update_id=eq.${enc(update.id)}&code=eq.${enc(code)}`
      const [[note], items, { laws, dataOf, missingOf }] = await Promise.all([
        gw(svc, `/data/law_update_notes?${where}&select=${NOTE_COLUMNS}`), readItems(svc, update.id),
        readImpact(svc, update.from_law, update.to_law, { withService: true }),
      ])
      if (!note) throw new HttpError(404, 'Không tìm thấy thủ tục trong bản cập nhật')
      const jsonld = dataOf(note)
      const after = { note_final: note.note_final, desc_final: note.desc_final, ...edit }
      const check = noteCheck({ note: { ...note, ...after }, jsonld, update, items, articles: await readArticles(svc, update, citedIds([jsonld])), laws, missing: missingOf(note) })
      const trail = Array.isArray(note.check_result?.trail) ? note.check_result.trail : []
      const step = { before: { note_final: note.note_final, desc_final: note.desc_final }, after, by: req.user.username, at: at() }
      const checkResult = { ok: check.ok, problems: check.problems, trail: [step, ...trail] }
      const rows = await gw(svc, `/data/law_update_notes?${where}&${sameLength('check_result->trail', trail.length)}`, {
        method: 'PATCH', prefer: 'return=representation', body: { ...after, check_result: checkResult },
      })
      if (!rows?.length) throw new HttpError(409, 'Ghi chú này vừa được người khác sửa; hãy tải lại rồi sửa lại')
      return { ...rows[0], check }
    })
  })

  app.post('/api/law-updates/:id/approve', { ...boOnly, config: limited(20) }, async (req) => locked(req.params.id, async () => {
    const svc = await bffToken()
    const update = await readUpdate(svc, req.params.id)
    writable(update)
    const [rawItems, notes, { laws, isNational, dataOf, missingOf }] = await Promise.all([
      readItems(svc, update.id), readNotes(svc, update.id), readImpact(svc, update.from_law, update.to_law, { withService: true }),
    ])
    const items = sortItems(rawItems)
    const errors = []
    const toLaw = laws.find((l) => l.slug === update.to_law)
    if (update.effective_from !== toLaw?.effective_from) errors.push(`Ngày áp dụng ${update.effective_from} khác ngày hiệu lực của ${update.to_law}`)
    if (items.length < update.expected_items) errors.push(`Còn ${update.expected_items - items.length} dòng đang soạn`)
    for (const item of items.filter((i) => i.decision === 'chua')) errors.push(`Dòng ${item.old_article} chưa có quyết định`)
    const jsonlds = new Map(notes.map((n) => [n.code, dataOf(n)]))
    const articles = await readArticles(svc, update, citedIds([...jsonlds.values()]))
    for (const note of notes) {
      // D18: a procedure the province runs alone has no national package to release; the province updates it in the Xưởng.
      if (!isNational(note)) continue
      // Without its national base the sentence already names the procedure and what to do.
      if (!jsonlds.get(note.code)) {
        errors.push(noNationalBase(note.code))
        continue
      }
      const check = noteCheck({ note, jsonld: jsonlds.get(note.code), update, items, articles, laws })
      if (!check.ok) errors.push(`Thủ tục ${note.code}: ${check.problems.map(problemText).join(', ')}`)
    }
    if (errors.length) throw Object.assign(refuse(errors, 'Chưa duyệt được bản cập nhật'), { status: 409 })
    // Which procedures were national when approved is kept on their note, so publish can tell a package gone since then
    // from a procedure the province runs alone.
    for (const note of notes.filter((n) => isNational(n) && n.check_result?.national !== true)) {
      const trail = Array.isArray(note.check_result?.trail) ? note.check_result.trail : []
      const flagged = { ...(isRecord(note.check_result) ? note.check_result : {}), national: true }
      const rows = await gw(svc, `/data/law_update_notes?update_id=eq.${enc(update.id)}&code=eq.${enc(note.code)}&${sameLength('check_result->trail', trail.length)}`, {
        method: 'PATCH', prefer: 'return=representation', body: { check_result: flagged },
      })
      if (!rows?.length) throw new HttpError(409, `Ghi chú của thủ tục ${note.code} vừa được sửa; hãy tải lại rồi duyệt lại`)
    }
    const approvedAt = at()
    const rows = await gw(svc, `/data/law_updates?id=eq.${enc(update.id)}&status=eq.nhap`, {
      method: 'PATCH', prefer: 'return=representation', body: { status: 'da-duyet', approved_by: req.user.username, approved_at: approvedAt },
    })
    if (!rows?.length) throw new HttpError(409, APPROVED)
    return { id: update.id, status: 'da-duyet', approved_by: req.user.username, approved_at: approvedAt }
  }))

  // One signed request to the national source; its answer is untrusted, so only a ref for exactly what was sent counts.
  async function sendRelease(url, signed, { code, version }) {
    let res
    try {
      res = await doFetch(`${url}/releases`, {
        method: 'POST', headers: signed.headers, body: signed.payload, redirect: 'error', signal: AbortSignal.timeout(PUBLISH_TIMEOUT_MS),
      })
    } catch (err) {
      app.log.warn({ code, cause: err?.name }, 'national source unreachable')
      // unknown: the source may have released it before the answer was lost; the next call looks before it sends again.
      return { error: 'Không gọi được Nguồn quốc gia', unknown: true }
    }
    let answer = null
    try {
      answer = await answerOf(res)
    } catch (err) {
      app.log.warn({ code, cause: err?.name }, 'national source answer unreadable')
    }
    const ref = formatRef(code, NATIONAL.id, version)
    // 200 is the source's answer to the same request again: the release it already made.
    if (res.status === 201 || res.status === 200) {
      return answer?.ref === ref && answer?.version === version ? { ref } : { error: 'Nguồn quốc gia trả kết quả không đúng thủ tục hay phiên bản đã gửi', unknown: true }
    }
    const said = typeof answer?.error === 'string' && answer.error && answer.error.length <= MAX_ANSWER_ERROR ? answer.error : null
    return { error: said ?? `Nguồn quốc gia trả mã HTTP ${res.status}`, ...(res.status >= 500 || !said ? { unknown: true } : {}) }
  }

  // The ref of `version` when the national catalog, read and verified as a source is, lists it from `effectiveFrom`; else null.
  async function releasedAt(url, { code, version, effectiveFrom }) {
    try {
      const catalog = await sources.read(url)
      if (!catalog.signed || catalog.publisher.id !== NATIONAL.id || catalog.signer?.path !== 'chung-thu') return null
      const ref = formatRef(code, NATIONAL.id, version)
      return catalog.packages.some((p) => p.ref === ref && p.layer === 'quoc-gia' && p.effectiveFrom === effectiveFrom) ? ref : null
    } catch (err) {
      app.log.warn({ code, cause: err?.name }, 'national catalog unreadable before a retry')
      return null
    }
  }

  // D11, D16, D18: each national procedure of an approved update is sent as a release; the province's own are listed only.
  // Ruling R12: `published` (who, when, result per code) is the audit record of a release; no step goes into the item trails.
  app.post('/api/law-updates/:id/publish', { ...boOnly, config: limited(10) }, async (req) => locked(req.params.id, async () => {
    if (!connected()) throw new HttpError(409, NOT_CONNECTED)
    const url = nationalUrl()
    const { signer } = pki()
    const svc = await bffToken()
    const update = await readUpdate(svc, req.params.id)
    if (update.status === 'nhap') throw new HttpError(409, 'Bản cập nhật chưa được duyệt nên chưa phát hành được')
    if (update.status !== 'da-duyet') throw new HttpError(409, 'Bản cập nhật đã phát hành xong')
    const [rawItems, notes, { laws, packages, entries, dataOf, missingOf }] = await Promise.all([
      readItems(svc, update.id), readNotes(svc, update.id), readImpact(svc, update.from_law, update.to_law, { withService: true }),
    ])
    const items = sortItems(rawItems)
    const published = Array.isArray(update.published) ? [...update.published] : []
    // National at approve, yet neither held nor listed now: no version can be named, and it is not the province's own.
    const lost = notes.filter((n) => n.check_result?.national === true && !published.some((p) => p.code === n.code) && !nextMajor(n.code, packages, entries))
    if (lost.length) throw new HttpError(409, lost.map((n) => `Không tìm thấy gói quốc gia của ${n.code}; kiểm tra nguồn quốc gia`).join('. '))
    const jsonlds = new Map(notes.map((n) => [n.code, dataOf(n)]))
    const articles = await readArticles(svc, update, citedIds([...jsonlds.values()]))
    const textOf = new Map(articles.map((a) => [a.id, a.text]))
    // Each write keeps every other code's entries and only moves an approved update, like approve.
    const save = async (status = 'da-duyet') => {
      const rows = await gw(svc, `/data/law_updates?id=eq.${enc(update.id)}&status=eq.da-duyet`, {
        method: 'PATCH', prefer: 'return=representation', body: { published, status },
      })
      if (!rows?.length) throw new HttpError(409, 'Bản cập nhật vừa đổi trạng thái; hãy tải lại')
    }
    const results = []
    let open = 0
    for (const note of notes) {
      const { code } = note
      const done = published.find((p) => p.code === code && typeof p.ref === 'string')
      if (done) {
        results.push({ code, ref: done.ref, version: done.version })
        continue
      }
      // A code once tried keeps that version: a request that did land is then answered with its release, never released
      // a second time as the next major.
      const last = published.findLast((p) => p.code === code)
      const version = last?.version ?? nextMajor(code, packages, entries)
      if (!version) {
        results.push({ code, local: true, message: LOCAL })
        continue
      }
      open++
      // A pending entry is replaced by its result, so a crash between the call and this write leaves the pending one.
      const record = (outcome) => {
        const entry = { code, ...outcome, version, at: at(), by: req.user.username }
        const pending = published.findLastIndex((p) => p.code === code && p.pending === true)
        if (pending >= 0) published.splice(pending, 1, entry)
        else published.push(entry)
        results.push(entry)
        if (entry.ref) open--
      }
      if (last?.pending || last?.unknown) {
        const ref = await releasedAt(url, { code, version, effectiveFrom: update.effective_from })
        if (ref) {
          record({ ref })
          await save()
          continue
        }
      }
      // Checked again here, not taken from approval: the national source refuses the same things, this only saves the call.
      const check = noteCheck({ note, jsonld: jsonlds.get(code), update, items, articles, laws, missing: missingOf(note) })
      const legislation = check.legislation.map((c) => ({ id: c.id, trich: c.trich ?? (textOf.has(c.id) ? excerptOf(textOf.get(c.id)) : null) }))
      if (!check.ok || legislation.some((c) => !c.trich)) {
        record({ error: `Chưa qua kiểm: ${check.problems.map(problemText).join(', ') || 'căn cứ thiếu đoạn trích'}` })
        continue
      }
      const overrides = { legislation }
      const noteText = note.note_final ?? note.note_old
      const descText = note.desc_final ?? note.desc_old
      if (typeof noteText === 'string') overrides['x:processingTimeNote'] = noteText
      if (typeof descText === 'string') overrides['offers.description'] = descText
      const body = { code, version, effectiveFrom: update.effective_from, overrides, request: { approvedBy: update.approved_by } }
      let signed
      try {
        signed = await signRelease(body, { signer, now })
      } catch (err) {
        app.log.error({ code, cause: err?.name }, 'release request could not be signed')
        record({ error: 'Instance chưa ký được yêu cầu phát hành' })
        continue
      }
      if (!published.some((p) => p.code === code && p.pending === true)) published.push({ code, version, pending: true, by: req.user.username, at: at() })
      await save()
      record(await sendRelease(url, signed, { code, version }))
      await save()
    }
    const status = open === 0 ? 'da-phat-hanh' : 'da-duyet'
    await save(status)
    return { id: update.id, status, published, results }
  }))
}
