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
import { formatDay, todayVN } from './asOf.js'
import { citeHref, citeLabel } from './checklistView.js'

// The server's `today` says what was so when the answer was made; a saved turn or a page left open sees the next day.
const approvedToday = (step, now) => step?.kind === 'knowledge' && step.approvedOn === todayVN(now)
const plain = (title, note = null) => ({ title, note, href: null, quote: null, fresh: false })

const VIEWS = {
  answer: (s) => s.label && plain(`Bạn chọn «${s.label}»`),
  service: (s) => s.code && s.name && { ...plain(`Thủ tục ${s.name}`, s.code), href: `/thu-tuc?ma=${encodeURIComponent(s.code)}` },
  rule: (s) => s.text && plain(`Quy tắc: ${s.text}`, s.approvedOn ? `Sở duyệt ${formatDay(s.approvedOn)}` : null),
  // An article opens its excerpt in place; the excerpt links to the article's page.
  article: (s, labels) => s.id && { ...plain(citeLabel(s.id, labels)), ...(s.quote && { href: citeHref(s.id), quote: s.quote }) },
  knowledge: (s, labels, now) => {
    if (!s.id || !s.approvedOn) return null
    const fresh = approvedToday(s, now)
    return {
      ...plain([s.id, s.title].filter(Boolean).join(' '), fresh ? 'Lãnh đạo Sở' : `Lãnh đạo Sở, Sở duyệt ${formatDay(s.approvedOn)}`),
      href: `/id/hoi-dap/${encodeURIComponent(s.id)}`,
      fresh,
    }
  },
}

/**
 * What one link of a basis path shows: { title, note, href, quote, fresh }; `fresh` is an entry approved today in Vietnam.
 * null for a step this page cannot draw, such as a damaged one of a saved chat.
 */
export const stepView = (step, labels, now = new Date()) => (Object.hasOwn(VIEWS, step?.kind ?? '') && VIEWS[step.kind](step, labels, now)) || null

/** The paths of the papers on screen (`keys`, in their order there) that have a link to draw: [{ key, steps }]. */
export function shownPaths(paths, keys) {
  const byKey = new Map((paths ?? []).map((p) => [p.key, (p.steps ?? []).filter((s) => stepView(s))]))
  return keys.flatMap((key) => (byKey.get(key)?.length ? [{ key, steps: byKey.get(key) }] : []))
}

/** The paper whose path stands open: the first whose approved entry is of today, else none. */
export const openKey = (paths, now = new Date()) => (paths ?? []).find((p) => p.steps.some((s) => approvedToday(s, now)))?.key ?? null

/** Whether the signed words of a path may still be read: those that say «hôm nay» are only true on that day. */
export const saidStillTrue = (steps, now = new Date()) => steps.every((s) => !s.today || approvedToday(s, now))

/** Whether a reading is under way: it has a «Dừng», which must stay within reach. */
export const underWay = (reading) => ['preparing', 'playing', 'paused'].includes(reading?.state)

/** Whether a path keeps its read-aloud buttons: its words are still true, or they are being read and need «Dừng». */
export const keepsBar = (steps, reading, now = new Date()) => underWay(reading) || saidStillTrue(steps, now)
