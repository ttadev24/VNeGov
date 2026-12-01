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
import { BUSY_MESSAGE } from './llmQueue.js'

const SHORTER = 'Hãy chỉ giữ phần quy trình hoặc tờ khai rồi thử lại.'

const MESSAGES = {
  'no-text': () => 'Tệp không có lớp chữ (có thể là ảnh chụp hoặc bản quét). Hãy dùng bản PDF có thể chọn chữ, hoặc tệp Word.',
  encrypted: () => 'Tệp PDF có mật khẩu. Hãy gỡ mật khẩu (lưu lại bản không khoá) rồi tải lên lại.',
  'bad-file': () => 'Không đọc được tệp này; tệp có thể bị hỏng hoặc không đúng định dạng PDF/Word.',
  'too-many-pages': ({ pages, max }) => `Tài liệu có ${pages} trang, quá giới hạn ${max} trang. Hãy tách phần quy trình hoặc tờ khai ra tệp riêng.`,
  timeout: ({ seconds }) => `Rút chữ quá ${seconds} giây. Hãy tách tài liệu thành tệp nhỏ hơn.`,
  'too-heavy': () => 'Tệp cần nhiều bộ nhớ hơn mức cho phép khi rút chữ. Hãy dùng tệp nhỏ hơn hoặc đơn giản hơn, ví dụ tách phần quy trình hoặc tờ khai ra tệp riêng.',
  // Ollama reports an overflow without a character count, so that case gets the sentence without numbers.
  'too-long': ({ chars, max }) => chars === undefined
    ? `Văn bản quá dài để AI đọc một lần. ${SHORTER}`
    : `Văn bản quá dài để AI đọc một lần (${chars} ký tự, tối đa ${max}). ${SHORTER}`,
  'sketch-too-long': () => 'Tài liệu quá dài. Hãy chọn tệp của đúng quy trình cần phác.',
  busy: () => BUSY_MESSAGE,
  // Ollama answers 404 for a model it has not pulled: only an administrator can fix that, so retrying is not suggested.
  'ai-no-model': () => 'Máy AI chưa có mô hình đọc tài liệu. Hãy báo quản trị viên.',
  'ai-unavailable': () => 'Máy AI đang không chạy hoặc không trả lời. Chữ của tài liệu vẫn ở bên trái; thử lại sau ít phút.',
  'ai-timeout': ({ seconds }) => `AI đọc quá ${seconds} giây nên đã dừng. Thử lại, hoặc dùng tài liệu ngắn hơn.`,
  // Any other failure (the audit insert, a bug): the model did nothing wrong, so the sentence does not say it did.
  'reading-failed': () => 'Chưa đọc xong tài liệu vì lỗi của hệ thống. Thử lại sau ít phút; nếu vẫn lỗi, hãy báo quản trị viên.',
  'reader-failed': () => 'AI chưa đọc được tài liệu này (trả lời sai dạng hai lần). Thử lại, hoặc nhập bằng tay.',
}

export function readMessage(code, params = {}) {
  if (!Object.hasOwn(MESSAGES, code)) throw new Error(`Unknown read error code: ${code}`)
  return MESSAGES[code](params)
}

export class ReadError extends Error {
  constructor(code, params = {}) {
    super(readMessage(code, params))
    this.name = 'ReadError'
    this.code = code
    this.params = params
  }
}
