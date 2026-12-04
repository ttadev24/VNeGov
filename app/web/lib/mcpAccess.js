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

/** The two levels an account can hold; the keys are the ones the server stores. */
export const LEVELS = [{ value: 'doc', label: 'Chỉ đọc' }, { value: 'sua', label: 'Đọc + sửa thủ tục' }]
const DEFAULT_LEVEL = 'doc'
export const levelLabel = (level) => LEVELS.find((l) => l.value === level)?.label ?? ''

/** Only the lãnh đạo role reaches this screen, and it may write. */
export const canWrite = (roles) => Array.isArray(roles) && roles.includes(LD_ROLE)

/** The chip of an account: a disabled account is «Vô hiệu» whatever its group says. */
export function statusChip(row) {
  if (row.enabled === false) return { label: 'Vô hiệu', tone: 'bad' }
  return row.granted ? { label: 'Đang cấp', tone: 'ok' } : { label: 'Đã thu hồi', tone: 'warn' }
}

export const callsLabel = (n) => (Number.isInteger(n) && n > 0 ? `${new Intl.NumberFormat('vi-VN').format(n)} lệnh gọi` : NONE)

const isAccount = (v) => v !== null && typeof v === 'object' && typeof v.id === 'string' && v.id !== ''

/** The rows of the table, sorted by name. A revoked account shows no level: it holds no access to be read or edited. `action` is the button of the row; a disabled account has none: it cannot sign in whatever its group, and this screen cannot enable it again. */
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
    level: a.granted === true && LEVELS.some((l) => l.value === a.level) ? a.level : null,
    action: a.enabled === false ? null : a.granted ? 'revoke' : 'grant',
  })).map((r) => ({ ...r, levelText: levelLabel(r.level) })).sort((x, y) => x.name.localeCompare(y.name, 'vi'))
}

/** «2 chỉ đọc · 1 sửa» for the figure of the accounts in use (the same ones «Đang cấp» counts: a disabled account is left out); empty when nobody holds a level. */
export function levelTally(rows) {
  const granted = rows.filter((r) => r.level !== null && r.chip.tone === 'ok')
  if (!granted.length) return ''
  return `${granted.filter((r) => r.level === 'doc').length} chỉ đọc · ${granted.filter((r) => r.level === 'sua').length} sửa`
}

/** The warning above the steps of the «Kết nối» box: MCP off or stopped; null when it runs. */
export function mcpNotice(status) {
  const s = status ?? {}
  if (!s.enabled) return 'Chưa bật MCP: thêm compose.mcp.yml vào COMPOSE_FILE trong .env, chạy docker compose up -d rồi ./scripts/upgrade-mcp.sh.'
  if (s.running === false) return 'Dịch vụ MCP đang ngừng: các đơn vị chưa kết nối được cho tới khi chạy lại.'
  return null
}

/** The three numbered steps of the «Kết nối» box; the second one holds the address the page lets the leader copy. */
export function connectSteps(status) {
  return [
    'Trong Claude, mở Customize → Connectors → Add custom connector.',
    `Dán địa chỉ máy chủ: ${status?.publicUrl || 'Chưa đặt MCP_PUBLIC_URL'}`,
    'Bấm Connect, đăng nhập bằng tài khoản được cấp; lần đầu đổi mật khẩu tạm.',
  ]
}

function text(value, label, errors, key) {
  const v = typeof value === 'string' ? value.trim() : ''
  if (!v) errors[key] = `${label} không được để trống`
  else if (v.length > MAX_TEXT) errors[key] = `${label} tối đa ${MAX_TEXT} ký tự`
  else if (UNSAFE.test(v)) errors[key] = `${label} có ký tự không hợp lệ`
  return v
}

/** {ok, errors: {name?, email?, unit?, level?}, value}; the value is what the server receives (trimmed, email in lower case, level «doc» unless chosen). */
export function validateGrantForm(form) {
  const f = form !== null && typeof form === 'object' ? form : {}
  const errors = {}
  const name = text(f.name, 'Họ tên', errors, 'name')
  const email = typeof f.email === 'string' ? f.email.trim().toLowerCase() : ''
  if (email.length > MAX_EMAIL || !EMAIL.test(email)) errors.email = 'Email không hợp lệ'
  const unit = text(f.unit, 'Đơn vị', errors, 'unit')
  const level = f.level ?? DEFAULT_LEVEL
  if (!LEVELS.some((l) => l.value === level)) errors.level = 'Mức quyền không hợp lệ'
  return { ok: Object.keys(errors).length === 0, errors, value: { name, email, unit, level } }
}

const KIND = { grant: 'Cấp lại quyền', revoke: 'Thu hồi quyền', create: 'Tạo tài khoản', level: 'Đổi mức quyền' }
const MAX_EVENTS = 100

/** One line of the log. A call line names the tool and its outcome only; the log never holds what was asked (design D14). A draft line names the procedure code and no more. */
export function eventView(e) {
  const call = e.kind === 'call'
  const draft = e.kind === 'draft'
  const what = call ? `Gọi công cụ ${e.tool ?? '?'}` : draft ? `Bản nháp${e.ref ? ` ${e.ref}` : ''}` : KIND[e.kind] ?? 'Sự kiện khác'
  const result = call ? `${e.ok ? 'Thành công' : `Lỗi ${e.status ?? '?'}`} · ${e.ms ?? '?'} ms` : e.actor ? `Bởi ${e.actor}` : ''
  return { at: e.at ?? null, what, who: String(e.username ?? ''), result }
}

export const shapeEvents = (items) => (Array.isArray(items) ? items.filter((e) => e !== null && typeof e === 'object').slice(0, MAX_EVENTS).map(eventView) : [])
