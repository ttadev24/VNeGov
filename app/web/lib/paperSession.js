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

const MAX_PAPERS = 10
const MAX_VALUE = 200
const MAX_KEYS = 30 // the most keys POST /public/forms/:code/prefill accepts

// Values read from a paper live only in this tab's sessionStorage, for the prefilled declaration form. They never reach the server
// except in the body of that one call, and confirmed() hands the server the types and sources without them.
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

/** Remembers one confirmed paper; a second paper of the same type replaces the first. */
export function addPaper({ docType, source, fields = [] }, storage = globalThis.sessionStorage) {
  const kept = load(storage).filter((p) => p.docType !== docType)
  save([...kept, { docType, source, fields: cleanFields(fields) }].slice(-MAX_PAPERS), storage)
}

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

/** Remembers the sheet this tab made for a procedure and the papers it held, so reopening the page does not make another. */
export function rememberSheet({ serviceCode, code }, storage = globalThis.sessionStorage) {
  try {
    storage?.setItem(PHIEU_KEY, JSON.stringify({ serviceCode, code, confirmed: confirmed(storage) }))
  } catch { /* the page simply makes a new sheet next time */ }
}

/** The code of the sheet made earlier in this tab for the same procedure with the same papers; null when anything differs. */
export function rememberedSheet(serviceCode, storage = globalThis.sessionStorage) {
  try {
    const memo = JSON.parse(storage?.getItem(PHIEU_KEY))
    const same = memo?.serviceCode === serviceCode && typeof memo.code === 'string' && JSON.stringify(memo.confirmed) === JSON.stringify(confirmed(storage))
    return same ? memo.code : null
  } catch {
    return null
  }
}

export function clear(storage = globalThis.sessionStorage) {
  try {
    storage?.removeItem(GIAY_KEY)
    storage?.removeItem(PHIEU_KEY)
  } catch { /* nothing to clear */ }
}
