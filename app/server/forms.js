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

/** What a client sees in place of an error whose text was not written for users. */
export const GENERIC_ERROR = 'Lỗi hệ thống, vui lòng thử lại'

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/** A 400 that carries every reason in `errors`, for the page to list them. */
export const refuse = (errors, message = errors.join('; ')) => Object.assign(new HttpError(400, message), { errors })

// Date parsing rolls 2026-02-30 over to March, so the round trip is what proves the day exists.
export const isCalendarDate = (text) => {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00Z`) : null
  return Boolean(d) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text
}

const MAX_TEXT = 2000

export function toVariables(props, values = {}) {
  return props.filter((p) => p.writable).flatMap((p) => {
    const raw = values[p.id]
    if (raw === undefined || raw === null || raw === '') {
      if (p.required) throw new HttpError(400, `Thiếu "${p.name}"`)
      return []
    }
    if (p.type === 'long') {
      const n = typeof raw === 'number' ? raw : Number(String(raw).trim())
      if (!Number.isSafeInteger(n)) throw new HttpError(400, `"${p.name}" phải là số nguyên`)
      return [{ name: p.id, type: 'long', value: n }]
    }
    const text = String(raw).trim()
    if (p.type === 'date') {
      // Flowable accepts 2026-02-30 and rolls it over to March, so the calendar check is ours.
      if (!isCalendarDate(text)) throw new HttpError(400, `"${p.name}" phải là ngày hợp lệ (yyyy-mm-dd)`)
      return [{ name: p.id, type: 'date', value: text }]
    }
    if (p.type === 'enum' && !(p.enumValues ?? []).some((e) => e.id === text)) {
      throw new HttpError(400, `"${p.name}" không hợp lệ`)
    }
    if (text.length > MAX_TEXT) throw new HttpError(400, `"${p.name}" quá dài`)
    return [{ name: p.id, type: 'string', value: text }]
  })
}

// Label/value pairs of a process instance, in form order, for people and for the agent.
export function describe(props, variables) {
  const byName = new Map(variables.map((v) => [v.name, v.value]))
  return props
    .filter((p) => byName.has(p.id))
    .map((p) => ({ id: p.id, name: p.name, value: byName.get(p.id) }))
}
