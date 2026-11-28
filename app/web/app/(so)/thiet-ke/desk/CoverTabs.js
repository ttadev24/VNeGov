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
import { CheckCircle, Circle, CircleNotch, Minus, Sparkle, Warning, XCircle } from '@phosphor-icons/react'
import { DESK_TABS } from '../../../../lib/desk.js'
import ProgressRing from '../../../../components/checklist/ProgressRing.js'

const ICONS = { busy: CircleNotch, error: XCircle, review: Sparkle, warn: Warning, todo: Circle, done: CheckCircle, optional: Minus }

/**
 * The four paper tabs of the cover, each with its ring, its state in words and a dot when something is left on it. `tab` is the
 * one selected, `rings` is tabRing() of each tab by its id. Left and right arrows move between the tabs; below 1100px they
 * are one row that scrolls sideways.
 */
export default function CoverTabs({ tab, onTab, rings }) {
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
    <div className="cv-tabs" role="tablist" aria-label="Các phần của thủ tục" onKeyDown={move}>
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
  )
}
