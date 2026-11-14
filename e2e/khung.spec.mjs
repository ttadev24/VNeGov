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
import { SERVICE } from './lib/stack.mjs'

// DESIGN.md section 4 (Shell) and section 5 (As-of banner): the public top bar is one 64 px row down to 320 px, the phone bar
// one row, and the day chosen in "Xem như ngày" shows as a strip under the bar on every citizen page.
const TOP_MAX = 64
const BOTTOM_MAX = 60
const LAW = '/id/law/luat-ho-tich-2014/dieu-16'
const DAY = '2024-06-01'
const SHOWN = 'Đang xem như ngày 01/06/2024'
const DAY_KEY = 'vnegov.asOf'

async function bars(page) {
  return page.evaluate(() => ({
    top: document.querySelector('.top-bar').getBoundingClientRect().height,
    bottom: document.querySelector('.bottom-bar').getBoundingClientRect().height,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth,
  }))
}

async function oneRow(page) {
  await expect(page.locator('.top-bar')).toBeVisible()
  const big = page.getByRole('button', { name: 'Chữ lớn' })
  // The button has an aria-label, so its name alone passes with a hidden label: the words themselves must show.
  await expect(big.getByText('Chữ lớn', { exact: true })).toBeVisible()
  const m = await bars(page)
  expect(m.top, `top bar is ${m.top}px high`).toBeLessThanOrEqual(TOP_MAX)
  expect(m.bottom, `bottom bar is ${m.bottom}px high`).toBeLessThanOrEqual(BOTTOM_MAX)
  expect(m.scrollWidth, 'no horizontal scroll').toBeLessThanOrEqual(m.innerWidth)
}

// A day other than today, picked in the "Xem như ngày" panel of Hỏi đáp; the commit waits for a pause or Enter.
async function chooseDay(page) {
  await page.goto('/hoi-dap')
  await page.getByRole('button', { name: 'Xem như ngày' }).click()
  await page.getByLabel('Ngày xem').fill(DAY)
  await page.getByLabel('Ngày xem').press('Enter')
  await expect.poll(() => page.evaluate((key) => sessionStorage.getItem(key), DAY_KEY)).toBe(DAY)
}

for (const [width, height] of [[360, 740], [320, 640]]) {
  test.describe(`at ${width}x${height}`, () => {
    test.use({ viewport: { width, height } })

    test('the top bar is one row and the bottom bar one row on every citizen page', async ({ page }) => {
      await page.goto(`/phieu?thu-tuc=${SERVICE}`)
      await expect(page).toHaveURL(/\/phieu\?ma=PCB-/)
      const sheet = new URL(page.url())
      for (const path of ['/', '/hoi-dap', '/thu-tuc', `${sheet.pathname}${sheet.search}`]) {
        await page.goto(path)
        await test.step(path, () => oneRow(page))
      }
    })

    test('the phone bar shows "Theo dõi" and names the page in full', async ({ page }) => {
      await page.goto('/')
      const item = page.locator('.bottom-bar').getByRole('link', { name: 'Theo dõi câu hỏi' })
      await expect(item).toHaveText('Theo dõi')
    })

    test('a viewed day shows as a strip on a law page and "Về hôm nay" clears it', async ({ page }) => {
      await chooseDay(page)
      await page.goto(LAW)
      const banner = page.locator('.asof-banner')
      await expect(banner).toContainText(SHOWN)
      await oneRow(page) // the strip is under the bar, not in it
      await banner.getByRole('button', { name: 'Về hôm nay' }).click()
      await expect(banner).toHaveCount(0)
      expect(await page.evaluate((key) => sessionStorage.getItem(key), DAY_KEY)).toBeNull()
      expect(await page.evaluate((key) => localStorage.getItem(key), DAY_KEY)).toBeNull()
    })
  })
}

test('the picker sits in Hỏi đáp and not in the top bar', async ({ page }) => {
  await page.goto('/hoi-dap')
  await expect(page.locator('.top-bar').getByRole('button', { name: 'Xem như ngày' })).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('button', { name: 'Xem như ngày' })).toBeVisible()
  await page.goto('/thu-tuc')
  await expect(page.getByRole('button', { name: 'Xem như ngày' })).toHaveCount(0)
})

test('the top bar is 64 px on a computer too, and only one strip names the day on Hỏi đáp', async ({ page }) => {
  await chooseDay(page)
  await expect(page.locator('.asof-banner')).toHaveCount(1)
  const m = await bars(page)
  expect(m.top, `top bar is ${m.top}px high`).toBeLessThanOrEqual(TOP_MAX)
})

test('a day from the address is left by leaving the address', async ({ page }) => {
  await page.goto(`${LAW}?asOf=${DAY}`)
  const banner = page.locator('.asof-banner')
  await expect(banner).toContainText(SHOWN)
  await banner.getByRole('button', { name: 'Về hôm nay' }).click()
  await expect(page).toHaveURL(new RegExp(`${LAW}$`))
  await expect(banner).toHaveCount(0)
})
