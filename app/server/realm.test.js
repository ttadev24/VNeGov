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

const KC = new URL('../../platform/keycloak/', import.meta.url)
const realm = (name) => JSON.parse(readFileSync(new URL(name, KC), 'utf8'))
// The app image holds only app/: these repo-level checks run from a checkout (CI, `npm test` in app/), not inside the image build.
const skip = !existsSync(new URL('realm-vnegov.json', KC))

for (const [file, boUser] of [['realm-vnegov.json', 'quantri.bo'], ['realm-dong-nai.json', 'quantri.bo.dongnai']]) {
  test(`${file}: one Bộ account carries designer-bo and nothing a Sở designer or ward staff has`, { skip }, () => {
    const r = realm(file)
    assert.ok(r.roles.realm.some((role) => role.name === 'designer-bo'), 'realm role designer-bo')
    const bo = r.users.filter((u) => u.realmRoles?.includes('designer-bo'))
    assert.deepEqual(bo.map((u) => u.username), [boUser])
    const [user] = bo
    assert.ok(!user.realmRoles.includes('designer'), 'a Bộ account is not a Sở designer')
    assert.equal(user.attributes?.ward_code, undefined)
    assert.deepEqual(user.credentials, [{ type: 'password', value: '${DEMO_USER_PASSWORD}', temporary: false }])
  })

  test(`${file}: vnegov-guest is a service account that only manages users`, { skip }, () => {
    const r = realm(file)
    const guest = r.clients.find((c) => c.clientId === 'vnegov-guest')
    assert.ok(guest, 'client vnegov-guest')
    assert.deepEqual([guest.publicClient, guest.serviceAccountsEnabled, guest.directAccessGrantsEnabled, guest.standardFlowEnabled], [false, true, false, false])
    assert.equal(guest.secret, '${GUEST_CLIENT_SECRET}')
    const account = r.users.find((u) => u.serviceAccountClientId === 'vnegov-guest')
    assert.deepEqual(account.clientRoles, { 'realm-management': ['manage-users', 'view-users'] })
    assert.ok(!r.users.some((u) => u.serviceAccountClientId === 'vnegov-bff' && u.clientRoles?.['realm-management']), 'vnegov-bff gains no admin role')
    assert.deepEqual(r.groups?.find((g) => g.name === 'khach')?.realmRoles, ['citizen'], 'guests get citizen through the khach group')
  })

  test(`${file}: the user profile keeps attributes it does not declare, such as expires_at`, { skip }, () => {
    const [profile] = realm(file).components['org.keycloak.userprofile.UserProfileProvider']
    const config = JSON.parse(profile.config['kc.user.profile.config'][0])
    assert.equal(config.unmanagedAttributePolicy, 'ADMIN_EDIT')
    assert.deepEqual(config.attributes.map((a) => a.name), ['username', 'email', 'firstName', 'lastName'])
  })
}
