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
import { authFile, staffApi, watch } from './lib/stack.mjs'

// Design 2026-11-13-luong-moi, section 9 and screen 13: the leader's dashboard.
for (const role of ['ld', 'cv']) {
  test.describe(`as ${role === 'ld' ? 'the Lãnh đạo' : 'the Chuyên viên'}`, () => {
    test.use({ storageState: authFile(role) })

    test('the dashboard shows its figures, the daily chart, the law change and a whole ledger, without console errors', async ({ page }) => {
      const seen = watch(page)
      const changes = await staffApi(role, '/dashboard/law-changes')
      const week = await staffApi(role, '/dashboard?days=7')
      await page.goto('/so/dieu-hanh')
      await expect(page.getByRole('heading', { name: 'Bảng điều hành', level: 1 })).toBeVisible()
      for (const label of ['Câu hỏi 7 ngày', 'Chuyển cán bộ', 'Đang chờ Sở', 'Phiếu chuẩn bị đã lập']) {
        await expect(page.getByText(label, { exact: true }).first()).toBeVisible()
      }
      await expect(page.getByRole('link', { name: /^\d[\d.]*$/ }).first()).toBeVisible() // each figure opens the list it counts
      // The Department's answers and how each count moved come with migration 040 (DESIGN.md section 5, Dashboard).
      expect(week.answered, 'the server sends what the Department answered').toBeTruthy()
      for (const label of ['Sở đã trả lời', 'Tỷ lệ đúng hạn', 'Quá hạn']) await expect(page.getByText(label, { exact: true }).first()).toBeVisible()
      await expect(page.getByText(/^Tự cập nhật mỗi phút · lúc \d\d:\d\d$/)).toBeVisible()
      // A lane of the ring opens Hàng việc on that lane alone.
      const lane = page.getByRole('region', { name: 'Tình trạng hàng việc' }).getByRole('link', { name: /Mới/ })
      if (await lane.count()) {
        await lane.first().click()
        await expect(page).toHaveURL(/\/so\/hang-viec\?lan=moi$/)
        await expect(page.getByRole('group', { name: 'Lọc theo trạng thái' }).getByRole('button', { name: /^Mới/ }).first()).toHaveAttribute('aria-pressed', 'true')
        await page.goBack()
        await expect(page.getByRole('heading', { name: 'Bảng điều hành', level: 1 })).toBeVisible()
      }

      const chart = page.getByRole('region', { name: 'Câu hỏi mỗi ngày' })
      // A window without questions shows the empty state instead of a flat chart.
      if (week.asked > 0) await expect(chart.getByRole('img', { name: /Câu hỏi mỗi ngày/ })).toBeVisible()
      else await expect(chart.getByText('Chưa có câu hỏi nào trong 7 ngày qua. Xem khoảng dài hơn.')).toBeVisible()
      // exact: the empty state's "Xem 30 ngày" also contains the words.
      await page.getByRole('button', { name: '30 ngày', exact: true }).click()
      await expect(page.getByText('Câu hỏi 30 ngày', { exact: true })).toBeVisible()

      expect(changes.length, 'the Luật Hộ tịch 2026 replaces the 2014 law on 2027-03-01').toBeGreaterThan(0)
      const card = page.getByText(/có hiệu lực/).first()
      await expect(card).toBeVisible()
      await expect(page.getByText(/^còn \d+ ngày$/).first()).toBeVisible()
      // The impact table starts open when it has 10 rows or fewer.
      if (changes[0].rows.length > 10) await page.getByRole('button', { name: 'Xem bảng tác động' }).first().click()
      else await expect(page.getByRole('button', { name: 'Ẩn bảng tác động' }).first()).toBeVisible()
      await expect(page.getByRole('columnheader', { name: 'Điều mới' }).or(page.getByText('Chưa có thủ tục, quy tắc hay mục tri thức nào trích luật cũ.')).first()).toBeVisible()

      // Verifying the ledger is the leader's (POST /api/ledger/verify is ldOnly): the specialist reads who does it instead.
      const ledger = page.getByRole('region', { name: 'Sổ duyệt' })
      if (role === 'ld') {
        await ledger.getByRole('button', { name: 'Đối soát' }).click()
        await expect(ledger.getByText(/^Chuỗi nguyên vẹn, [\d.]+ bản ghi$/)).toBeVisible()
      } else {
        await expect(ledger.getByRole('button', { name: 'Đối soát' })).toHaveCount(0)
        await expect(ledger.getByText('Lãnh đạo Sở đối soát sổ.')).toBeVisible()
      }

      expect(seen.console, 'console errors').toEqual([])
      expect(seen.errors, 'uncaught errors').toEqual([])
      expect(seen.requests, 'failed requests').toEqual([])
    })
  })
}
