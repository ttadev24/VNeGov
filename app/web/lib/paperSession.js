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
export const GIAY_KEY = 'vnegov.giay'
export const PHIEU_KEY = 'vnegov.phieu'
export const HOI_KEY = 'vnegov.hoi'

const MAX_PAPERS = 10
const MAX_VALUE = 200
const MAX_KEYS = 30 // the most keys POST /public/forms/:code/prefill accepts
const MAX_PROCEDURES = 5
const SERVICE_CODE = /^\d\.\d{6}$/
const WARD_CODE = /^\d{5}$/

// Values read from a paper live only in this tab's sessionStorage. They reach the server only in the body of a call that needs them,
// and are stored nowhere there: the prefilled declaration form, a follow-up question (followUpPapers) and the checks of a later
// turn of photos (earlierPapers). confirmed() hands the server the types and sources without them.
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

const cleanFields = (fields) => (Array.isArray(fields) ? fields : [])
  .filter((f) => typeof f?.id === 'string' && typeof f.value === 'string' && f.value.trim())
  .map((f) => ({ id: f.id, value: f.value.trim().slice(0, MAX_VALUE) }))

/**
 * Remembers one confirmed paper; a second paper of the same type replaces the first. A declaration form is kept as `to-khai`,
 * the name of its row on the sheet, with `form`, the code of the procedure it was read as, so a follow-up question can name it.
 */
export function addPaper({ docType, source, fields = [], form }, storage = globalThis.sessionStorage) {
  const kept = load(storage).filter((p) => p.docType !== docType)
  const code = docType === 'to-khai' && SERVICE_CODE.test(form ?? '') ? { form } : {}
  save([...kept, { docType, source, ...code, fields: cleanFields(fields) }].slice(-MAX_PAPERS), storage)
}

/**
 * The confirmed papers as a follow-up question in Hỏi đáp carries them (types and fields): a form goes back under the type it was
 * read as (to-khai-<code>), which is the type /public/ask knows; a form kept without its code is left out.
 */
export const followUpPapers = (storage = globalThis.sessionStorage) => earlierPapers(storage).map(({ docType, fields }) => ({ docType, fields }))

// The type a confirmed paper was read as; null for a form kept without its code.
const readAs = (p) => (p.docType !== 'to-khai' ? p.docType : SERVICE_CODE.test(p.form ?? '') ? `to-khai-${p.form}` : null)

/**
 * The confirmed papers as POST /public/papers/reply takes them from before the turn (source, type and fields), so a paper of this
 * turn is checked against them too. A form goes back under the type it was read as; a form kept without its code is left out.
 */
export const earlierPapers = (storage = globalThis.sessionStorage) => load(storage).flatMap((p) => {
  const docType = readAs(p)
  return docType ? [{ source: p.source, docType, fields: p.fields }] : []
})

/** What POST /public/checklists may receive: type and source only, never a value. */
export const confirmed = (storage = globalThis.sessionStorage) => load(storage).map(({ docType, source }) => ({ docType, source }))

/** The source label of the next photo: anh-1, anh-2... */
export const nextSource = (storage = globalThis.sessionStorage) => `anh-${load(storage).filter((p) => /^anh-\d+$/.test(p.source)).length + 1}`

/** Ids of every field read so far: the declaration form takes the ones it knows. */
export const fieldIds = (storage = globalThis.sessionStorage) => [...new Set(load(storage).flatMap((p) => p.fields.map((f) => f.id)))]

/**
 * The values for the declaration form: a requested field id takes the value of the first paper that has that id, and every
 * field is also offered as `docType.field` for layouts that name the paper (can-cuoc.holderName).
 */
export function valuesFor(ids, storage = globalThis.sessionStorage) {
  const papers = load(storage)
  const values = {}
  for (const id of ids) {
    const hit = papers.flatMap((p) => p.fields).find((f) => f.id === id)
    if (hit) values[id] = hit.value
  }
  for (const p of papers) for (const f of p.fields) values[`${p.docType}.${f.id}`] = f.value
  return Object.fromEntries(Object.entries(values).slice(0, MAX_KEYS))
}

/** What the declaration form would be prefilled with now; empty when no confirmed paper holds a value, so the form is blank. */
export const formValues = (storage = globalThis.sessionStorage) => valuesFor(fieldIds(storage), storage)

/**
 * Whether a confirmed value lands in the form: `formFields` are the field ids of the sheet's form (the checklist's formFields).
 * A paper whose fields the form does not use (a divorce decision for the 1.004873 form) still leaves the form blank.
 */
export const fillsForm = (formFields, storage = globalThis.sessionStorage) => Object.keys(formBody(formFields, storage)).length > 0

/** The values POST /public/forms/:code/prefill needs: only those of the form's own fields, so no other read value leaves the tab. */
export function formBody(formFields, storage = globalThis.sessionStorage) {
  const values = formValues(storage)
  const fields = Array.isArray(formFields) ? formFields : []
  return Object.fromEntries(fields.filter((f) => values[f]).map((f) => [f, values[f]]))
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

/** The procedure this tab made the sheet `code` for; null for a code it does not remember (a mailed link opened here). */
export const rememberedProcedure = (code, storage = globalThis.sessionStorage) => Object.entries(loadSheets(storage)).find(([, c]) => c === code)?.[0] ?? null

export function clear(storage = globalThis.sessionStorage) {
  try {
    storage?.removeItem(GIAY_KEY)
    storage?.removeItem(PHIEU_KEY)
    storage?.removeItem(HOI_KEY)
  } catch { /* nothing to clear */ }
}
