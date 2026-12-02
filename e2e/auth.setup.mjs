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
import { expect, test as setup } from '@playwright/test'
import { keycloakLogin } from './lib/mcpClient.mjs'
import { APP, PASSWORD, USERS, authFile } from './lib/stack.mjs'

// Each department role logs in once through Keycloak's own form; the flows reuse the session (the page picks it up with check-sso).
for (const [role, username] of Object.entries(USERS)) {
  setup(`log in as ${username}`, async ({ browser }) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    await page.goto('/so/hang-viec')
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await page.locator('#username').waitFor()
    await keycloakLogin(page, { username, password: PASSWORD }, page.waitForURL(`${APP}/so/hang-viec**`))
    await expect(page.getByRole('button', { name: /^Đăng xuất / })).toBeVisible()
    await context.storageState({ path: authFile(role) })
    await context.close()
  })
}
