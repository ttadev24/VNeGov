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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import vm from 'node:vm'

const KC = new URL('../../platform/keycloak/', import.meta.url)
const read = (path) => readFileSync(new URL(path, KC), 'utf8')
// The app image holds only app/, so this repo-level check runs from a checkout (CI, `npm test` in app/) and not inside the image build.
const inCheckout = existsSync(new URL('realm-vnegov.json', KC))
const ROLES = ['citizen', 'mot-cua', 'cong-chuc', 'lanh-dao', 'designer', 'designer-bo']

// The sign-in page lists the accounts from a script; this keeps that list equal to the users the realm file imports.
for (const [realm, theme] of [['realm-vnegov.json', 'vnegov'], ['realm-dong-nai.json', 'vnegov-dong-nai']]) {
  test(`${realm}: the sign-in theme ${theme} lists exactly the realm's demo accounts`, { skip: !inCheckout }, () => {
    const file = JSON.parse(read(realm).replaceAll('${DEMO_USER_PASSWORD}', 'x'))
    assert.equal(file.loginTheme, theme)
    const sandbox = { window: {} }
    vm.runInNewContext(read(`theme/${theme}/login/resources/js/tai-khoan-du-lieu.js`), sandbox)
    const listed = Array.from(sandbox.window.VNEGOV_ACCOUNTS, (a) => `${a.username}:${a.role}`).sort()
    // A service account (vnegov-guest) is not a person anyone signs in as.
    const imported = file.users.filter((u) => !u.serviceAccountClientId).map((u) => `${u.username}:${u.realmRoles.find((r) => ROLES.includes(r))}`).sort()
    assert.deepEqual(listed, imported)
  })
}

// tai-khoan.js keeps its own list of role groups and drops an account whose role has none, so a role added to the realm
// and the account list but not there would leave the account off the page while the test above stays green.
// The Đồng Nai theme has no tai-khoan.js of its own: it uses the main theme's through parent=vnegov.
const fakeElement = (tag) => ({ tag, children: [], append (...kids) { this.children.push(...kids) }, setAttribute () {}, addEventListener () {} })
const shownAccounts = (node) => node.className === 'tk-pick' ? [node.children[0].textContent] : (node.children ?? []).flatMap(shownAccounts)

for (const theme of ['vnegov', 'vnegov-dong-nai']) {
  test(`${theme}: the sign-in script groups every role the account lists use`, { skip: !inCheckout }, () => {
    const sandbox = { window: {} }
    vm.runInNewContext(read(`theme/${theme}/login/resources/js/tai-khoan-du-lieu.js`), sandbox)
    let box = null
    const form = { after: (node) => { box = node } }
    sandbox.document = { readyState: 'complete', getElementById: (id) => id === 'kc-form' ? form : null, createElement: fakeElement }
    vm.runInNewContext(read('theme/vnegov/login/resources/js/tai-khoan.js'), sandbox)
    assert.ok(box, 'the account box is placed after the form')
    assert.deepEqual(shownAccounts(box).sort(), Array.from(sandbox.window.VNEGOV_ACCOUNTS, (a) => a.username).sort())
  })
}

const summaries = (node) => node.tag === 'summary' ? [node.textContent] : (node.children ?? []).flatMap(summaries)

test('each account group is named once, then its count in brackets, with no brackets nested in the name', { skip: !inCheckout }, () => {
  const sandbox = { window: {} }
  vm.runInNewContext(read('theme/vnegov/login/resources/js/tai-khoan-du-lieu.js'), sandbox)
  let box = null
  sandbox.document = { readyState: 'complete', getElementById: (id) => id === 'kc-form' ? { after: (node) => { box = node } } : null, createElement: fakeElement }
  vm.runInNewContext(read('theme/vnegov/login/resources/js/tai-khoan.js'), sandbox)
  const names = summaries(box)
  assert.ok(names.includes('Quản trị nghiệp vụ – Bộ (1)'), names.join(' | '))
  for (const name of names) assert.match(name, /^[^()]+ \(\d+\)$/)
})

test('the Đồng Nai theme builds on the main one and the main one loads the list before the script', { skip: !inCheckout }, () => {
  assert.match(read('theme/vnegov-dong-nai/login/theme.properties'), /^parent=vnegov$/m)
  assert.match(read('theme/vnegov/login/theme.properties'), /^scripts=js\/giao-dien\.js js\/tai-khoan-du-lieu\.js js\/tai-khoan\.js$/m)
})
