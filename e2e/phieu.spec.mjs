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
import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { LLM_MS, askMarriage } from './lib/citizen.mjs'
import { SERVICE } from './lib/stack.mjs'

// Design 2026-11-13-luong-moi, section 6.3: the sheet, its code and QR, the prefilled declaration, and the portal button.
const CODE = /PCB-[A-Z0-9]{4}-[A-Z0-9]{2}/
const DIVORCE_ITEM = 'Thông tin Bản án/Quyết định ly hôn'

async function serviceRecord(page, code) {
  return (await page.request.get(`/id/service/${code}`, { headers: { Accept: 'application/ld+json' } })).json()
}
// app/server/blocks.js portalHref: the procedure's own portal link, from its record, on the national portal only.
const portalOf = (ld) => [ld['x:portalUrl'], ld['dcterms:source']].find((u) => { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)dichvucong\.gov\.vn$/.test(x.hostname) } catch { return false } }) ?? null

test('a sheet opened for a procedure gets a code, a ring, its papers and a QR that opens it again', async ({ page }) => {
  await page.goto(`/phieu?thu-tuc=${SERVICE}`)
  await expect(page).toHaveURL(new RegExp(`/phieu\\?ma=${CODE.source}$`))
  const code = new URL(page.url()).searchParams.get('ma')
  await expect(page.getByRole('heading', { level: 1, name: 'Cấp Giấy xác nhận tình trạng hôn nhân' })).toBeVisible()
  await expect(page.getByRole('img', { name: /giấy bắt buộc/ })).toBeVisible() // the progress ring
  await expect(page.getByText(code, { exact: true })).toBeVisible()
  await expect(page.getByText('Phiếu chỉ để chuẩn bị, không thay hồ sơ nộp')).toBeVisible()

  const items = page.getByRole('listitem').filter({ has: page.getByText(/^(Đã có|Còn thiếu|Có thể cần)$/) })
  await expect(items.filter({ hasText: 'Còn thiếu' }).first()).toBeVisible()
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
  await expect(again.getByText(code, { exact: true })).toBeVisible()
  await other.close()
})

test('with no paper confirmed the declaration downloads blank as "Tải tờ khai", and the sheet is made again with it', async ({ page }) => {
  await page.goto(`/phieu?thu-tuc=${SERVICE}`)
  await expect(page).toHaveURL(CODE)
  const before = new URL(page.url()).searchParams.get('ma')
  const button = page.getByRole('button', { name: 'Tải tờ khai', exact: true })
  const form = page.getByRole('listitem').filter({ has: button })
  await expect(form.getByText('Còn thiếu')).toBeVisible()
  // Nothing was confirmed, so nothing may promise a prefilled form.
  await expect(form.getByText('Tờ khai tải về để trống. Chụp giấy tờ của bạn trước thì máy điền sẵn tờ khai.')).toBeVisible()
  await expect(page.getByText('Điền sẵn từ thông tin bạn đã xác nhận')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Tải tờ khai điền sẵn' })).toHaveCount(0)

  const download = page.waitForEvent('download')
  await button.click()
  const file = await (await download).path()
  expect((await readFile(file)).subarray(0, 4).toString('latin1')).toBe('%PDF')

  await expect.poll(() => new URL(page.url()).searchParams.get('ma')).not.toBe(before)
  expect(new URL(page.url()).searchParams.get('ma')).toMatch(CODE)
  await expect(form.getByText('Đã có')).toBeVisible()
  await expect(form.getByText('Tải từ phiếu này')).toBeVisible()
  await expect(button).toBeVisible() // still blank: the downloaded form holds no value
})

test('a confirmed paper with values turns the form into "Tải tờ khai điền sẵn"', async ({ page }) => {
  // A paper as Hỏi đáp leaves it in this tab after "Xác nhận, thêm vào phiếu"; the values are made up.
  const giay = [{ docType: 'can-cuoc', source: 'anh-1', fields: [{ id: 'holderName', value: 'Nguyễn Văn Mẫu' }] }]
  await page.addInitScript((papers) => { if (!sessionStorage.getItem('vnegov.giay')) sessionStorage.setItem('vnegov.giay', JSON.stringify(papers)) }, giay)
  await page.goto(`/phieu?thu-tuc=${SERVICE}`)
  await expect(page).toHaveURL(CODE)
  const form = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Tải tờ khai điền sẵn' }) })
  await expect(form.getByText('Điền sẵn từ thông tin bạn đã xác nhận')).toBeVisible()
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

  const notes = page.getByRole('list', { name: 'Lưu ý' })
  await expect(notes).toContainText(note.name)
  const papers = page.getByRole('listitem').filter({ has: page.getByText(/^(Đã có|Còn thiếu|Có thể cần)$/) })
  await expect(papers.filter({ hasText: note.name })).toHaveCount(0)
})

test('the portal button follows the procedure\'s own portal link, and is left out when it has none', async ({ page }) => {
  const services = await (await page.request.get('/public/services')).json()
  for (const { code } of services) {
    const portal = portalOf(await serviceRecord(page, code))
    await page.goto(`/phieu?thu-tuc=${code}`)
    await expect(page).toHaveURL(CODE)
    const button = page.getByRole('link', { name: /Nộp trên Cổng Dịch vụ công/ })
    if (portal) {
      await expect(button, code).toHaveAttribute('href', portal)
      await expect(button).toHaveAttribute('target', '_blank')
    } else {
      await expect(button, code).toHaveCount(0)
      await expect(page.getByText('Hãy tra cứu thủ tục này trên Cổng Dịch vụ công để nộp hồ sơ.')).toBeVisible()
    }
  }
})

test('what the citizen answered in Hỏi đáp reaches the sheet', async ({ page }) => {
  test.setTimeout(3 * LLM_MS)
  await page.goto('/hoi-dap')
  const { reply } = await askMarriage(page)
  await reply.getByRole('link', { name: 'Lập phiếu chuẩn bị' }).click()
  await expect(page).toHaveURL(CODE)
  // "Đã ly hôn" added the divorce decision by rule ly-hon of 1.004873; without that answer the sheet does not list it.
  const divorce = page.getByRole('listitem').filter({ hasText: DIVORCE_ITEM })
  await expect(divorce).toBeVisible()
  await expect(divorce.getByText('Còn thiếu')).toBeVisible()
})
