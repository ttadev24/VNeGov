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
import { gotoLimited } from './lib/citizen.mjs'
import { SERVICE, publicApi } from './lib/stack.mjs'

// Designs 2026-11-13-luong-moi (section 6.3) and 2026-11-16-phieu-viec-can-lam: the sheet, its one code and QR, the next step, the manual ticks
// and the portal button.
// 1.004873 has an approved form and rules, so it opens the four steps of the pre-check (tien-kiem.spec.mjs). The plain list is for a
// procedure without them: 1.000894.
const LIST_SERVICE = '1.000894'
const CODE = /PCB-[A-Z0-9]{4}-[A-Z0-9]{2}/
const ID_ITEM = 'Căn cước của hai bên nam, nữ' // x:shortName of the identity paper of 1.000894
const STATE = /^(Đã có|Chưa có|Có thể cần)$/
const ring = (page) => page.getByRole('img', { name: /giấy bắt buộc/ })

async function serviceRecord(page, code) {
  return (await page.request.get(`/id/service/${code}`, { headers: { Accept: 'application/ld+json' } })).json()
}
// app/server/blocks.js portalHref: the procedure's own portal link, from its record, on the national portal only.
const portalOf = (ld) => [ld['x:portalUrl'], ld['dcterms:source']].find((u) => { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)dichvucong\.gov\.vn$/.test(x.hostname) } catch { return false } }) ?? null

test('a sheet opened for a procedure gets a code, a ring, its papers and a QR that opens it again', async ({ page }) => {
  await gotoLimited(page, `/phieu?thu-tuc=${LIST_SERVICE}`)
  await expect(page).toHaveURL(new RegExp(`/phieu\\?ma=${CODE.source}$`))
  const code = new URL(page.url()).searchParams.get('ma')
  await expect(page.getByRole('heading', { level: 1, name: 'Đăng ký kết hôn' })).toBeVisible()
  await expect(page.getByRole('img', { name: /giấy bắt buộc/ })).toBeVisible() // the progress ring
  await expect(page.getByText(code, { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Phiếu chỉ để chuẩn bị, không thay hồ sơ nộp')).toBeVisible()

  // The page names the one next thing to do and gives it the only primary button; the portal link beside it is a plain button.
  const next = page.getByRole('region', { name: 'Việc tiếp theo' })
  await expect(next).toBeVisible()
  await expect(page.getByRole('main').locator('.btn-primary')).toHaveCount(1)
  await expect(next.locator('.btn-primary')).toHaveCount(1)

  const items = page.getByRole('listitem').filter({ has: page.getByText(STATE) })
  await expect(items.filter({ hasText: 'Chưa có' }).first()).toBeVisible()
  await expect(items.filter({ hasText: 'Có thể cần' }).first()).toBeVisible()

  const qr = page.getByRole('img', { name: `Mã QR mở lại phiếu ${code}` })
  await expect(qr).toBeVisible()
  const svg = await page.request.get(await qr.getAttribute('src'))
  expect(svg.status()).toBe(200)
  expect(svg.headers()['content-type']).toMatch(/^image\/svg\+xml/)
  expect(await qr.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0)

  // The code alone opens the same sheet in another browser, as the QR does.
  const other = await page.context().browser().newContext()
  const again = await other.newPage()
  await again.goto(`/phieu?ma=${code}`)
  await expect(again.getByText(code, { exact: true }).first()).toBeVisible()
  await other.close()
})

test('the deadline is a short figure with the legal note under it, and a note of the procedure is not a paper', async ({ page }) => {
  const ld = await serviceRecord(page, '1.000894')
  const note = ld.documentsRequired.find((d) => d['x:kind'] === 'note')
  expect(note, '1.000894 marks its note').toBeTruthy()
  await page.goto('/phieu?thu-tuc=1.000894')
  await expect(page).toHaveURL(CODE)

  const deadline = page.locator('.check-facts > div').filter({ has: page.getByText('Thời hạn', { exact: true }) })
  await expect(deadline.locator('.check-big')).toHaveText('1 ngày làm việc')
  // The legal note waits in the folded group under the figures.
  await page.locator('.check-aside summary').filter({ hasText: 'Ghi chú và căn cứ' }).click()
  const legal = page.locator('.check-legal > div').filter({ has: page.getByText('Thời hạn', { exact: true }) })
  await expect(legal.locator('.check-sub')).toHaveText(ld['x:processingTimeNote'])

  const notes = page.getByRole('region', { name: 'Lưu ý' })
  await expect(notes).toContainText(note.name)
  const papers = page.getByRole('listitem').filter({ has: page.getByText(STATE) })
  await expect(papers.filter({ hasText: note.name })).toHaveCount(0)
})

test('the portal button follows the procedure\'s own portal link, and is left out when it has none', async ({ page }) => {
  const services = await (await page.request.get('/public/services')).json()
  // 1.004873 opens the pre-check, whose end is the stamp and not the portal button.
  for (const { code } of services.filter((svc) => svc.code !== SERVICE)) {
    const portal = portalOf(await serviceRecord(page, code))
    await gotoLimited(page, `/phieu?thu-tuc=${code}`)
    await expect(page).toHaveURL(CODE)
    const button = page.getByRole('link', { name: /Nộp trên Cổng Dịch vụ công/ })
    if (portal) {
      await expect(button, code).toHaveAttribute('href', portal)
      await expect(button).toHaveAttribute('target', '_blank')
    } else {
      await expect(button, code).toHaveCount(0) // the line that sends the citizen to look the procedure up shows at the last step only
    }
  }
})

test('ticking a paper by hand counts it and survives opening the code elsewhere', async ({ page }) => {
  await gotoLimited(page, `/phieu?thu-tuc=${LIST_SERVICE}`)
  await expect(page).toHaveURL(CODE)
  const code = new URL(page.url()).searchParams.get('ma')
  const row = (on) => on.locator('.check-item').filter({ hasText: ID_ITEM })
  const id = row(page)
  await expect(ring(page)).toHaveAccessibleName(/^Đã có 0 trên \d+ giấy bắt buộc$/)
  await expect(id.getByText(STATE)).toHaveText('Chưa có')

  await id.getByRole('button', { name: /^Tôi có sẵn/ }).click()
  await expect(id.getByText(STATE)).toHaveText('Đã có')
  await expect(id.getByText('Bạn tự đánh dấu')).toBeVisible()
  await expect(ring(page)).toHaveAccessibleName(/^Đã có 1 trên \d+ giấy bắt buộc$/)
  expect(new URL(page.url()).searchParams.get('ma'), 'the tick keeps the code').toBe(code)

  // The tick is kept on the server with the sheet, so another browser that opens the code sees it.
  const other = await page.context().browser().newContext()
  const again = await other.newPage()
  await again.goto(`/phieu?ma=${code}`)
  await expect(row(again).getByText(STATE)).toHaveText('Đã có')
  await expect(row(again).getByText('Bạn tự đánh dấu')).toBeVisible()
  await expect(ring(again)).toHaveAccessibleName(/^Đã có 1 trên \d+ giấy bắt buộc$/)
  await other.close()

  await id.getByRole('button', { name: /^Bỏ đánh dấu/ }).click()
  await expect(id.getByText(STATE)).toHaveText('Chưa có')
  await expect(id.getByText('Bạn tự đánh dấu')).toHaveCount(0)
  await expect(ring(page)).toHaveAccessibleName(/^Đã có 0 trên \d+ giấy bắt buộc$/)
})

test('a sheet opened by its code is only read, and acting on it makes it this tab\'s sheet', async ({ page }) => {
  await gotoLimited(page, `/phieu?thu-tuc=${LIST_SERVICE}`)
  await expect(page).toHaveURL(CODE)
  const code = new URL(page.url()).searchParams.get('ma')

  // A mailed link or another device: a fresh browser has made no sheet, so the code is only read.
  const other = await page.context().browser().newContext()
  const there = await other.newPage()
  await there.goto(`/phieu?ma=${code}`)
  const id = there.locator('.check-item').filter({ hasText: ID_ITEM })
  await expect(id.getByText(STATE)).toHaveText('Chưa có')

  // Acting on it (a tick) adopts it: the primary button of the sheet, which leads to Hỏi đáp and back to "?thu-tuc=", finds the same sheet.
  await id.getByRole('button', { name: /^Tôi có sẵn/ }).click()
  await expect(id.getByText(STATE)).toHaveText('Đã có')
  await gotoLimited(there, `/phieu?thu-tuc=${LIST_SERVICE}`)
  await expect(there).toHaveURL(new RegExp(`/phieu\\?ma=${code}$`))
  await expect(there.locator('.check-item').filter({ hasText: ID_ITEM }).getByText(STATE)).toHaveText('Đã có')
  await expect(there.getByText('Bạn tự đánh dấu')).toBeVisible()
  await other.close()
})

test('leaving a sheet opened by its code through "Chụp" keeps it the sheet of this tab', async ({ page, browser }) => {
  await gotoLimited(page, `/phieu?thu-tuc=${LIST_SERVICE}`)
  await expect(page).toHaveURL(CODE)
  const code = new URL(page.url()).searchParams.get('ma')
  const other = await browser.newContext()
  const there = await other.newPage()
  await there.goto(`/phieu?ma=${code}`)
  await expect(there.getByRole('region', { name: 'Việc tiếp theo' })).toBeVisible()
  await there.getByRole('region', { name: 'Việc tiếp theo' }).getByRole('link', { name: /^Chụp/ }).click()
  await expect(there).toHaveURL(/\/hoi-dap\?/)
  await gotoLimited(there, `/phieu?thu-tuc=${LIST_SERVICE}`)
  await expect(there).toHaveURL(new RegExp(`/phieu\\?ma=${code}$`))
  await other.close()
})

test('the e-mail part is hidden when the server has no SMTP', async ({ page }) => {
  await gotoLimited(page, `/phieu?thu-tuc=${LIST_SERVICE}`)
  await expect(page).toHaveURL(CODE)
  const code = new URL(page.url()).searchParams.get('ma')
  const { canEmail } = await publicApi(`/checklists/${code}`)
  test.skip(canEmail, 'this stack has SMTP_HOST set, so the e-mail box is meant to show')
  // The rest of "Giữ phiếu" is there, so a missing e-mail button is not a missing block.
  await expect(page.getByRole('heading', { name: 'Mã phiếu chuẩn bị' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'In phiếu' })).toBeVisible()
  await expect(page.getByRole('button', { name: /email/i })).toHaveCount(0)
  await expect(page.getByRole('main').getByText(/e-?mail/i)).toHaveCount(0)
})

test('the note of the procedure sits above the papers', async ({ page }) => {
  await page.goto('/phieu?thu-tuc=1.000894')
  await expect(page).toHaveURL(CODE)
  const notes = page.getByRole('region', { name: 'Lưu ý' })
  await expect(notes).toContainText('Hai bên cùng có mặt')
  const list = page.locator('.check-items')
  await expect(list).toBeVisible()
  const above = await notes.evaluate((el, after) => Boolean(el.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING), await list.elementHandle())
  expect(above, 'the note comes before the paper list in the page').toBe(true)
  expect((await notes.boundingBox()).y).toBeLessThan((await list.boundingBox()).y)
})

test('a procedure without an approved form opens the plain list with its one-line reason', async ({ page }) => {
  await gotoLimited(page, `/phieu?thu-tuc=${LIST_SERVICE}`)
  await expect(page).toHaveURL(CODE)
  await expect(page.getByText('Thủ tục này chưa có tờ khai và quy tắc đã duyệt nên chỉ có danh sách giấy tờ.')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Các bước chuẩn bị hồ sơ' })).toHaveCount(0)
})
