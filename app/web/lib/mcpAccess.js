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
import { LD_ROLE } from './roles.js'

// Same limits as validateGrant in app/server/mcpAccess.js: the server stays the authority, this only spares a round trip.
const MAX_TEXT = 80
const MAX_EMAIL = 96
const EMAIL = /^[^\s@<>\p{Cc}]+@[^\s@<>\p{Cc}]+\.[^\s@<>\p{Cc}]+$/u
const UNSAFE = /[\p{Cc}<>]/u
const NONE = 'Chưa có lệnh gọi'

/** Only the lãnh đạo role reaches this screen, and it may write. */
export const canWrite = (roles) => Array.isArray(roles) && roles.includes(LD_ROLE)

/** The chip of an account: a disabled account is «Vô hiệu» whatever its group says. */
export function statusChip(row) {
  if (row.enabled === false) return { label: 'Vô hiệu', tone: 'bad' }
  return row.granted ? { label: 'Đang cấp', tone: 'ok' } : { label: 'Đã thu hồi', tone: 'warn' }
}

export const callsLabel = (n) => (Number.isInteger(n) && n > 0 ? `${new Intl.NumberFormat('vi-VN').format(n)} lệnh gọi` : NONE)

const isAccount = (v) => v !== null && typeof v === 'object' && typeof v.id === 'string' && v.id !== ''

/** The rows of the table, sorted by name. `action` is the button of the row; a disabled account has none: it cannot sign in whatever its group, and this screen cannot enable it again. */
export function shapeAccess(items) {
  if (!Array.isArray(items)) return []
  return items.filter(isAccount).map((a) => ({
    id: a.id,
    username: String(a.username ?? ''),
    name: String(a.name ?? ''),
    email: String(a.email ?? ''),
    unit: String(a.unit ?? ''),
    lastCallAt: a.lastCallAt ?? null,
    calls: callsLabel(a.calls24h),
    chip: statusChip(a),
    action: a.enabled === false ? null : a.granted ? 'revoke' : 'grant',
  })).sort((x, y) => x.name.localeCompare(y.name, 'vi'))
}

/** The numbered steps of the «Kết nối» box; the first line warns when MCP is off or stopped. */
export function connectSteps(status) {
  const s = status ?? {}
  const steps = []
  if (!s.enabled) steps.push('Chưa bật MCP: thêm compose.mcp.yml vào COMPOSE_FILE trong .env, chạy docker compose up -d rồi ./scripts/upgrade-mcp.sh.')
  else if (s.running === false) steps.push('Dịch vụ MCP đang ngừng: các đơn vị chưa kết nối được cho tới khi chạy lại.')
  steps.push(s.publicUrl ? `Địa chỉ máy chủ MCP: ${s.publicUrl}` : 'Chưa có địa chỉ công khai: đặt MCP_PUBLIC_URL trong .env.')
  steps.push(`Trong Claude, thêm trình kết nối tuỳ chỉnh với địa chỉ trên; ID client là ${s.clientId ?? 'mcp-claude'}, bí mật lấy từ MCP_CONNECTOR_SECRET trong .env.`)
  steps.push('Đăng nhập bằng tài khoản được cấp quyền ở bảng bên dưới; lần đầu hệ thống bắt đổi mật khẩu tạm.')
  return steps
}

function text(value, label, errors, key) {
  const v = typeof value === 'string' ? value.trim() : ''
  if (!v) errors[key] = `${label} không được để trống`
  else if (v.length > MAX_TEXT) errors[key] = `${label} tối đa ${MAX_TEXT} ký tự`
  else if (UNSAFE.test(v)) errors[key] = `${label} có ký tự không hợp lệ`
  return v
}

/** {ok, errors: {name?, email?, unit?}, value}; the value is what the server receives (trimmed, email in lower case). */
export function validateGrantForm(form) {
  const f = form !== null && typeof form === 'object' ? form : {}
  const errors = {}
  const name = text(f.name, 'Họ tên', errors, 'name')
  const email = typeof f.email === 'string' ? f.email.trim().toLowerCase() : ''
  if (email.length > MAX_EMAIL || !EMAIL.test(email)) errors.email = 'Email không hợp lệ'
  const unit = text(f.unit, 'Đơn vị', errors, 'unit')
  return { ok: Object.keys(errors).length === 0, errors, value: { name, email, unit } }
}

const KIND = { grant: 'Cấp lại quyền', revoke: 'Thu hồi quyền', create: 'Tạo tài khoản' }
const MAX_EVENTS = 100

/** One line of the log. A call line names the tool and its outcome only; the log never holds what was asked (design D14). */
export function eventView(e) {
  const call = e.kind === 'call'
  const what = call ? `Gọi công cụ ${e.tool ?? '?'}` : KIND[e.kind] ?? 'Sự kiện khác'
  const result = call ? `${e.ok ? 'Thành công' : `Lỗi ${e.status ?? '?'}`} · ${e.ms ?? '?'} ms` : e.actor ? `Bởi ${e.actor}` : ''
  return { at: e.at ?? null, what, who: String(e.username ?? ''), result }
}

export const shapeEvents = (items) => (Array.isArray(items) ? items.filter((e) => e !== null && typeof e === 'object').slice(0, MAX_EVENTS).map(eventView) : [])
