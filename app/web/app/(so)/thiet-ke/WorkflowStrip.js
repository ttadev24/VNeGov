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
import { Paperclip, X } from '@phosphor-icons/react'

export const MAX_FILES = 5
const PRIVACY = 'Tài liệu được gửi tới Claude (Anthropic) để phác; đơn vị chọn Ollama thì tài liệu không rời máy chủ'

/** The drop zone of the sketch: PDF or Word files, up to five. A copy of the form reader's, for several files. */
function Drop({ choose, full }) {
  const picker = useRef(null)
  const [over, setOver] = useState(false)
  const open = () => picker.current.click()
  const take = (list) => { if (list?.length) choose([...list]) }
  return (
    <div
      className="reader-drop" data-over={over || undefined} role="group" tabIndex={0} aria-labelledby="wf-drop-say" aria-describedby="wf-drop-limit"
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open() } }}
      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false) }}
      onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files) }}
    >
      <p id="wf-drop-say" className="reader-say">{over ? 'Thả tệp để tải lên' : 'Kéo tài liệu quy trình vào đây'}</p>
      <button type="button" className="btn" disabled={full} onClick={open}>Chọn tệp</button>
      <p id="wf-drop-limit" className="reader-limit">PDF có lớp chữ hoặc Word .docx, tối đa {MAX_FILES} tệp, mỗi tệp 10 MB, 50 trang</p>
      <input ref={picker} type="file" multiple accept=".pdf,.docx" className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={(e) => { take(e.target.files); e.target.value = '' }} />
    </div>
  )
}

/**
 * The strip above the chart: the files as chips (a chip of a file already in the workflow has no remove button),
 * the one-sentence box and the buttons the tab passes in `children`. With no file and no chart it shows the drop zone first.
 */
export default function WorkflowStrip({ files, locked, prompt, setPrompt, onFiles, onRemove, busy, problem, provider, empty, children }) {
  const more = useRef(null)
  const full = files.length >= MAX_FILES
  return (
    <section className="wf-strip" aria-label="Tài liệu và yêu cầu">
      {empty && !locked && <Drop choose={onFiles} full={full} />}
      <ul className="wf-files" aria-label="Tệp nguồn">
        {files.map((f) => (
          <li key={f.sha256} className="chip">
            <Paperclip aria-hidden="true" />{f.name}
            {!f.locked && !locked && <button type="button" className="wf-chip-x" aria-label={`Bỏ ${f.name}`} onClick={() => onRemove(f.sha256)}><X aria-hidden="true" /></button>}
          </li>
        ))}
        {!empty && !locked && (
          <li>
            <button type="button" className="btn btn-sm btn-ghost" disabled={full} onClick={() => more.current.click()}><Paperclip aria-hidden="true" />Thêm tệp</button>
            <input ref={more} type="file" multiple accept=".pdf,.docx" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { onFiles([...e.target.files]); e.target.value = '' }} />
          </li>
        )}
      </ul>
      <p className="reader-error" role="alert">{problem && <><X aria-hidden="true" /> {problem}</>}</p>
      {provider === 'anthropic' && <p className="help-line" id="wf-privacy">{PRIVACY}</p>}
      {provider === 'ollama' && <p className="help-line" id="wf-privacy">Phác bằng mô hình trên máy: tài liệu không rời máy chủ.</p>}
      {!locked && (
        <div className="wf-prompt">
          <label htmlFor="wf-prompt" className="sr-only">Yêu cầu cho quy trình</label>
          <input id="wf-prompt" value={prompt} maxLength={500} disabled={Boolean(busy)} placeholder="Ví dụ: Tạo quy trình cấp bản sao từ sổ gốc cho phường, có nhánh trả lại khi chưa đạt"
            aria-describedby={provider ? 'wf-privacy' : undefined} onChange={(e) => setPrompt(e.target.value)} />
          {children}
        </div>
      )}
      <p className="foot-status" role="status">{busy}</p>
    </section>
  )
}
