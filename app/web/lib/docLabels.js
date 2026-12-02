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
import { docType, readerHttpMessage } from './reader.js'

export const LABELS = [
  { id: 'to-khai', text: 'Mẫu tờ khai' },
  { id: 'quy-trinh', text: 'Quy trình nội bộ' },
  { id: 'quyet-dinh', text: 'Quyết định công bố' },
]

const MAX_FILES = 5
const MAX_BYTES = 10 * 1024 * 1024

export const movedSentence = (name) => `«${name}» không còn là «Mẫu tờ khai»: chỉ một tệp là mẫu tờ khai.`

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

/**
 * The held files with the added { file, name, label } ones, under both file rules: at most five, and one form, where the
 * newer one wins. `moved` names the files that stopped being the form.
 */
export function mergeFiles(held, added) {
  let files = held
  const moved = []
  for (const f of added.slice(0, MAX_FILES - held.length)) {
    const r = relabel([...files, f], files.length, f.label)
    files = r.files
    if (r.moved) moved.push(r.moved)
  }
  const refused = held.length + added.length > MAX_FILES ? [`Tối đa ${MAX_FILES} tệp.`] : []
  return { files, refused, moved }
}

/**
 * The chosen files with the picked ones added as { file, name, label }, one sentence for each reason a file was left out, and
 * the names of the files that stopped being the form.
 */
export function addFiles(files, picked) {
  const refused = []
  const good = []
  for (const file of picked) {
    if (!docType(file)) refused.push('Chỉ nhận tệp PDF hoặc Word (.docx).')
    else if (file.size > MAX_BYTES) refused.push(readerHttpMessage({ status: 413 }))
    else good.push({ file, name: file.name, label: guessLabel(file.name) })
  }
  const merged = mergeFiles(files, good)
  return { files: merged.files, refused: [...refused, ...merged.refused], moved: merged.moved }
}
