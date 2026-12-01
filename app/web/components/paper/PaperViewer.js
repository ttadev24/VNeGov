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

const validBox = (box) => Array.isArray(box) && box.length === 4 && box.every(Number.isFinite)

/**
 * The pages of the paper, each with a frame round every field read from it. `sheets` is [{ src, page }]: a photo has one sheet and the
 * object URL of the file; a PDF has one sheet per page and the small picture the reader sent back. A frame is placed by its share of the
 * page size, so it follows the picture at any width; its number is the number of the field in the list beside it.
 * The frames only point: the list is where a person reads and corrects.
 */
export default function PaperViewer({ sheets, fields }) {
  return (
    <div className="paper-view">
      {sheets.map(({ src, page }, n) => (
        <figure key={src} className="paper-sheet">
          <img src={src} alt={sheets.length > 1 ? `Trang ${n + 1} của giấy tờ` : 'Giấy tờ bạn vừa chọn'} />
          {page && fields.map((f, i) => (validBox(f.box) && f.page === n + 1 ? (
            <div
              key={f.id}
              className="paper-box"
              aria-hidden="true"
              style={{ left: `${(f.box[0] / page.width) * 100}%`, top: `${(f.box[1] / page.height) * 100}%`, width: `${(f.box[2] / page.width) * 100}%`, height: `${(f.box[3] / page.height) * 100}%` }}
            >
              <i>{i + 1}</i>
            </div>
          ) : null))}
        </figure>
      ))}
    </div>
  )
}
