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
import { gzipSync, gunzipSync } from 'node:zlib'
import { HttpError } from './forms.js'

const BLOCK = 512
const NAME_RE = /^[a-z0-9][a-z0-9.-]*(\/[a-z0-9][a-z0-9.-]*)*$/
// shortcut: no ustar prefix field, names over 100 bytes are refused; upgrade if packages need deeper paths.
const NAME_MAX = 100

function checkName(name) {
  if (name.length > NAME_MAX || !NAME_RE.test(name) || name.split('/').includes('..')) {
    throw new HttpError(400, `Tên tệp trong gói không hợp lệ: "${name}"`)
  }
}

function octal(field, what) {
  const text = field.toString('latin1').replace(/[\0 ]+$/, '')
  if (!/^[0-7]+$/.test(text)) throw new HttpError(400, `Gói không hợp lệ: ${what} không phải số bát phân`)
  return parseInt(text, 8)
}

function checksum(header) {
  let sum = 0
  for (let i = 0; i < BLOCK; i++) sum += i >= 148 && i < 156 ? 32 : header[i]
  return sum
}

export function packTar(entries) {
  const parts = []
  for (const [name, data] of entries) {
    checkName(name)
    const header = Buffer.alloc(BLOCK)
    header.write(name, 0, 'latin1')
    header.write('0000644\0', 100)
    header.write('0000000\0', 108)
    header.write('0000000\0', 116)
    header.write(data.length.toString(8).padStart(11, '0') + '\0', 124)
    header.write('00000000000\0', 136)
    header.write('0', 156)
    header.write('ustar\0' + '00', 257)
    header.write(checksum(header).toString(8).padStart(6, '0') + '\0 ', 148)
    parts.push(header, data, Buffer.alloc((BLOCK - (data.length % BLOCK)) % BLOCK))
  }
  parts.push(Buffer.alloc(2 * BLOCK))
  return gzipSync(Buffer.concat(parts), { level: 9 })
}

export function unpackTar(gz, { maxBytes }) {
  let tar
  try {
    tar = gunzipSync(gz, { maxOutputLength: maxBytes })
  } catch (err) {
    if (err.code === 'ERR_BUFFER_TOO_LARGE') throw new HttpError(400, 'Gói quá lớn sau khi giải nén')
    throw new HttpError(400, 'Gói không phải tệp tar.gz hợp lệ')
  }
  const files = new Map()
  let pos = 0
  for (;;) {
    if (pos + BLOCK > tar.length) throw new HttpError(400, 'Gói bị cắt cụt: thiếu khối kết thúc')
    const header = tar.subarray(pos, pos + BLOCK)
    if (header.every((b) => b === 0)) return files
    if (octal(header.subarray(148, 156), 'tổng kiểm tra') !== checksum(header)) {
      throw new HttpError(400, 'Gói không hợp lệ: sai tổng kiểm tra của tiêu đề')
    }
    const type = header[156]
    if (type !== 0x30 && type !== 0) throw new HttpError(400, 'Gói chỉ được chứa tệp thường')
    if (header[345] !== 0) throw new HttpError(400, 'Gói không hợp lệ: tiền tố đường dẫn không được hỗ trợ')
    const nameEnd = header.indexOf(0)
    const name = header.toString('latin1', 0, nameEnd === -1 || nameEnd > NAME_MAX ? NAME_MAX : nameEnd)
    checkName(name)
    if (files.has(name)) throw new HttpError(400, `Gói có hai tệp trùng tên: "${name}"`)
    const size = octal(header.subarray(124, 136), 'kích thước')
    const start = pos + BLOCK
    const next = start + Math.ceil(size / BLOCK) * BLOCK
    if (next > tar.length) throw new HttpError(400, 'Gói bị cắt cụt: dữ liệu tệp vượt quá kích thước gói')
    files.set(name, Buffer.from(tar.subarray(start, start + size)))
    pos = next
  }
}
