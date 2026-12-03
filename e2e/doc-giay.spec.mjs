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
import { chat, gotoLimited } from './lib/citizen.mjs'
import { SERVICE } from './lib/stack.mjs'

// Design 2026-11-16-chat-anh-giay-to, sections 6.4 and 6.5: a paper is photographed into Hỏi đáp, read with a frame round each value,
// confirmed there, and only the kind and its source reach the sheet. /doc-giay is no screen any more: it sends the old link to the chat.
// The values stay in this tab's sessionStorage, never in localStorage.
const paper = (name) => fileURLToPath(new URL(`../app/data/sample-papers/${name}`, import.meta.url))
const READ_MS = 120_000 // OCR, then the model picks the lines
const REPLY_MS = 180_000 // then the server checks the papers and the model writes the lead
const LIST_SERVICE = '1.000894' // a procedure without an approved form still opens the plain list
const DIVORCED = { [SERVICE]: { facts: { 'tinh-trang-truoc': 'ly-hon' } } }

const composer = (page) => page.locator('.composer')
const attached = (page) => page.getByRole('list', { name: 'Tệp gửi kèm' })

async function attach(page, ...files) {
  const chooser = page.waitForEvent('filechooser')
  await composer(page).getByRole('button', { name: 'Tải giấy tờ' }).click()
  await (await chooser).setFiles(files.map(paper))
}

/** Attaches the files and sends them with no words, as a citizen taps "Hỏi" under the thumbnails. */
async function sendPhotos(page, ...files) {
  await attach(page, ...files)
  await expect(attached(page).getByRole('listitem')).toHaveCount(files.length)
  await composer(page).getByRole('button', { name: 'Gửi câu hỏi', exact: true }).click()
  await expect(attached(page)).toHaveCount(0) // the thumbnails went with the turn
}

// The pre-check of 1.004873 at its papers step: the card of one paper, after "Giấy tờ" of the step bar.
async function paperCard(page, title) {
  await expect(page.getByRole('heading', { level: 2, name: 'Hoàn cảnh' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Các bước chuẩn bị hồ sơ' }).getByRole('button', { name: /Giấy tờ/ }).click()
  return page.locator('.paper-tile').filter({ hasText: title })
}

// Each frame is drawn over the picture from the box of its line; it is aria-hidden, so it is found by its class.
const frames = (page) => page.locator('.paper-sheet .paper-box')

// A frame is drawn only round a field matched to a line of the photo («Đã kiểm»), numbered as its row; a field the AI read alone
// («AI đọc») has none. On the local path every field is matched, on the anthropic path a value split over two lines is not.
async function framesMatchCheckedRows(page, card) {
  const rows = card.getByRole('list', { name: 'Thông tin đọc được' }).locator('.field-confirm[data-state="checked"] .field-num')
  const checked = (await rows.allTextContents()).map(Number).sort((a, b) => a - b)
  expect(checked.length, 'at least one field is matched to a line of the photo').toBeGreaterThan(0)
  await expect(frames(page)).toHaveCount(checked.length)
  const numbers = (await frames(page).allTextContents()).map(Number).sort((a, b) => a - b)
  expect(numbers, 'each frame carries the number of a checked row').toEqual(checked)
}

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

test('a photo of a divorce decision sent in Hỏi đáp is framed, corrected, confirmed and added to the sheet; no value is kept', async ({ page }) => {
  test.setTimeout(READ_MS + REPLY_MS + 90_000)
  // A divorced citizen comes from Hỏi đáp (phieu.spec.mjs walks that path); here only its answer is carried, as the page keeps it.
  await page.addInitScript((hoi) => { if (!sessionStorage.getItem('vnegov.hoi')) sessionStorage.setItem('vnegov.hoi', JSON.stringify(hoi)) }, DIVORCED)
  const sheets = []
  const reads = []
  page.on('request', (r) => {
    const url = new URL(r.url())
    // A check, making a sheet and updating it in place (PATCH of its code) carry the same body.
    if (r.method() === 'POST' && /^\/public\/(checklists|precheck\/[^/]+\/check)$/.test(url.pathname)) sheets.push(r.postDataJSON())
    if (r.method() === 'PATCH' && /^\/public\/checklists\/[^/]+$/.test(url.pathname)) sheets.push(r.postDataJSON())
    if (r.method() === 'POST' && url.pathname === '/public/papers/read') reads.push(url)
  })

  // The old link of the sheet goes to the chat with the picker on and keeps the procedure the photo is for.
  await page.goto(`/doc-giay?thu-tuc=${SERVICE}`)
  await expect(page).toHaveURL(/\/hoi-dap/)
  await expect.poll(() => new URL(page.url()).searchParams.has('dinh-kem'), { message: 'the flag leaves the address once used' }).toBe(false)
  await sendPhotos(page, 'quyet-dinh-ly-hon.png')

  const card = page.locator('.paper-card').first()
  await expect(card.getByRole('heading', { name: 'Bản án/Quyết định ly hôn' })).toBeVisible({ timeout: READ_MS })
  expect(reads.length).toBe(1)
  expect(reads[0].searchParams.get('thuTuc'), 'the procedure of the link is sent with the photo').toBe(SERVICE)
  await expect(page.getByRole('group', { name: 'Giấy này dùng cho thủ tục nào?' })).toHaveCount(0) // the reply names the procedure, nothing asks for it

  const fields = card.getByRole('list', { name: 'Thông tin đọc được' }).getByRole('listitem')
  await expect(fields.first()).toBeVisible()
  await framesMatchCheckedRows(page, card)
  await framesInsidePicture(page)

  const read = await card.locator('.field-value').allTextContents() // the values as read, to look for them afterwards
  const first = fields.first()
  const label = (await first.locator('.field-label').textContent()).trim()
  await first.getByRole('button', { name: `Sửa ${label}` }).click()
  const box = card.getByRole('textbox', { name: label })
  await box.fill('Giá trị đã sửa thử')
  await box.press('Enter')
  await expect(first.getByText('Giá trị đã sửa thử')).toBeVisible()
  await expect(first.getByText('Đã sửa', { exact: true })).toBeVisible()

  await card.getByRole('button', { name: 'Xác nhận, thêm vào phiếu' }).click()
  await expect(card.getByText('Đã thêm vào phiếu')).toBeVisible()

  // The reply that follows the photo carries the way to the sheet of the procedure.
  const reply = page.locator('.paper-reply')
  await expect(reply).toBeVisible({ timeout: REPLY_MS })
  await reply.getByRole('link', { name: 'Chuẩn bị hồ sơ' }).click()
  await expect(page).toHaveURL(/\/phieu\?thu-tuc=/)
  const item = await paperCard(page, 'Bản án/Quyết định ly hôn')
  await expect(item.getByText('Đọc từ ảnh 1')).toBeVisible()
  await expect(item.getByText('Đã có')).toBeVisible()
  // Nothing is stored until the citizen saves the file.
  await page.getByRole('navigation', { name: 'Các bước chuẩn bị hồ sơ' }).getByRole('button', { name: /Kết quả/ }).click()
  await page.getByRole('button', { name: 'Lưu hồ sơ, lấy mã' }).click()
  const code = (await page.locator('.check-code-text').textContent()).trim()

  // Privacy: `confirmed` names the kind and the source only (the values travel in `papers`, to be checked and not kept), the stored
  // sheet holds none of the values, and localStorage holds none either.
  expect(sheets.length).toBeGreaterThan(0)
  for (const body of sheets) {
    for (const c of body.confirmed ?? []) expect(Object.keys(c).sort()).toEqual(['docType', 'source'])
  }
  const stored = await (await page.request.get(`/public/checklists/${code}`)).text()
  for (const value of [...read, 'Giá trị đã sửa thử']) expect(stored).not.toContain(value)
  const local = await page.evaluate(() => JSON.stringify({ ...localStorage }))
  for (const value of [...read, 'Giá trị đã sửa thử']) expect(local).not.toContain(value)
  const session = await page.evaluate(() => sessionStorage.getItem('vnegov.giay'))
  expect(session, 'the corrected value is kept for the declaration form, in this tab only').toContain('Giá trị đã sửa thử')
})

test('with no procedure the photo is read at once, then added to the sheet of the procedure the citizen opens', async ({ page }) => {
  test.setTimeout(READ_MS + REPLY_MS + 90_000)
  // The divorced citizen of the first test: rule ly-hon of 1.004873 lists the divorce decision only with this answer.
  await page.addInitScript((hoi) => { if (!sessionStorage.getItem('vnegov.hoi')) sessionStorage.setItem('vnegov.hoi', JSON.stringify(hoi)) }, DIVORCED)
  const reads = []
  page.on('request', (r) => { if (r.method() === 'POST' && new URL(r.url()).pathname === '/public/papers/read') reads.push(new URL(r.url())) })

  // "Tải giấy tờ" with no procedure opens Hỏi đáp with the picker on: the upload and the camera are in the question box.
  await page.goto('/hoi-dap?dinh-kem=1')
  await expect(composer(page).getByRole('button', { name: 'Chụp ảnh', exact: true })).toBeVisible()
  await expect(page.locator('input[type="file"][capture="environment"]')).toHaveCount(1)
  await sendPhotos(page, 'quyet-dinh-ly-hon.png')

  const card = page.locator('.paper-card').first()
  await expect(card.getByRole('heading', { name: 'Bản án/Quyết định ly hôn' })).toBeVisible({ timeout: READ_MS })
  expect(reads.length).toBe(1)
  expect(reads[0].searchParams.has('thuTuc'), 'no procedure is sent').toBe(false)
  await expect(card.getByRole('list', { name: 'Thông tin đọc được' }).getByRole('listitem').first()).toBeVisible()
  // No procedure has to be picked before the paper is confirmed.
  await expect(page.getByRole('group', { name: 'Giấy này dùng cho thủ tục nào?' })).toHaveCount(0)
  const confirm = card.getByRole('button', { name: 'Xác nhận, thêm vào phiếu' })
  await expect(confirm).toBeEnabled()
  await confirm.click()
  await expect(card.getByText('Đã thêm vào phiếu')).toBeVisible()
  await expect(page.locator('.paper-reply')).toBeVisible({ timeout: REPLY_MS })

  // The confirmed paper stays in this tab, so the sheet of any procedure takes it.
  await gotoLimited(page, `/phieu?thu-tuc=${SERVICE}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Cấp Giấy xác nhận tình trạng hôn nhân' })).toBeVisible()
  const item = await paperCard(page, 'Bản án/Quyết định ly hôn')
  await expect(item.getByText('Đọc từ ảnh 1')).toBeVisible()
  await expect(item.getByText('Đã có')).toBeVisible()
  // The decision holds none of the fields of this procedure's form, so no cell of the declaration is filled from it.
  await page.getByRole('navigation', { name: 'Các bước chuẩn bị hồ sơ' }).getByRole('button', { name: /Tờ khai/ }).click()
  const cells = page.getByRole('list', { name: 'Các ô của tờ khai' })
  await expect(cells).toBeVisible()
  await expect(cells.getByText('Chờ bạn xác nhận')).toHaveCount(0)
})

test('a paper the opened procedure does not ask for yet stays on the sheet under "Giấy bạn đã thêm"', async ({ page }) => {
  test.setTimeout(READ_MS + REPLY_MS + 90_000)
  // 1.000894 has no rule that asks for the divorce decision, so no row of its plain list takes it.
  await page.goto('/hoi-dap?dinh-kem=1')
  await sendPhotos(page, 'quyet-dinh-ly-hon.png')
  const card = page.locator('.paper-card').first()
  await expect(card.getByRole('heading', { name: 'Bản án/Quyết định ly hôn' })).toBeVisible({ timeout: READ_MS })
  await card.getByRole('button', { name: 'Xác nhận, thêm vào phiếu' }).click()
  await expect(card.getByText('Đã thêm vào phiếu')).toBeVisible()
  await expect(page.locator('.paper-reply')).toBeVisible({ timeout: REPLY_MS })

  await page.goto(`/phieu?thu-tuc=${LIST_SERVICE}`)
  await expect(page).toHaveURL(/\/phieu\?ma=PCB-/)
  const added = page.getByRole('region', { name: 'Giấy bạn đã thêm' })
  await expect(added).toBeVisible()
  await expect(added).toContainText('Bản án/Quyết định ly hôn')
  await expect(added).toContainText('Đọc từ ảnh 1')
  // It is not counted as one of the procedure's papers.
  await expect(page.getByRole('listitem').filter({ hasText: 'Đọc từ ảnh 1' }).filter({ has: page.getByText('Đã có') })).toHaveCount(0)
})

test('"Chụp" on the old link puts the camera first in Hỏi đáp', async ({ page }) => {
  await page.goto('/doc-giay?chup=1')
  await expect(page).toHaveURL(/\/hoi-dap/)
  // A browser may not open the camera without a tap on the page; the focused button is then one tap away.
  await expect(composer(page).getByRole('button', { name: 'Chụp ảnh', exact: true })).toBeFocused()
})

test('a two-page PDF comes back as page previews, each with its frames', async ({ page }) => {
  test.setTimeout(READ_MS + 30_000)
  await page.goto('/hoi-dap?dinh-kem=1&thu-tuc=1.000894')
  await sendPhotos(page, 'giay-chung-nhan-ket-hon-2-trang.pdf')
  const card = page.locator('.paper-card').first()
  await expect(card.getByRole('heading', { name: 'Giấy chứng nhận kết hôn' })).toBeVisible({ timeout: READ_MS })
  await expect(card.getByRole('img', { name: 'Trang 1 của giấy tờ' })).toBeVisible()
  await expect(card.getByRole('img', { name: 'Trang 2 của giấy tờ' })).toBeVisible()
  const fields = card.getByRole('list', { name: 'Thông tin đọc được' }).getByRole('listitem')
  await expect(fields.first()).toBeVisible()
  await framesMatchCheckedRows(page, card)
  await framesInsidePicture(page)
})

test('a photo with no paper in it gets its own answer and a way to take it again, with no reply from the checks', async ({ page }) => {
  test.setTimeout(READ_MS + 30_000)
  const replies = []
  page.on('request', (r) => { if (r.method() === 'POST' && new URL(r.url()).pathname === '/public/papers/reply') replies.push(r) })
  await page.goto('/hoi-dap?dinh-kem=1')
  await sendPhotos(page, 'khong-phai-giay.png')
  const card = page.locator('.paper-card').first()
  await expect(card.getByRole('button', { name: 'Chụp lại' })).toBeVisible({ timeout: READ_MS })
  await expect(card.getByRole('button', { name: 'Xác nhận, thêm vào phiếu' })).toHaveCount(0)
  await expect(chat(page)).toHaveAttribute('aria-busy', 'false') // the turn is over
  expect(replies, 'nothing was read, so nothing is checked').toHaveLength(0)
})
