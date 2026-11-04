// SPDX-License-Identifier: Apache-2.0
// Pure helpers of the citizen views, kept out of the components so they run under node --test.

const DAY = { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }
/** ISO date or datetime -> dd/mm/yyyy (the ward's calendar day); '' when missing or invalid. */
export function fmtDate(value) {
  const d = value ? new Date(value) : null
  return d && !Number.isNaN(d.getTime()) ? new Intl.DateTimeFormat('en-GB', DAY).format(d) : ''
}

/** A citation uri (absolute, from the server) -> the in-app hash route; null for anything that is not an /id/ path. */
export function citationHref(uri) {
  try {
    const { pathname } = new URL(uri)
    return pathname.startsWith('/id/') ? `#${pathname}` : null
  } catch {
    return null
  }
}

const MAX_HISTORY = 6
const MAX_TURN = 500
/** The citizen's earlier questions in the shape /public/ask accepts: at most 6, each at most 500 characters. */
export const askHistory = (questions) => questions.slice(-MAX_HISTORY).map((content) => ({ role: 'user', content: content.slice(0, MAX_TURN) }))

/**
 * Applies an AI draft to a form: only known, non-file fields, and only values the field would accept
 * (a choice must be one of its options, a date must look like yyyy-mm-dd). Existing values the draft leaves out stay.
 */
export function mergeDraft(fields, current, draft, fileFields = []) {
  const accepted = Object.fromEntries(fields.filter((f) => f.writable && !fileFields.includes(f.id)).flatMap((f) => {
    const v = typeof draft?.[f.id] === 'string' || typeof draft?.[f.id] === 'number' ? String(draft[f.id]).trim() : ''
    if (!v) return []
    if (f.type === 'enum' && !(f.enumValues ?? []).some((o) => o.id === v)) return []
    if (f.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return []
    if (f.type === 'long' && !/^-?\d{1,15}$/.test(v)) return []
    return [[f.id, v]]
  }))
  return { ...current, ...accepted }
}

/** Flowable dates arrive as ISO datetimes; a date input wants yyyy-mm-dd. */
export const dateInputValue = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) ? v.slice(0, 10) : v)
