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
import { useRef, useState } from 'react'
import { ArrowClockwise, Check, CircleNotch, Hourglass, Minus, Warning, X } from '@phosphor-icons/react'
import { docType, fileLooksLike, readerHttpMessage } from '../../../lib/reader.js'
import { LABELS, guessLabel, jobLines, relabel } from '../../../lib/sketchStart.js'

export const MAX_START_FILES = 5
const MAX_BYTES = 10 * 1024 * 1024
const NOT_REAL = 'Nội dung tệp không phải PDF hoặc Word thật (có thể đã đổi đuôi). Hãy chọn đúng tệp PDF hoặc Word (.docx).'
const ICONS = { idle: Minus, wait: Hourglass, busy: CircleNotch, done: Check, empty: Minus, error: Warning, blocked: Warning }
const WORDS = { idle: 'Chưa chạy', busy: 'Đang chạy…' }

function Line({ job, disabled, onRetry, onGo }) {
  const Icon = ICONS[job.status]
  const words = WORDS[job.status] ?? (job.status === 'done' ? `Xong${job.text ? `: ${job.text}` : ''}` : job.text)
  return (
    <li className="xs-job" data-status={job.status}>
      <Icon aria-hidden="true" className={job.status === 'busy' ? 'xs-spin' : undefined} />
      <span className="xs-job-name">{job.label}</span>
      {/* A blocked sentence is the same on three lines: the list says it once, below. */}
      <span className="xs-job-say" role={job.status === 'blocked' ? undefined : 'status'}>{words}</span>
      {job.status === 'error' && <button type="button" className="btn btn-sm" aria-label={`Thử lại: ${job.label}`} aria-disabled={disabled || undefined} onClick={() => { if (!disabled) onRetry(job.id) }}><ArrowClockwise aria-hidden="true" />Thử lại</button>}
      {job.status === 'blocked' && <button type="button" className="btn btn-sm" aria-label={`Sang bước Thông tin: ${job.label}`} onClick={() => onGo('thong-tin')}>Sang bước Thông tin</button>}
    </li>
  )
}

/**
 * The start screen below the code box: a drop zone for up to five PDF or Word files, each labelled by what it is, and one progress
 * line per job of the sketch. `files` is [{ file, name, label }]. The sketch itself starts from «Phác thủ tục» under it.
 */
export default function StartStep({ files, setFiles, jobs, onRetry, onGo, onMore, canMore, disabled }) {
  const picker = useRef(null)
  const [over, setOver] = useState(false)
  const [problem, setProblem] = useState('')
  const [said, setSaid] = useState('')
  const full = files.length >= MAX_START_FILES

  // Kept in a ref: two drops in a row must each add to the files the other left, not to the ones of the last render.
  const now = useRef(files)
  now.current = files
  const put = (next) => { now.current = next; setFiles(next) }

  async function take(list) {
    let problemNow = ''
    const good = []
    for (const file of list) {
      const type = docType(file)
      if (!type) { problemNow = 'Chỉ nhận tệp PDF hoặc Word (.docx).'; continue }
      if (file.size > MAX_BYTES) { problemNow = readerHttpMessage({ status: 413 }); continue }
      if (!fileLooksLike(new Uint8Array(await file.slice(0, 5).arrayBuffer()), type)) { problemNow = NOT_REAL; continue }
      good.push(file)
    }
    let next = now.current
    let saidNow = ''
    for (const file of good) {
      if (next.length >= MAX_START_FILES) { problemNow = `Tối đa ${MAX_START_FILES} tệp.`; break }
      next = [...next, { file, name: file.name, label: guessLabel(file.name) }]
      if (next[next.length - 1].label === 'to-khai') {
        const r = relabel(next, next.length - 1, 'to-khai')
        next = r.files
        if (r.moved) saidNow = `«${r.moved}» không còn là «Mẫu tờ khai»: chỉ một tệp là mẫu tờ khai.`
      }
    }
    setProblem(problemNow)
    setSaid(saidNow)
    put(next)
  }
  const change = (i, label) => {
    const r = relabel(now.current, i, label)
    setSaid(r.moved ? `«${r.moved}» không còn là «Mẫu tờ khai»: chỉ một tệp là mẫu tờ khai.` : '')
    put(r.files)
  }
  const open = () => picker.current.click()

  return (
    <div className="xs-start">
      <div
        className="reader-drop" data-over={over || undefined} role="group" tabIndex={0} aria-labelledby="xs-drop-say" aria-describedby="xs-drop-limit"
        onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open() } }}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false) }}
        onDrop={(e) => { e.preventDefault(); setOver(false); take([...e.dataTransfer.files]) }}
      >
        <p id="xs-drop-say" className="reader-say">{over ? 'Thả tệp để thêm' : 'Kéo mẫu tờ khai, quy trình nội bộ hay quyết định công bố vào đây'}</p>
        <button type="button" className="btn" disabled={full} onClick={open}>Chọn tệp</button>
        <p id="xs-drop-limit" className="reader-limit">PDF có lớp chữ hoặc Word .docx, tối đa {MAX_START_FILES} tệp, mỗi tệp 10 MB. Không bắt buộc.</p>
        <input ref={picker} type="file" multiple accept=".pdf,.docx" className="sr-only" tabIndex={-1} aria-hidden="true"
          onChange={(e) => { take([...e.target.files]); e.target.value = '' }} />
      </div>
      <p className="reader-error" role="alert">{problem && <><X aria-hidden="true" /> {problem}</>}</p>
      <p className="xs-said" role="status">{said}</p>
      {files.length > 0 && (
        <ul className="xs-files" aria-label="Tệp đã chọn">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`}>
              <span className="xs-file-name">{f.name}</span>
              <span className="xs-file-ctl">
                <select aria-label={`Loại tài liệu, ${f.name}`} value={f.label} onChange={(e) => change(i, e.target.value)}>
                  {LABELS.map((l) => <option key={l.id} value={l.id}>{l.text}</option>)}
                </select>
                <button type="button" className="btn btn-ghost" aria-label={`Bỏ tệp ${f.name}`} onClick={() => { setSaid(''); put(now.current.filter((_, j) => j !== i)) }}>Bỏ tệp</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="sr-only" role="status">{jobLines(jobs).find((j) => j.status === 'blocked')?.text ?? ''}</p>
      <ul id="xs-jobs" className="xs-jobs" tabIndex={-1} aria-label="Các việc của phác thủ tục">
        {jobLines(jobs).map((job) => <Line key={job.id} job={job} disabled={disabled} onRetry={onRetry} onGo={onGo} />)}
      </ul>
      {canMore && <p><button type="button" className="btn" aria-disabled={disabled || undefined} onClick={() => { if (!disabled) onMore() }}>Phác tiếp phần còn thiếu</button></p>}
    </div>
  )
}
