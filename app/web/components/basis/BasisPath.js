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
import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { SealCheck } from '@phosphor-icons/react'
import { CiteQuote } from '../answer/CiteChip.js'
import Disclosure from '../answer/Disclosure.js'
import { ReadBar } from '../ReadAloud.js'
import { keepsBar, saidStillTrue, stepView } from '../../lib/basisPath.js'
import { underWay } from '../../lib/player.js'

// The paths this page has already drawn, by their first link: a result seen once does not reveal its links again.
const drawn = new WeakSet()

function PathLink({ step, labels, index }) {
  const [open, setOpen] = useState(false)
  const quoteId = useId()
  const view = stepView(step, labels)
  if (!view) return null
  const { title, note, href, quote, fresh } = view
  let head = <span className="basis-title">{title}</span>
  if (quote) head = <button type="button" className="basis-open" aria-expanded={open} aria-controls={open ? quoteId : undefined} onClick={() => setOpen(!open)}>{title}</button>
  // The /id pages are served by the server, not by a page of this app.
  else if (href?.startsWith('/id/')) head = <a className="basis-open" href={href}>{title}</a>
  else if (href) head = <Link className="basis-open" href={href} prefetch={false}>{title}</Link>
  return (
    <li data-kind={step.kind} style={{ '--i': index }}>
      {head}
      {note && <span className="basis-note">{note}</span>}
      {fresh && <span className="chip" data-tone="ok"><SealCheck aria-hidden="true" />Sở vừa duyệt hôm nay</span>}
      {quote && open && <CiteQuote id={quoteId} item={{ label: title, href, quote }} />}
    </li>
  )
}

/**
 * Why the machine reached one conclusion, as an ordered list (DESIGN.md section 5, Basis path). `fresh` says the path stands
 * open with a new result: its links then appear one after another, once. `read` is { speech, reading, onRead, onPause,
 * onResume, onStop } when the path can be read aloud, else null. A reading stops when its fold is closed or the path leaves
 * the screen, and words that say «hôm nay» are checked again when they are asked for, as a page may be left open past midnight.
 */
export default function BasisPath({ steps, labels, fresh = false, read }) {
  const list = useRef(null)
  const [reveal, setReveal] = useState(() => fresh && !drawn.has(steps[0]))
  useEffect(() => { drawn.add(steps[0]) }, [steps])
  const latest = useRef(read)
  latest.current = read
  const [, setLapsed] = useState(false)
  useEffect(() => {
    const stop = () => { if (underWay(latest.current?.reading)) latest.current.onStop() }
    const fold = list.current.closest('details')
    // A fold closed before the last link has arrived must not play the reveal again when it is opened.
    const closed = () => {
      if (fold.open) return
      setReveal(false)
      stop()
    }
    fold?.addEventListener('toggle', closed)
    return () => {
      fold?.removeEventListener('toggle', closed)
      stop()
    }
  }, [])
  const bar = read && keepsBar(steps, read.reading) ? read : null
  // A refused press draws the path again, which takes the buttons away.
  const ifTrue = (run, otherwise) => () => (saidStillTrue(steps) ? run() : otherwise())
  return (
    <div className="basis">
      <ol ref={list} role="list" className="basis-path" data-reveal={reveal ? '' : undefined} onAnimationEnd={(e) => { if (e.target === list.current.lastElementChild) setReveal(false) }}>
        {steps.map((step, i) => <PathLink key={`${step.kind}:${step.id ?? i}`} step={step} labels={labels} index={i} />)}
      </ol>
      {bar && <ReadBar label="Nghe" total={bar.speech.length} reading={bar.reading} onRead={ifTrue(bar.onRead, () => setLapsed(true))} onPause={bar.onPause} onResume={ifTrue(bar.onResume, bar.onStop)} onStop={bar.onStop} />}
    </div>
  )
}

/** «Vì sao?» of one paper of a pre-check: the path in a fold that is closed unless `open` when it is first drawn. */
export function WhyPath({ paper, open = false, ...path }) {
  const [first] = useState(open)
  return (
    <div className="basis-why">
      <Disclosure title={<>Vì sao?<span className="sr-only">{`: ${paper}`}</span></>} defaultOpen={first}>
        <BasisPath {...path} fresh={first} />
      </Disclosure>
    </div>
  )
}
