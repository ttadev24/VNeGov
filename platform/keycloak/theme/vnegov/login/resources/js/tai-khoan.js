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
// Lists the demo accounts under the sign-in form, grouped by role. A click fills the user name only; the password is never part of this page or of git.
// Text only goes in through textContent, so a name can never become markup.
const render = () => {
  const ROLES = [
    ['chuyen-vien-so', 'Chuyên viên Sở'],
    ['lanh-dao-so', 'Lãnh đạo Sở'],
  ]
  const accounts = window.VNEGOV_ACCOUNTS ?? []
  const host = document.getElementById('kc-form') ?? document.getElementById('kc-content-wrapper')
  const user = document.getElementById('username')
  if (!host || !accounts.length) return

  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }
  // One closed disclosure under the form, so the card stays one window high (DESIGN.md "Sign-in page").
  const box = el('details', { className: 'tk-box' })
  const mark = el('i', { className: 'fas fa-user-friends' })
  mark.setAttribute('aria-hidden', 'true')
  const hint = el('p', { className: 'tk-hint' })
  hint.textContent = 'Bấm vào tài khoản để điền sẵn tên đăng nhập.'
  const search = el('input', { type: 'search', className: 'tk-search', placeholder: 'Tìm theo tên hoặc tài khoản…' })
  search.setAttribute('aria-label', 'Tìm tài khoản')
  const groups = ROLES.map(([role, label]) => {
    const rows = accounts.filter((a) => a.role === role)
    if (!rows.length) return null
    const items = rows.map((a) => {
      const button = el('button', { type: 'button', className: 'tk-pick' }, el('strong', { textContent: a.username }), el('span', { textContent: [a.name, a.place].filter(Boolean).join(' · ') }))
      button.addEventListener('click', () => {
        if (user) { user.value = a.username; user.dispatchEvent(new Event('input', { bubbles: true })) }
        document.getElementById('password')?.focus()
      })
      return Object.assign(el('li', {}, button), { searchText: `${a.username} ${a.name} ${a.place ?? ''}`.toLocaleLowerCase('vi') })
    })
    const details = el('details', { className: 'tk-group' }, el('summary', { textContent: `${label} (${rows.length})` }), el('ul', { className: 'tk-list' }, ...items))
    return { details, items }
  }).filter(Boolean)

  // A search opens the groups that match and hides the rest; clearing it closes them again.
  search.addEventListener('input', () => {
    const q = search.value.trim().toLocaleLowerCase('vi')
    for (const { details, items } of groups) {
      let shown = 0
      for (const li of items) { li.hidden = Boolean(q) && !li.searchText.includes(q); if (!li.hidden) shown += 1 }
      details.hidden = Boolean(q) && shown === 0
      details.open = Boolean(q) && shown > 0
    }
  })
  const shown = groups.reduce((sum, g) => sum + g.items.length, 0)
  // The text first, so the summary reads as one name; the icon comes after it and CSS draws it first (order: -1).
  const title = el('summary', { className: 'tk-title', textContent: `Tài khoản thử theo vai trò (${shown})` }, mark)
  box.append(title, el('div', { className: 'tk-body' }, hint, search, ...groups.map((g) => g.details)))
  host.after(box)
}
// Keycloak loads theme scripts in <head>, before the form exists.
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render)
else render()
