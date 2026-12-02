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
import { test, expect } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { APP, authFile, publicApi } from './lib/stack.mjs'
import { LLM_MS, ask, askMarriage, chat, openFold, sendToOfficer } from './lib/citizen.mjs'
import { answer, heading, next, open } from './lib/precheck.mjs'

// The rehearsal of docs/demo/kich-ban-chung-ket.md, one test for each part, in the order of the talk. Run alone with
// `E2E_DEMO=1 ./scripts/e2e-browser.sh demo.spec.mjs --project=desktop`; PW_VIDEO=1 films each part (the backup clips). The question
// it sends to the Sở carries "(kiểm thử)", so scripts/clean-test-data.sh removes it and the item approved from it; the usage counts
// and the saved pre-check file of a run stay (the file expires on its own).
test.describe.configure({ mode: 'serial' })
// A rehearsal, not a check of every run: it runs only when asked for, with E2E_DEMO=1.
test.skip(process.env.E2E_DEMO !== '1', 'set E2E_DEMO=1 to rehearse the demo')

const paper = (name) => fileURLToPath(new URL(`../app/data/sample-papers/${name}`, import.meta.url))
const OUT_OF_SCOPE = 'Tôi muốn đăng ký nhận cha cho con, người cha đang ở nước ngoài thì làm thế nào? (kiểm thử)'
const READ_MS = 120_000
let code = null // the HD- code of part 3, read again by the citizen

test('demo-1-chatbot: a question, the questions asked back from the rules, an answer in blocks and its basis path', async ({ page }) => {
  await page.goto('/hoi-dap')
  const { reply } = await askMarriage(page)
  await expect(reply).toContainText('Phường Bến Nghé nay thuộc')
  await expect(reply).toContainText('Lệ phí')
  await expect(reply).toContainText('4.000 đồng')
  await openFold(reply, 'Đường căn cứ')
  await expect(reply).toContainText('Nghị định 123/2015/NĐ-CP')
})

test('demo-2-doc-giay: two papers of one person read without their labels, a saved file with no photo and no value outside the form', async ({ page }) => {
  await page.goto('/hoi-dap')
  const chooser = page.waitForEvent('filechooser')
  await page.locator('.composer').getByRole('button', { name: 'Tải giấy tờ' }).click()
  await (await chooser).setFiles([paper('can-cuoc.png'), paper('quyet-dinh-ly-hon-cung-nguoi.png')])
  await page.locator('.composer').getByRole('button', { name: 'Hỏi', exact: true }).click()
  const cards = chat(page).locator('.paper-card')
  const confirm = cards.getByRole('button', { name: /^Xác nhận, thêm vào phiếu/ })
  // Each card offers its button once its paper is read: wait for both before looking at the values.
  await expect(confirm).toHaveCount(2, { timeout: READ_MS })
  await expect(cards.getByText('TRẦN THỊ BÍCH PHƯỢNG').first()).toBeVisible()
  // No value repeats the label of its line ("Họ và tên: …"), the fault of the 2026-12-02 run.
  const values = cards.locator('.field-value')
  expect(await values.count()).toBeGreaterThan(0)
  await expect(values.filter({ hasText: /^[^\d:]{2,40}:\s/ })).toHaveCount(0)
  await confirm.first().click()
  await expect(confirm).toHaveCount(1)
  await confirm.first().click()
  await expect(cards.getByText('Đã thêm vào phiếu')).toHaveCount(2)

  // The four steps of the pre-check, as in tien-kiem.spec.mjs: the three questions, the papers already there, the form, the result.
  await open(page)
  await answer(page, ['Đã ly hôn', 'Không, xin lần đầu cho mục đích này', 'Tự nộp'])
  await next(page).click()
  await expect(heading(page, 'Tờ khai')).toBeVisible()
  const keepAll = page.getByRole('button', { name: /^Giữ tất cả ô đã điền/ })
  if (await keepAll.count()) await keepAll.click()
  await next(page).click()
  await expect(heading(page, 'Kết quả')).toBeVisible()
  await page.getByRole('button', { name: /^Lưu hồ sơ, lấy mã/ }).click()
  const saved = page.getByText(/PCB-[A-Z0-9]{4}-[A-Z0-9]{2}/).first()
  await expect(saved).toBeVisible()
  const pcb = (await saved.textContent()).match(/PCB-[A-Z0-9]{4}-[A-Z0-9]{2}/)[0]
  // A saved pre-check keeps the declaration cells the citizen confirmed (README, Phiếu chuẩn bị); never a photo, nor a value of a
  // paper that is no cell of the declaration, such as the number of the divorce decision.
  const stored = JSON.stringify(await publicApi(`/checklists/${pcb}`))
  expect(stored).not.toContain('52/2024/QĐST-HNGĐ')
  expect(stored).not.toContain('data:image')
})

test('demo-3-vong-kin: no basis, the Sở drafts and approves, the same question is answered at once', async ({ page, browser }) => {
  test.setTimeout(15 * 60_000)
  await page.goto('/hoi-dap')
  const first = await ask(page, OUT_OF_SCOPE)
  await expect(first).toContainText('chưa có căn cứ', { timeout: LLM_MS })
  await sendToOfficer(first)
  const sent = chat(page).getByText(/HD-[A-Z0-9]{4}-[A-Z0-9]{4}/).first()
  await expect(sent).toBeVisible()
  code = (await sent.textContent()).match(/HD-[A-Z0-9]{4}-[A-Z0-9]{4}/)[0]

  const officer = await (await browser.newContext({ storageState: authFile('cv') })).newPage()
  await officer.goto('/so/hang-viec')
  await officer.getByPlaceholder(/Tìm câu hỏi/).fill(code)
  await officer.getByRole('button', { name: 'Xem cụm' }).first().click()
  await officer.getByRole('button', { name: 'Soạn trả lời mới' }).click()
  await expect(officer.getByText('Bản nháp AI')).toBeVisible({ timeout: LLM_MS })
  await officer.getByRole('textbox', { name: 'Tiêu đề mục tri thức' }).fill('Đăng ký nhận cha cho con khi người cha ở nước ngoài (kiểm thử)')
  await officer.getByRole('button', { name: 'Lưu và kiểm' }).click()
  await expect(officer.getByRole('button', { name: 'Trình Lãnh đạo Sở' })).toBeEnabled({ timeout: 60_000 })
  await officer.getByRole('button', { name: 'Trình Lãnh đạo Sở' }).click()
  await expect(officer.getByText(/Đã trình Lãnh đạo Sở/)).toBeVisible()

  const leader = await (await browser.newContext({ storageState: authFile('ld') })).newPage()
  await leader.goto('/so/duyet')
  await leader.getByText(code).first().click()
  await leader.getByRole('button', { name: 'Duyệt và phát hành' }).click()
  await expect(leader.getByText(/mã tri thức KT-\d{4}/)).toBeVisible()

  await page.goto(`/theo-doi?ma=${code}`)
  await expect(page.getByText('Đã có câu trả lời').first()).toBeVisible({ timeout: 30_000 })
  await page.goto('/hoi-dap')
  await page.getByRole('button', { name: 'Cuộc hỏi mới' }).click()
  const again = await ask(page, OUT_OF_SCOPE)
  await expect(again.getByText('Theo câu trả lời Sở đã duyệt')).toBeVisible({ timeout: LLM_MS })
})

test('demo-4-du-lieu-mo: an entry answers in JSON-LD and the graph opens', async ({ page, request }) => {
  const graph = await (await request.get(`${APP}/id/graph.jsonld`)).text()
  const entry = graph.match(/\/id\/hoi-dap\/KT-\d{4}/)?.[0]
  expect(entry, 'the graph holds at least one knowledge entry (seed-demo.py, or part 3)').toBeTruthy()
  const ld = await (await request.get(`${APP}${entry}`, { headers: { Accept: 'application/ld+json' } })).json()
  expect(ld['@type']).toBe('Question')
  expect(ld.acceptedAnswer?.['@type']).toBe('Answer')
  await page.goto('/do-thi')
  await expect(page.locator('main')).toContainText(/Phường|phường/)
})

test('demo-5-thoi-gian: the basis map turns an entry to "Cần rà lại" on the day the law changes', async ({ browser }) => {
  const leader = await (await browser.newContext({ storageState: authFile('ld') })).newPage()
  await leader.goto('/so/tri-thuc')
  await leader.getByRole('button', { name: 'Tới 01/03/2027' }).click()
  await expect(leader.getByText('Đang xem như ngày 01/03/2027').first()).toBeVisible()
  await expect(leader.getByText('Cần rà lại').first()).toBeVisible()
  await leader.getByRole('button', { name: 'Về hôm nay' }).first().click()
})

test('demo-6-xuong: the sample procedure is drafted from its two files', async ({ browser }) => {
  test.setTimeout(10 * 60_000)
  const officer = await (await browser.newContext({ storageState: authFile('cv') })).newPage()
  await officer.goto('/thiet-ke')
  await officer.getByRole('button', { name: 'Thử với tài liệu mẫu' }).click()
  // A sample drafted before asks first; the rehearsal starts it over.
  const over = officer.getByRole('button', { name: /Làm lại từ đầu/ })
  if (await over.isVisible({ timeout: 5_000 }).catch(() => false)) await over.click()
  await officer.getByRole('button', { name: 'Dựng', exact: true }).click()
  // The run starts (its «Dừng» shows), then ends.
  await expect(officer.getByRole('button', { name: 'Dừng' }).first()).toBeVisible({ timeout: 60_000 })
  await expect(officer.getByRole('button', { name: 'Dừng' })).toHaveCount(0, { timeout: 5 * 60_000 })
  await expect(officer.getByRole('tab', { name: /Tờ khai/ })).not.toContainText(/^0 trên 0/)
})
