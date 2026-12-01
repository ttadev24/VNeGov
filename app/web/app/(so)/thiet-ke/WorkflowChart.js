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
import { useId, useMemo, useRef, useState } from 'react'
import { Certificate, Check, ClipboardText, FileText, GitFork, ListChecks, Scan, SealCheck, Sparkle, TrayArrowDown, UserCheck } from '@phosphor-icons/react'
import { layoutLuong } from '../../../lib/luongLayout.js'
import { AI_LANE, FORK_WORDS, headLines as headLinesOf, hoursRuler, pathSummary, stepsText, unlabeledForks, viNum, wrap } from '../../../lib/luongView.js'

const MARGIN = 12
const ICON = 32
const BADGE = 15
const TEXT = { fontFamily: 'var(--font-body)', fontSize: 12 }
const MOVE = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }
const MARKS = { kept: ['✓'], edited: ['✓'], ai: ['AI'], unsourced: ['?'] }
const LEGEND_TAIL = ['✦ AI làm', 'Máy kiểm: máy tự đối chiếu', 'Con dấu: cán bộ xác nhận']
const HEAD_H = 64
const EXPORT_MIN_W = 560
const COLORS = [0, 1, 2, 3, 4, 5, 6, 7]
const ICONS = { start: TrayArrowDown, task: ClipboardText, decision: GitFork, gate: UserCheck, end: Certificate }
const AI_ICONS = { 'doc-giay': Scan, 'doi-chieu': ListChecks, soan: FileText }
const RUN_WORDS = { done: 'đã qua', now: 'đang ở đây', todo: 'chưa tới' }
const GLOW_WORDS = 'trợ lý vừa thêm hay sửa'

const timeText = (s) => (s.time?.hours != null ? `${viNum(s.time.hours)} giờ` : s.time?.days != null ? `${viNum(s.time.days)} ngày` : s.time?.text ?? '')

// The real extent of the drawing: tiles with their badge and selection ring, the arrows (curves sampled, 6px of thickness) and the branch labels.
function contentBox({ nodes, edges }) {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  const add = (x, y, r = 0) => { b.x0 = Math.min(b.x0, x - r); b.x1 = Math.max(b.x1, x + r); b.y0 = Math.min(b.y0, y - r); b.y1 = Math.max(b.y1, y + r) }
  for (const n of nodes) { add(n.x - 8, n.y - 14); add(n.x + n.w + 14, n.y + n.h + 8) }
  for (const e of edges) {
    const v = (e.d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number)
    if (v.length >= 8) {
      for (let i = 0; i <= 12; i++) {
        const t = i / 12
        const u = 1 - t
        const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
        add(k.reduce((a, c, j) => a + c * v[2 * j], 0), k.reduce((a, c, j) => a + c * v[2 * j + 1], 0), 6)
      }
    } else for (let i = 0; i + 1 < v.length; i += 2) add(v[i], v[i + 1], 6)
    if (e.label) { add(e.lx - e.label.length * 3.5, e.ly - 24); add(e.lx + e.label.length * 3.5, e.ly - 6) }
  }
  return b.x0 === Infinity ? { x0: 0, y0: 0, x1: 0, y1: 0 } : b
}

function Mark({ x, y, status }) {
  const [sign] = MARKS[status] ?? []
  if (!sign) return null
  const warn = status === 'unsourced'
  const fill = status === 'ai' ? 'var(--ink)' : warn ? 'var(--surface)' : 'var(--ok)'
  return (
    <g aria-hidden="true">
      <circle cx={x} cy={y} r={9} style={{ fill, stroke: warn ? 'var(--warn)' : 'var(--surface)', strokeWidth: 2 }} />
      <text x={x} y={y + 4} textAnchor="middle" style={{ ...TEXT, fontSize: sign.length > 1 ? 9 : 11, fontWeight: 800, fill: warn ? 'var(--warn)' : 'var(--on-accent)' }}>{sign}</text>
    </g>
  )
}

// The badge on the top-right corner of an AI step or a gate; it overhangs the corner by about 12px.
function Badge({ x, y, w, step }) {
  const cx = x + w - 3
  const cy = y + 3
  const ring = { stroke: 'var(--surface)', strokeWidth: 3 }
  if (step.kind === 'gate') {
    return (
      <g aria-hidden="true">
        <circle cx={cx} cy={cy} r={BADGE} style={{ fill: 'var(--accent)', ...ring }} />
        <SealCheck x={cx - 9} y={cy - 9} width={18} height={18} weight="fill" style={{ color: 'var(--on-accent)' }} />
      </g>
    )
  }
  if (step.does === 'doi-chieu') {
    return (
      <g aria-hidden="true">
        <rect x={cx + BADGE - 70} y={cy - 11} width={70} height={22} rx={11} style={{ fill: 'var(--lane-6)', ...ring }} />
        <text x={cx + BADGE - 35} y={cy + 4} textAnchor="middle" style={{ ...TEXT, fontSize: 11, fontWeight: 800, fill: 'var(--on-accent)' }}>Máy kiểm</text>
      </g>
    )
  }
  return (
    <g aria-hidden="true">
      <circle cx={cx} cy={cy} r={BADGE} style={{ fill: 'var(--lane-6)', ...ring }} />
      <Sparkle x={cx - 9} y={cy - 9} width={18} height={18} weight="fill" style={{ color: 'var(--on-accent)' }} />
    </g>
  )
}

// The sign of a step the trial file has passed, at the bottom-left corner: the state is never told by dimming alone.
function Passed({ x, y }) {
  return (
    <g aria-hidden="true">
      <circle cx={x} cy={y} r={9} style={{ fill: 'var(--ok)', stroke: 'var(--surface)', strokeWidth: 2 }} />
      <Check x={x - 6} y={y - 6} width={12} height={12} weight="bold" style={{ color: 'var(--on-accent)' }} />
    </g>
  )
}

// The mark of a step the assistant has just added or changed: a still outline, and one flash the first time it is seen. The
// flash leaves the page once over, or it would start again each time the hidden part is shown.
function Glow({ ring }) {
  const [flashed, setFlashed] = useState(false)
  return (
    <g data-skip="" aria-hidden="true">
      {ring(10, 'var(--info)', 3)}
      {!flashed && <g className="wf-glow-flash" onAnimationEnd={() => setFlashed(true)}>{ring(10, 'var(--info)', 8)}</g>}
    </g>
  )
}

function Node({ step, n, label, box, color, tileFill, slow, selected, tab, run, glow, onPick, onKey }) {
  const { x, y, w, h } = box
  const decision = step.kind === 'decision'
  const dash = step.kind === 'ai' ? '6 4' : undefined
  const time = timeText(step)
  const Icon = (step.kind === 'ai' ? AI_ICONS[step.does] : null) ?? ICONS[step.kind] ?? ClipboardText
  const rx = step.kind === 'start' || step.kind === 'end' ? 30 : 16
  const lines = wrap(`${n}. ${step.title}`.toUpperCase(), decision ? 12 : 14, 2)
  const ring = (grow, stroke, width, dashed) => (decision
    ? <polygon points={`${x + w / 2},${y - grow} ${x + w + grow},${y + h / 2} ${x + w / 2},${y + h + grow} ${x - grow},${y + h / 2}`} style={{ fill: 'none', stroke, strokeWidth: width, strokeDasharray: dashed }} />
    : <rect x={x - grow} y={y - grow} width={w + 2 * grow} height={h + 2 * grow} rx={rx + grow} style={{ fill: 'none', stroke, strokeWidth: width, strokeDasharray: dashed }} />)
  const stroke = { stroke: `var(--lane-${color})`, strokeWidth: 2, strokeDasharray: dash }
  const iconSize = decision ? 24 : ICON
  const iconY = decision ? y + 22 : y + 12
  const textY = decision ? y + h / 2 + 4 : y + 60
  return (
    <g className={glow ? 'wf-node wf-glow' : 'wf-node'} data-id={step.id} data-run={run} role="button" tabIndex={tab ? 0 : -1} aria-pressed={selected} aria-current={run === 'now' ? 'step' : undefined}
      aria-label={[label, run && RUN_WORDS[run], glow && GLOW_WORDS].filter(Boolean).join(', ')} onClick={onPick} onFocus={onPick} onKeyDown={onKey}>
      {glow && <Glow ring={ring} />}
      <g data-skip="" className="wf-focus" display="none">{ring(8, 'var(--ring)', 2)}</g>
      {run === 'now' && <g data-skip="">{ring(5, 'var(--accent)', 3)}<g className="wf-run-breath">{ring(5, 'var(--accent)', 3)}</g></g>}
      {selected && <g data-skip="">{ring(2, 'var(--surface)', 3)}{ring(6, 'var(--ink)', 2)}</g>}
      {slow && ring(4, 'var(--ink)', 2, '5 3')}
      {decision
        ? <polygon points={`${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}`} style={{ fill: tileFill, ...stroke }} />
        : <>
          <rect x={x} y={y + 3} width={w} height={h} rx={rx} style={{ fill: `var(--lane-${color})`, opacity: 0.18 }} />
          <rect x={x} y={y} width={w} height={h} rx={rx} style={{ fill: tileFill, ...stroke }} />
        </>}
      <title>{step.title}</title>
      <Icon x={x + (w - iconSize) / 2} y={iconY} width={iconSize} height={iconSize} weight="duotone" aria-hidden="true" style={{ color: `var(--lane-${color})` }} />
      <text style={{ ...TEXT, fontSize: decision ? 11 : 13, fontWeight: 800, fill: 'var(--ink)' }} textAnchor="middle">
        {lines.map((l, i) => (
          <tspan key={i} x={x + w / 2} y={decision ? textY + iconSize / 2 + 2 + (i - (lines.length - 1) / 2) * 13 : textY + 12 + i * 16}>{l}</tspan>
        ))}
      </text>
      {time && !decision && (
        <g>
          <rect x={x + w / 2 - Math.min(w - 16, time.length * 7 + 16) / 2} y={y + h - 30} width={Math.min(w - 16, time.length * 7 + 16)} height={20} rx={10} style={{ fill: 'var(--surface)' }} />
          <text x={x + w / 2} y={y + h - 16} textAnchor="middle" style={{ ...TEXT, fill: 'var(--ink)' }}>{time.length > 16 ? `${time.slice(0, 15)}…` : time}</text>
        </g>
      )}
      <Mark x={decision ? x + w / 4 : x + 16} y={decision ? y + h / 4 : y + 16} status={step.status} />
      {(step.kind === 'ai' || step.kind === 'gate') && <Badge x={x} y={y} w={w} step={step} />}
      {run === 'done' && <Passed x={decision ? x + w / 4 : x + 16} y={decision ? y + (3 * h) / 4 : y + h - 16} />}
    </g>
  )
}

/**
 * The workflow of a luong as an infographic: one SVG of tiles on a staircase joined by gradient arrows, with a
 * head of one to three lines above it and the legend under it. `selected` is a step id; picking and arrow keys call `onSelect(id)`.
 * Keys other than arrows go to `onKey(event, id)` unless `readOnly`. `caption` is a line for the foot (title, source, day approved).
 * At step "Chạy thử" `runState` maps a step id to done | now | todo (a step it does not name is todo), and `taken` holds the
 * branches the file went down as `<from>><to>` keys, whose labels are drawn bold. `highlight` is the Set of the step ids
 * to mark as just added or changed by the assistant. The hours ruler runs over the boxes; a step that forks with no label on
 * any branch has its arrows dashed and a button «Hồ sơ đi đường nào?» that calls `onFork(id)`.
 */
export default function WorkflowChart({ luong, selected, onSelect, onKey, onFork, readOnly = false, caption = '', runState, taken, highlight }) {
  const mid = useId().replace(/:/g, '')
  const svg = useRef(null)
  const laid = useMemo(() => layoutLuong(luong), [luong])
  const { hours, missing, slowest, aiSteps, gates } = useMemo(() => pathSummary(luong), [luong])
  const steps = luong.steps ?? []
  const at = new Map(laid.nodes.map((b) => [b.id, b]))
  const words = stepsText(luong)
  const ruler = useMemo(() => hoursRuler(luong), [luong])
  const blind = useMemo(() => unlabeledForks(luong), [luong])
  const lanes = (luong.lanes ?? []).map((l, i) => ({ ...l, color: (l.id === AI_LANE.id ? AI_LANE.color : l.color ?? i) % 8 }))
  const colorOf = new Map(lanes.map((l) => [l.id, l.color]))
  const colorStep = (s) => colorOf.get(s?.lane) ?? (s?.kind === 'ai' ? AI_LANE.color : 0)
  const stepOf = new Map(steps.map((s) => [s.id, s]))
  const headLines = headLinesOf({ hours, missing, aiSteps, gates })
  const legend = [...lanes.map((l) => ({ text: l.name, color: l.color })), ...LEGEND_TAIL.map((text) => ({ text }))]
  // Export parts (head and legend as SVG text); hidden on screen, `serialize` puts them into the file.
  let lx = 0
  let ly = 0
  const legendAt = legend.map((it) => {
    const wd = (it.color != null ? 18 : 0) + it.text.length * 7 + 20
    if (lx && lx + wd > Math.max(laid.width, 560)) { lx = 0; ly += 22 }
    const at = { ...it, x: lx, y: ly }
    lx += wd
    return at
  })
  const legendH = ly + 22 + 12
  const box = contentBox(laid)
  const vx = box.x0 - MARGIN
  // A fork badge sits above its box, in a band of its own, so it covers neither the status mark nor the ruler sentence.
  const band = blind.length > 0 ? 48 : 0
  const vy = box.y0 - MARGIN - band
  const vw = box.x1 - box.x0 + 2 * MARGIN
  const vh = box.y1 - box.y0 + 2 * MARGIN + band
  const centre = (id) => { const b = at.get(id); return [b.x + b.w / 2, b.y + b.h / 2] }

  const move = (e, id) => {
    const to = MOVE[e.key]
    if (!to) return false
    const next = steps[steps.findIndex((s) => s.id === id) + to]
    if (next) {
      e.preventDefault()
      onSelect(next.id)
      svg.current.querySelector(`[data-id="${CSS.escape(next.id)}"]`)?.focus()
    }
    return true
  }
  const keyed = (id) => (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (move(e, id) || readOnly) return
    onKey?.({ key: e.key, onCard: true, modified: false, composing: e.nativeEvent.isComposing }, id, e)
  }
  const first = steps.some((s) => s.id === selected) ? selected : steps[0]?.id

  return (
    <>
      <div className="wf-head">
        {headLines.map((t) => <p key={t}>{t}</p>)}
      </div>
      {ruler.total > 0 && (
        <div className="wf-ruler-box">
          <div className="wf-ruler" aria-hidden="true" style={{ width: vw }}>
            {ruler.marks.map((m) => <span key={m.at} className="wf-tick" data-end={m.at / ruler.total > 0.85 || undefined} style={{ left: `${(m.at / ruler.total) * 100}%` }}>{m.label}</span>)}
          </div>
          <p className="wf-ruler-text">{ruler.text}</p>
        </div>
      )}
      <div className="wf-stage" style={{ width: vw, height: vh }}>
      <svg ref={svg} xmlns="http://www.w3.org/2000/svg" width={vw} height={vh} viewBox={`${vx} ${vy} ${vw} ${vh}`}
        role="group" aria-label={`Biểu đồ quy trình: ${steps.length} bước, ${headLines.join(', ')}`} style={{ fontFamily: 'var(--font-body)' }}>
        <defs>
          {COLORS.map((c) => (
            <linearGradient key={c} id={`${mid}-t${c}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: `var(--lane-${c}-soft)` }} />
              <stop offset="1" style={{ stopColor: 'var(--surface)' }} />
            </linearGradient>
          ))}
          {COLORS.map((c) => (
            <marker key={c} id={`${mid}-m${c}`} viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="18" markerHeight="18" orient="auto">
              <path d="M0 0L10 5L0 10z" style={{ fill: `var(--lane-${c})`, stroke: 'var(--ink-3)', strokeWidth: 1, strokeLinejoin: 'round' }} />
            </marker>
          ))}
          {laid.edges.map((e, i) => {
            const [x1, y1] = centre(e.from)
            const [x2, y2] = centre(e.to)
            return (
              <linearGradient key={i} id={`${mid}-e${i}`} gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2 + (x1 === x2 && y1 === y2 ? 1 : 0)} y2={y2}>
                <stop offset="0" style={{ stopColor: `var(--lane-${colorStep(stepOf.get(e.from))})` }} />
                <stop offset="1" style={{ stopColor: `var(--lane-${colorStep(stepOf.get(e.to))})` }} />
              </linearGradient>
            )
          })}
        </defs>
        <rect x={vx} y={vy} width={vw} height={vh} style={{ fill: 'var(--surface)' }} />
        <g fill="none" strokeLinecap="butt">
          {laid.edges.map((e, i) => (
            <g key={i}>
              <path d={e.d} style={{ stroke: 'var(--ink-3)', strokeWidth: 12 }} />
              <path d={e.d} markerEnd={`url(#${mid}-m${colorStep(stepOf.get(e.to))})`} style={{ stroke: `url(#${mid}-e${i})`, strokeWidth: 10 }} />
            </g>
          ))}
        </g>
        {laid.edges.filter((e) => blind.includes(e.from)).map((e, i) => (
          <path key={i} d={e.d} fill="none" style={{ stroke: 'var(--accent)', strokeWidth: 4, strokeDasharray: '8 6' }} />
        ))}
        {laid.edges.filter((e) => e.label).map((e, i) => (
          <text key={i} x={e.lx} y={e.ly - 10} textAnchor="middle"
            style={{ ...TEXT, fontWeight: taken?.has(`${e.from}>${e.to}`) ? 800 : 600, fill: 'var(--ink)', paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 4, strokeLinejoin: 'round' }}>{e.label}</text>
        ))}
        {steps.map((s, i) => at.get(s.id) && (
          <Node key={s.id} step={s} n={i + 1} label={words[i]} box={at.get(s.id)} color={colorStep(s)} tileFill={`url(#${mid}-t${colorStep(s)})`} slow={s.id === slowest} selected={s.id === selected}
            tab={s.id === first} run={runState ? runState[s.id] ?? 'todo' : undefined} glow={highlight?.has(s.id)} onPick={() => selected !== s.id && onSelect(s.id)} onKey={keyed(s.id)} />
        ))}
        <g data-export="" display="none" aria-hidden="true">
          <g data-part="head">
            {headLines.map((t, i) => <text key={i} x={0} y={i * 18 + 14} style={{ ...TEXT, fontSize: 14, fontWeight: i ? 400 : 700, fill: i ? 'var(--ink-2)' : 'var(--ink)' }}>{t}</text>)}
          </g>
          <g data-part="caption" data-text={caption} />
          <g data-part="legend" data-h={legendH}>
            {legendAt.map((it, i) => (
              <g key={i}>
                {it.color != null && <circle cx={it.x + 6} cy={it.y + 10} r={6} style={{ fill: `var(--lane-${it.color})` }} />}
                <text x={it.x + (it.color != null ? 18 : 0)} y={it.y + 14} style={{ ...TEXT, fill: 'var(--ink-2)' }}>{it.text}</text>
              </g>
            ))}
          </g>
        </g>
      </svg>
      {blind.map((id) => at.get(id) && (
        <button key={id} type="button" className="wf-fork" style={{ left: at.get(id).x + at.get(id).w / 2 - vx, top: at.get(id).y - vy }}
          aria-label={`${FORK_WORDS} Bước ${steps.findIndex((s) => s.id === id) + 1}`} onClick={() => onFork?.(id)}>
          <GitFork aria-hidden="true" weight="bold" />{FORK_WORDS}
        </button>
      ))}
      </div>
      <ul className="wf-legend" aria-label="Màu của các vai">
        {lanes.map((l) => <li key={l.id}><span className="wf-dot" style={{ background: `var(--lane-${l.color})` }} />{l.name}</li>)}
        {LEGEND_TAIL.map((t) => <li key={t}>{t}</li>)}
      </ul>
      {caption && <p className="wf-caption">{caption}</p>}
      <ol className="sr-only" aria-label="Các bước của quy trình">{words.map((t, i) => <li key={steps[i].id}>{t}</li>)}</ol>
    </>
  )
}

// What the file holds: the chart as it is, without the marks of the screen (selection and focus).
function serialize(svgEl) {
  const clone = svgEl.cloneNode(true)
  clone.querySelectorAll('[data-skip]').forEach((n) => n.remove())
  // The head and the legend of the screen are HTML; the file gets them as text, and the picture grows to hold them.
  const parts = clone.querySelector('[data-export]')
  if (parts) {
    const [x, y, w, h] = clone.getAttribute('viewBox').split(' ').map(Number)
    const legendH = Number(parts.querySelector('[data-part="legend"]').getAttribute('data-h'))
    const top = y - HEAD_H
    const wide = Math.max(w, EXPORT_MIN_W)
    // The caption is wrapped by hand to the width of the file (about 6.5px a character).
    const slot = parts.querySelector('[data-part="caption"]')
    const lines = []
    let line = ''
    for (const word of (slot.getAttribute('data-text') ?? '').split(/\s+/).filter(Boolean)) {
      if (line && (line + ' ' + word).length * 6.5 > wide - 2 * MARGIN) { lines.push(line); line = word } else line = line ? `${line} ${word}` : word
    }
    if (line) lines.push(line)
    const capH = lines.length ? lines.length * 16 + 12 : 0
    lines.forEach((t, i) => {
      const el = clone.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'text')
      el.setAttribute('x', 0)
      el.setAttribute('y', i * 16 + 12)
      el.setAttribute('style', 'font-family:var(--font-body);font-size:12px;fill:var(--ink-2)')
      el.textContent = t
      slot.appendChild(el)
    })
    slot.setAttribute('transform', `translate(${x + MARGIN} ${y + h + legendH + 4})`)
    const head = parts.querySelector('[data-part="head"]')
    const legend = parts.querySelector('[data-part="legend"]')
    head.setAttribute('transform', `translate(${x + MARGIN} ${top + 8})`)
    legend.setAttribute('transform', `translate(${x + MARGIN} ${y + h + 4})`)
    parts.removeAttribute('display')
    const back = clone.querySelector('rect')
    back.setAttribute('width', wide)
    back.setAttribute('y', top)
    back.setAttribute('height', h + HEAD_H + legendH + capH)
    clone.setAttribute('viewBox', `${x} ${top} ${wide} ${h + HEAD_H + legendH + capH}`)
    clone.setAttribute('width', wide)
    clone.setAttribute('height', h + HEAD_H + legendH + capH)
  }
  const tokens = getComputedStyle(document.documentElement)
  return new XMLSerializer().serializeToString(clone)
    .replace(/var\((--[\w-]+)\)/g, (_, name) => tokens.getPropertyValue(name).trim().replace(/"/g, "'") || '#000')
}

const save = (blob, name) => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** Saves the chart as `<name>.svg`, with the colours of the tokens written out. */
export function downloadSvg(svgEl, name) {
  save(new Blob([serialize(svgEl)], { type: 'image/svg+xml' }), `${name}.svg`)
}

/** Saves the chart as `<name>.png`, drawn at twice its size. */
export function downloadPng(svgEl, name) {
  const text = serialize(svgEl)
  const [, , width, height] = text.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number)
  const img = new Image()
  return new Promise((resolve, reject) => {
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = width * 2
      canvas.height = height * 2
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      canvas.toBlob((blob) => { if (!blob) return reject(new Error('Không tạo được ảnh PNG')); save(blob, `${name}.png`); resolve() }, 'image/png')
    }
    img.onerror = () => reject(new Error('Không tạo được ảnh PNG'))
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`
  })
}
