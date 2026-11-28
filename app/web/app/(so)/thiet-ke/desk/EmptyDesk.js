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
import { PLACES, DEFAULT_PROMPT, errorText, isBusyRun, request } from '../../../../lib/agentIntake.js'
import { LABELS, addFiles, mergeFiles, movedSentence, relabel } from '../../../../lib/docLabels.js'
import { canBuild } from '../../../../lib/desk.js'
import { lookUp } from '../../../../lib/lookUp.js'
import { lookupCode } from '../../../../lib/workshop.js'
import { Question } from '../BoardHeader.js'
import Tray from './Tray.js'

const TRAYS = LABELS.map((label) => ({ ...label, note: label.id === 'quyet-dinh' ? 'Không bắt buộc' : 'Cần cho thủ tục này' }))

/**
 * The empty desk: the code box, three trays for the source files and «Dựng». `start` is the agent's start(request) and
 * `onStarted(code, files)` hears that the run began. `prefill` ({ text, files }) is what «Thử với tài liệu mẫu» puts on the desk;
 * `sampleAsk` is the question it asks about a sample already drafted.
 */
export default function EmptyDesk({ code: given = '', start, onStarted, onSample, sampleAsk, prefill, readOnly, busy }) {
  const [typed, setTyped] = useState(given ?? '')
  const [files, setFiles] = useState([])
  const [found, setFound] = useState(null) // the lookup of the code typed: { code, service } | { code, service: null } | null
  const [name, setName] = useState('')
  const [jurisdiction, setJurisdiction] = useState(null)
  const [said, setSaid] = useState([])
  const [problem, setProblem] = useState('')
  const [sending, setSending] = useState(false)
  const held = useRef([])
  const working = useRef(false)
  const code = lookupCode(typed)
  const inCatalogue = !code ? null : found?.code === code ? found.service !== null : null

  useEffect(() => {
    if (!prefill) return
    held.current = prefill.files ?? []
    setFiles(held.current)
  }, [prefill])

  // The code is looked up once it has its whole form; an answer for a code typed over meanwhile is dropped.
  useEffect(() => {
    if (!code) return
    let dead = false
    lookUp(code).then((service) => { if (!dead) setFound({ code, service }) }, () => { if (!dead) setFound({ code, service: null, failed: true }) })
    return () => { dead = true }
  }, [code])

  const set = (next) => {
    held.current = next
    setFiles(next)
  }
  const add = (list, label) => {
    const added = addFiles(held.current, list)
    // Files put on a tray take its label; those on the common area keep what their name guessed.
    const taken = label ? added.files.map((f, i) => (i >= held.current.length ? { ...f, label } : f)) : added.files
    let next = taken
    const moved = [...added.moved]
    if (label === 'to-khai') {
      const at = next.findIndex((f, i) => i >= held.current.length && f.label === 'to-khai')
      if (at >= 0) { const r = relabel(next, at, 'to-khai'); next = r.files; if (r.moved) moved.push(r.moved) }
    }
    set(next)
    setSaid([...added.refused, ...moved.map(movedSentence)])
  }
  const move = (file, label) => {
    const at = held.current.indexOf(file)
    const r = relabel(held.current, at, label)
    set(r.files)
    setSaid(r.moved ? [movedSentence(r.moved)] : [])
  }
  const remove = (file) => {
    set(held.current.filter((f) => f !== file))
    setSaid([])
  }

  const verdict = canBuild({ code, inCatalogue, name, jurisdiction, files })
  const typedOnlyName = inCatalogue === false

  async function build() {
    if (!verdict.ok || working.current) return
    working.current = true
    setSending(true)
    setProblem('')
    const sent = held.current
    try {
      const id = await start(request({ code, name: name.trim(), jurisdiction, prompt: DEFAULT_PROMPT, files: sent.map(({ error, ...f }) => f) }))
      if (id !== null) onStarted(code, sent)
    } catch (err) {
      setProblem(isBusyRun(err) ? `${errorText(err)} Bạn mở lượt đó từ danh sách thủ tục.` : errorText(err))
      set(sent.map((f) => (err.upload && f.file === err.upload ? { ...f, error: errorText(err) } : f)))
    } finally {
      working.current = false
      setSending(false)
    }
  }

  const off = readOnly || sending
  return (
    <div
      className="desk-empty"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); if (!off) add([...e.dataTransfer.files], null) }}
    >
      <fieldset className="desk-form" disabled={readOnly}>
        <legend className="sr-only">Dựng thủ tục mới</legend>
        <div className="field desk-code">
          <label htmlFor="desk-code">Mã thủ tục</label>
          <input id="desk-code" inputMode="decimal" autoComplete="off" placeholder="1.004873" value={typed}
            disabled={off} aria-describedby="desk-code-note" onChange={(e) => setTyped(e.target.value)} />
          <p id="desk-code-note" className="desk-note" role="status">
            {!code && 'Gõ mã đủ dạng, ví dụ 1.004873.'}
            {code && inCatalogue === null && 'Đang tra mã thủ tục…'}
            {code && inCatalogue && (found.service.service?.name ?? found.service.current?.name ?? 'Có trong danh mục.')}
            {code && typedOnlyName && 'Mã này chưa có trong danh mục quốc gia. Bạn vẫn dựng được: nhập tên và nơi nộp.'}
          </p>
        </div>
        {typedOnlyName && (
          <div className="desk-new">
            <div className="field">
              <label htmlFor="desk-name">Tên thủ tục</label>
              <input id="desk-name" maxLength={300} value={name} disabled={off} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="field" role="group" aria-labelledby="desk-place">
              <span id="desk-place" className="desk-label">Nơi nộp</span>
              <div className="desk-places">
                {PLACES.map((p) => (
                  <button key={p.id} type="button" className="btn" aria-pressed={jurisdiction === p.id} disabled={off} onClick={() => setJurisdiction(p.id)}>{p.text}</button>
                ))}
              </div>
            </div>
          </div>
        )}
        <div className="desk-trays">
          {TRAYS.map((tray) => (
            <Tray key={tray.id} tray={tray} trays={TRAYS} files={files.filter((f) => f.label === tray.id)} disabled={off}
              onAdd={add} onRemove={remove} onMove={move} />
          ))}
        </div>
        <p className="desk-note">Thả tệp PDF hoặc Word (.docx) vào một khay, hoặc thả ra ngoài khay để máy đoán khay. Tối đa 5 tệp, mỗi tệp 10 MB.</p>
        {said.length > 0 && <ul className="desk-said" role="status">{said.map((line, i) => <li key={i}>{line}</li>)}</ul>}
        <div className="desk-go">
          <button type="button" className="btn btn-primary" disabled={!verdict.ok || off} aria-describedby="desk-why" onClick={build}>
            {sending ? 'Đang gửi…' : 'Dựng'}
          </button>
          {!readOnly && !sampleAsk && <button type="button" className="btn" disabled={off || !!busy} onClick={onSample}>Thử với tài liệu mẫu</button>}
        </div>
        <p id="desk-why" className="desk-note">{!verdict.ok && verdict.why}</p>
        {problem && <p className="error-block" role="alert">{problem}</p>}
      </fieldset>
      {readOnly && <p className="role-banner">Vai trò của bạn chỉ xem; không dựng thủ tục mới được.</p>}
      {!readOnly && sampleAsk && <Question question={sampleAsk} busy={busy} />}
    </div>
  )
}
