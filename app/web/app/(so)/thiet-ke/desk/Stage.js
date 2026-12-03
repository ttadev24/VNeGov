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
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { FileText } from '@phosphor-icons/react'
import { api } from '../../../../lib/api.js'
import { canAnswer } from '../../../../lib/agentRun.js'
import { jobChain, sheetInFocus, sourceRatio } from '../../../../lib/desk.js'
import { LABELS } from '../../../../lib/docLabels.js'
import { readerHttpMessage } from '../../../../lib/reader.js'
import { DRAWS_STEPS } from '../../../../lib/stepDiff.js'
import Sheet from '../../../../components/paper/Sheet.js'
import { MarkAi } from '../../../../components/paper/Marks.js'
import AskCard from '../agent/AskCard.js'
import WorkflowChart from '../WorkflowChart.js'
import { pageZoom } from '../../../../lib/zoom.js'

const enc = encodeURIComponent
const CELL_MS = 60
const TELL_MS = 300
const noop = () => {}
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// The status region of the stage: what ends, fails or is asked, told once. A new node each time, or the same words again would
// not be read; a burst of events is told by its last.
export function News({ news }) {
  const [told, setTold] = useState(null)
  useEffect(() => {
    if (!news) return undefined
    const timer = setTimeout(() => setTold(news), TELL_MS)
    return () => clearTimeout(timer)
  }, [news])
  return <p className="sr-only" role="status">{told && <span key={told.seq}>{told.text}</span>}</p>
}

// How many of the `total` cells are shown: all of them at once for a list already there when the stage opened or under reduced
// motion, else one more every CELL_MS.
function useCount(total) {
  const first = useRef(total)
  const [shown, setShown] = useState(total)
  useEffect(() => {
    if (total === 0 || total === first.current || reduced()) {
      setShown(total)
      return undefined
    }
    let n = 0
    setShown(0)
    const timer = setInterval(() => {
      n += 1
      setShown(n)
      if (n >= total) clearInterval(timer)
    }, CELL_MS)
    return () => clearInterval(timer)
  }, [total])
  return shown
}

const cellsOf = (items) => items.map(({ key, value, quote }) => ({ id: key, label: value?.label ?? key, type: value?.type, required: Boolean(value?.required), quote, mark: 'ai' }))

// The sheet of a file that is not in this browser (the page was loaded again): a blank paper with the name of the file.
function Placeholder({ name, cells }) {
  return (
    <div className="sheet-page stage-ph">
      <FileText aria-hidden="true" />
      <p className="stage-ph-name">{name ?? 'Chưa có tệp'}</p>
      {cells.length > 0 && (
        <ul className="stage-ph-cells" aria-label="Các ô đã thấy">
          {cells.map((c, i) => <li key={c.id}><MarkAi fresh={c.fresh && i === cells.length - 1}>{c.label}</MarkAi></li>)}
        </ul>
      )}
    </div>
  )
}

function Paper({ label, text, focus, scanning, name, source, cells, count, summary, sheetRef }) {
  const shown = count == null ? null : cells.map((c, i) => ({ ...c, fresh: i === count - 1 })).slice(0, count)
  const body = source
    ? <Sheet mode="original" source={source} cells={shown ?? []} scanning={scanning} size={focus ? 'full' : 'thumb'} />
    : <Placeholder name={name} cells={shown ?? []} />
  return (
    <figure ref={sheetRef} className="stage-sheet" data-sheet={label} data-focus={focus ? '' : undefined}>
      <figcaption>
        <strong>{text}</strong>
        {name && <span className="stage-file">{name}</span>}
        {scanning && <span className="stage-reading">Đang đọc</span>}
      </figcaption>
      <div className="stage-paper" {...(focus ? { tabIndex: 0, role: 'group', 'aria-label': `${text}${name ? `: ${name}` : ''}` } : {})}>
        {body}
        {summary && <p className="stage-result">{summary}</p>}
        {count != null && <p className="stage-count">Đã thấy {count} ô</p>}
      </div>
    </figure>
  )
}

// The chart the assistant sketches, read again from the server each time a step that draws it ends. Each step that is new
// flies from the line of the internal process it came from (its place on the height of that small sheet) to its place.
function Growing({ code, view, highlight, from }) {
  const ends = view.items.filter((item) => item.kind === 'step' && DRAWS_STEPS.has(item.step) && item.run.state === 'xong').map((item) => item.seq).join()
  const [chart, setChart] = useState({ luong: null, error: null })
  const box = useRef(null)
  const seen = useRef(null) // the ids of the steps already drawn; null until the first reading, which only draws
  const first = useRef(ends)
  const fixed = useMemo(() => new Set([...(view.steps.tu_sua_cau_truc?.data?.fixes?.map((fix) => fix.stepId) ?? []), ...(highlight ?? [])]), [view.steps.tu_sua_cau_truc, highlight])

  useEffect(() => {
    if (!ends || !code) return undefined
    let dead = false
    api(`/designer/services/${enc(code)}/workflow`).then(
      (answer) => { if (!dead) setChart({ luong: answer.draft?.body ?? answer.approved ?? null, error: null }) },
      (e) => { if (!dead) setChart((now) => ({ ...now, error: readerHttpMessage(e) })) },
    )
    return () => { dead = true }
  }, [code, ends])

  useLayoutEffect(() => {
    const steps = chart.luong?.steps
    if (!steps) return
    const ids = new Set(steps.map((s) => s.id))
    const before = seen.current
    seen.current = ids
    // What was there when the stage opened, or any chart under reduced motion, only shows.
    if (before === null && first.current === ends) return
    if (reduced() || !box.current?.animate) return
    const sheet = from()?.getBoundingClientRect()
    const zoom = pageZoom()
    const ease = getComputedStyle(box.current).getPropertyValue('--ease').trim() || 'ease-out'
    let n = 0
    for (const step of steps) {
      if (before?.has(step.id)) continue
      const node = box.current.querySelector(`[data-id="${CSS.escape(step.id)}"]`)
      if (!node) continue
      const at = node.getBoundingClientRect()
      const ratio = sourceRatio(step, chart.luong.sources)
      const x = sheet ? sheet.left + sheet.width / 2 : at.left + at.width / 2
      const y = sheet ? sheet.top + sheet.height * (ratio ?? 0.5) : at.top + at.height / 2
      node.style.transformBox = 'fill-box'
      node.style.transformOrigin = 'center'
      node.animate(
        // Measured on screen, moved under the page zoom: the distance is divided by it.
        [{ transform: `translate(${(x - (at.left + at.width / 2)) / zoom}px, ${(y - (at.top + at.height / 2)) / zoom}px) scale(0.25)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 480, delay: n * CELL_MS, easing: ease, fill: 'backwards' },
      )
      n += 1
    }
  }, [chart.luong])

  return (
    <section className="stage-grow" aria-labelledby="stage-grow-h">
      <h2 id="stage-grow-h">Quy trình đang mọc</h2>
      {chart.error && <p className="notice" role="alert">{chart.error}</p>}
      {chart.luong?.steps?.length
        ? <div ref={box} className="stage-chart"><WorkflowChart luong={chart.luong} selected={null} onSelect={noop} readOnly highlight={fixed} /></div>
        : <p className="stage-note">Chưa có bước nào. Các bước hiện ra ở đây khi trợ lý phác xong quy trình.</p>}
    </section>
  )
}

/**
 * The stage of a run that goes or waits: the three sheets of the files (the one a tool reads large, the others small), the
 * result of each job in words on its paper, and the column «Quy trình đang mọc». `view` is the run on show, `files` the
 * [{ file, name, label }] dropped on the empty desk (empty after the page was loaded again), `tools` the declaration of
 * the assistant's tools or null, `mine` that the reader ran it, `onAnswer(choiceId)` takes the answer to a question that
 * waits.
 */
export default function Stage({ view, files = [], code, tools, mine, busy, highlight, onAnswer }) {
  const chain = useMemo(() => jobChain(view, tools), [view, tools])
  const focus = sheetInFocus(view)
  const run = (id) => view.steps[id]
  const items = run('doc_to_khai')?.state === 'xong' ? run('doc_to_khai').data?.items ?? [] : []
  const cells = useMemo(() => cellsOf(items), [run('doc_to_khai')?.data])
  const count = useCount(cells.length)
  const qtnb = useRef(null)
  const [reading, setReading] = useState(null) // the newest reading of the form: { id, name }, for a form file this browser no longer has
  const blob = (label) => files.find((f) => f.label === label)
  const named = (label) => blob(label)?.name || view.files?.find((f) => f.label === label)?.name || null
  const formDone = run('doc_to_khai')?.state === 'xong'
  const needReading = formDone && mine && !blob('to-khai') && Boolean(code)

  useEffect(() => {
    if (!needReading) return undefined
    let dead = false
    api(`/designer/services/${enc(code)}/readings`).then(
      (rows) => { const row = rows.find((r) => r.kind === 'form'); if (!dead && row) setReading({ id: row.id, name: row.file_name }) },
      () => {},
    )
    return () => { dead = true }
  }, [needReading, code])

  const sourceOf = (label) => {
    const f = blob(label)
    if (f) return { blob: f.file, name: f.name }
    return label === 'to-khai' && reading ? { readingId: reading.id } : null
  }
  const summaryOf = { 'to-khai': 'doc_to_khai', 'quy-trinh': 'phac_quy_trinh', 'quyet-dinh': 'trich_can_cu' }
  const ask = view.status === 'cho' ? view.items.findLast((item) => item.kind === 'ask') : null
  const asking = ask && canAnswer(view, ask, mine)

  return (
    <div className="stage">
      <div className="stage-main">
        <div className="stage-sheets">
          {LABELS.map(({ id, text }) => (
            <Paper
              key={id} label={id} text={text} focus={focus === id} sheetRef={id === 'quy-trinh' ? qtnb : undefined}
              scanning={id === 'to-khai' && run('doc_to_khai')?.state === 'chay'}
              name={named(id) ?? (id === 'to-khai' ? reading?.name ?? null : null)} source={sourceOf(id)}
              cells={id === 'to-khai' ? cells : []} count={id === 'to-khai' && formDone ? count : null}
              summary={chain.find((link) => link.id === summaryOf[id])?.summary ?? null}
            />
          ))}
          {ask && (
            <div className="stage-ask" role="group" aria-label="Câu hỏi của trợ lý">
              <AskCard item={ask} busy={busy} onAnswer={asking ? onAnswer : undefined} />
            </div>
          )}
        </div>
        <Growing code={code} view={view} highlight={highlight} from={() => qtnb.current} />
      </div>
    </div>
  )
}
