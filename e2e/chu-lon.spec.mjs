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
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import { answerPath, fakeAsk, fakeCheck, fits, holdSpeech, speakOn, taught } from './lib/basis.mjs'
import { gotoLimited, LLM_MS, MARRIAGE, MARRIED_BEFORE, openFold } from './lib/citizen.mjs'
import { SERVICE, publicApi } from './lib/stack.mjs'
import { LARGE_OFFERED } from '../app/web/lib/largeText.js'

// Chữ lớn is turned off while the citizen pages are redone (lib/largeText.js, LARGE_OFFERED): ?chu-lon=1 opens the normal layout,
// so these flows wait until the mode is offered again.
test.skip(!LARGE_OFFERED, 'Chữ lớn is turned off (LARGE_OFFERED in app/web/lib/largeText.js)')

// Design 2026-11-13-luong-moi, section 6.5 and DESIGN.md section 7: one task per screen, every control at least 64 px high,
// answers read aloud. Runs at 1280 and 360 px.
const TARGET = 64
const LIST_SERVICE = '1.000894' // a procedure without an approved form: the plain list, one task per screen (tien-kiem.spec.mjs has the pre-check)
const READ_CONTROLS = /^(Đọc to|Tạm dừng|Tiếp tục|Dừng)$/

async function tallEnough(locator) {
  expect(await locator.count(), 'there are controls to measure').toBeGreaterThan(0)
  for (const target of await locator.all()) {
    const box = await target.boundingBox()
    const name = (await target.getAttribute('aria-label')) ?? (await target.textContent()).trim()
    // Layout gives fractions (63.9999 px for a 64 px min-height), so the height is compared to the half pixel.
    expect(box.height, `"${name}" is ${box.height}px high`).toBeGreaterThanOrEqual(TARGET - 0.5)
  }
}

for (const param of ['chu-lon', 'cao-tuoi']) {
  test(`/?${param}=1 opens Hỏi đáp in the large-text mode`, async ({ page }) => {
    await page.goto(`/?${param}=1`)
    await expect(page).toHaveURL(/\/hoi-dap$/) // the flag is kept on the device and dropped from the address
    await expect(page.getByRole('heading', { name: 'Bác cần làm giấy tờ gì?' })).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('vnegov.chu-lon'))).toBe('1')
  })
}

test('the controls of the first screen are at least 64 px high', async ({ page }) => {
  await page.goto('/?chu-lon=1')
  await expect(page.getByRole('heading', { name: 'Bác cần làm giấy tờ gì?' })).toBeVisible()
  const step = page.getByRole('region', { name: 'Bác cần làm giấy tờ gì?' })
  await tallEnough(step.getByRole('button'))
  await tallEnough(step.getByRole('link'))
  await tallEnough(step.getByRole('textbox', { name: 'Hoặc gõ câu hỏi của bác' }))
})

test('the sheet opens on its next step, and the controls of that screen and of a paper screen are at least 64 px high', async ({ page }) => {
  await page.goto('/?chu-lon=1')
  await expect(page.getByRole('heading', { name: 'Bác cần làm giấy tờ gì?' })).toBeVisible()
  await gotoLimited(page, `/phieu?thu-tuc=${LIST_SERVICE}`)
  const step = page.locator('section.step')
  // A new sheet has no paper: the first screen is the next step, with its own button and the portal link.
  await expect(page.getByText(/^Bước 1 trên \d+$/)).toBeVisible()
  await expect(step.getByRole('heading', { level: 1, name: /^Chuẩn bị: / })).toBeVisible()
  await tallEnough(step.getByRole('button'))
  await tallEnough(step.getByRole('link'))
  await step.getByRole('button', { name: 'Tiếp', exact: true }).click()
  // Then one screen for each paper, with the tick by hand.
  await expect(page.getByText(/^Bước 2 trên \d+$/)).toBeVisible()
  await expect(step.getByRole('button', { name: 'Tôi có sẵn' })).toBeVisible()
  await tallEnough(step.getByRole('button'))
})

test('the pre-check goes through its four steps in Chữ lớn', async ({ page }) => {
  await page.goto('/?chu-lon=1')
  await expect(page.getByRole('heading', { name: 'Bác cần làm giấy tờ gì?' })).toBeVisible()
  await gotoLimited(page, `/phieu?thu-tuc=${SERVICE}`)
  const file = page.locator('.precheck')
  const heading = (name) => page.getByRole('heading', { level: 2, name })
  const next = page.getByRole('button', { name: 'Tiếp tục', exact: true })
  await expect(heading('Hoàn cảnh')).toBeVisible()
  // One question on the screen, the sheet behind a button, every control 64 px high and the text 20 px.
  await expect(page.locator('.precheck-side .sheet')).toBeHidden()
  await tallEnough(file.getByRole('button'))
  await tallEnough(file.locator('.precheck-choice'))
  expect(await file.locator('.precheck-choice').first().evaluate((el) => getComputedStyle(el).fontSize)).toBe('20px')
  await page.getByRole('button', { name: 'Xem tờ khai' }).click()
  await expect(page.getByRole('dialog', { name: 'Tờ khai' }).locator('.sheet')).toBeVisible()
  await page.keyboard.press('Escape')
  for (const label of ['Chưa từng', 'Không, xin lần đầu cho mục đích này', 'Tự nộp']) {
    await page.getByRole('radio', { name: label, exact: true }).check()
    await next.click()
  }
  await expect(heading('Giấy tờ')).toBeFocused()
  await tallEnough(file.getByRole('button'))
  await next.click()
  await expect(heading('Tờ khai')).toBeFocused()
  await file.getByRole('list', { name: 'Các ô của tờ khai' }).getByRole('button', { name: /^Họ, chữ đệm và tên/ }).click()
  await file.getByLabel('Họ, chữ đệm và tên', { exact: true }).fill('Nguyễn Văn Mẫu')
  await tallEnough(file.getByRole('button'))
  await tallEnough(file.getByRole('textbox'))
  await next.click()
  await expect(heading('Kết quả')).toBeFocused()
  await expect(page.getByRole('img', { name: /^Kết quả kiểm trước: Còn thiếu \d+ việc$/ })).toBeVisible()
  await tallEnough(file.getByRole('button'))
  await expect(page.getByRole('button', { name: 'Lưu hồ sơ, lấy mã' })).toBeVisible()
})

test('the screen that asks back, and the summary of the sheet, can be read aloud', async ({ page }) => {
  test.setTimeout(2 * LLM_MS)
  test.skip(!(await publicApi('/voice')).speak, 'reading aloud is off on this stack (compose.no-voice.yml)')
  await page.goto('/?chu-lon=1')
  await page.getByRole('textbox', { name: 'Hoặc gõ câu hỏi của bác' }).fill(MARRIAGE)
  await page.getByRole('button', { name: 'Hỏi', exact: true }).click()

  const choice = page.getByRole('region', { name: 'Bác chọn giúp' })
  await expect(choice).toBeVisible({ timeout: LLM_MS })
  // The question is in the page twice: shown with its reading controls, and hidden as the description of the typed box.
  await expect(choice.getByText(MARRIED_BEFORE).filter({ visible: true })).toBeVisible()
  await expect(choice.getByRole('button', { name: READ_CONTROLS }).first()).toBeVisible()
  await tallEnough(choice.getByRole('group', { name: MARRIED_BEFORE }).getByRole('button'))
  await tallEnough(choice.getByRole('button', { name: READ_CONTROLS }))

  // The sheet one paper per screen, then the summary with the fee, the deadline and the code.
  await gotoLimited(page, `/phieu?thu-tuc=${LIST_SERVICE}`)
  const next = page.getByRole('button', { name: 'Tiếp', exact: true })
  const code = page.getByRole('term').filter({ hasText: 'Mã phiếu' })
  await expect(next).toBeVisible()
  await expect(async () => {
    if (await code.count() === 0) await next.click()
    await expect(code).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 30_000 })
  const summary = page.getByRole('region').filter({ has: code })
  await expect(summary.getByRole('button', { name: READ_CONTROLS }).first()).toBeVisible()
  await tallEnough(summary.getByRole('button', { name: READ_CONTROLS }))
})

// The two ways out of an answer in Chữ lớn: start over, or end the session and clear the device (design 2026-11-17-hoi-dap-hai-cot).
test('Chữ lớn can start over and end the session', async ({ page }) => {
  await page.route('**/public/ask', (route) => (route.request().method() === 'POST'
    ? route.fulfill({ json: { kind: 'answer', text: 'Bạn mang tờ khai và giấy tờ tùy thân tới UBND phường nơi cư trú (kiểm thử).', serviceCode: SERVICE, citations: [], blocks: [], asOf: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()) } })
    : route.fallback()), { times: 1 })
  await page.goto('/?chu-lon=1')
  await page.getByRole('textbox', { name: 'Hoặc gõ câu hỏi của bác' }).fill(`Một câu hỏi có trả lời (kiểm thử ${Date.now()})`)
  await page.getByRole('button', { name: 'Hỏi', exact: true }).click()

  const answer = page.getByRole('region', { name: 'Câu trả lời' })
  await expect(answer).toBeVisible()
  const startOver = answer.getByRole('button', { name: 'Cuộc hỏi mới' })
  const end = answer.getByRole('button', { name: 'Xong, xoá khỏi máy' })
  await tallEnough(startOver.or(end))
  await end.click()
  await page.getByRole('dialog', { name: 'Kết thúc phiên hỏi?' }).getByRole('button', { name: 'Kết thúc và xoá' }).click()
  await expect(page.getByRole('heading', { name: 'Đã kết thúc phiên hỏi' })).toBeVisible()
  await expect(page.getByText('Biên nhận chỉ có mã, không có ảnh hay số giấy tờ.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cuộc hỏi mới' })).toBeVisible()
})

// The screen of the papers just sent also leads out of the session, but only while nothing is being read.
test('Chữ lớn offers "Xong, xoá khỏi máy" on the papers screen once the reading is done', async ({ page }) => {
  await page.route('**/public/papers/read**', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.fulfill({ json: { kind: 'paper', docType: 'can-cuoc', name: 'Căn cước (kiểm thử)', provider: 'local', pages: [{ width: 100, height: 100 }], fields: [{ id: 'holderName', label: 'Họ và tên', value: 'NGUYEN VAN MAU', checked: true, page: 0, box: [0.1, 0.1, 0.5, 0.2] }] } })
  })
  await page.route('**/public/papers/reply', (route) => (route.request().method() === 'POST'
    ? route.fulfill({ json: { text: 'Đây là một giấy tờ mẫu (kiểm thử).', blocks: [], suggestions: [] } })
    : route.fallback()))
  await page.goto('/?chu-lon=1')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Chụp giấy tờ' }).click()
  await (await chooser).setFiles(fileURLToPath(new URL('../app/data/sample-papers/can-cuoc.png', import.meta.url)))

  const papers = page.getByRole('region', { name: 'Giấy bác vừa gửi' })
  await expect(papers).toBeVisible()
  const end = papers.getByRole('button', { name: 'Xong, xoá khỏi máy' })
  await expect(end, 'not while the paper is being read').toHaveCount(0)
  await expect(papers.getByRole('heading', { name: 'Căn cước (kiểm thử)' })).toBeVisible()
  await expect(papers.locator('.paper-reply')).toBeVisible()
  await expect(end).toBeVisible()
  await tallEnough(end)
  await end.click()
  await page.getByRole('dialog', { name: 'Kết thúc phiên hỏi?' }).getByRole('button', { name: 'Kết thúc và xoá' }).click()
  await expect(page.getByRole('heading', { name: 'Đã kết thúc phiên hỏi' })).toBeVisible()
})

test('at 360px and in Chữ lớn nothing overflows and buttons are 64px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await speakOn(page)
  await fakeCheck(page, taught())
  await page.goto('/?chu-lon=1')
  await expect(page.getByRole('heading', { name: 'Bác cần làm giấy tờ gì?' })).toBeVisible()
  await gotoLimited(page, `/phieu?thu-tuc=${SERVICE}`)
  const next = page.getByRole('button', { name: 'Tiếp tục', exact: true })
  await expect(page.getByRole('heading', { level: 2, name: 'Hoàn cảnh' })).toBeVisible()
  for (const label of ['Chưa từng', 'Không, xin lần đầu cho mục đích này', 'Tự nộp']) {
    await page.getByRole('radio', { name: label, exact: true }).check()
    await next.click()
  }
  await next.click()
  await next.click()
  await expect(page.getByRole('heading', { level: 2, name: 'Kết quả' })).toBeFocused()
  // The result is drawn once its check has answered, which waits for the limit of the check when earlier tests used it up.
  await expect(page.getByRole('img', { name: /^Kết quả kiểm trước: Còn thiếu \d+ việc$/ })).toBeVisible({ timeout: 90_000 })
  await expect(page.getByText('Dấu và danh sách dưới đây là của lần kiểm trước')).toHaveCount(0)
  const why = page.locator('.basis-why')
  await expect(why.locator('details')).toHaveAttribute('open', '')
  await why.getByRole('button', { name: /Điều 22/ }).click()
  await expect(why.locator('.cite-quote q')).toBeVisible()
  await expect(why.getByRole('button', { name: 'Nghe', exact: true })).toBeVisible()
  await fits(why, TARGET)

  await fakeAsk(page, answerPath())
  await page.goto('/hoi-dap')
  await page.getByRole('textbox', { name: 'Hoặc gõ câu hỏi của bác' }).fill(`Một câu có đường căn cứ (kiểm thử ${Date.now()})`)
  await page.getByRole('button', { name: 'Hỏi', exact: true }).click()
  const card = page.getByRole('region', { name: 'Câu trả lời' }).locator('.answer-card')
  await expect(card.getByText('Theo câu trả lời Sở đã duyệt')).toBeVisible()
  const path = await openFold(card, 'Đường căn cứ')
  await path.getByRole('button', { name: /Điều 22/ }).click()
  await expect(path.locator('.cite-quote q')).toBeVisible()
  await expect(path.getByRole('button', { name: 'Nghe', exact: true })).toBeVisible()
  await fits(path, TARGET)
})

test('leaving the answer in Chữ lớn stops the reading of its path', async ({ page }) => {
  await speakOn(page)
  const asked = await holdSpeech(page)
  await fakeAsk(page, answerPath())
  await page.goto('/?chu-lon=1')
  await page.getByRole('textbox', { name: 'Hoặc gõ câu hỏi của bác' }).fill(`Đường đang đọc thì hỏi tiếp (kiểm thử ${Date.now()})`)
  await page.getByRole('button', { name: 'Hỏi', exact: true }).click()
  const card = page.getByRole('region', { name: 'Câu trả lời' }).locator('.answer-card')
  const path = await openFold(card, 'Đường căn cứ')
  await path.getByRole('button', { name: 'Nghe', exact: true }).click()
  await expect(path.getByRole('button', { name: 'Dừng', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Hỏi tiếp', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Bác cần làm giấy tờ gì?' })).toBeVisible()
  await expect.poll(asked).toEqual(['stopped'])
})
