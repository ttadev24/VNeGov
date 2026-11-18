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
import { useId, useMemo, useRef } from 'react'
import { layoutLuong } from '../../../lib/luongLayout.js'
import { pathSummary, stepsText, wrap } from '../../../lib/luongView.js'

const LABEL_W = 112
const PAD = 12
const FOOT = 24
const OPTS = { laneLabel: LABEL_W, cellW: 144, cellH: 80, gap: 24 }
const CHARS = 18
const TEXT = { fontFamily: 'var(--font-body)', fontSize: 12 }
const MOVE = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }
const MARKS = { kept: ['✓'], edited: ['✓'], ai: ['AI'], unsourced: ['?'] }

const timeText = (s) => (s.time?.hours != null ? `${s.time.hours} giờ` : s.time?.days != null ? `${s.time.days} ngày` : s.time?.text ?? '')

function Mark({ x, y, status }) {
  const [sign] = MARKS[status] ?? []
  if (!sign) return null
  const warn = status === 'unsourced'
  const fill = status === 'ai' ? 'var(--ink)' : warn ? 'var(--surface)' : 'var(--ok)'
  return (
    <g aria-hidden="true">
      <circle cx={x} cy={y} r={11} style={{ fill, stroke: warn ? 'var(--warn)' : 'var(--surface)', strokeWidth: 2 }} />
      <text x={x} y={y + 4} textAnchor="middle" style={{ ...TEXT, fontWeight: 800, fill: warn ? 'var(--warn)' : 'var(--on-accent)' }}>{sign}</text>
    </g>
  )
}

function Node({ step, n, label, box, color, slow, selected, tab, onPick, onKey }) {
  const { x, y, w, h } = box
  const fill = step.kind === 'decision' ? 'var(--ink)' : `var(--lane-${color})`
  const time = timeText(step)
  const decision = step.kind === 'decision'
  const lines = wrap(decision ? step.title : `${n} · ${step.title}`, decision ? 14 : CHARS, 2)
  const ring = (grow, stroke, width, dash) => (decision
    ? <polygon points={`${x + w / 2},${y - grow} ${x + w + grow},${y + h / 2} ${x + w / 2},${y + h + grow} ${x - grow},${y + h / 2}`} style={{ fill: 'none', stroke, strokeWidth: width, strokeDasharray: dash }} />
    : <rect x={x - grow} y={y - grow} width={w + 2 * grow} height={h + 2 * grow} rx={(step.kind === 'task' ? 10 : h / 2) + grow} style={{ fill: 'none', stroke, strokeWidth: width, strokeDasharray: dash }} />)
  return (
    <g className="wf-node" data-id={step.id} role="button" tabIndex={tab ? 0 : -1} aria-pressed={selected} aria-label={label} onClick={onPick} onFocus={onPick} onKeyDown={onKey}>
      <g data-skip="" className="wf-focus" display="none">{ring(8, 'var(--ring)', 2)}</g>
      {selected && <g data-skip="">{ring(2, 'var(--surface)', 3)}{ring(6, 'var(--ink)', 2)}</g>}
      {slow && ring(4, 'var(--ink)', 2, '5 3')}
      {decision
        ? <polygon points={`${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}`} style={{ fill }} />
        : <rect x={x} y={y} width={w} height={h} rx={step.kind === 'task' ? 10 : h / 2} style={{ fill }} />}
      <title>{step.title}</title>
      <text style={{ ...TEXT, fontWeight: 700, fill: 'var(--on-accent)' }} textAnchor={decision ? 'middle' : 'start'}>
        {lines.map((l, i) => (
          <tspan key={i} x={decision ? x + w / 2 : x + (step.kind === 'task' ? 10 : 18)} y={decision ? y + h / 2 + (i - (lines.length - 1) / 2) * 14 + 4 : y + 20 + i * 15}>{l}</tspan>
        ))}
      </text>
      {time && !decision && (
        <g>
          <rect x={x + (step.kind === 'task' ? 10 : 18)} y={y + h - 26} width={Math.min(w - 24, time.length * 7 + 16)} height={18} rx={9} style={{ fill: 'var(--surface)' }} />
          <text x={x + (step.kind === 'task' ? 18 : 26)} y={y + h - 13} style={{ ...TEXT, fill: 'var(--ink)' }}>{time.length > 14 ? `${time.slice(0, 13)}…` : time}</text>
        </g>
      )}
      {/* On a diamond the mark sits on the middle of its upper right edge, so it touches the shape. */}
      <Mark x={decision ? x + (w * 3) / 4 : x + w - 4} y={decision ? y + h / 4 : y + 4} status={step.status} />
    </g>
  )
}

/**
 * The swimlane chart of a luong as one SVG. `selected` is a step id; picking and arrow keys call `onSelect(id)`.
 * Keys other than arrows go to `onKey(event, id)` unless `readOnly`. `caption` is a line for the foot (title, source, day approved).
 */
export default function WorkflowChart({ luong, selected, onSelect, onKey, readOnly = false, caption = '' }) {
  const mid = useId().replace(/:/g, '')
  const svg = useRef(null)
  const laid = useMemo(() => layoutLuong(luong, OPTS), [luong])
  const { hours, missing, slowest } = useMemo(() => pathSummary(luong), [luong])
  const steps = luong.steps ?? []
  const at = new Map(laid.nodes.map((b) => [b.id, b]))
  const words = stepsText(luong)
  const lanes = laid.lanes.map((l, i) => {
    const lane = (luong.lanes ?? []).find((x) => x.id === l.id)
    return { ...l, name: lane?.name ?? l.id, color: (lane?.color ?? i) % 8, count: steps.filter((s) => s.lane === l.id).length }
  })
  const colorOf = new Map(lanes.map((l) => [l.id, l.color]))
  const total = `Tổng ${hours} giờ làm việc của đường chính · ${lanes.length} vai · ${steps.length} bước${missing ? ` · chưa tính ${missing} bước không có số` : ''}`
  const foot = caption ? 2 : 1
  const W = laid.width
  const H = laid.height + foot * FOOT + 8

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
      <svg ref={svg} xmlns="http://www.w3.org/2000/svg" width={W + 2 * PAD} height={H + 2 * PAD} viewBox={`${-PAD} ${-PAD} ${W + 2 * PAD} ${H + 2 * PAD}`}
        role="group" aria-label={`Biểu đồ quy trình: ${steps.length} bước, ${lanes.length} vai, ${hours} giờ làm việc ở đường chính`} style={{ fontFamily: 'var(--font-body)' }}>
        <defs>
          <marker id={`${mid}-a`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" style={{ fill: 'var(--ink-2)' }} />
          </marker>
        </defs>
        <rect x={-PAD} y={-PAD} width={W + 2 * PAD} height={H + 2 * PAD} style={{ fill: 'var(--surface)' }} />
        {lanes.map((l) => (
          <g key={l.id}>
            <rect x={0} y={l.y} width={W} height={l.h} style={{ fill: `var(--lane-${l.color}-soft)` }} />
            <rect x={0} y={l.y} width={LABEL_W} height={l.h} style={{ fill: `var(--lane-${l.color})` }} />
            <text x={10} y={l.y + l.h / 2 - 2} style={{ ...TEXT, fontWeight: 700, fill: 'var(--on-accent)' }}>
              {wrap(l.name, 14, 3).map((t, i) => <tspan key={i} x={10} dy={i ? 15 : 0}>{t}</tspan>)}
              <tspan x={10} dy={16} style={{ fontWeight: 500 }}>{l.count} bước</tspan>
            </text>
          </g>
        ))}
        <g fill="none" style={{ stroke: 'var(--ink-2)', strokeWidth: 1.5 }}>
          {laid.edges.map((e, i) => (
            <path key={i} d={e.points.map(([px, py], j) => `${j ? 'L' : 'M'}${px} ${py}`).join(' ')} markerEnd={`url(#${mid}-a)`} strokeDasharray={e.back ? '6 4' : undefined} />
          ))}
        </g>
        {laid.edges.filter((e) => e.label).map((e, i) => {
          const [, p1, p2] = e.points
          const flat = Math.abs(p2[1] - p1[1]) < 20
          const along = e.back || e.gutter
          const lx = along ? (p1[0] + p2[0]) / 2 : p1[0]
          const ly = along ? p1[1] - 5 : flat ? p1[1] - 6 : (p1[1] + p2[1]) / 2
          return (
            <text key={i} x={lx} y={ly} textAnchor={along || flat ? 'middle' : 'start'} dx={along || flat ? 0 : 4}
              style={{ ...TEXT, fontWeight: 600, fill: 'var(--ink)', paintOrder: 'stroke', stroke: 'var(--surface)', strokeWidth: 4, strokeLinejoin: 'round' }}>{e.label}</text>
          )
        })}
        {steps.map((s, i) => at.get(s.id) && (
          <Node key={s.id} step={s} n={i + 1} label={words[i]} box={at.get(s.id)} color={colorOf.get(s.lane) ?? 0} slow={s.id === slowest} selected={s.id === selected}
            tab={s.id === first} onPick={() => selected !== s.id && onSelect(s.id)} onKey={keyed(s.id)} />
        ))}
        <text x={0} y={laid.height + FOOT} style={{ ...TEXT, fill: 'var(--ink-2)' }}>{total}</text>
        {caption && <text x={0} y={laid.height + 2 * FOOT} style={{ ...TEXT, fill: 'var(--ink-2)' }}>{caption}</text>}
      </svg>
      <ol className="sr-only" aria-label="Các bước của quy trình">{words.map((t, i) => <li key={steps[i].id}>{t}</li>)}</ol>
    </>
  )
}

// What the file holds: the chart as it is, without the marks of the screen (selection and focus).
function serialize(svgEl) {
  const clone = svgEl.cloneNode(true)
  clone.querySelectorAll('[data-skip]').forEach((n) => n.remove())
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
  const { width, height } = svgEl.viewBox.baseVal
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
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialize(svgEl))}`
  })
}
