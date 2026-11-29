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
'use client'
import Link from 'next/link'
import { ArrowLeft, Check, FolderOpen } from '@phosphor-icons/react'
import { fmtDateTime } from '../../lib/helpers.js'
import { sealText } from '../../lib/precheck.js'
import { FILE_STEP_LABEL } from '../../lib/trackView.js'
import CheckSeal from '../precheck/CheckSeal.js'

const STATE_WORD = { done: 'đã xong', now: 'bước hiện tại', todo: 'chưa tới' }

/**
 * A pre-check file followed by its PCB code (DESIGN.md section 5, Tracking code box): the check stamp of the newest result on top,
 * the four marks of the file sent to the Sở (the last one says what the machine found on the re-check), the Sở's answer, and the
 * way back into the file. A file never sent to the Sở has no marks.
 */
export default function FileTrack({ file, onLeave }) {
  const { precheck } = file
  const track = precheck?.track
  const answer = precheck?.answer
  const result = precheck?.result
  return (
    <div className="file-track">
      {result && <CheckSeal result={result} />}
      {track && (
        <section className="card file-track-marks" aria-labelledby="h-file-marks">
          <h2 id="h-file-marks">Hồ sơ gửi Sở</h2>
          <ol aria-label="Các mốc của hồ sơ">
            {track.map((step) => (
              <li key={step.key} data-state={step.state}>
                <span className="file-mark" aria-hidden="true">{step.state === 'done' && <Check weight="bold" />}</span>
                <span>
                  <b>{step.key === 'kiem-lai' && step.state === 'done' && result ? `${FILE_STEP_LABEL[step.key]}: ${sealText(result).slice('Kết quả kiểm trước: '.length)}` : FILE_STEP_LABEL[step.key]}</b>
                  <span className="visually-hidden">, {STATE_WORD[step.state]}</span>
                  {step.at && <time className="track-meta" dateTime={step.at}>{fmtDateTime(step.at)}</time>}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {answer && (
        <section className="card track-answer" aria-label="Câu trả lời của Sở">
          <p className="track-text">{answer.text}</p>
          {answer.approvedAt && <p className="track-meta">Đã duyệt {fmtDateTime(answer.approvedAt)}</p>}
        </section>
      )}
      <div className="file-track-actions">
        <Link className="btn btn-primary" href={`/phieu?ma=${encodeURIComponent(file.code)}`}><FolderOpen aria-hidden="true" />Mở hồ sơ</Link>
        <button type="button" className="btn" onClick={onLeave}><ArrowLeft aria-hidden="true" />Tra mã khác</button>
      </div>
    </div>
  )
}
