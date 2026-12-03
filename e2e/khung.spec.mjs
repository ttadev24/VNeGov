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
import { SERVICE, authFile, sendQuestion } from './lib/stack.mjs'
import { LARGE_OFFERED } from '../app/web/lib/largeText.js'

// The plain list of papers: 1.004873 has an approved form and opens the pre-check, which has its own spec (tien-kiem.spec.mjs).
const LIST_SERVICE = '1.000894'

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
  if (LARGE_OFFERED) {
    const big = page.getByRole('button', { name: 'Chữ lớn' })
    // The button has an aria-label, so its name alone passes with a hidden label: the words themselves must show.
    await expect(big.getByText('Chữ lớn', { exact: true })).toBeVisible()
  }
  const m = await bars(page)
  expect(m.top, `top bar is ${m.top}px high`).toBeLessThanOrEqual(TOP_MAX)
  expect(m.bottom, `bottom bar is ${m.bottom}px high`).toBeLessThanOrEqual(BOTTOM_MAX)
  expect(m.scrollWidth, 'no horizontal scroll').toBeLessThanOrEqual(m.innerWidth)
}

// "Xem như ngày" sits in the "Tuỳ chọn" popover of Hỏi đáp; a click outside closes the popover again.
async function openDayPanel(page) {
  const day = page.getByRole('button', { name: 'Xem như ngày' })
  if (!(await day.isVisible())) await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  await day.click()
}

// A day other than today, picked in the "Xem như ngày" panel of Hỏi đáp; the commit waits for a pause or Enter.
async function chooseDay(page) {
  await page.goto('/hoi-dap')
  await openDayPanel(page)
  await page.getByLabel('Ngày xem').fill(DAY)
  await page.getByLabel('Ngày xem').press('Enter')
  await expect.poll(() => page.evaluate((key) => sessionStorage.getItem(key), DAY_KEY)).toBe(DAY)
}

for (const [width, height] of [[360, 740], [320, 640]]) {
  test.describe(`at ${width}x${height}`, () => {
    test.use({ viewport: { width, height } })

    test('the top bar is one row and the bottom bar one row on every citizen page', async ({ page }) => {
      await page.goto(`/phieu?thu-tuc=${LIST_SERVICE}`)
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
  await page.getByRole('main').getByRole('button', { name: 'Tuỳ chọn' }).click()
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

// The strip takes its row in the frame of Hỏi đáp (DESIGN.md section 5, Chat frame): the ask box stays whole above the phone bar.
test('the composer stays whole under the Xem như ngày banner', async ({ page }) => {
  await page.route('**/public/voice', (route) => route.fulfill({ json: { speak: false } })) // leaves the address's 60 calls a minute to the flows that read aloud
  await chooseDay(page)
  await expect(page.locator('.asof-banner')).toContainText(SHOWN)
  // On a computer the frame is the hero plus one window, so the ask box is read with the page scrolled to the end of the frame.
  const m = await page.evaluate(() => {
    scrollTo(0, document.querySelector('.shell-content').getBoundingClientRect().bottom + scrollY - innerHeight)
    const bar = document.querySelector('.bottom-bar')
    const foot = bar && bar.getClientRects().length ? bar.getBoundingClientRect().top : innerHeight
    return { dock: document.querySelector('.ask-dock').getBoundingClientRect().bottom, frame: document.querySelector('.shell-content').getBoundingClientRect().bottom, foot }
  })
  expect(m.dock, `the ask box ends at ${m.dock}px, the frame at ${m.frame}px`).toBeLessThanOrEqual(m.frame + 0.5)
  expect(m.dock, `the ask box ends at ${m.dock}px, the window or the phone bar starts at ${m.foot}px`).toBeLessThanOrEqual(m.foot + 0.5)
})

test('a day from the address is left by leaving the address', async ({ page }) => {
  await page.goto(`${LAW}?asOf=${DAY}`)
  const banner = page.locator('.asof-banner')
  await expect(banner).toContainText(SHOWN)
  await banner.getByRole('button', { name: 'Về hôm nay' }).click()
  await expect(page).toHaveURL(new RegExp(`${LAW}$`))
  await expect(banner).toHaveCount(0)
})

// DESIGN.md section 5, Action bar: the main button of a long screen stays in view, above the phone bar, and the end of the
// content can still be scrolled out from under the bar. On the sheet the main button is the one of its next step (the portal only
// takes that place at the last step, and in Chữ lớn at the summary screen).
const PORTAL = 'Nộp trên Cổng Dịch vụ công'
const LARGE_KEY = 'vnegov.chu-lon'

async function aboveBottomBar(page, button) {
  await expect(button).toBeVisible()
  const box = await button.boundingBox()
  const barTop = await page.evaluate(() => document.querySelector('.bottom-bar').getBoundingClientRect().top)
  expect(box.y, 'the button is on the screen').toBeGreaterThanOrEqual(0)
  expect(box.y + box.height, `the button ends at ${box.y + box.height}px, the phone bar starts at ${barTop}px`).toBeLessThanOrEqual(barTop + 0.5)
}

async function endNotUnderBar(page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const m = await page.evaluate(() => {
    // The body of a closed fold is not drawn, though Chrome still reports boxes for it; only what is drawn counts.
    const hidden = (el) => el.closest('details:not([open])') && !el.closest('summary')
    const leaves = [...document.querySelectorAll('main *')].filter((el) => !el.closest('.action-bar') && !hidden(el) && el.children.length === 0 && el.getClientRects().length > 0)
    return { bar: document.querySelector('.action-bar').getBoundingClientRect().top, end: Math.max(...leaves.map((el) => el.getBoundingClientRect().bottom)) }
  })
  expect(m.end, `the content ends at ${m.end}px, the action bar starts at ${m.bar}px`).toBeLessThanOrEqual(m.bar + 0.5)
}

// The checklist in Chữ lớn: the next step, then one paper per screen, and "Tiếp" until the summary with the code.
async function largeSummary(page) {
  const next = page.getByRole('button', { name: 'Tiếp', exact: true })
  const code = page.getByRole('term').filter({ hasText: 'Mã phiếu' })
  await expect(next).toBeVisible()
  await expect(async () => {
    if (await code.count() === 0) await next.click()
    await expect(code).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 30_000 })
}

const ANSWER = {
  kind: 'answer',
  text: 'Bác mang tờ khai và giấy tờ tùy thân tới UBND phường nơi cư trú (kiểm thử).',
  serviceCode: SERVICE,
  citations: [],
  blocks: [{ type: 'actions', items: [{ kind: 'checklist' }, { kind: 'ask-officer' }] }],
}

test.describe('at 360x740 the main button stays above the phone bar', () => {
  test.use({ viewport: { width: 360, height: 740 } })

  test('on the checklist', async ({ page }) => {
    await page.goto(`/phieu?thu-tuc=${LIST_SERVICE}`)
    await expect(page).toHaveURL(/\/phieu\?ma=PCB-/)
    // A new sheet has no paper, so its next step is "Chụp giấy tờ"; the portal link is a plain button beside it.
    const bar = page.locator('.action-bar')
    await expect(bar.locator('.btn-primary')).toHaveCount(1)
    await aboveBottomBar(page, bar.locator('.btn-primary'))
    await expect(page.getByRole('link', { name: PORTAL })).not.toHaveClass(/btn-primary/)
    await endNotUnderBar(page)
  })

  test('on the checklist in Chữ lớn', async ({ page }) => {
    test.skip(!LARGE_OFFERED, 'Chữ lớn is turned off (LARGE_OFFERED in app/web/lib/largeText.js)')
    await page.addInitScript((key) => localStorage.setItem(key, '1'), LARGE_KEY)
    await page.goto(`/phieu?thu-tuc=${LIST_SERVICE}`)
    await largeSummary(page)
    await aboveBottomBar(page, page.getByRole('link', { name: PORTAL }))
    await endNotUnderBar(page)
  })

  test('on the answer in Chữ lớn', async ({ page }) => {
    test.skip(!LARGE_OFFERED, 'Chữ lớn is turned off (LARGE_OFFERED in app/web/lib/largeText.js)')
    await page.addInitScript((key) => localStorage.setItem(key, '1'), LARGE_KEY)
    await page.route('**/public/ask', (route) => (route.request().method() === 'POST' ? route.fulfill({ json: ANSWER }) : route.fallback()), { times: 1 })
    await page.goto('/hoi-dap')
    await page.getByRole('textbox', { name: 'Hoặc gõ câu hỏi của bác' }).fill('Tôi cần giấy xác nhận tình trạng hôn nhân (kiểm thử)')
    await page.getByRole('button', { name: 'Hỏi', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Câu trả lời', level: 1 })).toBeVisible()
    await aboveBottomBar(page, page.getByRole('link', { name: 'Chuẩn bị hồ sơ' }))
    await endNotUnderBar(page)
  })
})

test.describe('at 1280x800 the drafting screen keeps its submit button in view', () => {
  test.use({ viewport: { width: 1280, height: 800 }, storageState: authFile('cv') })

  test('"Trình Lãnh đạo Sở" is on the screen of a new draft', async ({ page }) => {
    test.skip(test.info().project.name === 'phone', 'a computer screen; the phone project would only send one more question')
    const { code } = await sendQuestion(`Câu hỏi đo thanh nút của màn soạn (kiểm thử ${Date.now()})`)
    // The row is found in the table, the view "Bảng", through the search: the table shows ten rows a page by deadline.
    await page.addInitScript(() => localStorage.setItem('vnegov.queueView', 'bang'))
    await page.goto('/so/hang-viec')
    await page.getByRole('searchbox', { name: 'Tìm câu hỏi hoặc mã theo dõi' }).fill(code)
    await page.getByRole('table', { name: 'Danh sách câu hỏi' }).getByRole('row').filter({ hasText: code }).getByRole('button').click()
    await page.getByRole('button', { name: 'Soạn trả lời mới' }).click()
    await expect(page.getByRole('heading', { name: 'Soạn trả lời', level: 1 })).toBeVisible()
    const submit = page.getByRole('button', { name: 'Trình Lãnh đạo Sở' })
    await expect(submit).toBeVisible()
    await expect(submit).toBeInViewport({ ratio: 1 })
  })
})

// Signed in and in Chữ lớn the bar holds "Vào khu Sở" as well; it stays one row with no sideways scroll at every width.
test.describe('signed in, in Chữ lớn', () => {
  test.skip(!LARGE_OFFERED, 'Chữ lớn is turned off (LARGE_OFFERED in app/web/lib/largeText.js)')
  test.use({ storageState: authFile('cv') })
  for (const width of [320, 360, 640, 1024, 1280]) {
    test(`the top bar is one row at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.addInitScript((key) => localStorage.setItem(key, '1'), LARGE_KEY)
      await page.goto('/thu-tuc')
      await expect(page.locator('.top-bar').getByRole('link', { name: 'Vào khu Sở' })).toBeVisible()
      const m = await page.evaluate(() => ({
        top: document.querySelector('.top-bar').getBoundingClientRect().height,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth,
      }))
      // 64px controls and the bar's 1px line (DESIGN.md section 7).
      expect(m.top, `top bar is ${m.top}px high`).toBeLessThanOrEqual(65.5)
      expect(m.scrollWidth, 'no horizontal scroll').toBeLessThanOrEqual(m.innerWidth)
    })
  }
})

// "Về hôm nay" removes the strip with the button in it: the focus goes to the page, and a second return in the same visit is
// announced again, because the notice is cleared when a new day is chosen.
test('"Về hôm nay" moves the focus to the page and is announced every time', async ({ page }) => {
  await page.goto('/hoi-dap')
  const notice = page.getByRole('status').filter({ hasText: 'Đã về xem theo ngày hôm nay.' })
  for (let round = 0; round < 2; round++) {
    // The panel stays open after a day is picked; the toggle would close it.
    if (!(await page.getByLabel('Ngày xem').isVisible())) await openDayPanel(page)
    await page.getByLabel('Ngày xem').fill(DAY)
    await page.getByLabel('Ngày xem').press('Enter')
    await expect(page.locator('.asof-banner')).toContainText(SHOWN)
    await expect(notice).toHaveCount(0)
    await page.locator('.asof-banner').getByRole('button', { name: 'Về hôm nay' }).click()
    await expect(page.locator('.asof-banner')).toHaveCount(0)
    await expect(notice).toHaveCount(1)
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('MAIN')
  }
})
