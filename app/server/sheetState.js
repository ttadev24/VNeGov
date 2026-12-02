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

import { crossCheck, fieldIssues } from './paperChecks.js'
import { expiredIssues } from './paperValidity.js'

/**
 * Warnings about the papers a person confirmed, kept without any value read from them: a kind, a field and the papers
 * concerned. Issue = { kind: 'mismatch' | 'missing' | 'format' | 'expired', fieldId, papers: docType[] (ascending) }
 */
export const issueKey = ({ kind, fieldId, papers }) => `${kind}|${fieldId}|${papers.join('+')}`

/** Run the checks on readings held in memory and keep only the part that carries no value. Papers past their date are named only when expiredAt, the day to compare with, is given. */
export function sheetIssues(readings, catalog, { expiredAt } = {}) {
  // A generic paper's field id comes from the browser and could hold anything, so an expiry warning carries the catalogue's own id.
  const expired = expiredAt ? expiredIssues(readings, catalog, expiredAt).map((i) => ({ kind: 'expired', fieldId: 'expiresAt', papers: [i.docType] })) : []
  const found = [
    ...crossCheck(readings).map((m) => ({ kind: 'mismatch', fieldId: m.fieldId, papers: [m.a.docType, m.b.docType].sort() })),
    ...readings.flatMap((r) => fieldIssues(r, catalog)).map((i) => ({ kind: i.kind, fieldId: i.fieldId, papers: [i.docType] })),
    ...expired,
  ]
  const byKey = new Map(found.map((i) => [issueKey(i), i]))
  return [...byKey.values()]
}

/**
 * The stored warnings after an update. A warning naming a paper that is not in this call cannot be worked out again, so
 * it stays; every other stored warning is replaced by the computed ones. A warning found again keeps its seen flag.
 */
export function mergeIssues(stored, computed, present) {
  const here = new Set(present)
  const kept = stored.filter((i) => i.papers.some((p) => !here.has(p)))
  const seen = new Set(stored.filter((i) => i.seen).map(issueKey))
  const byKey = new Map(kept.map((i) => [issueKey(i), i]))
  for (const i of computed) {
    const key = issueKey(i)
    if (!byKey.has(key)) byKey.set(key, { ...i, seen: seen.has(key) })
  }
  return [...byKey.values()]
}

const MISMATCH_OF = { holderName: 'Họ tên', holderBirthDate: 'Ngày sinh' }

/** The sentence a sheet shows for a stored warning, built from the paper type names and field labels of the catalogue. */
export function issueText({ kind, fieldId, papers }, catalog) {
  const type = (code) => catalog.find((t) => t.code === code)
  const nameOf = (code) => type(code)?.name ?? code
  const label = type(papers[0])?.fields.find((f) => f.id === fieldId)?.label ?? fieldId
  if (kind === 'mismatch') return `${MISMATCH_OF[fieldId] ?? label} ghi khác nhau giữa ${nameOf(papers[0])} và ${nameOf(papers[1])}.`
  // A type's name may give two forms of it ("Căn cước/Căn cước công dân"); as in the chat, an expired paper takes the first.
  if (kind === 'expired') return `${nameOf(papers[0]).split('/')[0]} đã hết hạn.`
  if (kind === 'missing') return `Tờ khai còn trống ô: ${label}.`
  return `${nameOf(papers[0])} sai dạng ở ô: ${label}.`
}

const REVIEW_HINT = 'Hãy so lại trên giấy thật. Máy đọc sai thì chụp lại; giấy ghi khác nhau thật thì hỏi cán bộ.'

/**
 * What the person should do next, in this order: review a warning not yet seen, prepare a missing paper, download the
 * declaration form, submit. Next = { step, action, key?, text, detail?, hint? }
 */
export function nextStep({ items, issues, portalUrl, place, catalog }) {
  const unseen = issues.find((i) => !i.seen)
  if (unseen) return { step: 'review', action: 'retake', text: 'Giấy tờ của bạn có chỗ cần xem lại', detail: issueText(unseen, catalog), hint: REVIEW_HINT }

  const missing = items.filter((i) => i.required === 'yes' && i.status !== 'have')
  const papers = missing.filter((i) => i.docType !== 'to-khai')
  if (papers.length) {
    const photo = papers.find((i) => i.canPhoto)
    const pick = photo ?? papers[0]
    return { step: 'paper', action: photo ? 'photo' : 'tick', key: pick.key, text: `Chuẩn bị: ${pick.title}` }
  }
  if (missing.length) return { step: 'form', action: 'form', text: 'Tải tờ khai' }

  const text = place ? `Bạn đã đủ giấy. Nộp trên Cổng Dịch vụ công hoặc mang giấy tới ${place}.` : 'Bạn đã đủ giấy. Nộp trên Cổng Dịch vụ công.'
  return { step: 'submit', action: portalUrl ? 'portal' : null, text }
}
