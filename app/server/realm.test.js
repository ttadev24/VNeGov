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
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const KC = new URL('../../platform/keycloak/', import.meta.url)
const realm = (name) => JSON.parse(readFileSync(new URL(name, KC), 'utf8'))
// The app image holds only app/: these repo-level checks run from a checkout (CI, `npm test` in app/), not inside the image build.
const skip = !existsSync(new URL('realm-vnegov.json', KC))

for (const file of ['realm-vnegov.json']) {
  test(`${file}: exactly two business roles and three demo users, none with a ward`, { skip }, () => {
    const r = realm(file)
    assert.deepEqual(r.roles.realm.map((role) => role.name), ['chuyen-vien-so', 'lanh-dao-so'])
    assert.deepEqual(r.roles.realm.map((role) => role.description), [
      'Chuyên viên Sở: soạn trả lời, quy tắc, thủ tục',
      'Lãnh đạo Sở: duyệt, điều hành, truy cập AI',
    ])
    const people = r.users.filter((u) => !u.serviceAccountClientId)
    assert.deepEqual(people.map((u) => [u.username, u.lastName, u.firstName, u.realmRoles.filter((x) => !x.startsWith('default-'))]), [
      ['chuyenvien.an', 'Phạm', 'Quốc An', ['chuyen-vien-so']],
      ['chuyenvien.binh', 'Lê', 'Thu Bình', ['chuyen-vien-so']],
      ['lanhdao.so', 'Đặng', 'Hồng Nhung', ['lanh-dao-so']],
    ])
    for (const u of people) {
      assert.equal(u.attributes?.ward_code, undefined, u.username)
      assert.equal(u.attributes?.chuc_vu, undefined, u.username)
      assert.deepEqual(u.credentials, [{ type: 'password', value: '${DEMO_USER_PASSWORD}', temporary: false }])
    }
    assert.equal(r.groups, undefined)
  })

  test(`${file}: no client maps ward_code or chuc_vu into a token`, { skip }, () => {
    const mappers = realm(file).clients.flatMap((c) => c.protocolMappers ?? []).map((m) => m.config['claim.name'])
    assert.deepEqual(mappers.filter((n) => n === 'ward_code' || n === 'chuc_vu'), [])
  })

  test(`${file}: vnegov-guest is a service account that only manages users (the MCP admin)`, { skip }, () => {
    const r = realm(file)
    const guest = r.clients.find((c) => c.clientId === 'vnegov-guest')
    assert.ok(guest, 'client vnegov-guest')
    assert.deepEqual([guest.publicClient, guest.serviceAccountsEnabled, guest.directAccessGrantsEnabled, guest.standardFlowEnabled], [false, true, false, false])
    assert.equal(guest.secret, '${GUEST_CLIENT_SECRET}')
    const account = r.users.find((u) => u.serviceAccountClientId === 'vnegov-guest')
    assert.deepEqual(account.clientRoles, { 'realm-management': ['manage-users', 'view-users'] })
    assert.ok(!r.users.some((u) => u.serviceAccountClientId === 'vnegov-bff' && u.clientRoles?.['realm-management']), 'vnegov-bff gains no admin role')
  })

  test(`${file}: the user profile keeps attributes it does not declare, such as expires_at`, { skip }, () => {
    const [profile] = realm(file).components['org.keycloak.userprofile.UserProfileProvider']
    const config = JSON.parse(profile.config['kc.user.profile.config'][0])
    assert.equal(config.unmanagedAttributePolicy, 'ADMIN_EDIT')
    assert.deepEqual(config.attributes.map((a) => a.name), ['username', 'email', 'firstName', 'lastName'])
  })
}
