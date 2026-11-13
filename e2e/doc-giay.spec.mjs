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
