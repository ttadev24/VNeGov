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
import { expect, test } from '@playwright/test'
import { publicApi } from './lib/stack.mjs'

// Design 2026-11-13-luong-moi, section 6.4: the citizen follows a question by its code, without an account.
// The question is sent as "Hỏi cán bộ" sends it (hoi-dap.spec.mjs presses the button itself).
test('a question sent to the Sở is found by its code and shows where it stands', async ({ page }) => {
  const question = 'Tôi muốn hỏi thêm về thủ tục chứng thực bản sao, nhờ cán bộ hướng dẫn.'
  const { code } = await publicApi('/questions', { method: 'POST', body: { question, context: { reason: 'Người dân muốn hỏi cán bộ sau câu trả lời' } } })

  await page.goto('/theo-doi')
  await page.getByRole('textbox', { name: 'Mã theo dõi' }).fill(code)
  await page.getByRole('button', { name: 'Xem tiến độ' }).click()
  await expect(page).toHaveURL(`/theo-doi?ma=${code}`)
  await expect(page.getByText(code, { exact: true })).toBeVisible()
  await expect(page.getByText(question)).toBeVisible()

  const steps = page.getByRole('list', { name: 'Tiến độ câu hỏi' }).getByRole('listitem')
  await expect(steps).toHaveText([/Đã gửi/, /Chuyên viên Sở đang soạn/, /Lãnh đạo Sở duyệt/, /Đã trả lời/])
  await expect(steps.nth(0)).toHaveAttribute('data-state', 'done')
  await expect(steps.nth(1)).toHaveAttribute('aria-current', 'step')
  await expect(steps.nth(1)).toContainText('Dự kiến trả lời trước')
  await expect(page.getByRole('region', { name: 'Câu trả lời của Sở' })).toHaveCount(0)

  // The link of the tracking code opens the same view directly.
  await page.goto(`/theo-doi?ma=${code}`)
  await expect(steps.nth(0)).toHaveAttribute('data-state', 'done')
})

test('an unknown code is told, and the form stays to try another', async ({ page }) => {
  await page.goto('/theo-doi?ma=HD-0000-0000')
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Mã theo dõi' })).toBeVisible()
})
