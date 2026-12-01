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
// The look of the sign-in pages that CSS alone cannot give (docs/design/2026-11-12-sa-ban-do-son-design.md, S14).

// keycloak.v2 adds PatternFly's dark class whenever the device is in dark mode, but this theme only has light colours
// (vnegov.css), so dark fields would show dark text on a dark ground. Keep the page light.
const DARK = 'pf-v5-theme-dark'
const root = document.documentElement
// remove() rewrites the class attribute even when the class is absent, which would wake the observer again forever.
const light = () => { if (root.classList.contains(DARK)) root.classList.remove(DARK) }
new MutationObserver(light).observe(root, { attributes: true, attributeFilter: ['class'] })
light()

// The red panel beside the form says who signs in here and what each can then do. Text goes in through textContent only.
const panel = () => {
  const header = document.getElementById('kc-header')
  const brand = document.getElementById('kc-header-wrapper')
  if (!header || !brand || header.querySelector('.vn-lead')) return
  const el = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text })
  brand.append(el('small', 'vn-sub', 'Trợ lý thủ tục số'))
  const roles = el('ul', 'vn-roles', '')
  for (const [who, what] of [
    ['Người dân', 'nộp hồ sơ và theo dõi hồ sơ của mình.'],
    ['Cán bộ xã, phường', 'tiếp nhận, thẩm định và ký giấy.'],
    ['Sở và Bộ', 'soạn, ký số và cập nhật gói thủ tục.'],
  ]) {
    const li = document.createElement('li')
    li.append(el('b', '', who), ` ${what}`)
    roles.append(li)
  }
  header.append(el('p', 'vn-lead', 'Một tài khoản cho người dân, cán bộ xã, phường và Sở, Bộ.'), roles,
    el('p', 'vn-foot', 'VNeGov là phần mềm nguồn mở, giấy phép Apache-2.0.'))
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', panel)
else panel()
