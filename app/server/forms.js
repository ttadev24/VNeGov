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

/** What a client sees in place of an error whose text was not written for users. */
export const GENERIC_ERROR = 'Lỗi hệ thống, vui lòng thử lại'

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/** An error the same request would get again, so whoever sent it is not invited to send it once more. */
export const forGood = (status, message) => Object.assign(new HttpError(status, message), { final: true })

/** A 400 that carries every reason in `errors`, for the page to list them. */
export const refuse = (errors, message = errors.join('; ')) => Object.assign(new HttpError(400, message), { errors })

export const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

// Date parsing rolls 2026-02-30 over to March, so the round trip is what proves the day exists.
export const isCalendarDate = (text) => {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00Z`) : null
  return Boolean(d) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text
}
