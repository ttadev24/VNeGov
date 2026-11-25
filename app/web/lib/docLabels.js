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
import { docType, readerHttpMessage } from './reader.js'

export const LABELS = [
  { id: 'to-khai', text: 'Mẫu tờ khai' },
  { id: 'quy-trinh', text: 'Quy trình nội bộ' },
  { id: 'quyet-dinh', text: 'Quyết định công bố' },
]

const MAX_FILES = 5
const MAX_BYTES = 10 * 1024 * 1024

export function guessLabel(name) {
  const n = String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase()
  if (/to-khai|to khai|mau/.test(n)) return 'to-khai'
  if (/\bqt\b|quy-trinh|quy trinh/.test(n)) return 'quy-trinh'
  return 'quyet-dinh'
}

// Only one file may be the form: the older one falls back to its guess (or quyet-dinh).
export function relabel(files, i, label) {
  let moved = null
  const next = files.map((f, j) => {
    if (j === i) return { ...f, label }
    if (label === 'to-khai' && f.label === 'to-khai') {
      moved = f.name
      const g = guessLabel(f.name)
      return { ...f, label: g === 'to-khai' ? 'quyet-dinh' : g }
    }
    return f
  })
  return { files: next, moved }
}

/** The chosen files with the picked ones added as { file, name, label }, and one sentence for each reason a file was left out. */
export function addFiles(files, picked) {
  let next = files
  const refused = []
  let over = false
  for (const file of picked) {
    if (!docType(file)) { refused.push('Chỉ nhận tệp PDF hoặc Word (.docx).'); continue }
    if (file.size > MAX_BYTES) { refused.push(readerHttpMessage({ status: 413 })); continue }
    if (next.length >= MAX_FILES) { over = true; continue }
    const label = guessLabel(file.name)
    next = relabel([...next, { file, name: file.name, label }], next.length, label).files
  }
  if (over) refused.push(`Tối đa ${MAX_FILES} tệp.`)
  return { files: next, refused }
}
