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
import { approvedItem, authFile } from './lib/stack.mjs'

// Design 2026-11-13-luong-moi, section 7.4 and screen 11: every approved answer is an item with its address and JSON-LD; a revision
// goes through the same four eyes and replaces the old item, which stays readable as "Đã thay".
// The item is made through the API first (no LLM), so this file does not depend on so-vong-tra-loi.spec.mjs having run.
const stamp = Date.now().toString(36)
const ITEM = {
  // In no case of app/eval/assistant-cases.json, scripts/e2e.sh or scripts/seed-demo.py, and stamped per run.
  question: `Xin phép bắn pháo hoa trong tiệc cưới cần làm gì? (đợt thử ${stamp})`,
  title: `Xin phép bắn pháo hoa trong tiệc cưới (kiểm thử ${stamp})`,
  text: 'Việc xin phép bắn pháo hoa không thuộc các thủ tục do phường, xã giải quyết trong hệ thống này. Xin liên hệ cơ quan công an nơi tổ chức.',
  citations: [{ id: 'service:1.001193' }],
}
const ADDED = ' Khi đi, mang theo giấy tờ tùy thân.'

test('an approved item shows its JSON-LD, and its revision replaces it after the Lãnh đạo approves', async ({ browser }) => {
  const { knowledgeId } = await approvedItem(ITEM)
  const cv = await (await browser.newContext({ storageState: authFile('cv') })).newPage()
  const ld = await (await browser.newContext({ storageState: authFile('ld') })).newPage()
  const open = async (page, id) => {
    await page.goto('/so/tri-thuc')
    await page.getByRole('searchbox', { name: 'Tìm mục tri thức' }).fill(id)
    // The list is a table: the item's code sits under its title, and the title is the row's one button.
    await page.getByRole('table', { name: 'Danh sách mục tri thức' }).getByRole('row').filter({ hasText: id }).getByRole('button').click()
    const detail = page.getByRole('region', { name: ITEM.title })
    await expect(detail.getByText(id, { exact: true })).toBeVisible()
    return detail
  }

  await test.step('the item is listed with its address and JSON-LD', async () => {
    const detail = await open(cv, knowledgeId)
    await expect(detail.getByText('Đang dùng', { exact: true })).toBeVisible()
    await expect(detail.getByRole('link', { name: `/id/hoi-dap/${knowledgeId}` })).toHaveAttribute('href', `/id/hoi-dap/${knowledgeId}`)
    await detail.getByText('JSON-LD của mục này').click()
    const ld = JSON.parse(await detail.locator('pre').textContent()) // the JSON-LD is printed in a <pre> without a role
    expect(ld['@type']).toBe('Question')
    expect(ld.acceptedAnswer['@type']).toBe('Answer')
    expect(ld.acceptedAnswer.text).toBe(ITEM.text)
    const served = await cv.request.get(`/id/hoi-dap/${knowledgeId}`, { headers: { Accept: 'application/ld+json' } })
    expect(served.status()).toBe(200)
    expect((await served.json())['@type']).toBe('Question')
  })

  await test.step('the Chuyên viên drafts an update and submits it', async () => {
    const detail = await open(cv, knowledgeId)
    await detail.getByRole('button', { name: 'Soạn bản cập nhật' }).click()
    await expect(cv).toHaveURL(/\/so\/tri-thuc\?soan=/)
    await expect(cv.getByRole('heading', { name: 'Soạn bản cập nhật', level: 1 })).toBeVisible()
    await expect(cv.getByText(`Thay mục ${knowledgeId}.`, { exact: false })).toBeVisible()
    const text = cv.getByRole('textbox', { name: 'Câu trả lời cho người dân' })
    await expect(text).toHaveValue(ITEM.text)
    await text.fill(`${ITEM.text}${ADDED}`)
    await cv.getByRole('button', { name: 'Lưu nháp' }).click()
    await expect(cv.getByRole('button', { name: 'Lưu nháp' })).toBeDisabled()
    await cv.getByRole('button', { name: 'Trình Lãnh đạo Sở' }).click()
    await expect(cv).toHaveURL(/\/so\/tri-thuc$/)
  })

  let replacement
  await test.step('the Lãnh đạo sees what approving does and approves it', async () => {
    await ld.goto('/so/duyet')
    await ld.getByRole('button').filter({ hasText: ITEM.title }).filter({ hasText: 'Bản sửa tri thức' }).click()
    const detail = ld.getByRole('region', { name: ITEM.title })
    await expect(detail.getByText(ADDED.trim(), { exact: false })).toBeVisible()
    await expect(detail.getByRole('region', { name: 'Ba việc sẽ xảy ra khi bấm Duyệt' })).toContainText(`Thay mục ${knowledgeId}`)
    await detail.getByRole('button', { name: 'Duyệt và phát hành' }).click()
    const notice = ld.getByText(/^Đã duyệt và phát hành ".*"(, mã tri thức KT-\d+)?\.$/)
    await expect(notice).toBeVisible()
    replacement = /KT-\d+/.exec(await notice.textContent())?.[0]
  })

  await test.step('the old item shows as replaced and can no longer be revised; the new one is in use', async () => {
    const old = await open(cv, knowledgeId)
    await expect(old.getByText(/^Đã thay bằng KT-\d+$/)).toBeVisible()
    await expect(old.getByRole('button', { name: 'Soạn bản cập nhật' })).toBeDisabled()
    const by = /KT-\d+$/.exec(await old.getByText(/^Đã thay bằng KT-\d+$/).textContent())[0]
    if (replacement) expect(by).toBe(replacement)
    const current = await open(cv, by)
    await expect(current.getByText('Đang dùng', { exact: true })).toBeVisible()
    await expect(current).toContainText(ADDED.trim())
  })
})
