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
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import { SERVICE } from './lib/stack.mjs'

// Design 2026-11-13-luong-moi, section 6.2: the paper is read with a frame round each value, the person confirms the kind and each
// field, and only the kind and its source reach the sheet. The values stay in this tab's sessionStorage, never in localStorage.
const paper = (name) => fileURLToPath(new URL(`../app/data/sample-papers/${name}`, import.meta.url))
const READ_MS = 120_000 // OCR, then the model picks the lines
const DIVORCED = { [SERVICE]: { facts: { 'tinh-trang-truoc': 'ly-hon' } } }

async function pick(page, file) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Chọn tệp từ máy' }).click()
  await (await chooser).setFiles(file)
}

// Each frame is drawn over the picture from the box of its line; it is aria-hidden, so it is found by its class.
const frames = (page) => page.locator('.paper-sheet .paper-box')

async function framesInsidePicture(page) {
  for (const sheet of await page.locator('.paper-sheet').all()) {
    const picture = await sheet.getByRole('img').boundingBox()
    for (const frame of await sheet.locator('.paper-box').all()) {
      const box = await frame.boundingBox()
      expect(box.x).toBeGreaterThanOrEqual(picture.x - 1)
      expect(box.y).toBeGreaterThanOrEqual(picture.y - 1)
      expect(box.x + box.width).toBeLessThanOrEqual(picture.x + picture.width + 1)
      expect(box.y + box.height).toBeLessThanOrEqual(picture.y + picture.height + 1)
    }
  }
}

test('a photo of a divorce decision is framed, confirmed, corrected and added to the sheet; no value is kept', async ({ page }) => {
  test.setTimeout(READ_MS + 90_000)
  // A divorced citizen comes from Hỏi đáp (phieu.spec.mjs walks that path); here only its answer is carried, as the page keeps it.
  await page.addInitScript((hoi) => { if (!sessionStorage.getItem('vnegov.hoi')) sessionStorage.setItem('vnegov.hoi', JSON.stringify(hoi)) }, DIVORCED)
  const sheets = []
  page.on('request', (r) => { if (r.method() === 'POST' && new URL(r.url()).pathname === '/public/checklists') sheets.push(r.postDataJSON()) })

  await page.goto(`/doc-giay?thu-tuc=${SERVICE}`)
  await expect(page.getByText('Cho thủ tục: Cấp Giấy xác nhận tình trạng hôn nhân')).toBeVisible()
  await pick(page, paper('quyet-dinh-ly-hon.png'))

  await expect(page.getByRole('img', { name: 'Giấy tờ bạn vừa chọn' })).toBeVisible()
  const kind = page.getByRole('group', { name: /Đây là .*, đúng không\?/ })
  await expect(kind).toBeVisible({ timeout: READ_MS })
  await expect(kind).toContainText('Bản án/Quyết định ly hôn')
  await expect(page.getByRole('button', { name: 'Xác nhận, thêm vào phiếu' })).toBeDisabled() // nothing is added before the kind is confirmed
  await kind.getByRole('button', { name: 'Đúng' }).click()

  const fields = page.getByRole('list', { name: 'Thông tin đọc được' }).getByRole('listitem')
  await expect(fields.first()).toBeVisible()
  const count = await fields.count()
  await expect(frames(page)).toHaveCount(count)
  for (let i = 0; i < count; i++) await expect(frames(page).nth(i)).toHaveText(String(i + 1))
  await framesInsidePicture(page)

  const read = await page.locator('.field-value').allTextContents() // the values as read, to look for them afterwards
  const first = fields.first()
  const label = (await first.locator('.field-label').textContent()).trim()
  await first.getByRole('button', { name: `Sửa ${label}` }).click()
  const box = page.getByRole('textbox', { name: label })
  await box.fill('Giá trị đã sửa thử')
  await box.press('Enter')
  await expect(first.getByText('Giá trị đã sửa thử')).toBeVisible()
  await expect(first.getByText('Đã sửa', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Xác nhận, thêm vào phiếu' }).click()
  await expect(page).toHaveURL(/\/phieu\?ma=PCB-/)
  const item = page.getByRole('listitem').filter({ hasText: 'Đọc từ ảnh 1' })
  await expect(item).toBeVisible()
  await expect(item.getByText('Đã có')).toBeVisible()

  // Privacy: the sheet request names the kind and the source only, and localStorage holds none of the values.
  expect(sheets.length).toBeGreaterThan(0)
  for (const body of sheets) {
    for (const c of body.confirmed) expect(Object.keys(c).sort()).toEqual(['docType', 'source'])
    for (const value of [...read, 'Giá trị đã sửa thử']) expect(JSON.stringify(body)).not.toContain(value)
  }
  const local = await page.evaluate(() => JSON.stringify({ ...localStorage }))
  for (const value of [...read, 'Giá trị đã sửa thử']) expect(local).not.toContain(value)
  const session = await page.evaluate(() => sessionStorage.getItem('vnegov.giay'))
  expect(session, 'the corrected value is kept for the declaration form, in this tab only').toContain('Giá trị đã sửa thử')
})

test('with no procedure the paper is read at once, then added to the sheet of the procedure the citizen picks', async ({ page }) => {
  test.setTimeout(READ_MS + 90_000)
  // The divorced citizen of the first test: rule ly-hon of 1.004873 lists the divorce decision only with this answer.
  await page.addInitScript((hoi) => { if (!sessionStorage.getItem('vnegov.hoi')) sessionStorage.setItem('vnegov.hoi', JSON.stringify(hoi)) }, DIVORCED)
  const reads = []
  page.on('request', (r) => { if (new URL(r.url()).pathname === '/public/papers/read') reads.push(new URL(r.url())) })

  // "Tải giấy tờ" of Hỏi đáp opens /doc-giay with no procedure: the upload and the camera are there, not a detour to Thủ tục.
  await page.goto('/doc-giay')
  await expect(page.getByRole('button', { name: 'Chụp ảnh' })).toBeVisible()
  await expect(page.locator('input[type="file"][capture="environment"]')).toHaveCount(1)
  await expect(page.getByRole('link', { name: 'Chọn thủ tục' })).toHaveCount(0)
  await pick(page, paper('quyet-dinh-ly-hon.png'))

  const kind = page.getByRole('group', { name: /Đây là .*, đúng không\?/ })
  await expect(kind).toBeVisible({ timeout: READ_MS })
  expect(reads.length).toBe(1)
  expect(reads[0].searchParams.has('thuTuc'), 'no procedure is sent').toBe(false)
  await kind.getByRole('button', { name: 'Đúng' }).click()
  await expect(page.getByRole('list', { name: 'Thông tin đọc được' }).getByRole('listitem').first()).toBeVisible()

  // No procedure lists the divorce decision in its own papers, so every procedure is offered with a search box.
  const which = page.getByRole('group', { name: 'Giấy này dùng cho thủ tục nào?' })
  await expect(which).toBeVisible()
  const confirm = page.getByRole('button', { name: 'Xác nhận, thêm vào phiếu' })
  await expect(confirm).toBeDisabled() // a procedure must be picked first
  await which.getByRole('searchbox', { name: 'Tìm thủ tục' }).fill('tinh trang hon nhan')
  await which.getByRole('radio', { name: /Cấp Giấy xác nhận tình trạng hôn nhân/ }).check()
  await expect(confirm).toBeEnabled()
  await confirm.click()

  await expect(page).toHaveURL(/\/phieu\?ma=PCB-/)
  await expect(page.getByRole('heading', { level: 1, name: 'Cấp Giấy xác nhận tình trạng hôn nhân' })).toBeVisible()
  const item = page.getByRole('listitem').filter({ hasText: 'Đọc từ ảnh 1' })
  await expect(item).toBeVisible()
  await expect(item.getByText('Đã có')).toBeVisible()
  await expect(item).toContainText('Bản án/Quyết định ly hôn')
  // The decision holds none of the fields of this procedure's form, so the form is offered blank, not as prefilled.
  await expect(page.getByRole('button', { name: 'Tải tờ khai', exact: true })).toBeVisible()
  await expect(page.getByText('Điền sẵn từ thông tin bạn đã xác nhận')).toHaveCount(0)
})

test('a paper the picked procedure does not ask for yet stays on the sheet under "Giấy bạn đã thêm"', async ({ page }) => {
  test.setTimeout(READ_MS + 90_000)
  // No answer from Hỏi đáp: rule ly-hon of 1.004873 does not add the divorce decision, so no row of the sheet takes it.
  await page.goto('/doc-giay')
  await pick(page, paper('quyet-dinh-ly-hon.png'))
  const kind = page.getByRole('group', { name: /Đây là .*, đúng không\?/ })
  await expect(kind).toBeVisible({ timeout: READ_MS })
  await kind.getByRole('button', { name: 'Đúng' }).click()
  const which = page.getByRole('group', { name: 'Giấy này dùng cho thủ tục nào?' })
  await which.getByRole('searchbox', { name: 'Tìm thủ tục' }).fill('tinh trang hon nhan')
  await which.getByRole('radio', { name: /Cấp Giấy xác nhận tình trạng hôn nhân/ }).check()
  await page.getByRole('button', { name: 'Xác nhận, thêm vào phiếu' }).click()

  await expect(page).toHaveURL(/\/phieu\?ma=PCB-/)
  const added = page.getByRole('region', { name: 'Giấy bạn đã thêm' })
  await expect(added).toBeVisible()
  await expect(added).toContainText('Bản án/Quyết định ly hôn')
  await expect(added).toContainText('Đọc từ ảnh 1')
  // It is not counted as one of the procedure's papers.
  await expect(page.getByRole('listitem').filter({ hasText: 'Đọc từ ảnh 1' }).filter({ has: page.getByText('Đã có') })).toHaveCount(0)
})

test('"Chụp" with no procedure puts the camera first', async ({ page }) => {
  await page.goto('/doc-giay?chup=1')
  // A browser may not open the camera without a tap on the page; the focused button is then one tap away.
  await expect(page.getByRole('button', { name: 'Chụp ảnh' })).toBeFocused()
})

test('a two-page PDF comes back as page previews, each with its frames', async ({ page }) => {
  test.setTimeout(READ_MS + 30_000)
  await page.goto('/doc-giay?thu-tuc=1.000894')
  await pick(page, paper('giay-chung-nhan-ket-hon-2-trang.pdf'))
  const kind = page.getByRole('group', { name: /Đây là .*, đúng không\?/ })
  await expect(kind).toBeVisible({ timeout: READ_MS })
  await expect(kind).toContainText('Giấy chứng nhận kết hôn')
  await expect(page.getByRole('img', { name: 'Trang 1 của giấy tờ' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Trang 2 của giấy tờ' })).toBeVisible()
  await kind.getByRole('button', { name: 'Đúng' }).click()
  const fields = page.getByRole('list', { name: 'Thông tin đọc được' }).getByRole('listitem')
  await expect(fields.first()).toBeVisible()
  await expect(frames(page)).toHaveCount(await fields.count())
  await framesInsidePicture(page)
})
