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
import { MAX_QUESTION } from './askParam.js'
import { stepView } from './basisPath.js'
import { deadlineText } from './checklistView.js'
import { durationText } from './helpers.js'
import { isDontKnow, isGreeting } from './conversation.js'

const PORTAL_HOST = /(^|\.)dichvucong\.gov\.vn$/
const SERVICE_CODE = /^\d\.\d{6}$/

/** The number written on a citation chip: block numbers start at 1, so anything else has no chip. */
export const citeLabel = (n) => (Number.isInteger(n) && n >= 1 ? String(n) : null)

/**
 * Where an action of the actions block goes. ctx = { serviceCode? }.
 * null means the action has no address: it is a button (read) or it lacks what it needs (no procedure, no portal link).
 */
export function actionHref(action, ctx = {}) {
  switch (action?.kind) {
    case 'checklist':
      return SERVICE_CODE.test(ctx.serviceCode ?? '') ? `/phieu?thu-tuc=${encodeURIComponent(ctx.serviceCode)}` : null
    case 'upload':
      // The chat takes the photos now; /doc-giay only redirects here for old links.
      return `/hoi-dap?dinh-kem=1${SERVICE_CODE.test(ctx.serviceCode ?? '') ? `&thu-tuc=${encodeURIComponent(ctx.serviceCode)}` : ''}`
    case 'portal':
      try {
        const u = new URL(action.href)
        return u.protocol === 'https:' && PORTAL_HOST.test(u.hostname) ? u.href : null
      } catch {
        return null
      }
    default:
      return null
  }
}

/** The address of "Chuẩn bị hồ sơ" for an answer's actions, or null when the answer offers no checklist of a real procedure. */
export const checklistHref = (items, serviceCode) => (
  Array.isArray(items) && items.some((a) => a.kind === 'checklist') ? actionHref({ kind: 'checklist' }, { serviceCode }) : null
)

export const dots = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const days = (iso) => /^P(\d+)D$/.exec(iso ?? '')?.[1]

/** The figures strip of a procedure page, read from its JSON-LD record; a figure the record does not hold is left out. */
export function serviceFacts(ld) {
  const items = []
  const price = ld?.offers?.price
  if (typeof price === 'number') items.push({ key: 'fee', label: 'Lệ phí', value: price === 0 ? 'Miễn phí' : `${dots(price)} ${ld.offers.priceCurrency === 'VND' ? 'đồng' : ld.offers.priceCurrency}`, note: ld.offers.description })
  const d = days(ld?.processingTime)
  if (d) items.push({ key: 'time', label: 'Thời hạn giải quyết', value: `${d} ngày làm việc`, note: ld['x:processingTimeNote'] })
  if (Number.isInteger(ld?.['x:certificateValidityMonths'])) items.push({ key: 'validity', label: 'Giá trị sử dụng', value: `${ld['x:certificateValidityMonths']} tháng` })
  if (typeof ld?.provider === 'string' && ld.provider) items.push({ key: 'place', label: 'Nơi nộp', value: ld.provider })
  return items
}

const DURATION_LIKE = /^P[\dYMWDTHS.]+$/

// The server sends the deadline as { value, iso? }: value is the procedure's note, or the ISO duration when it has none.
// An older reply lacks iso, so a value shaped like a duration is read as one.
function shortDeadline(item) {
  const iso = item.iso ?? (DURATION_LIKE.test(item.value ?? '') ? item.value : undefined)
  const text = item.value !== iso ? item.value : undefined
  // Nothing readable: the line leaves the deadline out rather than say "Chưa rõ" as the sheet does.
  if (!text?.trim() && durationText(iso) === (iso ?? '')) return ''
  return deadlineText({ iso, text }).figure
}

function shortFee(item) {
  if (item.amount === 0 || item.value === '0 đồng') return 'Miễn phí'
  // The same at-most-40-characters rule as the deadline: a long fee note stays in the basis.
  return deadlineText({ text: item.value }).figure
}

/**
 * The one line of figures under a short answer (DESIGN.md section 5, Facts line): fee, deadline as a short figure and the number
 * of papers always needed. A figure that is missing, or only a long legal note, is left out; a figure's citation goes with it.
 */
export function factsLine(blocks) {
  const list = Array.isArray(blocks) ? blocks : []
  const items = list.find((b) => b.type === 'facts')?.items ?? []
  const line = []
  const push = (key, label, value, cite) => { if (value) line.push({ key, label, value, ...(citeLabel(cite) && { cite }) }) }
  const fee = items.find((f) => f.key === 'fee')
  if (fee) push('fee', 'Lệ phí', shortFee(fee), fee.cite)
  const time = items.find((f) => f.key === 'time')
  if (time) push('time', 'Thời hạn', shortDeadline(time), time.cite)
  const papers = (list.find((b) => b.type === 'docs')?.items ?? []).filter((d) => d.required).length
  // Named "bắt buộc": the papers group counts every paper, those that depend on the case included.
  push('papers', 'Hồ sơ', papers ? `${papers} giấy bắt buộc` : '')
  return line
}

// "[2]", "[1, 3]" or "[2-4]" in an answer; one or two digits only, so "[5000000]" is an amount, not a marker.
export const MARKER = /\[\s*(\d{1,2}(?:\s*[,–-]\s*\d{1,2})*)\s*\]/g
/**
 * The basis lines whose chips stand under the answer: those the text cites with [n], in basis order; when it cites none of them,
 * the first `uncited` lines.
 */
export function citedBasis(text, basis, uncited = 2) {
  const cited = new Set()
  for (const [, inner] of String(text ?? '').matchAll(MARKER)) {
    for (const part of inner.split(',')) {
      const [from, to = from] = part.split(/[–-]/).map((x) => Number(x.trim()))
      for (let n = from; n <= to; n++) cited.add(n)
    }
  }
  const hit = basis.filter((c) => cited.has(c.n))
  return hit.length ? hit : basis.slice(0, uncited)
}

/**
 * What the answer card draws from a /public/ask answer (DESIGN.md section 5, Answer card). A procedure answer gets its facts line
 * and the basis folded, and two chips at most when the text cites nothing; an answer without one (a ward lookup) gets one chip.
 * The basis is folded whenever a line has no chip, so every line can be reached. `path` holds the links of the basis path it
 * can draw; `viaOffice` says one of them is an approved answer of the Department.
 */
export function answerView(result) {
  const blocks = Array.isArray(result?.blocks) ? result.blocks : []
  const items = (type) => blocks.find((b) => b.type === type)?.items ?? []
  const basis = items('basis')
  const procedure = Boolean(result?.serviceCode)
  const chips = citedBasis(result?.text, basis, procedure ? 2 : 1)
  const path = Array.isArray(result?.path) ? result.path.filter((s) => stepView(s)) : []
  const line = procedure ? factsLine(blocks) : []
  return {
    path,
    // The note that every figure was checked against its basis is said only of an answer that has a figure.
    figures: /\d/.test((result?.text ?? '').replace(MARKER, '')) || line.some((f) => f.key !== 'papers' && /\d/.test(f.value)),
    viaOffice: path.some((s) => s.kind === 'knowledge'),
    basis,
    chips,
    docs: items('docs'),
    steps: items('steps'),
    line,
    basisFold: basis.length > 0 && (procedure || chips.length < basis.length),
  }
}

/** The legislation slugs of a record ("nd-123-2015/dieu-22") as in-app addresses with a readable label. */
export function lawLinks(ld) {
  return (Array.isArray(ld?.legislation) ? ld.legislation : []).filter((s) => /^[\w-]+\/[\w-]+$/.test(s)).map((slug) => {
    const [law, part] = slug.split('/')
    return { href: `/id/law/${slug}`, label: `${law}, ${part.startsWith('dieu-') ? `Điều ${part.slice(5)}` : 'Phụ lục'}` }
  })
}

/** The command of the open-data frame of a procedure page. */
export const curlCommand = (origin, code) => `curl -H 'Accept: application/ld+json' ${origin}/id/service/${code}`

/** Why a question reaches the officer from the model's own question back (choiceView's `officer`), in both modes of Hỏi đáp. */
/** The id of the newest answer of the chat, or null: only it keeps "Chuẩn bị hồ sơ" as the primary button (DESIGN.md section 5). */
export const latestAnswerId = (messages) => messages.findLast((m) => m.role === 'bot' && m.result?.kind === 'answer')?.id ?? null

export const ASK_BACK_REASON = 'Trợ lý hỏi lại, người dân chọn hỏi cán bộ'

/**
 * What the assistant asks back, as a text and its buttons, from a /public/ask result; null for any other result.
 * Each option's `pick` says what the browser sends when it is chosen: a ward code, a district to add to the question, a fact value
 * of the procedure's rules, or (the model's own question, which has no fact id) the label itself as an answer.
 * Every question back also takes a typed reply (`freeText`), for a case no button covers; the question for the old ward's name
 * (`ask-ward`) has no buttons at all.
 */
export function choiceView(r) {
  if (r?.kind === 'clarify') {
    const fromRule = r.source === 'rule'
    const pick = fromRule ? (o) => ({ fact: r.fact, value: o.value }) : (o) => ({ answer: o.label })
    // A rule's options cover every case; the model's may all miss, so its question also offers the officer.
    return { text: r.text, options: r.options.map((o) => ({ key: o.value, label: o.label, pick: pick(o) })), officer: !fromRule, freeText: true }
  }
  if (r?.kind === 'choose-ward') {
    return { text: r.text, options: r.candidates.map((c) => ({ key: c.code, label: c.name, isDefault: Boolean(c.isDefault), pick: { wardCode: c.code } })), freeText: true }
  }
  if (r?.kind === 'ask-district') {
    return {
      text: r.text,
      options: [
        ...r.districts.map((d) => ({ key: `d-${d}`, label: d, pick: { district: d } })),
        ...(r.newCandidates ?? []).map((c) => ({ key: c.code, label: c.name, pick: { wardCode: c.code } })),
      ],
      freeText: true,
    }
  }
  if (r?.kind === 'ask-ward') return { text: r.text, options: [], freeText: true }
  return null
}

const WARD_QUESTIONS = new Set(['ask-district', 'choose-ward', 'ask-ward'])

// The district question waits for a district, so a bare number there is one ("5" for Quận 5). A ward is added as typed: it may
// be a xã or a thị trấn, and the server tries the kind words itself on `wardReply`.
const districtReply = (text, kind) => (kind === 'ask-district' && /^\d+$/.test(text) ? `Quận ${text}` : text)

/**
 * The next /public/ask body after the person picked an option of message `m` (m keeps what its own request carried), or typed a
 * reply (`pick.text`). A rule's fact joins `facts` and the procedure is kept; the model's own question, and a typed reply, are
 * answered by adding the words to the question. Every pick that asks back again counts one round, so the assistant stops asking
 * after the server's limit; a ward or district does not.
 * A reply to a ward question says so (`replyTo: 'ward'`), so the server reads "không nhớ" as the answer it is; a typed one also
 * goes alone as `wardReply`, for the server to read as a place name. A greeting, and "không nhớ" to a ward question, go on their
 * own: the server answers them itself, and the old question would hide them.
 */
export function followUp(m, pick, result) {
  // The server takes at most MAX_QUESTION characters; when the added words do not fit, the start of the question gives way.
  const joined = (extra) => `${m.question} ${extra}`.slice(-MAX_QUESTION)
  const ward = WARD_QUESTIONS.has(result?.kind)
  const base = { question: m.question, history: m.history, wardCode: m.wardCode, serviceCode: m.serviceCode, facts: m.facts, clarifyRounds: m.clarifyRounds ?? 0, ...(ward && { replyTo: 'ward' }) }
  const round = base.clarifyRounds + 1
  // The server reads a ward or district picked after a typed ward reply against that reply, so it goes along.
  const typed = ward && m.wardReply ? { wardReply: m.wardReply } : {}
  if (pick.wardCode) return { ...base, ...typed, wardCode: pick.wardCode }
  if (pick.district) return { ...base, ...typed, question: joined(pick.district) }
  if (pick.fact) return { ...base, facts: { ...m.facts, [pick.fact]: pick.value }, serviceCode: result.serviceCode ?? m.serviceCode, clarifyRounds: round }
  if (typeof pick.text === 'string') {
    const text = pick.text.trim()
    if (isGreeting(text) || (ward && isDontKnow(text))) return { ...base, question: text }
    // A district typed after a typed ward joins the question; the ward stays the reply.
    if (ward) return { ...base, question: joined(districtReply(text, result.kind)), wardReply: result.kind === 'ask-district' && m.wardReply ? m.wardReply : text }
    return { ...base, question: joined(text), serviceCode: result?.serviceCode ?? m.serviceCode, clarifyRounds: round }
  }
  return { ...base, question: joined(pick.answer), clarifyRounds: round }
}

// Two to four questions to tap, from the server's suggestions ({ question, source }); a blank or repeated one is dropped.
function suggestedQuestions(list) {
  const out = []
  for (const s of Array.isArray(list) ? list : []) {
    const q = typeof s?.question === 'string' ? s.question.trim() : ''
    if (q && !out.includes(q)) out.push(q)
  }
  return out.slice(0, 4)
}

// Only an address inside the site: the links of a reply open pages of VNeGov, never another site.
const pageLinks = (list) => (Array.isArray(list) ? list : [])
  .filter((l) => typeof l?.label === 'string' && l.label.trim() && typeof l.href === 'string' && /^\/(?!\/)/.test(l.href))
  .map((l) => ({ label: l.label.trim(), href: l.href }))

/**
 * What the page draws for a reply that is neither an answer nor a question back, from a /public/ask result; null for those.
 * A greeting and the way out of a ward question ("không nhớ", `ward-help`) are one card: a sentence, questions to tap and links.
 * No basis is its sentence, the general note when there is one, and questions to tap. An older reply has none of the extras.
 */
export function replyView(r) {
  if (r?.kind === 'greeting' || r?.kind === 'ward-help') {
    return { kind: 'greeting', text: r.text, suggestions: suggestedQuestions(r.suggestions), links: pageLinks(r.links) }
  }
  if (r?.kind === 'no-basis') {
    const note = typeof r.note === 'string' && r.note.trim() ? r.note.trim() : null
    return { kind: 'no-basis', text: r.text, suggestions: suggestedQuestions(r.suggestions), note }
  }
  return null
}
