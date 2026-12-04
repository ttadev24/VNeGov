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
'use client'
import { useEffect, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { BAR_FADE_MS, BAR_GIVE_UP_MS, BAR_START, BAR_TICK_MS, startsRoute, trickle } from '../../lib/routeBar.js'

const IDLE = { state: 'idle', p: 0 }

/** A thin bar along the top of the window from the click on a link until the next page is in place. */
export default function RouteBar() {
  const path = usePathname()
  const query = useSearchParams().toString()
  const [bar, setBar] = useState(IDLE)

  useEffect(() => {
    // Capture phase: next/link cancels the browser's own navigation before a listener on the bubble phase would run.
    const onClick = (event) => {
      const a = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (a && startsRoute(event, { href: a.href, target: a.target, download: a.hasAttribute('download') }, location.href)) {
        setBar({ state: 'loading', p: BAR_START })
      }
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])

  const loading = bar.state === 'loading'
  useEffect(() => {
    if (!loading) return
    const tick = setInterval(() => setBar((now) => (now.state === 'loading' ? { ...now, p: trickle(now.p) } : now)), BAR_TICK_MS)
    const giveUp = setTimeout(() => setBar({ state: 'done', p: 1 }), BAR_GIVE_UP_MS)
    return () => {
      clearInterval(tick)
      clearTimeout(giveUp)
    }
  }, [loading])

  useEffect(() => {
    setBar((now) => (now.state === 'loading' ? { state: 'done', p: 1 } : now))
  }, [path, query])

  useEffect(() => {
    if (bar.state !== 'done') return
    const hide = setTimeout(() => setBar(IDLE), BAR_FADE_MS)
    return () => clearTimeout(hide)
  }, [bar.state])

  return (
    <div className="route-bar" data-state={bar.state} aria-hidden="true">
      <div className="route-bar-fill" style={{ '--route-p': bar.p }} />
    </div>
  )
}
