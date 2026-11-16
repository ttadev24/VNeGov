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
import { procedureCandidates } from './paperChecks.js'
import { DOC_TYPES, FORM_PREFIX, GENERIC, inSentence } from './paperCatalog.js'
import { redact } from './redact.js'

// Questions about the papers in the chat that the corpus cannot answer, so the server answers them from the paper and the
// catalogue. They are read on the text folded to lower case without marks, so "giay nay con han ko" counts as well; a
// word folded into another ("đổi" and "đời") can only make the server step aside, never answer a question it was not asked.
export const fold = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').replaceAll('Đ', 'D').toLowerCase()

const VALIDITY = /hieu luc|het han|con han|han (su dung|dung)|co gia tri (den|toi)|con gia tri|con (dung|su dung|xai) duoc/
const PROCEDURE = /(dung|lam|nop) (duoc )?(cho |vao )?(thu tuc|viec) (gi|nao)|(dung|de) (de )?lam gi|dung (vao|cho) viec gi|can cho thu tuc nao/
// "How do I renew it" is a procedure question for the grounded path, even when it says the paper has run out.
const HOW_TO = /lam lai|cap lai|cap doi|(^|[^a-z0-9])doi([^a-z0-9]|$)|gia han|o dau|the nao|lam sao|(^|[^a-z0-9])cach([^a-z0-9]|$)|phai lam gi/
// "This paper", "my papers", "it": a reference to the papers in view. A bare "của tôi" is not one ("tạm trú của tôi").
const DEICTIC = /(^|[^a-z0-9])((giay( to)?|bang|the|so|to khai|van ban|ho chieu|can cuoc)( nay| do| cua toi)|no)([^a-z0-9]|$)/

// What citizens call each catalogue type, folded, besides the catalogue's own names.
const ALIASES = {
  'can-cuoc': ['cccd', 'cmnd', 'chung minh nhan dan', 'chung minh thu', 'the can cuoc'],
  'giay-phep-lai-xe': ['bang lai', 'gplx'],
  'ho-chieu': ['passport'],
  'van-bang': ['bang tot nghiep', 'bang dai hoc', 'bang cap'],
  'the-bao-hiem-y-te': ['bhyt', 'the bao hiem'],
  'so-ho-khau': ['ho khau'],
  'giay-khai-sinh': ['khai sinh'],
  'giay-chung-nhan-ket-hon': ['giay ket hon', 'giay dang ky ket hon'],
  'xac-nhan-hon-nhan-cu': ['xac nhan tinh trang hon nhan', 'giay doc than', 'xac nhan doc than'],
  'xac-nhan-cu-tru': ['xac nhan cu tru'],
  'quyet-dinh-ly-hon': ['ban an ly hon'],
  'giay-chung-tu': ['trich luc khai tu'],
  'van-ban-uy-quyen': ['giay uy quyen'],
  'giay-chung-nhan-quyen-su-dung-dat': ['so do', 'so hong'],
  'to-khai': ['to khai'],
}
// The catalogue's names, split at "/" and without a bracket ("Sổ hộ khẩu (mẫu cũ)"), plus the aliases above.
const NAMES = Object.fromEntries([...DOC_TYPES.map((t) => t.code), 'to-khai'].map((code) => {
  const own = (DOC_TYPES.find((t) => t.code === code)?.name ?? '').replace(/\(.*?\)/g, '').split('/').map((n) => fold(n).trim()).filter(Boolean)
  return [code, [...new Set([...own, ...(ALIASES[code] ?? [])])]]
}))
const NAME_MIN = 4

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const says = (q, phrase) => phrase.length >= NAME_MIN && new RegExp(`(^|[^a-z0-9])${escapeRe(phrase)}([^a-z0-9]|$)`).test(q)
const kind = (p) => (p.docType.startsWith(FORM_PREFIX) ? 'to-khai' : p.docType)

export const asksValidity = (question) => VALIDITY.test(fold(question))
export const asksProcedure = (question) => PROCEDURE.test(fold(question))
export const asksHowTo = (question) => HOW_TO.test(fold(question))

/**
 * The papers riding along ({ name, docType }) a question is about. A question that names a kind of paper is about the papers of
 * that kind on the page, and about none when none is there ("Giấy xác nhận tình trạng hôn nhân của tôi…" with only a căn cước).
 * Otherwise a reference ("giấy này", "giấy tờ của tôi", "nó") points at all of them, and so does `withPhotos`: the words sent
 * with the photos are about them. Anything else ("Luật này có hiệu lực…", "Mã định danh dùng để làm gì") is about none.
 */
export function paperTargets(question, papers, { withPhotos = false } = {}) {
  if (!papers.length) return []
  const q = fold(question)
  const kinds = new Set(Object.entries(NAMES).filter(([, names]) => names.some((n) => says(q, n))).map(([code]) => code))
  const titled = papers.filter((p) => p.docType === GENERIC.code && says(q, fold(p.name).trim()))
  if (kinds.size || titled.length) return papers.filter((p) => kinds.has(kind(p)) || titled.includes(p))
  return withPhotos || DEICTIC.test(q) ? papers : []
}

const NONE_LEAD = 'Bạn cho biết nơi đang yêu cầu giấy này để tôi tìm thủ tục phù hợp.'

/**
 * The server's answer to "what is this paper for": per paper ({ name, docType }), the published procedures (JSON-LD) that ask for
 * it, from procedureCandidates. Returns { text, codes }, codes being every procedure named, so a single one can be the answer's.
 * A generic paper's printed title comes from the browser: a number in it is hidden.
 */
export function procedureAnswer(papers, services) {
  const codes = []
  let none = false
  const lines = papers.map((p) => {
    const name = redact(p.name)
    const found = procedureCandidates([p], services)
    if (!found.length) {
      none = true
      return `Chưa thủ tục nào đang có trên hệ thống yêu cầu ${name}.`
    }
    for (const f of found) if (!codes.includes(f.code)) codes.push(f.code)
    return `Trong các thủ tục đang có, ${name} được yêu cầu khi làm: ${found.map((f) => inSentence(f.name)).join('; ')}.`
  })
  return { text: [...lines, ...(none ? [NONE_LEAD] : [])].join(' '), codes }
}
