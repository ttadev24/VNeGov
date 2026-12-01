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
import { expect, test } from '@playwright/test'
import { LLM_MS, MARRIAGE, ask, askBack } from './lib/citizen.mjs'
import { KEYCLOAK } from './lib/stack.mjs'

// DESIGN.md section 6: a page never goes white because a side service is off. The citizen pages need no login, so they work while
// Keycloak cannot be reached; only the pages of the Sở say that the login service is down.
test.beforeEach(async ({ context }) => {
  await context.route(`${KEYCLOAK}/**`, (route) => route.abort('connectionrefused'))
})

test('with the login service unreachable, Hỏi đáp still answers and offers the staff login', async ({ page }) => {
  test.setTimeout(LLM_MS + 60_000)
  await page.goto('/hoi-dap')
  await expect(page.getByRole('heading', { name: 'Hỏi về thủ tục', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cán bộ Sở' })).toBeVisible()
  // Any reply of the assistant shows that the page works; what it answers is hoi-dap.spec.mjs's to check.
  const reply = await ask(page, MARRIAGE)
  await expect(reply).not.toHaveText(/Chưa trả lời được lúc này/)
  await expect(askBack(reply).or(reply.getByRole('article')).first()).toBeVisible()
})

test('with the login service unreachable, the home page and the sheet still open', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: /Hỏi thủ tục/ })).toBeVisible()
  await page.goto('/phieu?thu-tuc=1.000894')
  await expect(page).toHaveURL(/\/phieu\?ma=PCB-/)
})

test('with the login service unreachable, a page of the Sở says so', async ({ page }) => {
  await page.goto('/so/hang-viec')
  await expect(page.getByRole('alert').filter({ hasText: 'Không kết nối được dịch vụ đăng nhập' })).toBeVisible({ timeout: 30_000 })
})
