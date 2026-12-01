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
import { procedureCandidates } from './paperChecks.js'
import { DOC_TYPES, FORM_PREFIX, GENERIC, inSentence } from './paperCatalog.js'
import { redact } from './redact.js'

// Questions about the papers in the chat that the corpus cannot answer, so the server answers them from the paper and the
// catalogue. The intent words are read on the text folded to lower case without marks, so "giay nay con han ko" counts as well.
// What the question points at is read on the accented text when it has marks: folded, "bảng" reads as "bằng", "nợ" as "nó"
// and "thế này" as "thẻ này", and the server would answer a question about something else from the paper.
export const fold = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').replaceAll('Đ', 'D').toLowerCase()

const VALIDITY = /hieu luc|het han|con han|han (su dung|dung)|co gia tri (den|toi)|con gia tri|con (dung|su dung|xai) duoc/
const PROCEDURE = /(dung|lam|nop) (duoc )?(cho |vao )?(thu tuc|viec) (gi|nao)|(dung|de) (de )?lam gi|dung (vao|cho) viec gi|can cho thu tuc nao/
// "How do I renew it" is a procedure question for the grounded path, even when it says the paper has run out.
const HOW_TO = /lam lai|cap lai|cap doi|(^|[^a-z0-9])doi([^a-z0-9]|$)|gia han|o dau|the nao|lam sao|(^|[^a-z0-9])cach([^a-z0-9]|$)|phai lam gi/

// A phrase as a whole word: letter lookarounds on the accented text, ASCII ones on the folded text.
const word = (source, accented) => (accented ? `(?<!\\p{L})(?:${source})(?!\\p{L})` : `(?<![a-z0-9])(?:${source})(?![a-z0-9])`)
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// "This paper", "my papers", "it": a reference to the papers in view. A bare "của tôi" is not one ("tạm trú của tôi"). Without
// marks only the words that fold into no other common word stay: "the", "so" and "no" are also "thế", "số" and "nợ".
const DEICTIC = {
  accented: new RegExp(word('(giấy( tờ)?|bằng|thẻ|sổ|tờ khai|hộ chiếu|căn cước)( này| đó| của tôi)|nó', true), 'u'),
  folded: new RegExp(word('(giay( to)?|bang|to khai|ho chieu|can cuoc)( nay| do| cua toi)', false)),
}
// A question about one of these is not about a paper, even when it was sent with photos. "thủ tục gì" asks what a paper is for.
const SUBJECT = {
  accented: new RegExp(word('luật|nghị định|thông tư|quyết định|văn bản|hồ sơ|thẻ tạm trú|thủ tục(?! (gì|nào))', true), 'u'),
  folded: new RegExp(word('luat|nghi dinh|thong tu|quyet dinh|van ban|ho so|the tam tru|thu tuc(?! (gi|nao))', false)),
}

// What citizens call each catalogue type, besides the catalogue's own names.
const ALIASES = {
  'can-cuoc': ['cccd', 'cmnd', 'chứng minh nhân dân', 'chứng minh thư', 'thẻ căn cước'],
  'giay-phep-lai-xe': ['bằng lái', 'gplx'],
  'ho-chieu': ['passport'],
  'van-bang': ['bằng tốt nghiệp', 'bằng đại học', 'bằng cấp'],
  'the-bao-hiem-y-te': ['bhyt', 'thẻ bảo hiểm'],
  'so-ho-khau': ['hộ khẩu'],
  'giay-khai-sinh': ['khai sinh'],
  'giay-chung-nhan-ket-hon': ['giấy kết hôn', 'giấy đăng ký kết hôn'],
  'xac-nhan-hon-nhan-cu': ['xác nhận tình trạng hôn nhân', 'giấy độc thân', 'xác nhận độc thân'],
  'xac-nhan-cu-tru': ['xác nhận cư trú'],
  'quyet-dinh-ly-hon': ['bản án ly hôn'],
  'giay-chung-tu': ['trích lục khai tử'],
  'van-ban-uy-quyen': ['giấy ủy quyền', 'giấy uỷ quyền', 'văn bản uỷ quyền'],
  'giay-chung-nhan-quyen-su-dung-dat': ['sổ đỏ', 'sổ hồng'],
  'to-khai': ['tờ khai'],
}
const NAME_MIN = 4
const lower = (text) => String(text ?? '').normalize('NFC').toLocaleLowerCase('vi').trim()
// The catalogue's names, split at "/" and without a bracket ("Sổ hộ khẩu (mẫu cũ)"), plus the aliases above, each as a pattern
// for accented and for folded text.
const NAMES = [...DOC_TYPES.map((t) => t.code), 'to-khai'].map((code) => {
  const own = (DOC_TYPES.find((t) => t.code === code)?.name ?? '').replace(/\(.*?\)/g, '').split('/').map(lower).filter(Boolean)
  const names = [...new Set([...own, ...(ALIASES[code] ?? []).map(lower)])].filter((n) => n.length >= NAME_MIN)
  return { code, accented: new RegExp(word(names.map(escapeRe).join('|'), true), 'gu'), folded: new RegExp(word([...new Set(names.map(fold))].map(escapeRe).join('|'), false), 'g') }
})
const kind = (p) => (p.docType?.startsWith(FORM_PREFIX) ? 'to-khai' : p.docType)

export const asksValidity = (question) => VALIDITY.test(fold(question))
export const asksProcedure = (question) => PROCEDURE.test(fold(question))
export const asksHowTo = (question) => HOW_TO.test(fold(question))

/**
 * The papers riding along ({ name, docType }) a question is about. A question that names a kind of paper is about the papers of
 * that kind on the page, and about none when it names one that is not there ("Giấy xác nhận tình trạng hôn nhân của tôi…" with
 * only a căn cước). A question about a law, a procedure, a file or a residence card is about none, even sent with the photos.
 * Otherwise a reference ("giấy này", "giấy tờ của tôi", "nó") points at all of them, and so does `withPhotos`: the words sent
 * with the photos are about them. Anything else ("Mã định danh dùng để làm gì") is about none.
 */
export function paperTargets(question, papers, { withPhotos = false } = {}) {
  if (!papers.length) return []
  const said = lower(question)
  const accented = fold(said) !== said
  const at = accented ? 'accented' : 'folded'
  let text = accented ? said : fold(said)
  const onPage = new Set(papers.map(kind))
  const kinds = new Set()
  for (const n of NAMES) {
    const rest = text.replace(n[at], ' ')
    if (rest !== text) kinds.add(n.code)
    text = rest // a paper's own name ("Quyết định ly hôn", "Văn bản ủy quyền") is no subject word
  }
  const titled = papers.filter((p) => {
    if (p.docType !== GENERIC.code) return false
    const title = accented ? lower(p.name) : fold(lower(p.name))
    if (title.length < NAME_MIN || !new RegExp(word(escapeRe(title), accented), 'u').test(text)) return false
    text = text.replace(title, ' ')
    return true
  })
  if ([...kinds].some((k) => !onPage.has(k)) || SUBJECT[at].test(text)) return []
  if (kinds.size || titled.length) return papers.filter((p) => kinds.has(kind(p)) || titled.includes(p))
  return withPhotos || DEICTIC[at].test(text) ? papers : []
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
