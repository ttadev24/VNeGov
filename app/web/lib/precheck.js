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
import { FILE_KEY, confirmed, conversationFor, earlierPapers, formPapers, isGeneric } from './paperSession.js'

export { FILE_KEY }

const CHAT_KEY = 'chat' // the conversation of Hỏi đáp, as intent.js saves it
const OTHER = 'khac'
// The server refuses a request over these caps (server/precheck.js and the guess and fill routes).
export const MAX_TEXT = 200
const MAX_UNKNOWN_PAPERS = 5
const MAX_PAPER_NAME = 80
const MAX_SAID = 20
const MAX_SAID_LENGTH = 500
const MAX_PROCEDURES = 5
const LAST_STEP = 4
const PAPER_SOURCE = /^(anh-\d{1,2}|tai-xuong)$/
// What the server writes in the place of a name, a number or an address (server/redact.js).
const HIDDEN = '[đã ẩn]'

// A field or question id may be a name every object already has ("constructor"), so only own keys count.
const own = (record, key) => (Object.hasOwn(record, key) ? record[key] : undefined)
const blank = (value) => typeof value !== 'string' || !value.trim()

function without(record, key) {
  const copy = { ...record }
  delete copy[key]
  return copy
}

/**
 * The file of a pre-check as the tab holds it. facts, others and form hold only what the citizen confirmed or typed, which is all
 * that is ever sent; what the AI guessed or filled lives in marks until the citizen confirms it.
 */
export function initial(serviceCode, { facts = {} } = {}) {
  const marks = Object.fromEntries(Object.entries(facts).map(([id, value]) => [id, { state: 'kept', value }]))
  return { serviceCode, step: 1, facts: { ...facts }, others: {}, form: {}, unknownPapers: [], ticked: [], confirmed: [], code: null, marks: { facts: marks, form: {} } }
}

// The one way a question changes (mark null takes the answer away), so facts and others always follow the marks.
function setAnswer(state, id, mark) {
  const facts = without(state.facts, id)
  const others = without(state.others, id)
  const marks = without(state.marks.facts, id)
  if (mark) marks[id] = mark
  if (mark?.state === 'kept') {
    if (mark.value !== OTHER) facts[id] = mark.value
    else if (!blank(mark.other)) others[id] = mark.other
  }
  return { ...state, facts, others, marks: { ...state.marks, facts: marks } }
}

// The same for a cell of the declaration.
function setCell(state, id, mark) {
  const form = without(state.form, id)
  const marks = without(state.marks.form, id)
  if (mark) marks[id] = mark
  if (mark && mark.state !== 'ai' && !blank(mark.value)) form[id] = mark.value
  return { ...state, form, marks: { ...state.marks, form: marks } }
}

// A guess never replaces what the citizen answered.
// A guess the citizen rejected is not shown again for the same value.
function guessed(state, { fact, value, other, quote }) {
  const held = own(state.marks.facts, fact)
  if (held?.state === 'kept' || (held?.state === 'rejected' && held.value === value)) return state
  return setAnswer(state, fact, { state: 'ai', value, ...(other && { other }), ...(quote && { quote }) })
}

// A fill never replaces what the citizen confirmed or typed, and a value from the talk never replaces one read from a paper.
function filled(state, { field, value, source, quote }, from) {
  const held = own(state.marks.form, field)
  if (blank(value) || (held && (held.state !== 'ai' || (held.from === 'giay' && from !== 'giay')))) return state
  return setCell(state, field, { state: 'ai', value, from, ...(source && { source }), ...(quote && { quote }) })
}

// Typing into an empty cell is the citizen's own value; changing a value that was already there is a correction.
function edited(state, field, value) {
  const held = own(state.marks.form, field)
  const typed = !held || (held.state === 'kept' && held.from === 'tu-go')
  return setCell(state, field, { state: typed ? 'kept' : 'edited', value: value.slice(0, MAX_TEXT), from: 'tu-go' })
}

// The papers a stored sheet holds as confirmed: on its rows, and among the extra ones no row takes.
const storedPapers = ({ items, extraPapers }) => [...items, ...extraPapers]
  .filter((p) => PAPER_SOURCE.test(p.source))
  .map(({ docType, source }) => ({ docType, source }))

// A saved file as the server reads it back. All of it was confirmed before it was stored; where a cell came from is not kept.
// The ticks and the stored papers are only on the sheet. An update replaces the stored ticks, and a check keeps nothing, so both
// come back from there.
function loaded(state, { precheck, checklist, code }) {
  const answered = precheck.questions.filter((q) => q.answer !== null)
  const facts = Object.fromEntries(answered.filter((q) => q.other === null).map((q) => [q.id, q.answer]))
  const start = {
    ...initial(state.serviceCode, { facts }),
    step: LAST_STEP,
    code,
    ...(precheck.questionCode && { questionCode: precheck.questionCode }),
    unknownPapers: precheck.unknownPapers,
    ticked: checklist.items.filter((i) => i.source === 'tu-danh-dau').map((i) => i.key),
    confirmed: storedPapers(checklist),
  }
  const withOthers = Object.entries(precheck.others).reduce((s, [id, other]) => setAnswer(s, id, { state: 'kept', value: OTHER, other }), start)
  return Object.entries(precheck.form).reduce((s, [id, value]) => setCell(s, id, { state: 'kept', value, from: 'tu-go' }), withOthers)
}

/** The declaration cells the AI filled that the citizen has not confirmed yet. */
export const waitingCells = (state) => Object.entries(state.marks.form).filter(([, m]) => m?.state === 'ai').map(([id]) => id)

const EMPTY_CELL = 'Tờ khai còn trống ô: '
/** A result line about an empty cell, said of a cell that holds a value waiting for the citizen: it is not empty, it waits. */
export const relabelPending = (issues, pendingIds) => issues.map((i) => (i.kind === 'field' && pendingIds.includes(i.key) && i.text.startsWith(EMPTY_CELL)
  ? { ...i, text: `Tờ khai: ô ${i.text.slice(EMPTY_CELL.length)} đang chờ bạn xác nhận` }
  : i))

/** The check a save leaves on screen: a save answers with the sheet's own read-aloud, so the result's is kept when the body is the one just checked. */
export const afterSave = (res, checked, key) => (res.speech?.result || key !== checked.key ? res : { ...res, speech: checked.res.speech })

export function reduce(state, action) {
  const { type, fact, field } = action
  switch (type) {
    case 'answer':
      return setAnswer(state, fact, { state: 'kept', value: action.value })
    case 'other':
      return setAnswer(state, fact, { state: 'kept', value: OTHER, other: action.text.slice(0, MAX_TEXT) })
    case 'guess':
      return action.guesses.reduce(guessed, state)
    case 'confirmGuess':
    case 'rejectGuess': {
      const mark = own(state.marks.facts, fact)
      if (mark?.state !== 'ai') return state
      return setAnswer(state, fact, { ...mark, state: type === 'confirmGuess' ? 'kept' : 'rejected' })
    }
    case 'asked':
      return { ...state, asked: action.count }
    case 'fill':
      return action.values.reduce((s, v) => filled(s, { source: action.source, ...v }, action.from), state)
    case 'confirmField': {
      const mark = own(state.marks.form, field)
      return mark?.state === 'ai' ? setCell(state, field, { ...mark, state: 'kept' }) : state
    }
    case 'confirmAll':
      return waitingCells(state).reduce((s, id) => setCell(s, id, { ...own(s.marks.form, id), state: 'kept' }), state)
    case 'editField':
      return edited(state, field, action.value)
    case 'clearField':
      return setCell(state, field, null)
    case 'tick':
      return state.ticked.includes(action.key) ? state : { ...state, ticked: [...state.ticked, action.key] }
    case 'untick':
      return { ...state, ticked: state.ticked.filter((key) => key !== action.key) }
    case 'unknownPaper': {
      const name = action.name.trim().slice(0, MAX_PAPER_NAME)
      if (!name) return state
      const rest = state.unknownPapers.filter((p) => p.source !== action.source)
      return { ...state, unknownPapers: [...rest, { source: action.source, name }].slice(-MAX_UNKNOWN_PAPERS) }
    }
    case 'dropUnknown':
      return { ...state, unknownPapers: state.unknownPapers.filter((p) => p.source !== action.source) }
    case 'go':
      return { ...state, step: Math.min(LAST_STEP, Math.max(1, action.step)) }
    case 'saved':
      return { ...state, code: action.code, ...(action.questionCode && { questionCode: action.questionCode }) }
    case 'sent':
      return { ...state, questionCode: action.questionCode }
    case 'loaded':
      return loaded(state, action)
    default:
      return state
  }
}

const sessionOf = (serviceCode) => ({ confirmed: confirmed(), papers: earlierPapers(), wardCode: conversationFor(serviceCode).wardCode })

// As the server merges them: one paper per type, but each generic one is its own paper, kept by photo.
const paperKey = (p) => (isGeneric(p) ? `${p.docType}|${p.source}` : p.docType)
const mergePapers = (stored, held) => [...new Map([...stored, ...held].map((p) => [paperKey(p), p])).values()]

/**
 * The body of a check and of a save: only what the citizen confirmed, with the papers of the tab over those a reopened file stored.
 * A saved file also sends its code, so a check keeps the warnings stored with it; a first save (POST) has no code, and an update
 * (PATCH) takes it from the path and ignores this one. An email is the caller's to add.
 */
export function confirmedBody(state, session = sessionOf(state.serviceCode)) {
  const { code, facts, others, ticked, form, unknownPapers } = state
  const { wardCode, papers } = session
  return { ...(code && { code }), ...(wardCode && { wardCode }), facts, others, confirmed: mergePapers(state.confirmed, session.confirmed), papers, ticked, form, unknownPapers }
}

/** The situation of a body, which is all "Cán bộ Sở sẽ thấy" asks the server to show: no form value, paper value or file code. */
export const previewBody = ({ facts, others, unknownPapers }) => ({ facts, others, unknownPapers })

/** The lines of the preview the citizen can edit: the other cases and the unknown papers, never the listed answers. */
export const editableLines = (lines) => lines.filter((l) => l.kind !== 'fact')

/**
 * The `lines` of POST /public/questions: the text of each box as the citizen reads it, an emptied one left out, and the ids of
 * the listed answers shown, since the saved file may still hold an answer the citizen has withdrawn.
 */
export function officeLines(lines) {
  const filled = editableLines(lines).map((l) => ({ ...l, text: l.text.trim() })).filter((l) => l.text)
  return {
    facts: lines.filter((l) => l.kind === 'fact').map((l) => l.id),
    others: Object.fromEntries(filled.filter((l) => l.kind === 'other').map((l) => [l.id, l.text])),
    papers: filled.filter((l) => l.kind === 'paper').map((l) => l.text),
  }
}

/**
 * Why the lines cannot be sent; '' when they can. With every box empty the server would write the unknown papers in words the
 * citizen did not see, and it cuts a line over the cap, so neither is sent.
 */
export function officeProblem(lines) {
  const texts = editableLines(lines).map((l) => l.text.trim()).filter(Boolean)
  if (!texts.length) return 'Hãy mô tả điều bạn muốn hỏi cán bộ'
  return texts.some((t) => t.length > MAX_TEXT) ? `Mỗi ô tối đa ${MAX_TEXT} ký tự. Hãy rút gọn ô dài hơn.` : ''
}

/** A line cut into its plain and hidden parts, in order, so a box can mark the hidden ones. */
export const maskedParts = (text) => text.split(HIDDEN)
  .flatMap((part, i) => [...(i ? [{ text: HIDDEN, hidden: true }] : []), { text: part, hidden: false }])
  .filter((p) => p.text)

// A choice the declaration does not offer would make the server refuse the whole file.
const fits = (field, value) => !blank(value) && (field.type !== 'choice' || field.options.includes(value))

/** What the confirmed papers say for the fields of the declaration: a field takes the paper field of the same id. typeNames: Map of paper type to name. */
export function fromPapers(fields, papers, typeNames) {
  const ordered = formPapers(papers)
  return fields.flatMap((field) => {
    for (const paper of ordered) {
      const hit = paper.fields.find((f) => f.id === field.id && fits(field, f.value))
      if (hit) return [{ field: field.id, value: hit.value, source: typeNames.get(paper.docType) ?? 'giấy đã đọc' }]
    }
    return []
  })
}

/** The name of each paper type of the checklist, for the cells a paper fills: Map of docType to name. */
export const paperTypeNames = (checklist) => new Map(checklist.items.filter((i) => i.docType).map((i) => [i.docType, i.title ?? i.name]))

/**
 * A new file: what this tab remembers (or an empty file), the answers Hỏi đáp settled for the procedure, and the cells of the papers
 * confirmed there. `first` is the page's first check ({ checklist, precheck }); `said` the facts of Hỏi đáp; `papers` the confirmed papers.
 */
export function startFile(serviceCode, { first, recalled = null, said = {}, papers = [] }) {
  const answered = first.precheck.questions.reduce((s, q) => {
    const value = said[q.id]
    return !Object.hasOwn(s.marks.facts, q.id) && q.options.some((o) => o.value === value) ? reduce(s, { type: 'answer', fact: q.id, value }) : s
  }, recalled ?? initial(serviceCode))
  return reduce(answered, { type: 'fill', from: 'giay', values: fromPapers(first.precheck.fields, papers, paperTypeNames(first.checklist)) })
}

const cellState = (mark) => (!mark || blank(mark.value) ? 'empty' : mark.state)

function noteOf(mark) {
  if (mark.state === 'edited') return 'đã sửa'
  if (mark.from === 'giay') return mark.source ? `từ ${mark.source}` : ''
  return mark.from === 'loi-ke' ? 'từ câu hỏi của bạn' : ''
}

export function sheetRows(fields, state) {
  return fields.map(({ id, label }) => {
    const mark = own(state.marks.form, id)
    const status = cellState(mark)
    return { id, label, value: mark?.value ?? '', state: status, note: status === 'empty' ? '' : noteOf(mark) }
  })
}

/** The answered questions as lines of the sheet, in the shape of sheetRows: the line of an answer is ticked once the citizen has confirmed it. */
export function answerRows(questions, state) {
  return questions.map(({ id, question, options }) => {
    const mark = own(state.marks.facts, id)
    const value = mark?.state === 'rejected' ? '' : mark?.value === OTHER ? (blank(mark.other) ? '' : `Trường hợp khác: ${mark.other}`) : options.find((o) => o.value === mark?.value)?.label ?? ''
    return { id: `q:${id}`, label: question, value, state: value ? mark.state : 'empty', note: '' }
  })
}

export const leftCount = (fields, state) => fields.filter((f) => f.required && !own(state.form, f.id)).length

const CELL_SAID = { empty: 'đang trống', ai: 'đã điền, chờ bạn xác nhận', kept: 'đã xác nhận', edited: 'đã sửa' }
const ANSWER_SAID = { empty: 'chưa trả lời', ai: 'đã đoán, chờ bạn xác nhận', kept: 'đã trả lời' }

const answerState = (mark) => (!mark || mark.state === 'rejected' || (mark.value === OTHER && mark.state === 'kept' && blank(mark.other)) ? 'empty' : mark.state)

/** One short sentence for the status region when cells or answers changed state between two states; null when none did. */
export function statusLine(before, after, fields, questions) {
  const changes = (items, key, stateOf, sentence) => items.flatMap((item) => {
    const now = stateOf(own(after.marks[key], item.id))
    return stateOf(own(before.marks[key], item.id)) === now ? [] : [sentence(item, now)]
  })
  const said = [
    ...changes(fields, 'form', cellState, (f, now) => `Ô ${f.label}: ${CELL_SAID[now]}`),
    ...changes(questions, 'facts', answerState, (q, now) => `Câu «${q.question}»: ${ANSWER_SAID[now]}`),
  ]
  if (said.length > 1) return `${said.length} mục vừa thay đổi`
  return said[0] ?? null
}

/** The sentence of the check seal, the same as the server's resultText. */
export function sealText({ outcome, missing }) {
  const text = outcome === 'du' ? 'Đủ điều kiện theo căn cứ hiện có' : outcome === 'thieu' ? `Còn thiếu ${missing.length} việc` : 'Chưa đủ căn cứ'
  return `Kết quả kiểm trước: ${text}`
}

function readJson(key, storage) {
  try {
    return JSON.parse(storage?.getItem(key) ?? null)
  } catch {
    return null
  }
}

/** What the citizen typed or said in Hỏi đáp in this tab, newest last: not a tapped choice, and nothing for a photo sent without words. */
export function saidInSession(storage = globalThis.sessionStorage) {
  const messages = readJson(CHAT_KEY, storage)
  if (!Array.isArray(messages)) return []
  return messages
    .filter((m) => m?.role === 'user' && !m.choice && !blank(m.text))
    .map((m) => m.text.trim().slice(0, MAX_SAID_LENGTH))
    .slice(-MAX_SAID)
}

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

function loadFiles(storage) {
  const all = readJson(FILE_KEY, storage)
  return isRecord(all) ? all : {}
}

/** Keeps the file of a procedure in this tab, so a reload does not lose it. Keeps the last five procedures. */
export function remember(state, storage = globalThis.sessionStorage) {
  const others = Object.entries(loadFiles(storage)).filter(([code]) => code !== state.serviceCode)
  try {
    storage?.setItem(FILE_KEY, JSON.stringify(Object.fromEntries([...others, [state.serviceCode, state]].slice(-MAX_PROCEDURES))))
  } catch { /* private mode or full: a reload starts the file again */ }
}

const isState = (s, serviceCode) => s?.serviceCode === serviceCode && [s.facts, s.others, s.form, s.marks?.facts, s.marks?.form].every(isRecord) &&
  [s.unknownPapers, s.ticked, s.confirmed].every(Array.isArray)

export function recall(serviceCode, storage = globalThis.sessionStorage) {
  const state = own(loadFiles(storage), serviceCode)
  return isState(state, serviceCode) ? state : null
}

// Without a type to go by, a warning belongs to the card whose title starts with the same two words.
const head = (text) => text.toLowerCase().split(/[\s/]+/).slice(0, 2).join(' ')
const typed = (issue) => Array.isArray(issue.papers) && issue.papers.length > 0

/**
 * The warnings of the sheet shown on each card, and the ones no card takes. A warning that names paper types goes to the cards of
 * those types only; one that names none goes to the card whose title starts with the same two words.
 */
export function issuesByCard(items, issues) {
  const takes = (item, issue) => (typed(issue) ? Boolean(item.docType) && issue.papers.includes(item.docType) : issue.text.toLowerCase().includes(head(item.title ?? item.name)))
  return { of: (item) => issues.filter((i) => takes(item, i)), homeless: issues.filter((i) => !items.some((item) => takes(item, i))) }
}
