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
import { ENTRY, FRESH, QUOTE, SEEDED, SPOKEN, TODAY, dmy, fakeCheck, heard, holdSpeech, speakOn, taught } from './lib/basis.mjs'
import { gotoLimited, LLM_MS, askMarriage } from './lib/citizen.mjs'
import { SERVICE, lowContrast, sendQuestion, watch } from './lib/stack.mjs'

// Design 2026-11-26-tien-kiem-design, sections 5.2 to 5.6 and 10: the four steps of "Chuẩn bị hồ sơ", the declaration at the side, the check
// stamp, and the code that is only made when the citizen asks for it. 1.004873 is the procedure with an approved form and rules.
const CODE = /PCB-[A-Z0-9]{4}-[A-Z0-9]{2}/
const FIRST = 'Trước đây bạn đã từng kết hôn chưa?'
const ANSWERS = ['Chưa từng', 'Không, xin lần đầu cho mục đích này', 'Tự nộp']
const FORM = [
  ['Họ, chữ đệm và tên', 'Nguyễn Văn Mẫu'],
  ['Ngày, tháng, năm sinh', '12/03/1961'],
  ['Số định danh cá nhân', '079061000000'],
  ['Mục đích sử dụng', 'Đăng ký kết hôn'],
]
const WIDE = { width: 1440, height: 900 }

const steps = (page) => page.getByRole('navigation', { name: 'Các bước chuẩn bị hồ sơ' })
const heading = (page, name) => page.getByRole('heading', { level: 2, name })
const next = (page) => page.getByRole('button', { name: 'Tiếp tục', exact: true })
const back = (page) => page.getByRole('button', { name: 'Quay lại', exact: true })
const stamp = (page, text) => page.getByRole('img', { name: new RegExp(`^Kết quả kiểm trước: ${text instanceof RegExp ? text.source : text}$`) })
const cells = (page) => page.getByRole('list', { name: 'Các ô của tờ khai' })
const sheetRow = (page, label) => page.locator('.precheck-side .sheet-row').filter({ hasText: label })

async function open(page, service = SERVICE) {
  await gotoLimited(page, `/phieu?thu-tuc=${service}`)
  await expect(heading(page, 'Hoàn cảnh')).toBeVisible()
}

/** Answers the three questions of step 1 with the given option labels and goes on to step 2. */
async function answer(page, labels = ANSWERS) {
  for (const label of labels) {
    await page.getByRole('radio', { name: label, exact: true }).check()
    await next(page).click()
  }
  await expect(heading(page, 'Giấy tờ')).toBeVisible()
}

async function fillForm(page, pairs = FORM) {
  for (const [label, value] of pairs) {
    await cells(page).getByRole('button', { name: new RegExp(`^${label}`) }).click()
    const box = cells(page).getByLabel(label, { exact: true })
    if (await box.evaluate((el) => el.tagName) === 'SELECT') await box.selectOption(value)
    else await box.fill(value)
  }
}

/** Steps 1 to 3 filled in, the paper step skipped, standing on step 4. */
async function toResult(page, { labels, pairs } = {}) {
  await answer(page, labels)
  await next(page).click()
  await expect(heading(page, 'Tờ khai')).toBeVisible()
  await fillForm(page, pairs)
  await next(page).click()
  await expect(heading(page, 'Kết quả')).toBeVisible()
}

test('"Chuẩn bị hồ sơ" opens step 1 of 4 and stores nothing', async ({ page }) => {
  const writes = []
  page.on('request', (r) => { if (/\/public\/checklists/.test(r.url()) && r.method() !== 'GET') writes.push(`${r.method()} ${r.url()}`) })
  await open(page)
  await expect(page).toHaveURL(new RegExp(`/phieu\\?thu-tuc=${SERVICE}$`))
  const list = steps(page).getByRole('listitem')
  await expect(list).toHaveText([/Hoàn cảnh/, /Giấy tờ/, /Tờ khai/, /Kết quả/])
  await expect(list.nth(0)).toHaveAttribute('aria-current', 'step')
  await expect(page.getByRole('group', { name: FIRST })).toBeVisible()
  await expect(back(page)).toBeDisabled()

  await toResult(page)
  await expect(list.nth(3)).toHaveAttribute('aria-current', 'step')
  await expect(list.nth(0)).not.toHaveAttribute('aria-current', 'step')
  expect(writes, 'nothing is saved before "Lưu hồ sơ, lấy mã"').toEqual([])
})

test('an answer ticks its line on the sheet', async ({ page }) => {
  await page.setViewportSize(WIDE)
  await open(page)
  const line = sheetRow(page, FIRST)
  await expect(line).toBeVisible()
  await expect(line.locator('.mark-kept')).toHaveCount(0)
  await page.getByRole('radio', { name: 'Chưa từng', exact: true }).check()
  await expect(line.locator('.mark-kept')).toBeVisible()
  await expect(line).toContainText('Chưa từng')
  // The status region says it for a reader who does not see the sheet.
  await expect(page.getByRole('status').filter({ hasText: `Câu «${FIRST}»: đã trả lời` })).toHaveCount(1)
})

test('"Trường hợp khác" asks for one sentence and ends in "Chưa đủ căn cứ"', async ({ page }) => {
  await open(page)
  await page.getByRole('radio', { name: 'Trường hợp khác', exact: true }).check()
  await page.getByRole('textbox', { name: 'Mô tả trường hợp của bạn trong một câu' }).fill('Tôi ly hôn ở nước ngoài, bản án chưa được công nhận ở Việt Nam')
  await next(page).click()
  for (const label of ANSWERS.slice(1)) {
    await page.getByRole('radio', { name: label, exact: true }).check()
    await next(page).click()
  }
  await expect(heading(page, 'Giấy tờ')).toBeVisible()
  await next(page).click()
  await fillForm(page)
  await next(page).click()
  await expect(heading(page, 'Kết quả')).toBeVisible()
  await expect(stamp(page, 'Chưa đủ căn cứ')).toBeVisible()
  await expect(page.locator('.btn-primary', { hasText: 'Hỏi cán bộ Sở' })).toBeVisible()
  await expect(page.locator('.precheck-main .btn-primary')).toHaveCount(1)
  const unknown = page.getByRole('region', { name: 'Chưa đủ căn cứ' })
  await expect(unknown).toContainText('Tôi ly hôn ở nước ngoài')
  // What is missing is still listed under it.
  await expect(page.getByRole('region', { name: 'Còn thiếu' })).toBeVisible()
})

test('a missing required paper ends in "Còn thiếu" with a way back to step 2', async ({ page }) => {
  await open(page)
  await toResult(page)
  await expect(stamp(page, 'Còn thiếu 1 việc')).toBeVisible()
  await expect(page.locator('.precheck-main .btn-primary')).toHaveText('Lưu hồ sơ, lấy mã')
  const todo = page.getByRole('region', { name: 'Còn thiếu' }).getByRole('listitem').first()
  await expect(todo).toContainText('Chưa có: Căn cước của người yêu cầu')
  await todo.getByRole('button', { name: /^Về bước 2/ }).click()
  await expect(heading(page, 'Giấy tờ')).toBeFocused()
  await expect(steps(page).getByRole('listitem').nth(1)).toHaveAttribute('aria-current', 'step')
})

test('an empty required cell is "Còn thiếu" with a way back to step 3, and a file with all of it is "Đủ điều kiện"', async ({ page }) => {
  await open(page)
  await answer(page)
  await next(page).click()
  await next(page).click()
  await expect(heading(page, 'Kết quả')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Còn thiếu' }).getByRole('listitem').filter({ hasText: 'Tờ khai còn trống ô: Họ, chữ đệm và tên' }).getByRole('button', { name: /^Về bước 3/ })).toBeVisible()

  // Tick the identity paper by hand and fill the form: nothing is missing and nothing is unknown.
  await back(page).click()
  await fillForm(page)
  await steps(page).getByRole('button', { name: /Giấy tờ/ }).click()
  await page.locator('.precheck-papers li').filter({ hasText: 'Căn cước của người yêu cầu' }).getByRole('button', { name: /^Tôi có sẵn/ }).click()
  await next(page).click()
  await next(page).click()
  await expect(stamp(page, 'Đủ điều kiện theo căn cứ hiện có')).toBeVisible()
  await expect(page.getByText('Đây không phải quyết định của cơ quan nào')).toBeVisible()
})

test('"Tải PDF" and "Gửi email" wait for the code', async ({ page }) => {
  await open(page)
  await toResult(page)
  const pdf = page.getByRole('button', { name: 'Tải PDF', exact: true })
  await expect(pdf).toBeDisabled()
  await expect(page.getByText('Lưu hồ sơ trước để bản PDF có mã')).toBeVisible()
  const mail = page.getByRole('button', { name: 'Gửi email', exact: true })
  if (await mail.count()) await expect(mail).toBeDisabled() // drawn only when the server can send mail

  await page.getByRole('button', { name: 'Lưu hồ sơ, lấy mã' }).click()
  const code = await page.locator('.check-code-text').textContent()
  expect(code).toMatch(CODE)
  const link = page.getByRole('link', { name: 'Tải PDF', exact: true })
  await expect(link).toHaveAttribute('href', `/public/checklists/${code}/pdf`)
  await expect(link).toHaveAttribute('target', '_blank')
  const file = await page.request.get(`/public/checklists/${code}/pdf`)
  expect(file.status()).toBe(200)
  expect(file.headers()['content-type']).toMatch(/^application\/pdf/)
  expect((await file.body()).subarray(0, 4).toString('latin1')).toBe('%PDF')
  await expect(link).toHaveAttribute('rel', /noopener/)
  if (await mail.count()) await expect(mail).toBeEnabled()
})

test('"Lưu hồ sơ, lấy mã" gives a PCB code that opens the same file in another context', async ({ page, browser }) => {
  await open(page)
  await toResult(page)
  await page.getByRole('button', { name: 'Lưu hồ sơ, lấy mã' }).click()
  const code = (await page.locator('.check-code-text').textContent()).trim()
  expect(code).toMatch(CODE)
  await expect(page.getByRole('img', { name: `Mã QR mở lại phiếu ${code}` })).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/phieu\\?thu-tuc=${SERVICE}$`)) // the page does not leave the file it is filling

  const other = await browser.newContext()
  const there = await other.newPage()
  await there.goto(`/phieu?ma=${code}`)
  await expect(heading(there, 'Kết quả')).toBeVisible()
  await expect(stamp(there, 'Còn thiếu 1 việc')).toBeVisible()
  await expect(there.locator('.check-code-text')).toHaveText(code)
  await back(there).click()
  await expect(cells(there).getByRole('listitem').filter({ hasText: 'Họ, chữ đệm và tên' })).toContainText('Đã xác nhận')
  await cells(there).getByRole('button', { name: /^Họ, chữ đệm và tên/ }).click()
  await expect(cells(there).getByLabel('Họ, chữ đệm và tên', { exact: true })).toHaveValue('Nguyễn Văn Mẫu')
  await other.close()
})

test('each step moves focus to its heading and works with the keyboard alone', async ({ page }) => {
  await open(page)
  const keys = page.keyboard
  for (const [i, label] of ANSWERS.entries()) {
    await page.getByRole('radio', { name: label, exact: true }).focus()
    await keys.press('Space')
    // Out of the group by Tab: "Đọc to" (when the server can read aloud) and "Quay lại" (after the first question) come before "Tiếp tục".
    for (let tabs = 0; tabs < 4 && !(await next(page).evaluate((el) => el === document.activeElement)); tabs++) await keys.press('Tab')
    await expect(next(page)).toBeFocused()
    await keys.press('Enter')
  }
  await expect(heading(page, 'Giấy tờ')).toBeFocused()
  await next(page).focus()
  await keys.press('Enter')
  await expect(heading(page, 'Tờ khai')).toBeFocused()
  await next(page).focus()
  await keys.press('Enter')
  await expect(heading(page, 'Kết quả')).toBeFocused()
  await back(page).focus()
  await keys.press('Enter')
  await expect(heading(page, 'Tờ khai')).toBeFocused()
  // A cell opens with the keyboard and takes the typing.
  const cell = cells(page).getByRole('button', { name: /^Họ, chữ đệm và tên/ })
  await cell.focus()
  await keys.press('Enter')
  await expect(cells(page).getByLabel('Họ, chữ đệm và tên', { exact: true })).toBeFocused()
  await keys.type('Trần Văn H')
  await expect(page.getByRole('status').filter({ hasText: 'Ô Họ, chữ đệm và tên: đã xác nhận' })).toHaveCount(1)
})

test('at 1000px the sheet folds into "Xem tờ khai"', async ({ page }) => {
  await page.setViewportSize(WIDE)
  await open(page)
  await expect(page.locator('.precheck-side .sheet')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Xem tờ khai' })).toBeHidden()

  await page.setViewportSize({ width: 1000, height: 900 })
  await expect(page.locator('.precheck-side .sheet')).toBeHidden()
  const view = page.getByRole('button', { name: 'Xem tờ khai' })
  await expect(view).toBeVisible()
  await view.click()
  const drawer = page.getByRole('dialog', { name: 'Tờ khai' })
  await expect(drawer.locator('.sheet')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  await expect(view).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('a paper read for its card fills the declaration, waits for the citizen, and a paper of another type is refused', async ({ page }) => {
  let read = 0
  await page.route('**/public/papers/read**', (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    read++
    const paper = read === 1
      ? { kind: 'paper', docType: 'xac-nhan-cu-tru', name: 'Giấy xác nhận cư trú (kiểm thử)', fields: [{ id: 'holderName', label: 'Họ và tên', value: 'NGUYEN VAN MAU', checked: true }] }
      : { kind: 'paper', docType: 'can-cuoc', name: 'Căn cước (kiểm thử)', fields: [{ id: 'holderName', label: 'Họ và tên', value: 'NGUYEN VAN MAU', checked: true }, { id: 'id_number', label: 'Số', value: '079061000000', checked: true }] }
    return route.fulfill({ json: { ...paper, provider: 'local', pages: [{ width: 100, height: 100 }] } })
  })
  await open(page)
  await answer(page)
  const card = page.locator('.precheck-papers li').filter({ hasText: 'Căn cước của người yêu cầu' })
  const pick = async () => {
    const chooser = page.waitForEvent('filechooser')
    await card.getByRole('button', { name: /^Chụp hoặc chọn ảnh/ }).click()
    await (await chooser).setFiles({ name: 'giay.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') })
  }
  await pick()
  await expect(card).toContainText('Đây là Giấy xác nhận cư trú (kiểm thử), không phải Căn cước của người yêu cầu')
  await expect(card.getByRole('button', { name: /^Xác nhận/ })).toHaveCount(0)
  await pick()
  await card.getByRole('button', { name: /^Xác nhận, thêm vào phiếu/ }).click()
  await expect(card.getByText('Đã thêm vào phiếu')).toBeVisible()
  await expect(card.locator('.chip', { hasText: 'Đã có' })).toBeVisible()

  await next(page).click()
  await expect(heading(page, 'Tờ khai')).toBeVisible()
  // The value read from the paper waits behind a highlighter until the citizen says it is right.
  const name = cells(page).getByRole('listitem').filter({ hasText: 'Họ, chữ đệm và tên' })
  await expect(name).toContainText('Chờ bạn xác nhận')
  await expect(name.locator('.precheck-note')).toContainText('từ Căn cước của người yêu cầu')
  await name.getByRole('button', { name: /^Họ, chữ đệm và tên/ }).click()
  await name.getByRole('button', { name: 'Đúng' }).click()
  await expect(name).toContainText('Đã xác nhận')
})

test('a paper the machine cannot type is counted by name and ends the file in "Chưa đủ căn cứ"', async ({ page }) => {
  await page.route('**/public/papers/read**', (route) => (route.request().method() === 'POST'
    ? route.fulfill({ json: { kind: 'not-paper', unknown: true, message: 'Máy chưa biết loại giấy này.', pages: [{ width: 100, height: 100 }], provider: 'local' } })
    : route.fallback()))
  await open(page)
  await answer(page)
  const card = page.locator('.precheck-papers li').filter({ hasText: 'Căn cước của người yêu cầu' })
  const chooser = page.waitForEvent('filechooser')
  await card.getByRole('button', { name: /^Chụp hoặc chọn ảnh/ }).click()
  await (await chooser).setFiles({ name: 'giay.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') })
  await expect(card).toContainText('Máy chưa biết loại giấy này')
  await card.getByRole('textbox', { name: 'Tên giấy' }).fill('Bản án ly hôn nước ngoài')
  await card.getByRole('button', { name: 'Tính giấy này vào hồ sơ' }).click()
  await expect(card.getByText('Đã tính vào hồ sơ')).toBeVisible()
  await next(page).click()
  await next(page).click()
  await expect(stamp(page, 'Chưa đủ căn cứ')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Chưa đủ căn cứ' })).toContainText('Bản án ly hôn nước ngoài')
})

test('what the citizen answered in Hỏi đáp is already ticked at step 1', async ({ page }) => {
  test.setTimeout(3 * LLM_MS)
  await page.setViewportSize(WIDE)
  await page.goto('/hoi-dap')
  const { reply } = await askMarriage(page)
  await reply.getByRole('link', { name: 'Chuẩn bị hồ sơ' }).click()
  await expect(heading(page, 'Hoàn cảnh')).toBeVisible()
  // "Đã ly hôn" was the answer given in the chat: the question is answered and its line on the sheet is ticked.
  await expect(page.getByRole('radio', { name: 'Đã ly hôn', exact: true })).toBeChecked()
  await expect(sheetRow(page, FIRST).locator('.mark-kept')).toBeVisible()
})

// What the citizen said in Hỏi đáp is in the tab; the two suggestion routes are mocked, the model is not what these tests check.
const SAID = 'Tôi đã ly hôn từ năm 2019, giờ muốn kết hôn lại'
const GUESS = { guesses: [{ fact: 'tinh-trang-truoc', value: 'ly-hon', quote: 'Tôi đã ly hôn từ năm 2019' }], down: false }
const FILL = { values: [{ field: 'holderName', value: 'Nguyễn Văn Mẫu', quote: 'Tôi tên Nguyễn Văn Mẫu' }, { field: 'holderBirthDate', value: '12/03/1961', quote: 'sinh ngày 12/03/1961' }], down: false }

async function openFromTalk(page, { guess = GUESS, fill = FILL } = {}) {
  const asked = []
  await page.addInitScript((text) => sessionStorage.setItem('chat', JSON.stringify([{ id: 1, role: 'user', text }])), SAID)
  const reply = (name, json) => page.route(`**/public/precheck/*/${name}`, (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    asked.push(name)
    return json ? route.fulfill({ json }) : route.abort()
  })
  await reply('guess', guess)
  await reply('fill', fill)
  await open(page)
  return asked
}

const guessBox = (page) => page.getByRole('group', { name: 'Máy đoán câu trả lời' })

test('a guess is marked with the citizen\'s own words and turns to ink on "Đúng vậy"', async ({ page }) => {
  await page.setViewportSize(WIDE)
  const asked = await openFromTalk(page)
  // A guessed option also says "AI đề xuất" in its name, for the screen reader.
  const radio = page.getByRole('radio', { name: /^Đã ly hôn/ })
  await expect(guessBox(page)).toContainText('Đã ly hôn, từ câu "Tôi đã ly hôn từ năm 2019"')
  await expect(page.locator('.precheck-choice .mark-ai')).toContainText('Đã ly hôn')
  await expect(radio).toBeChecked()
  await expect(sheetRow(page, FIRST).locator('.mark-ai')).toBeVisible()
  expect(asked.sort(), 'one call each for a page session').toEqual(['fill', 'guess'])

  await guessBox(page).getByRole('button', { name: 'Đúng vậy' }).click()
  await expect(guessBox(page)).toHaveCount(0)
  await expect(page.locator('.precheck-choice .mark-ai')).toHaveCount(0)
  await expect(sheetRow(page, FIRST).locator('.mark-kept')).toBeVisible()
  await expect(radio).toBeChecked()
  await next(page).click()
  await expect(page.getByRole('group', { name: 'Bạn xin cấp lại giấy đã được cấp trước đó?' })).toBeVisible()
  expect(asked.length).toBe(2)
})

test('"Chọn lại" clears the guess', async ({ page }) => {
  await openFromTalk(page)
  await guessBox(page).getByRole('button', { name: 'Chọn lại' }).click()
  await expect(guessBox(page)).toHaveCount(0)
  await expect(page.getByRole('radio', { name: /^Đã ly hôn/ })).not.toBeChecked()
  await expect(page.locator('.precheck-choices .mark-ai')).toHaveCount(0)
  await expect(sheetRow(page, FIRST).locator('.mark-ai')).toHaveCount(0)
  await expect(page.getByRole('group', { name: FIRST }).getByRole('radio', { checked: true })).toHaveCount(0)
  await page.getByRole('radio', { name: 'Chưa từng', exact: true }).check()
  await expect(page.getByRole('radio', { name: 'Chưa từng', exact: true })).toBeChecked()
})

test('a rejected guess stays rejected after a reload', async ({ page }) => {
  await openFromTalk(page)
  await guessBox(page).getByRole('button', { name: 'Chọn lại' }).click()
  await page.reload()
  await expect(page.getByRole('radio', { name: /^Đã ly hôn/ })).toBeVisible()
  await page.waitForTimeout(800)
  await expect(guessBox(page)).toHaveCount(0)
  await expect(page.locator('.precheck-choices .mark-ai')).toHaveCount(0)
})

test('a guessed "Trường hợp khác" opens with its sentence', async ({ page }) => {
  const other = { guesses: [{ fact: 'tinh-trang-truoc', value: 'khac', other: 'Ly hôn ở nước ngoài năm 2019', quote: 'Tôi đã ly hôn từ năm 2019' }], down: false }
  await openFromTalk(page, { guess: other })
  await expect(page.getByLabel('Mô tả trường hợp của bạn trong một câu')).toHaveValue('Ly hôn ở nước ngoài năm 2019')
  await expect(guessBox(page)).toContainText('Trường hợp khác, từ câu "Tôi đã ly hôn từ năm 2019"')
  await guessBox(page).getByRole('button', { name: 'Đúng vậy' }).click()
  await expect(page.getByLabel('Mô tả trường hợp của bạn trong một câu')).toHaveValue('Ly hôn ở nước ngoài năm 2019')
  await expect(sheetRow(page, FIRST)).toContainText('Ly hôn ở nước ngoài năm 2019')
})

test('a field filled from a paper says "từ Căn cước", one from the talk says "từ câu hỏi của bạn"', async ({ page }) => {
  await page.route('**/public/papers/read**', (route) => (route.request().method() !== 'POST' ? route.fallback()
    : route.fulfill({ json: { kind: 'paper', docType: 'can-cuoc', name: 'Căn cước (kiểm thử)', provider: 'local', pages: [{ width: 100, height: 100 }], fields: [{ id: 'id_number', label: 'Số', value: '079061000000', checked: true }] } })))
  await openFromTalk(page)
  await answer(page)
  const card = page.locator('.precheck-papers li').filter({ hasText: 'Căn cước của người yêu cầu' })
  const chooser = page.waitForEvent('filechooser')
  await card.getByRole('button', { name: /^Chụp hoặc chọn ảnh/ }).click()
  await (await chooser).setFiles({ name: 'giay.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') })
  await card.getByRole('button', { name: /^Xác nhận, thêm vào phiếu/ }).click()
  await expect(card.getByText('Đã thêm vào phiếu')).toBeVisible()
  await next(page).click()
  await expect(heading(page, 'Tờ khai')).toBeVisible()
  const row = (label) => cells(page).getByRole('listitem').filter({ hasText: label })
  await expect(row('Họ, chữ đệm và tên').locator('.precheck-note')).toHaveText('từ câu hỏi của bạn')
  await expect(row('Họ, chữ đệm và tên').locator('.mark-ai')).toContainText('Nguyễn Văn Mẫu')
  await expect(row('Số định danh cá nhân').locator('.precheck-note')).toContainText('từ Căn cước')
})

test('an AI field that was not confirmed is not sent on save', async ({ page }) => {
  await openFromTalk(page)
  for (let i = 0; i < 4; i++) await next(page).click()
  await expect(heading(page, 'Tờ khai')).toBeVisible()
  await cells(page).getByRole('listitem').filter({ hasText: 'Họ, chữ đệm và tên' }).getByRole('button', { name: /^Họ, chữ đệm và tên/ }).click()
  await cells(page).getByRole('button', { name: 'Đúng' }).click()
  await next(page).click()
  await expect(heading(page, 'Kết quả')).toBeVisible()
  const sent = page.waitForRequest((r) => r.url().endsWith('/public/checklists') && r.method() === 'POST')
  await page.getByRole('button', { name: 'Lưu hồ sơ, lấy mã' }).click()
  const body = (await sent).postDataJSON()
  expect(body.form).toEqual({ holderName: 'Nguyễn Văn Mẫu' })
  expect(body.facts, 'the guess for the first question was never confirmed').toEqual({})
})

test('with the model down the steps show no mark and still work', async ({ page }) => {
  const down = { guesses: [], values: [], down: true }
  await openFromTalk(page, { guess: down, fill: down })
  await expect(page.getByRole('group', { name: FIRST })).toBeVisible()
  await expect(page.locator('.mark-ai')).toHaveCount(0)
  await expect(page.locator('main').getByRole('alert')).toHaveCount(0)
  await toResult(page)
  await expect(stamp(page, /Còn thiếu \d+ việc|Đủ điều kiện theo căn cứ hiện có|Chưa đủ căn cứ/)).toBeVisible()
})

test('a failed suggestion call is no error either', async ({ page }) => {
  await openFromTalk(page, { guess: null, fill: null })
  await expect(page.getByRole('group', { name: FIRST })).toBeVisible()
  await expect(page.locator('.mark-ai')).toHaveCount(0)
  await expect(page.locator('main').getByRole('alert')).toHaveCount(0)
  await answer(page)
})

test('at 360px the buttons stay above the phone bar and the end of the result is not under it', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await open(page)
  const above = async (button) => {
    await expect(button).toBeVisible()
    const box = await button.boundingBox()
    const bar = await page.evaluate(() => document.querySelector('.bottom-bar').getBoundingClientRect().top)
    expect(box.y + box.height, 'the button ends above the phone bar').toBeLessThanOrEqual(bar + 0.5)
  }
  await above(next(page))
  await toResult(page)
  await expect(stamp(page, /Còn thiếu \d+ việc/)).toBeVisible()
  await above(back(page))
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const m = await page.evaluate(() => {
    const leaves = [...document.querySelectorAll('main *')].filter((el) => !el.closest('.action-bar') && el.children.length === 0 && el.getClientRects().length > 0)
    return { bar: document.querySelector('.action-bar').getBoundingClientRect().top, end: Math.max(...leaves.map((el) => el.getBoundingClientRect().bottom)) }
  })
  expect(m.end, `the content ends at ${m.end}px, the action bar starts at ${m.bar}px`).toBeLessThanOrEqual(m.bar + 0.5)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('a check that fails keeps the last result, says so, and still lets the file be saved', async ({ page }) => {
  await open(page)
  await toResult(page)
  await expect(stamp(page, /Còn thiếu \d+ việc/)).toBeVisible()
  await page.route('**/public/precheck/*/check', (route) => route.fulfill({ status: 500, json: { message: 'Lỗi thử' } }))
  await steps(page).getByRole('button', { name: /Giấy tờ/ }).click()
  await page.locator('.paper-tile').filter({ hasText: 'Căn cước của người yêu cầu' }).getByRole('button', { name: /^Tôi có sẵn/ }).click()
  await steps(page).getByRole('button', { name: /Kết quả/ }).click()
  await expect(page.getByText('Kết quả chưa cập nhật được')).toBeVisible({ timeout: 40_000 })
  await expect(stamp(page, /Còn thiếu \d+ việc/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Lưu hồ sơ, lấy mã' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Kiểm lại' })).toBeVisible()
  await page.getByRole('button', { name: 'Lưu hồ sơ, lấy mã' }).click()
  await expect(page.locator('.check-code-text')).toHaveText(CODE)
})

test('the four steps have no console error, no failed request and no text under AA', async ({ page }) => {
  await page.setViewportSize(WIDE)
  const seen = watch(page)
  await open(page)
  expect(await page.evaluate(lowContrast), 'Hoàn cảnh').toEqual([])
  await answer(page)
  expect(await page.evaluate(lowContrast), 'Giấy tờ').toEqual([])
  await next(page).click()
  await fillForm(page)
  expect(await page.evaluate(lowContrast), 'Tờ khai').toEqual([])
  await next(page).click()
  await expect(stamp(page, /Còn thiếu \d+ việc/)).toBeVisible()
  expect(await page.evaluate(lowContrast), 'Kết quả').toEqual([])
  expect(seen).toEqual({ console: [], errors: [], requests: [] })
})

test('one box opens a PCB code and an HD code', async ({ page }) => {
  await open(page)
  await toResult(page)
  await page.getByRole('button', { name: 'Lưu hồ sơ, lấy mã' }).click()
  const code = (await page.locator('.check-code-text').textContent()).trim()
  const { code: question } = await sendQuestion(`Hồ sơ kiểm trước cần giấy gì? (hộp một ô ${Date.now().toString(36)})`)

  await gotoLimited(page, '/theo-doi')
  const box = page.getByRole('textbox', { name: 'Mã theo dõi hoặc mã hồ sơ' })
  await expect(box).toHaveAttribute('placeholder', 'HD-4F9K-2M7Q hoặc PCB-7K2Q-9M')
  await box.fill('abc-123')
  await page.getByRole('button', { name: 'Xem tiến độ' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Mã bắt đầu' })).toContainText('Mã bắt đầu bằng HD- hoặc PCB-')
  await expect(box).toHaveValue('abc-123')

  await box.fill(code.toLowerCase().replace(/-/g, ' '))
  await page.getByRole('button', { name: 'Xem tiến độ' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(code)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(page.getByRole('status').filter({ hasText: 'Đã mở hồ sơ' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Kết quả kiểm trước: Còn thiếu 1 việc' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Mở hồ sơ' })).toHaveAttribute('href', `/phieu?ma=${code}`)
  await expect(page.getByRole('list', { name: 'Các mốc của hồ sơ' })).toHaveCount(0) // never sent to the Sở: no marks

  await page.getByRole('button', { name: 'Tra mã khác' }).click()
  await expect(box).toBeFocused()
  await box.fill(question)
  await page.getByRole('button', { name: 'Xem tiến độ' }).click()
  await expect(page.getByRole('heading', { name: 'Sở đã nhận câu hỏi' })).toBeVisible()
})

test('a file sent to the department shows its four marks and the newest result on top', async ({ page }) => {
  const FILE = {
    code: 'PCB-7K2Q-9M',
    checklist: { items: [], issues: [] },
    precheck: {
      ready: true,
      name: 'Đăng ký kết hôn',
      result: { outcome: 'du', missing: [], unknown: [] },
      recheckedAt: '2026-11-29T03:00:00.000Z',
      track: [
        { key: 'da-gui', state: 'done' },
        { key: 'soan', state: 'done' },
        { key: 'da-duyet', state: 'done', at: '2026-11-29T02:00:00.000Z' },
        { key: 'kiem-lai', state: 'done', at: '2026-11-29T03:00:00.000Z' },
      ],
      answer: { text: 'Bạn mang theo bản chính Căn cước khi nộp hồ sơ.', citations: [], approvedAt: '2026-11-29T02:00:00.000Z' },
    },
  }
  await page.route('**/public/checklists/PCB-7K2Q-9M', (route) => route.fulfill({ json: FILE }))
  await gotoLimited(page, '/theo-doi?ma=PCB-7K2Q-9M')
  const marks = page.getByRole('list', { name: 'Các mốc của hồ sơ' }).getByRole('listitem')
  await expect(marks).toHaveCount(4)
  await expect(marks.nth(0)).toContainText('Đã gửi Sở')
  await expect(marks.nth(1)).toContainText('Đang soạn')
  await expect(marks.nth(2)).toContainText('Đã duyệt')
  await expect(marks.nth(3)).toContainText('Máy đã kiểm lại: Đủ điều kiện theo căn cứ hiện có')
  const seal = page.getByRole('img', { name: 'Kết quả kiểm trước: Đủ điều kiện theo căn cứ hiện có' })
  const list = page.getByRole('list', { name: 'Các mốc của hồ sơ' })
  expect((await seal.boundingBox()).y).toBeLessThan((await list.boundingBox()).y)
  await expect(page.getByText('Bạn mang theo bản chính Căn cước khi nộp hồ sơ.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Mở hồ sơ' })).toHaveAttribute('href', '/phieu?ma=PCB-7K2Q-9M')
})

// Design section 5.7: before a case goes to the department the citizen reads, in "Cán bộ Sở sẽ thấy", exactly what will be sent.
const OTHER_CASE = 'Tôi ly hôn với Trần Thị Mẫu ở nước ngoài, bản án chưa được công nhận'
const MASKED = 'Tôi ly hôn với [đã ẩn] ở nước ngoài, bản án chưa được công nhận'
const FACT_LINE = { kind: 'fact', id: 'muc-dich-truoc', label: 'Bạn xin giấy này lần đầu cho mục đích này?', text: 'Không, xin lần đầu cho mục đích này' }
const OTHER_LINE = { kind: 'other', id: 'tinh-trang-truoc', label: FIRST, text: MASKED }
const PREVIEW = { lines: [FACT_LINE, OTHER_LINE], named: true }

const askOffice = (page) => page.getByRole('button', { name: 'Hỏi cán bộ Sở' })
const office = (page) => page.getByRole('dialog', { name: 'Cán bộ Sở sẽ thấy' })
const otherBox = (page) => office(page).getByRole('textbox', { name: `${FIRST} Trường hợp khác` })
const sendOffice = (page) => office(page).getByRole('button', { name: 'Gửi Sở' })

/** A file without grounds, standing on step 4: another case for the first question, the declaration filled in. */
async function toUnknown(page) {
  await open(page)
  await page.getByRole('radio', { name: 'Trường hợp khác', exact: true }).check()
  await page.getByRole('textbox', { name: 'Mô tả trường hợp của bạn trong một câu' }).fill(OTHER_CASE)
  await next(page).click()
  await answer(page, ANSWERS.slice(1))
  await next(page).click()
  await fillForm(page)
  await next(page).click()
  await expect(stamp(page, 'Chưa đủ căn cứ')).toBeVisible()
}

/** The preview answered by the test; the bodies the page sent are collected. */
async function fakePreview(page, json = PREVIEW) {
  const bodies = []
  await page.route('**/public/precheck/*/preview', (route) => {
    bodies.push(route.request().postDataJSON())
    return route.fulfill({ json })
  })
  return bodies
}

/** Every write to a file or a question, in the order the page sent them. */
function writes(page) {
  const seen = []
  page.on('request', (r) => {
    if (r.method() === 'GET' || !/\/public\/(checklists|questions)/.test(r.url())) return
    seen.push({ what: `${r.method()} ${new URL(r.url()).pathname.replace(/PCB-[A-Z0-9-]+/, 'PCB')}`, body: r.postDataJSON() })
  })
  return seen
}

test('the preview shows the situation with names hidden and no form value', async ({ page }) => {
  const asked = await fakePreview(page)
  const sent = writes(page)
  await toUnknown(page)
  await askOffice(page).click()
  const dialog = office(page)
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Thủ tục:')
  await expect(dialog.getByRole('definition').filter({ hasText: FACT_LINE.text })).toBeVisible()
  await expect(otherBox(page)).toHaveValue(MASKED)
  await expect(otherBox(page)).toBeFocused()
  // The hidden segment is marked under the words of the box.
  await expect(dialog.locator('.mask-field mark')).toHaveCount(1)
  await expect(dialog.locator('.mask-field mark')).toHaveAttribute('data-t', '[đã ẩn]')
  await expect(dialog).toContainText('Họ tên, số giấy tờ và tờ khai của bạn không được gửi.')
  await expect(dialog).toContainText('Hồ sơ sẽ được lưu để máy kiểm lại khi Sở trả lời.')
  await expect(dialog).not.toContainText('Hãy tự xoá tên người')
  // The preview asks with the situation only, and the dialog holds nothing of the declaration.
  expect(Object.keys(asked[0]).sort()).toEqual(['facts', 'others', 'unknownPapers'])
  for (const [, value] of FORM) {
    await expect(dialog).not.toContainText(value)
    expect(JSON.stringify(asked[0])).not.toContain(value)
  }
  expect(await page.evaluate(lowContrast)).toEqual([])

  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(askOffice(page)).toBeFocused()
  expect(sent, 'looking at the preview stores and sends nothing').toEqual([])
})

test('the citizen can edit a line before sending', async ({ page }) => {
  const paper = { kind: 'paper', id: 'anh-1', label: 'Giấy chưa biết loại', text: 'Bản án của [đã ẩn]' }
  await fakePreview(page, { lines: [...PREVIEW.lines, paper], named: true })
  await page.route('**/public/questions', (route) => route.fulfill({ json: { code: 'HD-TEST-0001' } }))
  const sent = writes(page)
  await toUnknown(page)
  await askOffice(page).click()
  const paperBox = office(page).getByRole('textbox', { name: 'Giấy chưa biết loại' })
  await expect(paperBox).toHaveValue(paper.text)

  // With every box empty there is nothing to ask.
  await otherBox(page).fill('')
  await paperBox.fill('  ')
  await expect(sendOffice(page)).toBeDisabled()
  await expect(office(page)).toContainText('Hãy mô tả điều bạn muốn hỏi cán bộ')

  const edited = 'Tôi ly hôn ở nước ngoài và muốn kết hôn lại'
  await otherBox(page).fill(edited)
  // Words typed after the machine hid the names are not looked at again, so the citizen is told to look.
  await expect(office(page)).toContainText('Hãy tự xoá tên người trong câu trước khi gửi')
  await sendOffice(page).click()
  await expect(office(page).getByText('HD-TEST-0001')).toBeVisible()
  const question = sent.find((w) => w.what === 'POST /public/questions').body
  const file = await office(page).getByRole('link', { name: 'Theo dõi hồ sơ' }).getAttribute('href')
  // The emptied paper line is left out, and nothing else travels with the question.
  expect(question).toEqual({ checklist: file.split('ma=')[1], lines: { facts: [FACT_LINE.id], others: { 'tinh-trang-truoc': edited }, papers: [] } })
})

test('with the model down the preview asks to remove names by hand', async ({ page }) => {
  await fakePreview(page, { lines: [{ ...OTHER_LINE, text: OTHER_CASE }], named: false })
  await toUnknown(page)
  await askOffice(page).click()
  await expect(office(page)).toContainText('Hãy tự xoá tên người trong câu trước khi gửi')
  await expect(otherBox(page)).toHaveValue(OTHER_CASE)
  await expect(sendOffice(page)).toBeEnabled()
})

test('a preview that fails says so, sends nothing and can be asked again', async ({ page }) => {
  let down = true
  await page.route('**/public/precheck/*/preview', (route) => (down ? route.fulfill({ status: 500, json: { message: 'Lỗi thử' } }) : route.fulfill({ json: PREVIEW })))
  const sent = writes(page)
  await toUnknown(page)
  await askOffice(page).click()
  await expect(office(page).getByRole('alert')).toContainText('Chưa xem trước được: Lỗi thử')
  await expect(sendOffice(page)).toBeDisabled()
  down = false
  await office(page).getByRole('button', { name: 'Thử lại' }).click()
  await expect(otherBox(page)).toBeFocused()
  await office(page).getByRole('button', { name: 'Huỷ' }).click()
  await expect(askOffice(page)).toBeFocused()
  expect(sent).toEqual([])
})

test('a file the department need not see says why and offers no second send', async ({ page }) => {
  await fakePreview(page)
  await page.route('**/public/questions', (route) => route.fulfill({ status: 409, json: { message: 'Hồ sơ này không cần hỏi cán bộ' } }))
  await toUnknown(page)
  await askOffice(page).click()
  await sendOffice(page).click()
  const refusal = office(page).getByRole('alert')
  await expect(refusal).toHaveText('Chưa gửi được: Hồ sơ này không cần hỏi cán bộ')
  await expect(sendOffice(page)).toBeDisabled()
  await expect(office(page).getByRole('button', { name: 'Huỷ' })).toBeFocused()
  // Editing a box changes nothing about the refusal: the answers of the file decided it.
  await otherBox(page).fill('Câu khác')
  await expect(sendOffice(page)).toBeDisabled()
  await expect(refusal).toBeVisible()
})

test('sending saves the file first and shows an HD code', async ({ page }) => {
  await fakePreview(page)
  const sent = writes(page)
  let refused = false
  // The first send of the question fails; the second goes to the server.
  await page.route('**/public/questions', (route) => {
    if (refused) return route.fallback()
    refused = true
    return route.fulfill({ status: 500, json: { message: 'Lỗi thử' } })
  })
  await toUnknown(page)
  await askOffice(page).click()
  const edited = `${MASKED} (kiểm thử ${Date.now().toString(36)})`
  await otherBox(page).fill(edited)
  await sendOffice(page).dblclick()
  await expect(office(page).getByRole('alert')).toContainText('Lỗi thử')
  await expect(otherBox(page)).toHaveValue(edited)
  expect(sent.map((w) => w.what), 'one file and one question for a double click').toEqual(['POST /public/checklists', 'POST /public/questions'])

  await sendOffice(page).click()
  const code = office(page).locator('code')
  await expect(code).toHaveText(/^HD-[A-Z0-9]{4}-[A-Z0-9]{4}$/, { timeout: 30_000 })
  const question = (await code.textContent()).trim()
  // The retry saves the same file again, and never makes a second one.
  expect(sent.map((w) => w.what).slice(2)).toEqual(['PATCH /public/checklists/PCB', 'POST /public/questions'])
  const link = office(page).getByRole('link', { name: 'Theo dõi hồ sơ' })
  await expect(link).toHaveAttribute('href', new RegExp(`^/theo-doi\\?ma=${CODE.source}$`))
  const file = (await link.getAttribute('href')).split('ma=')[1]

  await office(page).getByRole('button', { name: 'Đóng', exact: true }).last().click()
  const line = page.locator('.precheck-asked')
  await expect(line).toContainText(`Đã gửi Sở, mã ${question}`)
  await expect(line).toBeFocused()
  await expect(askOffice(page)).toHaveCount(0)
  await expect(page.locator('.precheck-main .btn-primary')).toHaveText('Lưu hồ sơ, lấy mã')

  // The file opened by its code knows it has asked.
  await gotoLimited(page, `/phieu?ma=${file}`)
  await expect(page.locator('.precheck-asked')).toContainText(question)
  await expect(askOffice(page)).toHaveCount(0)
})

test('in Chữ lớn "Cán bộ Sở sẽ thấy" covers the screen with 64px controls', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('vnegov.chu-lon', '1'))
  await fakePreview(page)
  await toUnknown(page)
  await askOffice(page).click()
  await expect(otherBox(page)).toBeVisible()
  const dialog = office(page)
  const view = page.viewportSize()
  expect((await dialog.boundingBox()).width).toBeGreaterThanOrEqual(view.width - 1)
  for (const control of await dialog.getByRole('button').all()) expect((await control.boundingBox()).height).toBeGreaterThanOrEqual(64)
  expect((await otherBox(page).boundingBox()).height).toBeGreaterThanOrEqual(64)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

// The basis path (design 2026-11-30-duong-can-cu-design, section 6). The check reaches the stack; only the path is fixed here.
const PAPER = 'Căn cước của người yêu cầu'
const todo = (page) => page.getByRole('region', { name: 'Còn thiếu' }).locator('.precheck-todo > li').filter({ hasText: PAPER })
const resultStamp = (page) => stamp(page, /Còn thiếu \d+ việc/)
const STALE = 'Dấu và danh sách dưới đây là của lần kiểm trước'
// The result is drawn once its check has answered, which waits for the limit of the check when earlier tests used it up.
async function checked(page) {
  await expect(resultStamp(page)).toBeVisible({ timeout: 90_000 })
  await expect(page.getByText(STALE)).toHaveCount(0)
}

/** Notes each link of a path as its animation starts, with its delay. */
const watchReveal = (page) => page.addInitScript(() => {
  window.revealed = []
  document.addEventListener('animationstart', (e) => { if (e.target.matches?.('.basis-path > li')) window.revealed.push(getComputedStyle(e.target).animationDelay) }, true)
})
const revealed = (page) => page.evaluate(() => window.revealed)

test('the paper taught today opens with its approved entry', async ({ page }) => {
  await watchReveal(page)
  await speakOn(page)
  await fakeCheck(page, taught())
  const tokens = await heard(page)
  await open(page)
  await toResult(page)
  await checked(page)
  const why = todo(page).locator('details')
  await expect(why).toHaveAttribute('open', '')
  await expect(why.locator('summary')).toContainText('Vì sao?')
  // A list without markers is still said to be a list.
  await expect(why.locator('ol.basis-path')).toHaveAttribute('role', 'list')
  const links = why.locator('ol.basis-path > li')
  await expect(links).toHaveText([
    /Bạn chọn «Chưa từng»/,
    new RegExp(`Thủ tục Cấp Giấy xác nhận tình trạng hôn nhân.*${SERVICE}`),
    new RegExp(`Quy tắc: Khi Chưa từng thì .*Sở duyệt ${dmy(TODAY)}`),
    /Điều 22/,
    new RegExp(`${ENTRY} .*Lãnh đạo Sở.*${FRESH}`),
  ])
  await expect(why.getByRole('link', { name: /^Thủ tục/ })).toHaveAttribute('href', `/thu-tuc?ma=${SERVICE}`)
  await expect(why.getByRole('link', { name: new RegExp(ENTRY) })).toHaveAttribute('href', `/id/hoi-dap/${ENTRY}`)
  // The links appear one after another, once.
  await expect.poll(() => revealed(page)).toEqual(['0s', '0.06s', '0.12s', '0.18s', '0.24s'])
  const article = why.getByRole('button', { name: /Điều 22/ })
  await article.click()
  await expect(article).toHaveAttribute('aria-expanded', 'true')
  await expect(why.locator('.cite-quote q')).toHaveText(QUOTE)
  await why.getByRole('button', { name: 'Nghe', exact: true }).click()
  await expect.poll(() => tokens).toEqual([SPOKEN])
  await expect(why.locator('ol.basis-path')).not.toHaveAttribute('data-reveal')
  // Neither the fold nor a walk to another step plays it again.
  await why.locator('summary').click()
  await expect(why).not.toHaveAttribute('open')
  await why.locator('summary').click()
  await expect(links.last()).toBeVisible()
  await back(page).click()
  await next(page).click()
  await expect(why).toHaveAttribute('open', '')
  await expect(why.locator('ol.basis-path')).not.toHaveAttribute('data-reveal')
  expect((await revealed(page)).length).toBe(5)
})

test('a paper from a seeded rule stays closed and names no entry', async ({ page }) => {
  await fakeCheck(page, SEEDED)
  await open(page)
  await toResult(page)
  await checked(page)
  const why = todo(page).locator('details')
  await expect(why.locator('summary')).toContainText('Vì sao?')
  await expect(why).not.toHaveAttribute('open')
  await why.locator('summary').click()
  await expect(why.locator('ol.basis-path > li')).toHaveCount(SEEDED.length)
  await expect(why).not.toContainText(/KT-|Lãnh đạo Sở|Sở duyệt|Sở vừa duyệt/)
  // The paper the citizen has moves to «Giấy mang theo» and keeps its «Vì sao?».
  await steps(page).getByRole('button', { name: /Giấy tờ/ }).click()
  await page.locator('.precheck-papers li').filter({ hasText: PAPER }).getByRole('button', { name: /^Tôi có sẵn/ }).click()
  await steps(page).getByRole('button', { name: /Kết quả/ }).click()
  await expect(stamp(page, 'Đủ điều kiện theo căn cứ hiện có')).toBeVisible()
  const brought = page.getByRole('region', { name: 'Giấy mang theo' }).locator('ul > li').filter({ hasText: PAPER }).locator('details')
  await expect(brought.locator('summary')).toContainText('Vì sao?')
  await expect(brought).not.toHaveAttribute('open')
})

test('the path is read with the keyboard alone', async ({ page }) => {
  await speakOn(page)
  await fakeCheck(page, taught())
  const tokens = await heard(page)
  await open(page)
  await toResult(page)
  await checked(page)
  const why = todo(page).locator('details')
  const summary = why.locator('summary')
  await expect(why).toHaveAttribute('open', '')
  await expect(heading(page, 'Kết quả')).toBeFocused()
  const tabTo = async (target) => {
    for (let i = 0; i < 30 && !(await target.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab')
    await expect(target).toBeFocused()
  }
  const tab = async (target) => {
    await page.keyboard.press('Tab')
    await expect(target).toBeFocused()
  }
  await tabTo(summary)
  await page.keyboard.press('Enter')
  await expect(why).not.toHaveAttribute('open')
  await page.keyboard.press('Enter')
  await expect(why).toHaveAttribute('open', '')
  await tab(why.getByRole('link', { name: /^Thủ tục/ }))
  const article = why.getByRole('button', { name: /Điều 22/ })
  await tab(article)
  await page.keyboard.press('Enter')
  await expect(why.locator('.cite-quote q')).toHaveText(QUOTE)
  await tab(why.locator('.cite-quote').getByRole('link'))
  await tab(why.getByRole('link', { name: new RegExp(ENTRY) }))
  await tab(why.getByRole('button', { name: 'Nghe', exact: true }))
  await page.keyboard.press('Enter')
  await expect.poll(() => tokens).toEqual([SPOKEN])
})

test('with reduced motion every step is there at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await watchReveal(page)
  await fakeCheck(page, taught())
  await open(page)
  await toResult(page)
  await checked(page)
  const links = todo(page).locator('ol.basis-path > li')
  await expect(links).toHaveCount(5)
  const drawn = await links.evaluateAll((all) => all.map((li) => [getComputedStyle(li).animationName, getComputedStyle(li).opacity]))
  expect(drawn).toEqual(Array(5).fill(['none', '1']))
  expect(await revealed(page)).toEqual([])
})

test('an edited answer takes the old «Vì sao?» away', async ({ page }) => {
  await fakeCheck(page, taught())
  await open(page)
  await toResult(page)
  await checked(page)
  await expect(todo(page).locator('details')).toHaveCount(1)
  await page.route('**/public/precheck/*/check', (route) => route.fulfill({ status: 500, json: { message: 'Lỗi thử' } }))
  await steps(page).getByRole('button', { name: /Hoàn cảnh/ }).click()
  // Step 1 stands on its last question; the first is two steps back.
  await back(page).click()
  await back(page).click()
  await page.getByRole('radio', { name: 'Đã ly hôn', exact: true }).check()
  await steps(page).getByRole('button', { name: /Kết quả/ }).click()
  await expect(page.getByText(STALE)).toBeVisible({ timeout: 40_000 })
  await expect(resultStamp(page)).toBeVisible()
  await expect(todo(page)).toBeVisible()
  await expect(page.locator('.precheck-result').getByText('Vì sao?')).toHaveCount(0)
})

/** Opens the result with the path taught today, while every reading lasts until the page stops it. */
async function readable(page) {
  await speakOn(page)
  await fakeCheck(page, taught())
  const asked = await holdSpeech(page)
  await open(page)
  await toResult(page)
  await checked(page)
  const why = todo(page).locator('details')
  return { asked, why, listen: why.getByRole('button', { name: 'Nghe', exact: true }) }
}
const stopButtons = (scope) => scope.getByRole('button', { name: 'Dừng', exact: true })

test('closing «Vì sao?» stops the reading of its path', async ({ page }) => {
  const { asked, why, listen } = await readable(page)
  await listen.click()
  await expect(stopButtons(why)).toBeVisible()
  expect(await asked()).toEqual(['reading'])
  await why.locator('summary').click()
  await expect.poll(asked).toEqual(['stopped'])
  await why.locator('summary').click()
  await expect(listen).toBeVisible()
  await expect(stopButtons(why)).toHaveCount(0)
})

test('leaving the result stops the reading of a path', async ({ page }) => {
  const { asked, why, listen } = await readable(page)
  await listen.click()
  await expect(stopButtons(why)).toBeVisible()
  await steps(page).getByRole('button', { name: /Hoàn cảnh/ }).click()
  await expect(heading(page, 'Hoàn cảnh')).toBeVisible()
  await expect.poll(asked).toEqual(['stopped'])
  // The question of step 1 does not take over the sentences of the path.
  await expect(page.getByText(/Đang đọc câu|Đang chuẩn bị giọng đọc/)).toHaveCount(0)
})

test('saving the file stops what is being read', async ({ page }) => {
  const { asked, why, listen } = await readable(page)
  await listen.click()
  await expect(stopButtons(why)).toBeVisible()
  await page.getByRole('button', { name: 'Lưu hồ sơ, lấy mã' }).click()
  await expect(page.locator('.check-code-text')).toHaveText(CODE)
  await expect.poll(asked).toEqual(['stopped'])
})

test('a check asked again stops the reading of the old result', async ({ page }) => {
  const { asked } = await readable(page)
  await page.route('**/public/precheck/*/check', (route) => route.fulfill({ status: 500, json: { message: 'Lỗi thử' } }))
  await steps(page).getByRole('button', { name: /Hoàn cảnh/ }).click()
  await back(page).click()
  await back(page).click()
  await page.getByRole('radio', { name: 'Đã ly hôn', exact: true }).check()
  await steps(page).getByRole('button', { name: /Kết quả/ }).click()
  await expect(page.getByText(STALE)).toBeVisible({ timeout: 40_000 })
  const result = page.locator('.precheck-result')
  await result.getByRole('button', { name: 'Đọc to', exact: true }).click()
  await expect(stopButtons(result)).toBeVisible()
  // While the check runs again the result and its buttons are off the screen.
  await page.getByRole('button', { name: 'Kiểm lại' }).click()
  await expect.poll(asked).toEqual(['stopped'])
})

test('a page left open past midnight does not read «hôm nay»', async ({ page }) => {
  const { asked, listen } = await readable(page)
  await expect(listen).toBeVisible()
  await page.clock.setFixedTime(new Date(Date.now() + 86_400_000))
  await listen.click()
  await expect(listen).toHaveCount(0)
  expect(await asked()).toEqual([])
})
