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
import { useEffect, useRef, useState } from 'react'
import { CaretLeft, CaretRight, CheckCircle, Circle, CircleNotch, Minus, Sparkle, Warning, XCircle } from '@phosphor-icons/react'
import { DESK_TABS } from '../../../../lib/desk.js'
import ProgressRing from '../../../../components/checklist/ProgressRing.js'

const ICONS = { busy: CircleNotch, error: XCircle, review: Sparkle, warn: Warning, todo: Circle, done: CheckCircle, optional: Minus }

/**
 * The four paper tabs of the cover, each with its ring, its state in words and a dot when something is left on it. `tab` is the
 * one selected, `rings` is tabRing() of each tab by its id. Left and right arrows move between the tabs; below 1100px they
 * are one row that scrolls sideways.
 */
export default function CoverTabs({ tab, onTab, rings }) {
  const row = useRef(null)
  const buttons = useRef({})
  const [can, setCan] = useState({ prev: false, next: false }) // whether the row has more tabs hidden on that side
  useEffect(() => {
    const el = row.current
    const look = () => {
      const now = { prev: el.scrollLeft > 1, next: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 }
      // A button about to hide while it has the focus hands it to the other one, or to the tab on show, so it is never lost.
      const { prev, next } = buttons.current
      const held = [['prev', prev], ['next', next]].find(([way, b]) => !now[way] && b === document.activeElement)
      if (held) (now[held[0] === 'prev' ? 'next' : 'prev'] ? buttons.current[held[0] === 'prev' ? 'next' : 'prev'] : el.querySelector('[aria-selected="true"]'))?.focus()
      setCan(now)
    }
    look()
    el.addEventListener('scroll', look, { passive: true })
    const watch = new ResizeObserver(look)
    watch.observe(el)
    return () => { el.removeEventListener('scroll', look); watch.disconnect() }
  }, [])
  const slide = (way) => row.current.scrollBy({ left: way * Math.max(200, row.current.clientWidth * 0.8), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  const move = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!step) return
    e.preventDefault()
    const at = DESK_TABS.findIndex((t) => t.id === tab)
    const next = DESK_TABS[(at + step + DESK_TABS.length) % DESK_TABS.length].id
    onTab(next)
    e.currentTarget.querySelector(`#cv-tab-${next}`).focus()
  }
  return (
    <div className="cv-tabrow">
      <button ref={(b) => { buttons.current.prev = b }} type="button" className="icon-btn cv-slide" aria-label="Tab trước" hidden={!can.prev} onClick={() => slide(-1)}><CaretLeft aria-hidden="true" /></button>
      <div ref={row} className="cv-tabs" role="tablist" aria-label="Các phần của thủ tục" onKeyDown={move}>
      {DESK_TABS.map(({ id, label }) => {
        const ring = rings[id]
        const Icon = ICONS[ring.tone]
        return (
          <button key={id} id={`cv-tab-${id}`} type="button" role="tab" className="cv-tab" data-tone={ring.tone} aria-selected={tab === id} aria-controls={`xs-panel-${id}`}
            tabIndex={tab === id ? 0 : -1} onClick={() => onTab(id)}>
            <ProgressRing done={ring.done} total={ring.total} label={`${ring.done} trên ${ring.total}`} />
            <span className="cv-tab-text">
              <span className="cv-tab-name">{label}</span>
              <span className="cv-tab-state"><Icon aria-hidden="true" className={ring.tone === 'busy' ? 'xs-spin' : undefined} />{ring.text}</span>
            </span>
            {ring.dot && <span className="cv-dot" aria-hidden="true" />}
          </button>
        )
      })}
      </div>
      <button ref={(b) => { buttons.current.next = b }} type="button" className="icon-btn cv-slide" aria-label="Tab sau" hidden={!can.next} onClick={() => slide(1)}><CaretRight aria-hidden="true" /></button>
    </div>
  )
}
