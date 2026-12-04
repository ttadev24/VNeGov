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
// The look of the sign-in pages that CSS alone cannot give.

// keycloak.v2 adds PatternFly's dark class whenever the device is in dark mode, but this theme only has light colours
// (vnegov.css), so dark fields would show dark text on a dark ground. Keep the page light.
const DARK = 'pf-v5-theme-dark'
const root = document.documentElement
// remove() rewrites the class attribute even when the class is absent, which would wake the observer again forever.
const light = () => { if (root.classList.contains(DARK)) root.classList.remove(DARK) }
new MutationObserver(light).observe(root, { attributes: true, attributeFilter: ['class'] })
light()

const el = (tag, className, text = '') => Object.assign(document.createElement(tag), { className, textContent: text })
const icon = (name) => {
  const i = Object.assign(document.createElement('i'), { className: `fas ${name}` })
  i.setAttribute('aria-hidden', 'true')
  return i
}

// The app's address, for the links of the top bar. It is taken only from the redirect_uri of the authorization request, and only
// when Keycloak drew the sign-in form for it: Keycloak shows that form only for a redirect the client allows, so a forged address
// never gets here. Kept for the tab, so the pages after a wrong password still have it; null when unknown, and the bar then
// shows the name alone.
const ORIGIN_KEY = 'vnegov.app-origin'
function appOrigin() {
  if (location.pathname.endsWith('/protocol/openid-connect/auth') && document.getElementById('kc-form-login')) {
    try {
      const url = new URL(new URL(location.href).searchParams.get('redirect_uri') ?? '')
      if (url.protocol === 'http:' || url.protocol === 'https:') sessionStorage.setItem(ORIGIN_KEY, url.origin)
    } catch (e) {
      console.warn('giao-dien: no app address', e)
    }
  }
  return sessionStorage.getItem(ORIGIN_KEY)
}

// The links of the app's top bar (app/web/lib/nav.js), each with the Font Awesome icon nearest to the app's Phosphor one.
const PAGES = [
  ['/', 'Trang chủ', 'fa-home'],
  ['/hoi-dap', 'Hỏi đáp', 'fa-comment-dots'],
  ['/thu-tuc', 'Thủ tục', 'fa-file-alt'],
  ['/phieu', 'Phiếu chuẩn bị', 'fa-clipboard-list'],
  ['/theo-doi', 'Theo dõi', 'fa-clock'],
  ['/nguon', 'Nguồn dữ liệu', 'fa-database'],
]
const GUIDE = 'https://github.com/ttadev24/VNeGov/blob/main/docs/guides/chuyen-vien-so.md'
const CARDS = [
  ['fa-inbox', 'Hàng việc', 'Trả lời câu hỏi người dân'],
  ['fa-check-double', 'Duyệt', 'Lãnh đạo duyệt trước khi gửi'],
  ['fa-book', 'Tri thức', 'Câu trả lời dùng lại được'],
]

// The words of the mockup around Keycloak's own form. Text goes in through textContent only.
function dress() {
  const container = document.querySelector('.pf-v5-c-login__container')
  const header = document.getElementById('kc-header')
  if (!container || !header || container.querySelector('.vn-top')) return
  const origin = appOrigin()

  const top = el('nav', 'vn-top')
  top.setAttribute('aria-label', 'Điều hướng chính')
  const brand = el(origin ? 'a' : 'span', 'vn-brand')
  if (origin) brand.href = `${origin}/`
  const name = document.createElement('span')
  name.append(el('b', '', 'VNeGov'), el('small', '', 'Trợ lý thủ tục số'))
  brand.append(name)
  top.append(brand)
  if (origin) {
    const nav = el('ul', 'vn-nav')
    for (const [path, label, name] of PAGES) {
      const a = Object.assign(el('a', ''), { href: `${origin}${path}` })
      a.append(icon(name), label)
      const li = document.createElement('li')
      li.append(a)
      nav.append(li)
    }
    top.append(nav)
  }
  const guide = Object.assign(el('a', 'vn-guide'), { href: GUIDE })
  guide.setAttribute('aria-label', 'Hướng dẫn cho cán bộ Sở')
  guide.append(icon('fa-book-open'), el('span', '', 'Hướng dẫn'))
  top.append(guide)
  container.before(top)

  const pill = el('p', 'vn-pill')
  pill.append(icon('fa-users'), 'Hệ thống nội bộ dành cho cán bộ Sở')
  const title = el('h2', 'vn-title')
  title.append(el('span', '', 'VNeGov'), 'Trợ lý thủ tục số')
  const cards = el('ul', 'vn-cards')
  for (const [name, what, sub] of CARDS) {
    const li = document.createElement('li')
    li.append(icon(name), el('b', '', what), el('small', '', sub))
    cards.append(li)
  }
  header.append(pill, title, el('p', 'vn-lead', 'Chuyên viên Sở trả lời câu hỏi người dân gửi lên, lãnh đạo Sở duyệt trước khi gửi, mọi câu trả lời có căn cứ pháp lý.'), cards)

  const head = document.querySelector('.pf-v5-c-login__main-header')
  if (head) {
    const cardBrand = el('p', 'vn-card-brand')
    cardBrand.append(el('b', '', 'VNeGov'), el('small', '', 'Trợ lý thủ tục số'))
    const forWho = el('p', 'vn-for')
    forWho.append(icon('fa-users'), 'Dành cho Chuyên viên và Lãnh đạo Sở')
    head.prepend(cardBrand)
    head.append(forWho)
  }

  // The sign-in form: icons and hints in the fields, "Quên mật khẩu?" beside "Ghi nhớ", an arrow on the button, the note under it.
  const form = document.getElementById('kc-form-login')
  if (!form) return
  for (const [id, name, hint] of [['username', 'fa-user', 'Nhập tên đăng nhập hoặc email'], ['password', 'fa-lock', 'Nhập mật khẩu']]) {
    const input = document.getElementById(id)
    if (!input) continue
    input.placeholder = hint
    const mark = icon(name)
    mark.classList.add('vn-field-icon')
    input.parentElement.prepend(mark)
  }
  const remember = document.getElementById('rememberMe')?.closest('.pf-v5-c-form__group')
  const reset = form.querySelector('a[href*="reset-credentials"]')
  if (remember) {
    remember.classList.add('vn-remember')
    if (reset) {
      reset.closest('.pf-v5-c-form__helper-text')?.remove()
      remember.append(reset)
    }
  }
  document.getElementById('kc-login')?.prepend(icon('fa-sign-in-alt'))
  const note = el('p', 'vn-note')
  note.append(icon('fa-shield-alt'), el('span', '', 'Hệ thống nội bộ phục vụ chuyên viên và lãnh đạo Sở Tư pháp. Người dân không cần tài khoản để hỏi hay theo dõi câu hỏi.'))
  form.after(note)
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', dress)
else dress()
