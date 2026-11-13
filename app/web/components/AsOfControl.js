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
'use client'
import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { FIRST_DAY, LAST_DAY, formatDay, isValidDay, todayVN, withoutAsOf } from '../lib/asOf.js'
import { bannerDay } from '../lib/lawStatus.js'
import { chooseDay } from '../lib/viewDay.js'
import { useViewDay } from '../lib/useViewDay.js'

// Typing a date passes through real days (month, then day, then year): the day changes after this pause, or at once on Enter or when the box is left.
const TYPING_PAUSE_MS = 700
const RANGE_ERROR = `Ngày không hợp lệ. Chọn ngày từ ${formatDay(FIRST_DAY)} đến ${formatDay(LAST_DAY)}.`
const sentence = (day) => `Đang xem như ngày ${formatDay(day)}. Dữ liệu và câu trả lời theo ngày này.`
const linkSentence = (day) => `Đang xem như ngày ${formatDay(day)} (theo đường dẫn). Dữ liệu và câu trả lời theo ngày này.`

function CalendarIcon() {
  return (
    <svg className="asof-icon" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <rect x="3" y="4.5" width="14" height="12" rx="2" />
      <path d="M3 8.5h14M7 3v3M13 3v3" />
    </svg>
  )
}

/** The small «Xem như ngày» button for a top bar and, while another day is viewed, the banner that says so on every page. The panel and the banner take a full row of the bar that holds them. */
export default function AsOfControl() {
  const day = useViewDay()
  const pathname = usePathname()
  // Read after mount and on each page change: the address is not known when the page is built.
  const [search, setSearch] = useState('')
  useEffect(() => setSearch(location.search), [pathname])
  const banner = bannerDay(pathname, search, day)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(null) // what the box holds while typing; null shows the viewed day (or today)
  const [problem, setProblem] = useState('')
  const [said, setSaid] = useState('') // the one polite line: it repeats the banner when the day changes
  const toggle = useRef(null)
  const waiting = useRef(null) // the timer of a typed day that has not been taken yet
  const cancelled = useRef(false) // set by Escape, so the blur it causes does not take the typed day

  const shown = draft ?? day ?? todayVN()

  useEffect(() => () => clearTimeout(waiting.current), [])

  function commit(value) {
    clearTimeout(waiting.current)
    setProblem('')
    chooseDay(value)
    setSaid(value === todayVN() ? 'Đã về xem theo ngày hôm nay.' : sentence(value))
  }

  function pick(value) {
    setDraft(value)
    setProblem('')
    clearTimeout(waiting.current)
    // A half-typed date reads as '' and a year still being typed as an out-of-range day: wait until the box is left to complain.
    if (isValidDay(value)) waiting.current = setTimeout(() => commit(value), TYPING_PAUSE_MS)
  }

  function settle() {
    clearTimeout(waiting.current)
    if (cancelled.current) return
    if (draft === null) return
    if (isValidDay(draft)) return commit(draft)
    if (draft !== '') return setProblem(RANGE_ERROR)
    setProblem('')
    setDraft(null) // an empty box goes back to the day in force
  }

  function backToToday() {
    clearTimeout(waiting.current)
    chooseDay(null)
    setDraft(null)
    setProblem('')
    setSaid('Đã về xem theo ngày hôm nay.')
  }

  // A day from the address is left by leaving that address: the stored day goes too, and the page is read again for today.
  function leaveLinkDay() {
    chooseDay(null)
    location.replace(withoutAsOf(`${location.pathname}${location.search}`))
  }

  // Escape cancels: the typed day is dropped, not taken, and the viewed day stays as it was.
  const cancel = () => {
    clearTimeout(waiting.current)
    cancelled.current = true
    setDraft(null)
    setProblem('')
    setOpen(false)
    toggle.current?.focus() // the input's blur runs here, synchronously, and sees the flag
    cancelled.current = false
  }

  return (
    <>
      <button ref={toggle} type="button" className="asof-toggle" aria-expanded={open} aria-controls={open ? 'asof-panel' : undefined} onClick={() => setOpen(!open)}>
        <CalendarIcon /> Xem như ngày
      </button>
      {open && (
        <div id="asof-panel" className="asof-panel" onKeyDown={(e) => e.key === 'Escape' && cancel()}>
          <label htmlFor="asof-day">Ngày xem</label>
          <input id="asof-day" type="date" min={FIRST_DAY} max={LAST_DAY} value={shown} aria-invalid={problem ? 'true' : undefined} aria-describedby={problem ? 'asof-error' : undefined}
            onChange={(e) => pick(e.target.value)} onBlur={settle} onKeyDown={(e) => e.key === 'Enter' && settle()} />
          <button type="button" className="btn btn-sm" onClick={backToToday}>Hôm nay</button>
          {problem && <p id="asof-error" className="asof-error" role="alert">{problem}</p>}
        </div>
      )}
      {banner.day && (
        <div className="asof-banner">
          <p><CalendarIcon /> {banner.fromLink ? linkSentence(banner.day) : sentence(banner.day)}</p>
          <button type="button" className="btn btn-sm" onClick={banner.fromLink ? leaveLinkDay : () => { backToToday(); toggle.current?.focus() }}>Về hôm nay</button>
        </div>
      )}
      <p className="sr-only" role="status">{said}</p>
    </>
  )
}
