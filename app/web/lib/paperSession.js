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
export const GIAY_KEY = 'vnegov.giay'
export const PHIEU_KEY = 'vnegov.phieu'
export const HOI_KEY = 'vnegov.hoi'
export const FILE_KEY = 'vnegov.ho-so'
// The sources of the papers confirmed before the last «Cuộc hỏi mới»: they stay for the sheet, not for the new chat's questions.
export const BEFORE_KEY = 'vnegov.giay-truoc'

const MAX_PAPERS = 10
const MAX_VALUE = 200
const MAX_NAME = 120 // a generic paper's printed title and labels, as the server caps them
const MAX_LABEL = 80
const GENERIC = 'giay-to-khac'
const MAX_KEYS = 30 // the most keys POST /public/forms/:code/prefill accepts
const MAX_PROCEDURES = 5
const SERVICE_CODE = /^\d\.\d{6}$/
const WARD_CODE = /^\d{5}$/

// Values read from a paper live only in this tab's sessionStorage. They reach the server only in the body of a call that needs them,
// and are stored nowhere there: the prefilled declaration form, a follow-up question (earlierPapers, with the papers of the page:
// paperTurn.pagePapers) and the checks of a later turn of photos (earlierPapers). confirmed() hands the server the types and sources without them.
function load(storage) {
  try {
    const papers = JSON.parse(storage?.getItem(GIAY_KEY))
    return Array.isArray(papers) ? papers : []
  } catch {
    return []
  }
}

function save(papers, storage) {
  try {
    storage?.setItem(GIAY_KEY, JSON.stringify(papers))
  } catch { /* private mode or full: the form is simply not prefilled */ }
}

const printed = (text, max) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, max).trim() : '')

// A generic paper's field means nothing without its printed label, so one without it is dropped.
const cleanFields = (fields, generic) => (Array.isArray(fields) ? fields : [])
  .filter((f) => typeof f?.id === 'string' && typeof f.value === 'string' && f.value.trim() && (!generic || printed(f.label, MAX_LABEL)))
  .map((f) => ({ id: f.id, ...(generic && { label: printed(f.label, MAX_LABEL) }), value: f.value.trim().slice(0, MAX_VALUE) }))

export const isGeneric = (p) => p.docType === GENERIC

/**
 * Remembers one confirmed paper; a second paper of the same type replaces the first. A declaration form is kept as `to-khai`,
 * the name of its row on the sheet, with `form`, the code of the procedure it was read as, so a follow-up question can name it.
 * Generic papers (giay-to-khac) share one type while being different papers, so one replaces only the paper of its own photo,
 * and keeps its printed title (`name`) and labels.
 */
export function addPaper({ docType, source, fields = [], form, name }, storage = globalThis.sessionStorage) {
  const generic = docType === GENERIC
  const kept = load(storage).filter((p) => (generic ? !(isGeneric(p) && p.source === source) : p.docType !== docType))
  const code = docType === 'to-khai' && SERVICE_CODE.test(form ?? '') ? { form } : {}
  const title = generic ? { name: printed(name, MAX_NAME) || 'Giấy tờ khác' } : printed(name, MAX_NAME) ? { name: printed(name, MAX_NAME) } : {}
  save([...kept, { docType, source, ...code, ...title, fields: cleanFields(fields, generic) }].slice(-MAX_PAPERS), storage)
}

// The type a confirmed paper was read as; null for a form kept without its code.
const readAs = (p) => (p.docType !== 'to-khai' ? p.docType : SERVICE_CODE.test(p.form ?? '') ? `to-khai-${p.form}` : null)

/**
 * The confirmed papers as POST /public/papers/reply takes them from before the turn (source, type, fields, a generic paper's title), so a paper of this
 * turn is checked against them too. A form goes back under the type it was read as; a form kept without its code is left out.
 */
export const earlierPapers = (storage = globalThis.sessionStorage) => load(storage).flatMap((p) => {
  const docType = readAs(p)
  return docType ? [{ source: p.source, docType, ...(isGeneric(p) && { name: p.name }), fields: p.fields }] : []
})

/** Marks every paper confirmed so far as belonging to an earlier chat: «Cuộc hỏi mới» calls it. */
export function markNewConversation(storage = globalThis.sessionStorage) {
  try {
    storage?.setItem(BEFORE_KEY, JSON.stringify(load(storage).map((p) => p.source)))
  } catch { /* blocked storage: the new chat simply sees the earlier papers */ }
}

function before(storage) {
  try {
    const sources = JSON.parse(storage?.getItem(BEFORE_KEY))
    return new Set(Array.isArray(sources) ? sources : [])
  } catch {
    return new Set()
  }
}

/** The confirmed papers a question of this chat carries: those of earlier chats stay out, so the model never reads them into a new matter. */
export const papersForAsk = (storage = globalThis.sessionStorage) => {
  const old = before(storage)
  return earlierPapers(storage).filter((p) => !old.has(p.source))
}

/** The printed title kept for a confirmed paper of any type, or null. */
export const paperTitle = (source, storage = globalThis.sessionStorage) => load(storage).find((p) => p.source === source)?.name ?? null

/** The printed title of the generic paper confirmed from `source`, for the sheet, which knows only its type; null for any other. */
export const genericName = (source, storage = globalThis.sessionStorage) => load(storage).find((p) => isGeneric(p) && p.source === source)?.name ?? null

/** The sheet's papers not asked for (checklist extraPapers), a generic one under the title this tab kept for it. */
export const namedExtras = (extraPapers, storage = globalThis.sessionStorage) => (Array.isArray(extraPapers) ? extraPapers : [])
  .map((p) => (p.docType === GENERIC ? { ...p, name: genericName(p.source, storage) ?? p.name } : p))

/** What POST /public/checklists may receive: type and source only, never a value. */
export const confirmed = (storage = globalThis.sessionStorage) => load(storage).map(({ docType, source }) => ({ docType, source }))

/** The source label of the next photo: anh-1, anh-2... */
export const nextSource = (storage = globalThis.sessionStorage) => `anh-${load(storage).filter((p) => /^anh-\d+$/.test(p.source)).length + 1}`

// The papers whose fields can fill the declaration form: a generic paper's ids are the server's f1, f2..., never a form's.
const fillable = (storage) => load(storage).filter((p) => !isGeneric(p))

/** Ids of every field read so far: the declaration form takes the ones it knows. */
export const fieldIds = (storage = globalThis.sessionStorage) => [...new Set(fillable(storage).flatMap((p) => p.fields.map((f) => f.id)))]

// The applicant of a declaration form is the holder of an identity paper: a child's birth certificate confirmed first must not
// give the form its ID number or name. Other papers keep the order they were confirmed in.
const IDENTITY_FIRST = ['can-cuoc', 'ho-chieu']
const rank = (p) => (IDENTITY_FIRST.includes(p.docType) ? IDENTITY_FIRST.indexOf(p.docType) : IDENTITY_FIRST.length)

/** The papers whose fields can fill a declaration, in the order they are asked for a value: identity papers first, no generic paper. */
export const formPapers = (papers) => papers.filter((p) => !isGeneric(p)).sort((a, b) => rank(a) - rank(b))

// A requested field id takes the value of the căn cước, then the passport, then the first other paper that has that id, and
// every field is also offered as `docType.field` for layouts that name the paper (can-cuoc.holderName).
function allValues(ids, storage) {
  const papers = fillable(storage)
  const ordered = formPapers(papers)
  const values = {}
  for (const id of ids) {
    const hit = ordered.flatMap((p) => p.fields).find((f) => f.id === id)
    if (hit) values[id] = hit.value
  }
  for (const p of papers) for (const f of p.fields) values[`${p.docType}.${f.id}`] = f.value
  return values
}

/**
 * Whether a confirmed value lands in the form: `formFields` are the field ids of the sheet's form (the checklist's formFields).
 * A paper whose fields the form does not use (a divorce decision for the 1.004873 form) still leaves the form blank.
 */
export const fillsForm = (formFields, storage = globalThis.sessionStorage) => Object.keys(formBody(formFields, storage)).length > 0

/**
 * The values POST /public/forms/:code/prefill needs: only those of the form's own fields, so no other read value leaves the tab.
 * The form's fields are picked before the MAX_KEYS cap, so papers with many fields cannot push one of them out.
 */
export function formBody(formFields, storage = globalThis.sessionStorage) {
  const values = allValues(fieldIds(storage), storage)
  const fields = Array.isArray(formFields) ? formFields : []
  return Object.fromEntries(fields.filter((f) => values[f]).map((f) => [f, values[f]]).slice(0, MAX_KEYS))
}

function loadConversations(storage) {
  try {
    const all = JSON.parse(storage?.getItem(HOI_KEY))
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {}
  } catch {
    return {}
  }
}

// Option values only (a rule's answer such as "da-ket-hon": true), never a value read from a paper.
const cleanAnswers = (facts) => Object.fromEntries(Object.entries(facts && typeof facts === 'object' ? facts : {})
  .filter(([k, v]) => /^[\w.-]{1,40}$/.test(k) && (typeof v === 'boolean' || typeof v === 'number' || (typeof v === 'string' && v.length <= 100)))
  .slice(0, MAX_KEYS))

/**
 * Remembers what the conversation in Hỏi đáp settled for a procedure (its ward and the answers to the assistant's questions), so the
 * sheet for that procedure starts from them. Lives in this tab's sessionStorage only.
 */
export function rememberConversation({ serviceCode, wardCode, facts }, storage = globalThis.sessionStorage) {
  if (!SERVICE_CODE.test(serviceCode ?? '')) return
  const all = loadConversations(storage)
  const ward = WARD_CODE.test(wardCode ?? '') ? wardCode : all[serviceCode]?.wardCode
  const others = Object.entries(all).filter(([code]) => code !== serviceCode)
  const kept = [...others, [serviceCode, { ...(ward && { wardCode: ward }), facts: cleanAnswers(facts) }]].slice(-MAX_PROCEDURES)
  try {
    storage?.setItem(HOI_KEY, JSON.stringify(Object.fromEntries(kept)))
  } catch { /* private mode or full: the sheet then lists what may be needed */ }
}

/** Whether the conversation memo holds anything: a tab with only this still has something of the person's to clear. */
export const hasConversations = (storage = globalThis.sessionStorage) => Object.keys(loadConversations(storage)).length > 0

/** { wardCode?, facts } the conversation settled for the procedure; facts is empty when it settled nothing. */
export function conversationFor(serviceCode, storage = globalThis.sessionStorage) {
  const hit = loadConversations(storage)[serviceCode]
  return { ...(WARD_CODE.test(hit?.wardCode ?? '') && { wardCode: hit.wardCode }), facts: cleanAnswers(hit?.facts) }
}

/** The body of POST /public/checklists: the conversation's answers and ward, and the papers confirmed so far (types and sources, no values). */
export function checklistBody(serviceCode, storage = globalThis.sessionStorage) {
  return { serviceCode, ...conversationFor(serviceCode, storage), confirmed: confirmed(storage) }
}

/** The body of a call that makes or updates a sheet: the checklist request plus the papers with their values, which the server checks and does not keep. */
export const sheetBody = (serviceCode, storage = globalThis.sessionStorage) => ({ ...checklistBody(serviceCode, storage), papers: earlierPapers(storage) })

// { [serviceCode]: code }, oldest procedure first. A memo of the earlier shape (an object holding serviceCode and code) has no
// procedure-code keys, so it reads as empty.
function loadSheets(storage) {
  try {
    const memo = JSON.parse(storage?.getItem(PHIEU_KEY))
    if (!memo || typeof memo !== 'object' || Array.isArray(memo)) return {}
    return Object.fromEntries(Object.entries(memo).filter(([service, code]) => SERVICE_CODE.test(service) && typeof code === 'string'))
  } catch {
    return {}
  }
}

/** Remembers the code of the sheet this tab made for a procedure, so reopening the page updates it instead of making another. Keeps the last five procedures. */
export function rememberSheet({ serviceCode, code }, storage = globalThis.sessionStorage) {
  if (!SERVICE_CODE.test(serviceCode ?? '') || typeof code !== 'string') return
  const others = Object.entries(loadSheets(storage)).filter(([service]) => service !== serviceCode)
  try {
    storage?.setItem(PHIEU_KEY, JSON.stringify(Object.fromEntries([...others, [serviceCode, code]].slice(-MAX_PROCEDURES))))
  } catch { /* the page simply makes a new sheet next time */ }
}

/** The code of the sheet this tab made for the procedure, whatever papers it holds now (the page updates it); null when none. */
export const rememberedSheet = (serviceCode, storage = globalThis.sessionStorage) => loadSheets(storage)[serviceCode] ?? null

/** Every sheet this tab made, oldest procedure first, as { serviceCode, code }. */
export const rememberedSheets = (storage = globalThis.sessionStorage) => Object.entries(loadSheets(storage)).map(([serviceCode, code]) => ({ serviceCode, code }))

/** The procedure this tab made the sheet `code` for; null for a code it does not remember (a mailed link opened here). */
export const rememberedProcedure = (code, storage = globalThis.sessionStorage) => Object.entries(loadSheets(storage)).find(([, c]) => c === code)?.[0] ?? null

export function clear(storage = globalThis.sessionStorage) {
  try {
    storage?.removeItem(GIAY_KEY)
    storage?.removeItem(PHIEU_KEY)
    storage?.removeItem(HOI_KEY)
    storage?.removeItem(FILE_KEY)
  } catch { /* nothing to clear */ }
}
