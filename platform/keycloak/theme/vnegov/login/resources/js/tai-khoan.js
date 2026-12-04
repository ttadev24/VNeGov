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
  // One closed disclosure under the form. Open, its list floats above the line (css/tai-khoan.css), so the card keeps its height
  // (DESIGN.md "Sign-in page").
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
      const button = el('button', { type: 'button', className: 'tk-pick' }, el('strong', { textContent: a.username }), el('span', { textContent: [a.name, a.place].filter(Boolean).join(', ') }))
      // The initials of the person, drawn by CSS from the attribute, so they stay text and never markup.
      button.setAttribute('data-initials', a.name.split(' ').filter(Boolean).slice(-2).map((w) => w[0]).join('').toLocaleUpperCase('vi'))
      button.addEventListener('click', () => {
        if (user) { user.value = a.username; user.dispatchEvent(new Event('input', { bubbles: true })) }
        box.open = false
        document.getElementById('password')?.focus()
      })
      return Object.assign(el('li', {}, button), { searchText: `${a.username} ${a.name} ${a.place ?? ''}`.toLocaleLowerCase('vi') })
    })
    const details = el('details', { className: 'tk-group', open: true }, el('summary', { textContent: `${label} (${rows.length})` }), el('ul', { className: 'tk-list' }, ...items))
    return { details, items }
  }).filter(Boolean)

  // A search hides the accounts and groups that do not match; clearing it shows them all again.
  search.addEventListener('input', () => {
    const q = search.value.trim().toLocaleLowerCase('vi')
    for (const { details, items } of groups) {
      let shown = 0
      for (const li of items) { li.hidden = Boolean(q) && !li.searchText.includes(q); if (!li.hidden) shown += 1 }
      details.hidden = Boolean(q) && shown === 0
      if (q && shown > 0) details.open = true
    }
  })
  const shown = groups.reduce((sum, g) => sum + g.items.length, 0)
  // A short list is read at a glance; the search only earns its place past SEARCH_FROM accounts.
  const SEARCH_FROM = 7

  // The floating list closes like a menu: Escape (back to its line), or a press anywhere outside it.
  const outside = (event) => { if (!box.contains(event.target)) box.open = false }
  box.addEventListener('toggle', () => {
    if (box.open) document.addEventListener('pointerdown', outside)
    else document.removeEventListener('pointerdown', outside)
  })
  box.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !box.open) return
    event.preventDefault()
    box.open = false
    title.focus()
  })
  // The text first, so the summary reads as one name; the icon comes after it and CSS draws it first (order: -1).
  const title = el('summary', { className: 'tk-title', textContent: `Tài khoản thử theo vai trò (${shown})` }, mark)
  box.append(title, el('div', { className: 'tk-body' }, hint, ...(shown >= SEARCH_FROM ? [search] : []), ...groups.map((g) => g.details)))
  host.after(box)
}
// Keycloak loads theme scripts in <head>, before the form exists.
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render)
else render()
