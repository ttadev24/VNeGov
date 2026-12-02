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
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { expect, test } from '@playwright/test'
import { REVISE_25_11, RUN_25_11, S7end, S8 } from '../app/web/lib/agentFixtures.js'
import { SERVICE, authFile, staffApi } from './lib/stack.mjs'

// Design 2026-11-13-luong-moi, section 8 and screen 12: the rules of a procedure as NẾU and THÌ blocks with a verbatim quote, a
// trial box that runs the server's own checklist, and drafts that go to the Lãnh đạo. The rules of 1.004873 end each run as they
// started (the quote is put back before submitting, and only an unchanged rule set is approved), so Hỏi đáp and the sheet keep
// their answers. The steps and the save of the procedure tab use another procedure, which no other spec reads.
const OTHER = '2.000815'
const DIVORCE_ITEM = 'Thông tin Bản án/Quyết định ly hôn'
const PARAPHRASE = 'Người đã ly hôn thì phải nộp thêm bản án ly hôn của tòa án cho cán bộ.'

// 1600px wide: the desk is one column of the cover, its four paper tabs and the strip of the assistant's jobs.
test.use({ storageState: authFile('cv'), viewport: { width: 1600, height: 900 } })

// The cover has four paper tabs, each with its ring and its state in words; «Chạy thử» is a button of the Quy trình tab.
const tab = (page, label) => page.getByRole('tab').filter({ has: page.locator('.cv-tab-name', { hasText: new RegExp(`^${label}$`) }) })
const tabState = (page, label) => tab(page, label).locator('.cv-tab-state')
const openPart = async (page, label) => {
  if (label === 'Chạy thử') {
    await openPart(page, 'Quy trình')
    return page.getByRole('button', { name: 'Chạy thử', exact: true }).click()
  }
  await tab(page, label).click()
  await expect(tab(page, label)).toHaveAttribute('aria-selected', 'true')
}
// «Thông tin» opens in place on the cover; its button says whether it is open.
async function openInfo(page) {
  await expect(page.getByRole('tablist', { name: 'Các phần của thủ tục' })).toBeVisible()
  const button = page.getByRole('button', { name: /^(Sửa|Xem) thông tin$/ })
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click()
}

async function openRules(page) {
  await page.goto(`/thiet-ke?ma=${SERVICE}`)
  await expect(page.getByRole('heading', { name: 'Cấp Giấy xác nhận tình trạng hôn nhân', level: 2 })).toBeVisible()
  await openPart(page, 'Quy tắc')
  const panel = page.locator('#xs-panel-quy-tac')
  await expect(panel.getByRole('navigation', { name: 'Các quy tắc' })).toBeVisible()
  return panel
}

// A run that stopped half-way may leave a draft: one waiting would lock the tab, one with the paraphrase would open instead of the
// rules in use. It is sent back and set to the rules in use, through the API, before anything is tested.
// A bundle of OTHER that a run left waiting is sent back too, or the procedure would open locked.
async function clearWaiting() {
  const waiting = (await staffApi('cv', '/drafts')).filter((d) => d.ref === OTHER && d.status === 'cho-duyet')
  for (const d of waiting) await staffApi('ld', d.bundle ? `/bundles/${d.bundle}/return` : `/drafts/${d.id}/return`, { method: 'POST', body: { reason: 'Dọn bản của lần kiểm thử trước.' } })
  if (waiting.length) await staffApi('cv', `/designer/services/${OTHER}/reset`, { method: 'POST' })
}
test.beforeAll(async () => {
  await clearWaiting()
  // A run before this one may have left OTHER returned; the list would then say «Trả về» instead of «Bản nháp».
  await staffApi('cv', `/designer/services/${OTHER}/reset`, { method: 'POST' })
  const { draft, ruleSet } = await staffApi('cv', `/rules/${SERVICE}`)
  if (!draft) return
  if (draft.status === 'cho-duyet') await staffApi('ld', `/drafts/${draft.id}/return`, { method: 'POST', body: { reason: 'Dọn bản của lần kiểm thử trước.' } })
  await staffApi('cv', `/drafts/${draft.id}`, { method: 'PUT', body: { body: { ...ruleSet, service: SERVICE } } })
})

test('the rules tab lists the rules and the questions of 1.004873', async ({ page }) => {
  const { ruleSet } = await staffApi('cv', `/rules/${SERVICE}`)
  const panel = await openRules(page)
  await expect(panel.getByRole('navigation', { name: 'Các quy tắc' }).getByRole('button', { name: /^Quy tắc \d+/ })).toHaveCount(ruleSet.rules.length)
  const questions = panel.getByRole('group', { name: 'Sự kiện hoàn cảnh' }).getByRole('textbox', { name: 'Câu hỏi hiển thị cho người dân' })
  await expect(questions).toHaveCount(ruleSet.facts.length)
  for (const [i, fact] of ruleSet.facts.entries()) await expect(questions.nth(i)).toHaveValue(fact.question)
  // The editor names the rule by its place in the list, as the list beside it does.
  await expect(panel.getByRole('article', { name: 'Quy tắc 1', exact: true }).getByText('Nếu', { exact: true })).toBeVisible()
})

test('"Thử hoàn cảnh" gives the checklist the server computes for the chosen answer', async ({ page }) => {
  const panel = await openRules(page)
  const trial = panel.getByRole('region', { name: 'Thử hoàn cảnh' })
  const items = trial.getByRole('listitem')
  await expect(items.first()).toBeVisible()
  await expect(items.filter({ hasText: DIVORCE_ITEM })).toHaveCount(0)
  await trial.getByRole('group', { name: 'Trước đây bạn đã từng kết hôn chưa?' }).getByRole('button', { name: 'Đã ly hôn' }).click()
  const added = items.filter({ hasText: DIVORCE_ITEM })
  await expect(added).toBeVisible()
  await expect(added).toContainText('Thêm bởi quy tắc')
})

test('a paraphrased quote is flagged, the verbatim one matches, and the submitted rule set reaches the Lãnh đạo', async ({ page, browser }) => {
  const { ruleSet: before } = await staffApi('cv', `/rules/${SERVICE}`)
  const panel = await openRules(page)
  const rule = panel.getByRole('article', { name: 'Quy tắc 1', exact: true })
  const quote = rule.getByRole('textbox', { name: /Đoạn trích nguyên văn/ })
  const original = before.rules[0].basis.quote
  await expect(quote).toHaveValue(original)
  await expect(rule.getByText('Khớp nguyên văn', { exact: true })).toBeVisible()

  await quote.fill(PARAPHRASE)
  await expect(rule.getByText('Chưa khớp nguyên văn', { exact: true })).toBeVisible()
  await expect(panel.getByText('Máy kiểm báo, những điều này sẽ chặn khi trình duyệt:')).toBeVisible()
  // No save button: the draft is written a moment after the last edit, and the rules in use do not change.
  const savedQuote = async () => (await staffApi('cv', `/rules/${SERVICE}`)).draft?.body.rules[0].basis.quote
  await expect.poll(savedQuote).toBe(PARAPHRASE)
  expect((await staffApi('cv', `/rules/${SERVICE}`)).ruleSet, 'a draft does not touch the rules in use').toEqual(before)

  await quote.fill(original)
  await expect(rule.getByText('Khớp nguyên văn', { exact: true })).toBeVisible()
  await expect.poll(savedQuote).toBe(original)
  // The rule set alone is sent through the API: «Trình duyệt» on the board sends the whole bundle, tested below.
  const waiting = (await staffApi('cv', `/rules/${SERVICE}`)).draft
  await staffApi('cv', `/drafts/${waiting.id}/submit`, { method: 'POST' })

  const { draft } = await staffApi('cv', `/rules/${SERVICE}`)
  expect(draft.status).toBe('cho-duyet')
  const unchanged = isDeepStrictEqual({ facts: draft.body.facts, rules: draft.body.rules }, { facts: before.facts, rules: before.rules })

  const ld = await (await browser.newContext({ storageState: authFile('ld') })).newPage()
  await ld.goto('/so/duyet')
  await ld.getByRole('button', { name: /^Quy tắc \d+$/ }).click() // the filter chip of the box
  await ld.getByRole('button').filter({ hasText: `Bộ quy tắc của thủ tục ${SERVICE}` }).click()
  const detail = ld.getByRole('region', { name: `Bộ quy tắc của thủ tục ${SERVICE}` })
  const drafted = detail.getByRole('list', { name: 'Quy tắc trong bản thảo' })
  await expect(drafted.locator(':scope > li')).toHaveCount(before.rules.length)
  await expect(drafted.locator('q').filter({ hasText: original.slice(0, 30) }).first()).toBeVisible()
  await expect(detail.getByText(/^Soạn bởi chuyenvien\.an$/)).toBeVisible()
  // Only the very rule set in use is approved, so the run changes nothing citizens see; anything else goes back.
  if (unchanged) {
    await detail.getByRole('button', { name: 'Duyệt và phát hành' }).click()
    await expect(ld.getByText(`Đã duyệt và phát hành "Bộ quy tắc của thủ tục ${SERVICE}".`)).toBeVisible()
  } else {
    await detail.getByRole('button', { name: 'Trả về kèm lý do' }).click()
    await ld.getByRole('textbox', { name: 'Lý do trả về' }).fill('Bản kiểm thử khác bản đang dùng.')
    await ld.getByRole('button', { name: 'Trả về', exact: true }).click()
  }
  expect(unchanged, 'the submitted rule set is the one in use').toBe(true)
  expect((await staffApi('cv', `/rules/${SERVICE}`)).ruleSet).toEqual(before)
})

test('the steps editor of the Quy trình step adds a step and moves it up', async ({ page }) => {
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(page.getByRole('tablist', { name: 'Các phần của thủ tục' })).toBeVisible()
  await openPart(page, 'Quy trình')
  const steps = page.getByRole('group', { name: 'Các bước người dân thấy' })
  const titles = steps.getByRole('textbox', { name: /^Tiêu đề bước \d+$/ })
  await expect(titles.first()).toBeVisible()
  const n = await titles.count()
  const last = await titles.nth(n - 1).inputValue()
  await steps.getByRole('button', { name: 'Thêm bước' }).click()
  await expect(titles).toHaveCount(n + 1)
  await steps.getByRole('textbox', { name: `Tiêu đề bước ${n + 1}` }).fill('Bước thêm khi kiểm thử')
  await steps.getByRole('button', { name: `Đưa bước ${n + 1} lên` }).click()
  await expect(steps.getByRole('textbox', { name: `Tiêu đề bước ${n}` })).toHaveValue('Bước thêm khi kiểm thử')
  await expect(steps.getByRole('textbox', { name: `Tiêu đề bước ${n + 1}` })).toHaveValue(last)
  // Saved by itself: the added step is taken out again, so the procedure ends the run with the steps it started with.
  await steps.getByRole('button', { name: `Xoá bước ${n}` }).click()
  await steps.getByRole('group', { name: /^Xoá .*\?$/ }).getByRole('button', { name: 'Xoá', exact: true }).click()
  await expect(titles).toHaveCount(n)
  await expect(steps.getByRole('textbox', { name: `Tiêu đề bước ${n}` })).toHaveValue(last)
  await page.getByRole('button', { name: 'Quay lại danh sách' }).click()
  await expect(page.getByRole('button', { name: 'Thêm thủ tục', exact: true })).toBeVisible()
})

test('an edit to the fee is saved on its own and survives a reload', async ({ page }) => {
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await openInfo(page)
  const fee = page.getByRole('spinbutton', { name: /^Lệ phí/ })
  await expect(fee).not.toHaveValue('')
  const before = await fee.inputValue()
  const typed = String(Number(before) + 1)
  await fee.fill(typed)
  await expect(page.getByText(/^Đã tự lưu \d\d:\d\d$/)).toBeVisible()
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await openInfo(page)
  await expect(page.getByRole('spinbutton', { name: /^Lệ phí/ })).toHaveValue(typed)
  // Put back, so the next run starts from the same fee.
  await page.getByRole('spinbutton', { name: /^Lệ phí/ }).fill(before)
  await expect(page.getByText(/^Đã tự lưu \d\d:\d\d$/)).toBeVisible()
  await page.goto('/thiet-ke')
  await expect(page.getByRole('list', { name: 'Các thủ tục' }).getByRole('listitem').filter({ hasText: OTHER }).getByText('Bản nháp', { exact: true })).toBeVisible()
})

test('an existing procedure opens on its cover', async ({ page }) => {
  // The tests above put OTHER's values back, which leaves a draft equal to the procedure in force: the board would then say
  // nothing changed. Thrown away first, so the run does not depend on what ran before.
  await staffApi('cv', `/designer/services/${OTHER}/reset`, { method: 'POST' })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(page.getByRole('tab')).toHaveCount(4)
  await expect(page.locator('#xb-todo')).toHaveText(/^Còn \d+ việc trước khi trình$|^Không còn việc nào trước khi trình$/)
  await expect(page.getByRole('button', { name: 'Trình duyệt' })).toBeVisible()
})

// «Trình duyệt» on the board sends the parts that changed as one bundle; the Lãnh đạo sees one card and approves it as one. A
// leftover waiting bundle of OTHER (from a run that stopped half-way) is sent back first, since a part already waiting refuses
// the new submit. OTHER has no rules nor workflow of its own: those cards say so, but a part that only lacks something is no
// work left, so the button opens, as the server takes the procedure without them.

test('a changed fee is submitted as a bundle and the Lãnh đạo approves it as one card', async ({ page, browser }) => {
  await clearWaiting()
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(tabState(page, 'Quy tắc')).toHaveText('Chưa có quy tắc')
  await expect(tabState(page, 'Quy trình')).toHaveText('Chưa có quy trình')
  await openInfo(page)
  const fee = page.getByRole('spinbutton', { name: /^Lệ phí/ })
  await expect(fee).not.toHaveValue('')
  await fee.fill(String(Number(await fee.inputValue()) + 1))
  await expect(page.getByText(/^Đã tự lưu \d\d:\d\d$/)).toBeVisible()
  await expect(page.locator('#xb-todo')).toHaveText('Không còn việc nào trước khi trình')
  await page.getByRole('button', { name: 'Trình duyệt' }).click()
  const ask = page.getByRole('alertdialog', { name: 'Trình gói thủ tục cho Lãnh đạo Sở?' })
  await expect(ask.getByText(/^Gồm: .*thủ tục/)).toBeVisible()
  await expect(ask.getByLabel('Ngày hiệu lực của cả gói (để trống là ngày duyệt)')).toBeVisible()
  await ask.getByRole('button', { name: 'Trình duyệt' }).click()
  await expect(page.getByText(`Đã trình gói thủ tục ${OTHER}.`, { exact: false })).toBeVisible()
  // A waiting bundle reads only: the button stays shut and says why, and the chat takes no new request.
  await expect(page.locator('#xb-todo')).toHaveText('Đang chờ Lãnh đạo Sở duyệt.')
  await expect(page.getByRole('button', { name: 'Trình duyệt' })).toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByRole('spinbutton', { name: /^Lệ phí/ })).toBeDisabled()
  // The chat takes no new request either: its note says so and its box is shut.
  await openChat(page)
  await expect(chatOf(page).getByText('Thủ tục có phần đang chờ duyệt.')).toBeVisible()
  await expect(messageBox(page)).toBeDisabled()
  await page.keyboard.press('Escape')

  const ld = await (await browser.newContext({ storageState: authFile('ld') })).newPage()
  await ld.goto('/so/duyet')
  const card = ld.getByRole('button').filter({ hasText: 'Gói thủ tục' }).filter({ hasText: OTHER })
  await expect(card).toHaveCount(1)
  await card.click()
  // The bundle is read as the cover of the procedure: four tabs, no JSON-LD, and nothing in it that can be typed into.
  await expect(ld.getByRole('tab')).toHaveCount(4)
  await expect(ld.getByText('Nội dung thủ tục (JSON-LD)')).toHaveCount(0)
  for (const name of ['Tờ khai', 'Giấy tờ', 'Quy trình', 'Quy tắc']) {
    await tab(ld, name).click()
    for (const role of ['textbox', 'combobox', 'checkbox', 'spinbutton']) await expect(ld.locator('.approval-cover').getByRole(role)).toHaveCount(0)
  }
  await ld.getByRole('button', { name: 'Duyệt và phát hành' }).click()
  await expect(ld.getByText(/^Đã duyệt và phát hành "/)).toBeVisible()
  await expect(ld.locator('.approval-cover .seal')).toContainText('ĐÃ DUYỆT')
  await expect(ld.locator('.approval-cover .seal .sr-only')).toContainText('Đã duyệt ngày')
})

// SHOTS=<dir> also saves the page at 1440 and 900 px wide, for the visual check.
async function shoot(page, name) {
  if (!process.env.SHOTS) return
  mkdirSync(process.env.SHOTS, { recursive: true })
  const size = page.viewportSize()
  for (const width of [1440, 900]) {
    await page.setViewportSize({ width, height: 900 })
    await page.waitForTimeout(500)
    await page.screenshot({ path: join(process.env.SHOTS, `${name}-${width}.png`), fullPage: true })
  }
  await page.setViewportSize(size)
}

// A bundle of OTHER with one more đồng of fee goes to the Lãnh đạo through the API, so a test of the approval screen starts from its card.
async function submitOther() {
  await clearWaiting()
  await staffApi('cv', `/designer/services/${OTHER}/reset`, { method: 'POST' })
  const row = (await staffApi('cv', '/designer/services')).find((r) => r.code === OTHER)
  const body = structuredClone(row.draft ?? row.jsonld)
  body.offers.price = (body.offers.price ?? 0) + 1
  await staffApi('cv', `/designer/services/${OTHER}`, { method: 'PUT', body })
  await staffApi('cv', `/designer/services/${OTHER}/submit`, { method: 'POST', body: {} })
}
const bundleCard = (ld) => ld.getByRole('button').filter({ hasText: 'Gói thủ tục' }).filter({ hasText: OTHER })
const asLeader = async (browser) => (await (await browser.newContext({ storageState: authFile('ld') })).newPage())

// «Fold and tray» (DESIGN.md, Motion): a copy of the cover head lasts 400ms, so every one the page ever adds is noted.
const noteFlights = (page) => page.addInitScript(() => {
  window.__flights = []
  new MutationObserver((records) => {
    for (const node of records.flatMap((r) => [...r.addedNodes])) {
      if (node.classList?.contains('cover-fly')) window.__flights.push({ hidden: node.getAttribute('aria-hidden'), ids: node.querySelectorAll('[id]').length + (node.id ? 1 : 0) })
    }
  }).observe(document, { childList: true, subtree: true })
})
const flightsOf = (page) => page.evaluate(() => window.__flights)
const sentNotice = (page) => page.getByRole('status').filter({ hasText: `Đã trình gói thủ tục ${OTHER}.` })
// OTHER with one more đồng of fee, sent from its cover: «Trình duyệt» pressed and the question answered.
async function sendFromCover(page) {
  await clearWaiting()
  await staffApi('cv', `/designer/services/${OTHER}/reset`, { method: 'POST' })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await openInfo(page)
  const fee = page.getByRole('spinbutton', { name: /^Lệ phí/ })
  await expect(fee).not.toHaveValue('')
  await fee.fill(String(Number(await fee.inputValue()) + 1))
  await expect(page.getByText(/^Đã tự lưu \d\d:\d\d$/)).toBeVisible()
  await expect(page.locator('#xb-todo')).toHaveText('Không còn việc nào trước khi trình')
  await page.getByRole('button', { name: 'Trình duyệt' }).click()
  await page.getByRole('alertdialog', { name: 'Trình gói thủ tục cho Lãnh đạo Sở?' }).getByRole('button', { name: 'Trình duyệt' }).click()
}

test('a refused submit moves nothing', async ({ page }) => {
  await noteFlights(page)
  await page.route(`**/api/designer/services/${OTHER}/submit`, (route) => route.fulfill({ status: 422, json: { message: 'Bản thảo chưa qua được phép kiểm', errors: ['Phép kiểm thử từ chối.'] } }))
  await sendFromCover(page)
  await expect(page.getByRole('alert').filter({ hasText: 'Phép kiểm thử từ chối.' })).toBeVisible()
  expect(await flightsOf(page)).toEqual([])
  await expect(page.locator('.cover-fly')).toHaveCount(0)
  await staffApi('cv', `/designer/services/${OTHER}/reset`, { method: 'POST' })
})

test('an accepted submit locks the cover and focuses the notice', async ({ page }) => {
  await noteFlights(page)
  await sendFromCover(page)
  await expect(sentNotice(page)).toBeFocused()
  await expect(page.locator('#xb-todo')).toHaveText('Đang chờ Lãnh đạo Sở duyệt.')
  // One copy flew, unheard by a screen reader and doubling no id, and it is gone.
  expect(await flightsOf(page)).toEqual([{ hidden: 'true', ids: 0 }])
  await expect(page.locator('.cover-fly')).toHaveCount(0)
  await clearWaiting()
})

test('an approve that fails stamps no seal, and the retry stamps it and puts the focus on the title', async ({ browser }) => {
  await submitOther()
  const ld = await asLeader(browser)
  let refused = 0
  await ld.route('**/api/bundles/*/approve', (route) => (refused++ === 0 ? route.fulfill({ status: 409, json: { message: 'Gói đang được người khác duyệt.' } }) : route.continue()))
  await ld.goto('/so/duyet')
  await bundleCard(ld).click()
  await expect(ld.getByRole('tab')).toHaveCount(4)
  await shoot(ld, 'duyet-bia')
  await ld.getByRole('button', { name: 'Duyệt và phát hành' }).click()
  await expect(ld.getByText(/Chưa duyệt được/)).toBeVisible()
  await expect(ld.locator('.approval-cover .seal')).toHaveCount(0)
  await expect(ld.getByText(/Đã duyệt ngày/)).toHaveCount(0)
  await ld.getByRole('button', { name: 'Thử lại' }).click()
  await expect(ld.locator('.approval-cover .seal')).toBeVisible()
  await expect(ld.getByRole('heading', { level: 2, name: /./ })).toBeFocused()
  await shoot(ld, 'duyet-bia-dau')
  await expect(ld.getByRole('button', { name: 'Duyệt và phát hành' })).toHaveCount(0)
})

test('a bundle returned on the papers tab shows the yellow note there, and resubmitting takes it away', async ({ page, browser }) => {
  await submitOther()
  const ld = await asLeader(browser)
  await ld.goto('/so/duyet')
  await bundleCard(ld).click()
  await ld.getByRole('button', { name: 'Trả về kèm lý do' }).click()
  const ask = ld.getByRole('dialog', { name: 'Trả về kèm lý do' })
  await expect(ask.getByRole('group', { name: 'Phần cần sửa' }).getByRole('radio')).toHaveCount(5)
  await ask.getByRole('radio', { name: 'Giấy tờ' }).check()
  await ask.getByRole('textbox', { name: 'Lý do trả về' }).fill('Thiếu bản sao căn cước của người nộp.')
  await shoot(ld, 'tra-ve')
  const sent = ld.waitForRequest((r) => /\/bundles\/[^/]+\/return$/.test(r.url()))
  await ask.getByRole('button', { name: 'Trả về', exact: true }).click()
  expect((await sent).postDataJSON()).toEqual({ reason: 'Thiếu bản sao căn cước của người nộp.', part: 'giay-to' })
  // Once the dialog has closed, the result notice has the focus.
  await expect(ld.getByRole('status').filter({ hasText: /^Đã trả/ })).toBeFocused()

  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(tab(page, 'Giấy tờ').locator('.cv-dot')).toHaveCount(1)
  await expect(tab(page, 'Tờ khai').locator('.cv-dot')).toHaveCount(0)
  await expect(page.locator('.note-sheet:visible')).toHaveCount(0)
  await openPart(page, 'Giấy tờ')
  await expect(page.locator('.note-sheet:visible')).toContainText('Thiếu bản sao căn cước của người nộp.')
  await shoot(page, 'ghi-chu-giay-to')
  await openPart(page, 'Tờ khai')
  await expect(page.locator('.note-sheet:visible')).toHaveCount(0)

  await page.getByRole('button', { name: 'Trình duyệt' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Trình duyệt' }).click()
  await expect(page.locator('#xb-todo')).toHaveText('Đang chờ Lãnh đạo Sở duyệt.')
  await openPart(page, 'Giấy tờ')
  await expect(page.locator('.note-sheet:visible')).toHaveCount(0)
  await clearWaiting()
})

test('a bundle returned as a whole puts the note on the cover, and a rule set returned has no part to pick', async ({ page, browser }) => {
  await submitOther()
  const ld = await asLeader(browser)
  await ld.goto('/so/duyet')
  await bundleCard(ld).click()
  await ld.getByRole('button', { name: 'Trả về kèm lý do' }).click()
  const ask = ld.getByRole('dialog', { name: 'Trả về kèm lý do' })
  await ask.getByRole('radio', { name: 'Cả gói' }).check()
  await ask.getByRole('textbox', { name: 'Lý do trả về' }).fill('Cần xem lại cả gói.')
  const sent = ld.waitForRequest((r) => /\/bundles\/[^/]+\/return$/.test(r.url()))
  await ask.getByRole('button', { name: 'Trả về', exact: true }).click()
  expect((await sent).postDataJSON()).toEqual({ reason: 'Cần xem lại cả gói.', part: null })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(page.locator('.note-sheet:visible')).toContainText('Cần xem lại cả gói.')
  await shoot(page, 'ghi-chu-bia')
  await expect(page.locator('.cv-dot')).toHaveCount(0)

  // A single draft (here the rule set, sent through the API) has no part to pick, and its request carries none.
  const { ruleSet, draft } = await staffApi('cv', `/rules/${SERVICE}`)
  const mine = draft ?? await staffApi('cv', '/drafts', { method: 'POST', body: { kind: 'quy-tac', ref: SERVICE, body: { ...ruleSet, service: SERVICE } } })
  await staffApi('cv', `/drafts/${mine.id}/submit`, { method: 'POST' })
  try {
    await ld.goto('/so/duyet')
    await ld.getByRole('button').filter({ hasText: `Bộ quy tắc của thủ tục ${SERVICE}` }).click()
    await ld.getByRole('button', { name: 'Trả về kèm lý do' }).click()
    const one = ld.getByRole('dialog', { name: 'Trả về kèm lý do' })
    await expect(one.getByRole('group', { name: 'Phần cần sửa' })).toHaveCount(0)
    await one.getByRole('textbox', { name: 'Lý do trả về' }).fill('Dọn bản của lần kiểm thử.')
    const body = ld.waitForRequest((r) => /\/drafts\/[^/]+\/return$/.test(r.url()))
    await one.getByRole('button', { name: 'Trả về', exact: true }).click()
    expect((await body).postDataJSON()).toEqual({ reason: 'Dọn bản của lần kiểm thử.' })
  } finally {
    const now = await staffApi('cv', `/rules/${SERVICE}`)
    if (now.draft?.status === 'cho-duyet') await staffApi('ld', `/drafts/${now.draft.id}/return`, { method: 'POST', body: { reason: 'Dọn bản của lần kiểm thử.' } })
    // The draft goes, so the rules in use are what the next test starts from (a returned draft would keep the note).
    await staffApi('cv', `/designer/services/${SERVICE}/reset`, { method: 'POST' })
    await clearWaiting()
  }
})

// The chart comes from a mocked answer, so no real draft is made or changed.
test('a task handed to the AI gets a gate after it', async ({ page }) => {
  const src = { source: null, from: null, to: null, quote: '' }
  const time = { text: null, hours: null, days: null }
  const body = {
    prompt: '', sources: [], lanes: [{ id: 'mot-cua', name: 'Bộ phận một cửa', color: 0 }],
    steps: [
      { id: 's1', kind: 'start', title: 'Nhận hồ sơ', lane: 'mot-cua', time, next: [{ to: 's2' }], status: 'kept', src },
      { id: 's2', kind: 'task', title: 'Kiểm tra giấy tờ', lane: 'mot-cua', time, next: [{ to: 's3' }], status: 'unsourced', src },
      { id: 's3', kind: 'end', title: 'Trả kết quả', lane: 'mot-cua', time, next: [], status: 'kept', src },
    ],
  }
  await page.route('**/designer/services/*/workflow', (r) => r.request().method() === 'GET'
    ? r.fulfill({ json: { draft: { id: 'mock', status: 'nhap', body }, approved: null } }) : r.continue())
  await page.route('**/drafts/mock', (r) => r.fulfill({ json: { id: 'mock', status: 'nhap', body } }))
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await openPart(page, 'Quy trình')
  const chart = page.getByRole('region', { name: 'Biểu đồ quy trình' })
  await chart.getByRole('button', { name: /^Bước 2,/ }).click()
  const panel = page.getByRole('complementary', { name: 'Chi tiết bước' })
  await expect(panel.getByText('AI làm xong, máy tự thêm một cổng người chốt ngay sau để cán bộ xác nhận.')).toBeVisible()
  await panel.getByRole('button', { name: 'Giao cho AI: Đọc giấy tờ' }).click()
  await expect(chart.getByRole('button', { name: /^Bước 2, AI: Đọc giấy tờ/ })).toBeVisible()
  await expect(chart.getByRole('button', { name: /cổng người chốt/ })).toBeVisible()
  await expect(panel.getByText('Thời gian là ước lượng, không tính vào giờ làm việc luật định.')).toBeVisible()
  await panel.getByRole('button', { name: 'Hoàn tác' }).click()
  await expect(chart.getByRole('button', { name: /cổng người chốt/ })).toHaveCount(0)
  await expect(chart.getByRole('button', { name: /^Bước 2, Bộ phận một cửa/ })).toBeVisible()
})

// The assistant. Its routes are played by each test (mockAgent), so no model is needed; the procedure, its parts and the check
// are the server's own. A write to a procedure, a draft or a rule set is caught and listed, so these tests change nothing there.
const FIXTURES = fileURLToPath(new URL('../app/test-fixtures/', import.meta.url))
const FORM = join(FIXTURES, 'to-khai-mau.docx')
const PROCESS = join(FIXTURES, 'qt-cap-ban-sao.docx')
const SNAPSHOT = JSON.parse(readFileSync(new URL('../app/data/snapshots/services/2.000635.jsonld', import.meta.url), 'utf8'))
const ARTICLE = 'luat-ho-tich-2014/dieu-5' // in the snapshot's legislation and in the law store
const NO_TIME = { text: null, hours: null, days: null }
const NO_SRC = { source: null, from: null, to: null, quote: '' }
const SUGGESTION = {
  id: 'de-xuat', when: { any: [{ fact: 'tinh-trang', in: ['ly-hon'] }] }, then: [{ op: 'note', text: 'Nhắc nộp bản án ly hôn.' }],
  basis: { article: ARTICLE, quote: 'Mọi sự kiện hộ tịch của cá nhân phải được đăng ký đầy đủ' },
}
const BUSY = 'Đang có một lượt chạy cho thủ tục này'

// Events of a run as the server streams them, cut short from a real run of 1.004873.
const ev = (seq, type, data) => ({ seq, at: new Date(Date.parse('2026-11-25T13:54:27.000Z') + seq).toISOString(), type, data })
const began = (files = []) => ev(1, 'run.start', { agent: 'dung-thu-tuc', model: 'qwen3:4b-instruct', provider: 'local', files })
const say = (seq, key, text) => ev(seq, 'say', { key, text })
const start = (seq, step, tool = step) => ev(seq, 'step.start', { step, tool, skills: [] })
const done = (seq, step, summary, data = {}) => ev(seq, 'step.done', { step, summary, data, sources: [], ms: 1 })

const SELF_FIX = 'Tôi đã tự sửa một lỗi. Quy trình chưa có bước kết thúc, nên tôi đặt bước «Trả kết quả» làm bước kết thúc.'
const TODO = [
  { kind: 'thu-tuc', part: 'to-khai', message: '«Tờ khai»: Còn 5 trường AI đọc từ «to-khai-mau.docx» chưa rà. Hãy rà xong hoặc bỏ lần đọc đó.', pending: true },
  { kind: 'quy-tac', part: 'quy-tac', message: '«Quy tắc»: Còn 4 đề xuất của AI chưa dùng hoặc bỏ.', pending: true },
  { kind: 'quy-trinh', part: 'quy-trinh', message: '«Quy trình»: Còn 7 bước chưa giữ', pending: true },
]
const FULL_RUN = [
  began([{ name: 'to-khai-mau.docx', label: 'to-khai' }, { name: 'qt-cap-ban-sao.docx', label: 'quy-trinh' }]),
  say(2, 'bat-dau', 'Tôi bắt đầu dựng thủ tục. Bạn có thể xem từng việc tôi làm.'),
  start(3, 'tra_ma_thu_tuc'),
  done(4, 'tra_ma_thu_tuc', 'Thủ tục này đã có trong hệ thống, giữ nguyên nội dung đang có.', { source: 'row' }),
  ev(6, 'step.skip', { step: 'trich_can_cu', because: 'khong-co-tep' }),
  start(7, 'doc_to_khai'),
  start(8, 'tra_dieu_luat'),
  done(10, 'tra_dieu_luat', 'Có 2 Điều trong kho điều luật.'),
  done(17, 'doc_to_khai', 'Đã đọc 5 ô cần điền trong tệp «to-khai-mau.docx».'),
  start(19, 'phac_quy_trinh'),
  done(28, 'phac_quy_trinh', 'Đã phác 7 bước.'),
  start(30, 'de_xuat_quy_tac'),
  start(31, 'kiem_cau_truc'),
  done(32, 'kiem_cau_truc', 'Quy trình còn 1 lỗi cấu trúc.'),
  start(34, 'tu_sua_cau_truc'),
  done(35, 'tu_sua_cau_truc', 'Đã sửa 1 lỗi cấu trúc.'),
  say(36, 'tu-sua', SELF_FIX),
  start(37, 'kiem_lai_cau_truc', 'kiem_cau_truc'),
  done(38, 'kiem_lai_cau_truc', 'Không thấy lỗi cấu trúc.'),
  done(41, 'de_xuat_quy_tac', 'Đề xuất 4 quy tắc từ 2 Điều luật.'),
  start(43, 'kiem_goi'),
  done(44, 'kiem_goi', 'Còn 3 việc trước khi trình.', { blockers: TODO, changed: true }),
  say(45, 'con-viec', 'Còn 3 việc trước khi trình.'),
  ev(46, 'run.done', { todo: TODO }),
]

// A run of the officer the pages are signed in as: only its own officer gets the buttons that act on it.
const runRow = (status) => ({ id: 'run-1', created_by: 'chuyenvien.an', status, started_at: new Date().toISOString() })

/**
 * The agent routes of the procedure `code`, and its lookup (`snapshot`, or `missing` as for a code outside the catalogue).
 * `runs` is the list as the page first reads it; a start puts 'run-1' on it. A stream answers with the events after its
 * Last-Event-ID up to the seq `upTo`, and stays open while there is none: serve(seq) lets more through and add(events) writes
 * more, so a test paces the run. onStart(body) may return { status, json } to refuse a start. `calls` is what the page sent.
 * `writes` lists the other changes it tried to make; none of them reaches the server unless its path matches `pass`.
 */
async function mockAgent(page, { code, runs = [], events = [], upTo = Infinity, lookup = 'snapshot', onStart, pass }) {
  const calls = { files: [], lists: 0, streams: [], commands: [] }
  const writes = []
  const log = [...events]
  let list = runs
  let limit = upTo
  let waiting = []
  const wake = () => { for (const go of waiting.splice(0)) go() }
  // Registered first, so every route below wins over it. The two POSTs of the rules tab that only read go through.
  await page.route(/\/api\/(designer\/services|drafts|rules)\b/, (route) => {
    const { pathname } = new URL(route.request().url())
    const method = route.request().method()
    if (method === 'GET' || /\/rules\/[^/]+\/(check|try)$/.test(pathname) || pass?.test(pathname)) return route.continue()
    writes.push(`${method} ${pathname}`)
    return route.fulfill({ json: {} })
  })
  await page.route(`**/designer/lookup/${code}`, (route) => {
    if (lookup === 'missing') return route.fulfill({ status: 404, json: { message: `Mã ${code} không có trong ảnh chụp đi kèm.` } })
    const service = { ...SNAPSHOT, identifier: code }
    return route.fulfill({ json: {
      code, source: 'snapshot', locked: false, ref: null, reviewed: false, service,
      nationalFields: Object.keys(service).filter((k) => k !== '@type'),
      citations: [{ id: ARTICLE, status: 'ok', label: 'Luật Hộ tịch 2014, Điều 5' }], existing: false, status: null,
    } })
  })
  await page.route(`**/designer/services/${code}/agent/runs*`, (route) => {
    if (route.request().method() === 'GET') {
      calls.lists += 1
      return route.fulfill({ json: list })
    }
    const refused = onStart?.(route.request().postDataJSON())
    if (refused) return route.fulfill(refused)
    list = [runRow('chay'), ...list]
    return route.fulfill({ status: 202, json: { runId: 'run-1' } })
  })
  await page.route('**/designer/agent/files', (route) => {
    const headers = route.request().headers()
    const file = { id: `file-${calls.files.length + 1}`, name: decodeURIComponent(headers['x-file-name']), label: headers['x-file-label'] }
    calls.files.push(file)
    return route.fulfill({ json: file })
  })
  await page.route('**/designer/agent/runs/run-1/events*', async (route) => {
    const after = Number(route.request().headers()['last-event-id'] ?? 0)
    calls.streams.push(after)
    const due = () => log.filter((e) => e.seq > after && e.seq <= limit)
    while (!due().length) await new Promise((resolve) => waiting.push(resolve))
    const body = due().map((e) => `id: ${e.seq}\nevent: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('')
    return route.fulfill({ contentType: 'text/event-stream', body })
  })
  await page.route(/\/designer\/agent\/runs\/run-1\/(answer|retry|messages|cancel)$/, (route) => {
    calls.commands.push({ name: route.request().url().split('/').pop(), body: route.request().postDataJSON() })
    return route.fulfill({ status: 202, json: { ok: true } })
  })
  return {
    calls,
    writes,
    serve: (seq) => { limit = seq; wake() },
    add: (more) => { log.push(...more); wake() },
    setRuns: (next) => { list = next },
  }
}

const chatOf = (page) => page.getByRole('region', { name: 'Trợ lý dựng thủ tục' })
const messageBox = (page) => page.getByRole('textbox', { name: 'Nhắn cho trợ lý' })
// The jobs of a run that goes are the links of the strip under the stage; the card of a job in the chat is a drawer's.
const job = (page, title) => page.locator('.job-link').filter({ has: page.locator('.job-title', { hasText: new RegExp(`^${title}$`) }) })
const jobState = (page, title) => job(page, title).locator('.job-state')
const toolCard = (page, title) => chatOf(page).locator('.ag-tool').filter({ has: page.getByText(title, { exact: true }) })
const toolState = (page, title) => toolCard(page, title).locator('.ag-tool-state')
const strip = (page) => page.locator('.job-strip')
const chatButton = (page) => strip(page).getByRole('button', { name: 'Nhắn trợ lý' })
async function openChat(page) {
  await chatButton(page).click()
  await expect(chatOf(page)).toBeVisible()
}
async function send(page, text) {
  await messageBox(page).fill(text)
  await messageBox(page).press('Enter')
}
// The empty desk of a new procedure: the code in its box and the files on the trays (the form, then the internal process).
async function furnish(page, code, files = [FORM, PROCESS]) {
  await page.goto('/thiet-ke')
  await page.getByRole('button', { name: 'Thêm thủ tục', exact: true }).click()
  await page.getByLabel('Mã thủ tục').fill(code)
  for (const [i, file] of files.entries()) await page.locator('.desk-tray').nth(i).locator('input[type=file]').setInputFiles(file)
}
// The strip is stuck to the foot of the window while the stage scrolls under it: it ends in the lower half and inside the window.
async function expectStripAtFoot(page) {
  const { top, bottom, height } = await page.evaluate(() => ({ ...document.querySelector('.job-strip').getBoundingClientRect().toJSON(), height: innerHeight }))
  expect(top).toBeGreaterThan(height / 2)
  expect(bottom).toBeLessThanOrEqual(height + 1)
}
const build = (page) => page.getByRole('button', { name: 'Dựng', exact: true })

// The code typed is one the system has, so the page also reads that procedure back as the run goes: nothing of it may be written.
test('a new procedure starts from the empty desk with a code and two files', async ({ page }) => {
  let started
  const agent = await mockAgent(page, { code: SERVICE, events: FULL_RUN, upTo: 28, onStart: (body) => { started = body } })
  await furnish(page, SERVICE)
  await expect(build(page)).toBeEnabled()
  await build(page).click()

  // The stage takes the desk; the strip lies along its foot and the stream stops after the sketched workflow.
  await expect(page.locator('.stage')).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Xong:' })).toHaveText('Xong: Phác quy trình')
  expect(started).toEqual({ prompt: 'Dựng thủ tục từ các tệp này', files: [{ id: 'file-1' }, { id: 'file-2' }] })
  expect(agent.calls.files.map((f) => `${f.name} ${f.label}`)).toEqual(['to-khai-mau.docx to-khai', 'qt-cap-ban-sao.docx quy-trinh'])
  await expect.poll(() => new URL(page.url()).searchParams.get('ma')).toBe(SERVICE)
  await expect(jobState(page, 'Tra mã thủ tục')).toHaveText('Xong')
  await expect(jobState(page, 'Phác quy trình')).toHaveText('Xong')
  await expectStripAtFoot(page)

  // The run ends: the stage gives way to the cover of the procedure with its four tabs and the strip folded to one line.
  agent.serve(Infinity)
  await expect(page.getByRole('tablist', { name: 'Các phần của thủ tục' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Cấp Giấy xác nhận tình trạng hôn nhân', level: 2 })).toBeVisible()
  await expect(strip(page).locator('.job-sum')).toHaveText(/^✓ \d+ việc · /)
  await page.waitForTimeout(3000)
  expect(agent.writes).toEqual([])
})

test('a code outside the catalogue asks the name and the place', async ({ page }) => {
  const code = '9.000001'
  let started
  const agent = await mockAgent(page, { code, lookup: 'missing', events: [began()], onStart: (body) => { started = body } })
  await furnish(page, code, [FORM])
  await expect(page.getByText('Mã này chưa có trong danh mục quốc gia. Bạn vẫn dựng được: nhập tên và nơi nộp.')).toBeVisible()
  await expect(build(page)).toBeDisabled()
  await page.getByLabel('Tên thủ tục').fill('Thủ tục ngoài danh mục kiểm thử')
  await page.getByRole('button', { name: 'Bất kỳ đâu', exact: true }).click()
  await expect(build(page)).toBeEnabled()
  await build(page).click()
  await expect.poll(() => started).toMatchObject({ name: 'Thủ tục ngoài danh mục kiểm thử', jurisdiction: 'bat-ky' })
  expect(agent.writes).toEqual([])
})

test('a code that cannot be looked up offers Thử lại and keeps «Dựng» shut', async ({ page }) => {
  await mockAgent(page, { code: SERVICE })
  let fail = true
  await page.route(`**/designer/lookup/${SERVICE}`, (route) => (fail ? route.fulfill({ status: 500, json: { message: 'Máy chủ bận.' } }) : route.fallback()))
  await furnish(page, SERVICE, [FORM])
  await expect(page.getByText('Chưa tra được mã, bạn thử lại.', { exact: false }).first()).toBeVisible()
  await expect(build(page)).toBeDisabled()
  fail = false
  await page.getByRole('button', { name: 'Thử lại' }).click()
  await expect(build(page)).toBeEnabled()
})

test('a failed step offers Thử lại on the cover and the retry reopens the stream', async ({ page }) => {
  const failed = [
    began(),
    start(2, 'de_xuat_quy_tac'),
    ev(3, 'step.error', { step: 'de_xuat_quy_tac', code: 'llm', message: 'Mô hình chưa dùng được.', hint: 'Bấm «Thử lại» để làm lại việc này.' }),
    ev(4, 'run.error', { code: 'llm', message: 'Mô hình chưa dùng được.' }),
  ]
  const agent = await mockAgent(page, { code: OTHER, runs: [runRow('loi')], events: failed })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  const fails = strip(page).locator('.job-fails')
  await expect(fails).toContainText('Lỗi: Đề xuất quy tắc')
  // The red tab of the part it was for carries a dot.
  await strip(page).getByRole('button', { name: 'Thử lại: Đề xuất quy tắc' }).click()
  await expect.poll(() => agent.calls.commands).toEqual([{ name: 'retry', body: { step: 'de_xuat_quy_tac' } }])
  await expect.poll(() => agent.calls.streams.length).toBeGreaterThan(1)
  expect(agent.calls.streams.at(-1)).toBe(4)
  agent.add([start(5, 'de_xuat_quy_tac'), done(6, 'de_xuat_quy_tac', 'Đề xuất 4 quy tắc từ 2 Điều luật.'), ev(7, 'run.done', { todo: [] })])
  await expect(strip(page).locator('.job-sum')).toHaveText(/^✓ 1 việc · /)
  await expect(strip(page).getByRole('button', { name: /^Thử lại/ })).toHaveCount(0)
})

test('an ask card waits for the officer', async ({ page }) => {
  const asked = [
    began(),
    ev(2, 'ask', { id: 'da-co', question: 'Thủ tục đã có một phần. Bạn muốn làm gì?', choices: [{ id: 'thieu', label: 'Làm phần còn thiếu' }, { id: 'lai', label: 'Làm lại tất cả' }] }),
  ]
  const agent = await mockAgent(page, { code: OTHER, runs: [runRow('cho')], events: asked })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  const ask = page.locator('.stage-ask')
  await expect(ask.getByRole('button')).toHaveText(['Làm phần còn thiếu', 'Làm lại tất cả'])
  await expect(page.getByText('Trợ lý đang chờ bạn', { exact: true })).toBeVisible()
  await ask.getByRole('button', { name: 'Làm phần còn thiếu' }).click()
  await expect.poll(() => agent.calls.commands).toEqual([{ name: 'answer', body: { choice: 'thieu' } }])
  agent.add([ev(3, 'answer', { id: 'da-co', choice: 'thieu' }), ev(4, 'run.done', { todo: [] })])
  await expect(page.getByRole('tablist', { name: 'Các phần của thủ tục' })).toBeVisible()
  await expect(page.getByText('Trợ lý đang chờ bạn', { exact: true })).toHaveCount(0)
})

// The status region stays on the stage while a drawer is open: a question of the run is still told.
test('a question of the run is told while a drawer is open', async ({ page }) => {
  const events = [
    began(), start(2, 'phac_quy_trinh'), done(3, 'phac_quy_trinh', 'Đã phác 7 bước.'),
    ev(4, 'ask', { id: 'mode', question: 'Thủ tục đã có quy trình. Bạn muốn làm gì?', choices: [{ id: 'full', label: 'Phác lại từ đầu' }] }),
  ]
  const agent = await mockAgent(page, { code: OTHER, runs: [runRow('chay')], events, upTo: 3 })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(jobState(page, 'Phác quy trình')).toHaveText('Xong')
  await openChat(page)
  agent.serve(4)
  await expect(page.getByRole('status').filter({ hasText: 'Trợ lý đang chờ bạn:' })).toHaveText('Trợ lý đang chờ bạn: Thủ tục đã có quy trình. Bạn muốn làm gì?')
})

test('a reload in the middle of a run shows the same jobs', async ({ page }) => {
  const half = [began(), start(2, 'tra_ma_thu_tuc'), done(3, 'tra_ma_thu_tuc', 'Thủ tục này đã có trong hệ thống.'), start(4, 'doc_to_khai')]
  await mockAgent(page, { code: OTHER, runs: [runRow('chay')], events: half })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  const titles = page.locator('.job-link .job-title')
  const states = page.locator('.job-link .job-state')
  await expect(titles).toHaveText(['Tra mã thủ tục', 'Đọc mẫu tờ khai'])
  await expect(states).toHaveText(['Xong', 'Đang chạy…'])
  await page.reload()
  await expect(titles).toHaveText(['Tra mã thủ tục', 'Đọc mẫu tờ khai'])
  await expect(states).toHaveText(['Xong', 'Đang chạy…'])
})

// Each message holds visually hidden words. A long talk scrolls inside the chat drawer: none of it may make the page taller than the shell.
test('a long run keeps the page as tall as the shell', async ({ page }) => {
  const sentence = 'Tôi đã đọc xong phần này của thủ tục và ghi lại những gì cần rà, bạn xem từng thẻ ở dưới rồi mở phần tương ứng để sửa.'
  const long = [began(), ...Array.from({ length: 30 }, (_, i) => say(i + 2, 'bat-dau', `${i + 1}. ${sentence}`)), ev(32, 'run.done', { todo: [] })]
  await mockAgent(page, { code: OTHER, runs: [runRow('xong')], events: long })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await openChat(page)
  await expect(chatOf(page).locator('.ag-msg')).toHaveCount(30)
  const { doc, shell } = await page.evaluate(() => ({
    doc: document.documentElement.scrollHeight,
    shell: Math.ceil(document.querySelector('.so-shell-main').getBoundingClientRect().bottom + window.scrollY),
  }))
  expect(doc).toBeLessThanOrEqual(shell + 1)
})

test('«Nhắn trợ lý» opens the chat in a drawer and Escape gives the focus back', async ({ page }) => {
  const sketched = [began(), start(2, 'phac_quy_trinh'), done(3, 'phac_quy_trinh', 'Đã phác 7 bước.'), ev(4, 'run.done', { todo: [] })]
  await mockAgent(page, { code: OTHER, runs: [runRow('xong')], events: sketched })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(messageBox(page)).toBeHidden()
  const opener = chatButton(page)
  await opener.click()
  await expect(messageBox(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(messageBox(page)).toBeHidden()
  await expect(opener).toBeFocused()
})

test('a 409 on «Dựng» says a run is going and where to open it', async ({ page }) => {
  await mockAgent(page, { code: SERVICE, events: [began()], onStart: () => ({ status: 409, json: { message: BUSY } }) })
  await furnish(page, SERVICE, [FORM])
  await expect(build(page)).toBeEnabled()
  await build(page).click()
  await expect(page.getByRole('alert').filter({ hasText: BUSY })).toContainText('Bạn mở lượt đó từ danh sách thủ tục.')
  await expect(build(page)).toBeEnabled()
})

// While a run goes only the stage is drawn: no part is read for it but the chart the run is drawing. The parts are read when the
// cover takes the desk again.
test('a part is read only when its own step ends and the cover opens', async ({ page }) => {
  const events = [
    began(), start(2, 'phac_quy_trinh'), start(3, 'de_xuat_quy_tac'),
    done(4, 'phac_quy_trinh', 'Đã phác 7 bước.'),
    ev(5, 'step.progress', { step: 'de_xuat_quy_tac', text: 'Đang đề xuất quy tắc' }),
    done(6, 'de_xuat_quy_tac', 'Đề xuất 4 quy tắc từ 2 Điều luật.'),
    ev(7, 'run.done', { todo: [] }),
  ]
  const reads = { workflow: 0, rules: 0, suggestions: 0 }
  const paths = { [`/api/designer/services/${OTHER}/workflow`]: 'workflow', [`/api/rules/${OTHER}`]: 'rules', [`/api/rules/${OTHER}/suggestions`]: 'suggestions' }
  page.on('request', (r) => {
    const part = r.method() === 'GET' && paths[new URL(r.url()).pathname]
    if (part) reads[part] += 1
  })
  const agent = await mockAgent(page, { code: OTHER, runs: [runRow('chay')], events, upTo: 3 })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(jobState(page, 'Đề xuất quy tắc')).toHaveText('Đang chạy…')
  await page.waitForTimeout(1000)
  const parts = () => reads.rules + reads.suggestions
  const opened = parts() // whatever the page read on opening: the steps below add nothing to it
  agent.serve(4)
  await expect.poll(() => reads.workflow).toBeGreaterThan(0)
  await page.waitForTimeout(1000)
  const chart = reads.workflow
  agent.serve(5)
  await expect(page.locator('.job-link').filter({ hasText: 'Đề xuất quy tắc' })).toBeVisible()
  await page.waitForTimeout(1000)
  expect(reads.workflow, 'a progress line reads nothing').toBe(chart)
  expect(parts(), 'the rules are not read for a step of the chart or a progress line').toBe(opened)
  agent.serve(Infinity)
  await expect(page.getByRole('tablist', { name: 'Các phần của thủ tục' })).toBeVisible()
  await expect.poll(parts).toBeGreaterThan(opened)
})

// A run still going brings all its finished steps at once when it is opened: the page reads the procedure and its check
// again for that burst a few times, not once for each step.
test('the steps a running run replays at once cost a few reads, not one each', async ({ page }) => {
  const reads = { list: 0, check: 0 }
  page.on('request', (r) => {
    if (r.method() !== 'GET') return
    const { pathname } = new URL(r.url())
    if (pathname === '/api/designer/services') reads.list += 1
    if (pathname === `/api/designer/services/${SERVICE}/check`) reads.check += 1
  })
  await mockAgent(page, { code: SERVICE, runs: [runRow('chay')], events: FULL_RUN.slice(0, -1) })
  await page.goto(`/thiet-ke?ma=${SERVICE}`)
  await expect(jobState(page, 'Kiểm gói trước khi trình')).toHaveText('Xong')
  await page.waitForTimeout(3000)
  // One list on opening, then at most one read in flight and one after it; one check on opening, then one for the burst,
  // which may wait behind the first.
  expect(reads.list).toBeLessThanOrEqual(3)
  expect(reads.check).toBeLessThanOrEqual(3)
})

// What a failed read-back was for is still unread: a retry that left it out would take the server's copy as saved, and the
// next autosave would write the old values over what the assistant wrote. The run ends before the form is touched, so the
// cover is open when its steps are read back.
test('a failed read-back is read again by «Thử lại», and the next save carries what the assistant wrote', async ({ page }) => {
  const written = 'Tên thủ tục trợ lý vừa ghi (kiểm thử đọc lại)'
  const events = [
    began(), start(2, 'tra_ma_thu_tuc'),
    done(3, 'tra_ma_thu_tuc', 'Thủ tục này đã có trong hệ thống, giữ nguyên nội dung đang có.', { source: 'row' }),
    ev(4, 'run.done', { todo: [] }),
  ]
  const agent = await mockAgent(page, { code: OTHER, runs: [runRow('chay')], events, upTo: 2 })
  // The first list read opens the page; the one the step fires fails; the one after it holds what was written.
  let reads = 0
  await page.route((url) => url.pathname === '/api/designer/services', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    reads += 1
    if (reads === 1) return route.fallback()
    if (reads === 2) return route.fulfill({ status: 500, json: { message: 'Máy chủ đang bận.' } })
    const response = await route.fetch()
    const rows = (await response.json()).map((row) => (row.code === OTHER ? { ...row, draft: { ...(row.draft ?? row.jsonld), name: written } } : row))
    return route.fulfill({ response, json: rows })
  })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(page.locator('.stage')).toBeVisible()
  agent.serve(Infinity)
  // The run ends on the stage; the cover that takes its place still says what could not be read back.
  const unread = page.getByRole('alert').filter({ hasText: 'Chưa đọc lại được phần trợ lý vừa ghi' })
  await expect(unread).toContainText('Máy chủ đang bận.')
  await openInfo(page)
  const name = page.getByRole('textbox', { name: /^Tên thủ tục/ })
  const fee = page.getByRole('spinbutton', { name: /^Lệ phí/ })
  await expect(name).not.toHaveValue('')
  await expect(fee).not.toHaveValue('')
  const before = await name.inputValue()
  expect(before).not.toBe(written)
  const typed = String(Number(await fee.inputValue()) + 1)
  await expect(name).toHaveValue(before)

  // Listened for from before the retry: a page that took the server's copy as saved would write at once.
  const save = page.waitForRequest((r) => r.method() === 'PUT' && new URL(r.url()).pathname === `/api/designer/services/${OTHER}`)
  const readBack = page.waitForResponse((r) => r.request().method() === 'GET' && new URL(r.url()).pathname === '/api/designer/services')
  await unread.getByRole('button', { name: 'Thử lại' }).click()
  await readBack
  await fee.fill(typed)
  const body = (await save).postDataJSON()
  expect(body.name).toBe(written)
  expect(String(body.offers.price)).toBe(typed)
  await expect(name).toHaveValue(written)
})

// A run that drew the chart and then failed at the rules: its own officer would be offered «Thử lại».
const FAILED_RUN = [
  began(), start(2, 'phac_quy_trinh'), done(3, 'phac_quy_trinh', 'Đã phác 7 bước.'), start(4, 'de_xuat_quy_tac'),
  ev(5, 'step.error', { step: 'de_xuat_quy_tac', code: 'llm', message: 'Mô hình chưa dùng được.', hint: 'Bấm «Thử lại» để làm lại việc này.' }),
  ev(6, 'run.error', { code: 'llm', message: 'Mô hình chưa dùng được.' }),
]

test('older runs stand above as fold lines in the chat', async ({ page }) => {
  const before = { id: 'run-0', created_by: 'chuyenvien.an', status: 'xong', started_at: '2026-11-24T02:05:00.000Z' }
  // Ended well with a failed step and things left: shown as the run on show, it would offer «Thử lại», «Rà …» and the links.
  const events = [...FAILED_RUN.slice(0, -1), ev(6, 'run.done', { todo: TODO })]
  const sketched = [began(), start(2, 'tra_ma_thu_tuc'), done(3, 'tra_ma_thu_tuc', 'Thủ tục này đã có trong hệ thống.'), ev(4, 'run.done', { todo: [] })]
  const agent = await mockAgent(page, { code: OTHER, runs: [runRow('xong'), before], events: sketched })
  let reads = 0
  await page.route('**/designer/agent/runs/run-0/events*', (route) => {
    reads += 1
    const body = events.map((e) => `id: ${e.seq}\nevent: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('')
    return route.fulfill({ contentType: 'text/event-stream', body })
  })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await openChat(page)
  const chat = chatOf(page)
  await expect(toolState(page, 'Tra mã thủ tục')).toHaveText('Xong')
  const fold = chat.locator('.ag-earlier')
  await expect(fold).toHaveCount(1)
  const line = fold.locator('> summary')
  await expect(line).toHaveText(/24\/11\/2026.* · chuyenvien\.an · Xong$/)
  // It stands above the run on show, and is not read before it is opened.
  await expect(chat.getByRole('log').locator('> :first-child')).toHaveClass('ag-earlier')
  expect(reads).toBe(0)
  const streams = agent.calls.streams.length

  await line.click()
  await expect(fold.locator('.ag-tool-title')).toHaveText(['Phác quy trình', 'Đề xuất quy tắc'])
  await expect(fold.locator('.ag-tool-state')).toHaveText(['Xong', 'Lỗi'])
  await expect(fold.getByText(TODO[0].message)).toBeVisible()
  // The two rows of the cards are its only buttons.
  await expect(fold.locator('button')).toHaveCount(2)
  const row = fold.locator('.ag-tool-row').first()
  await row.click()
  await expect(row).toHaveAttribute('aria-expanded', 'true')

  await line.click()
  await line.click()
  await expect(fold.locator('.ag-tool-title')).toHaveCount(2)
  expect(reads).toBe(1)
  expect(agent.calls.streams.length).toBe(streams)
  expect(agent.calls.commands).toEqual([])
  expect(agent.writes).toEqual([])
})

// The run on show is the newest of anyone: the officer's own run that waits behind it is one press away.
test("the officer's own waiting run behind another officer's newer one opens from its fold line", async ({ page }) => {
  const mineWaiting = { id: 'run-0', created_by: 'chuyenvien.an', status: 'cho', started_at: '2026-11-25T02:05:00.000Z' }
  const other = { ...runRow('xong'), created_by: 'chuyenvien.khac' }
  const sketched = [began(), start(2, 'tra_ma_thu_tuc'), done(3, 'tra_ma_thu_tuc', 'Thủ tục này đã có trong hệ thống.'), ev(4, 'run.done', { todo: [] })]
  const asked = [
    began(),
    ev(2, 'ask', { id: 'mode', question: 'Thủ tục đã có quy trình. Bạn muốn làm gì?', choices: [{ id: 'full', label: 'Phác lại từ đầu' }, { id: 'missing', label: 'Làm phần còn thiếu' }] }),
  ]
  const agent = await mockAgent(page, { code: OTHER, runs: [other, mineWaiting], events: sketched })
  await page.route('**/designer/agent/runs/run-0/events*', (route) => {
    const after = Number(route.request().headers()['last-event-id'] ?? 0)
    const body = asked.filter((e) => e.seq > after).map((e) => `id: ${e.seq}\nevent: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('')
    return route.fulfill({ contentType: 'text/event-stream', body })
  })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await openChat(page)
  const chat = chatOf(page)
  await expect(toolState(page, 'Tra mã thủ tục')).toHaveText('Xong')
  await expect(chat.locator('.ag-earlier > summary')).toHaveText(/chuyenvien\.an · Chờ bạn$/)
  await chat.getByRole('button', { name: /^Mở lượt này/ }).click()
  // The run now on show waits for its officer, so the stage takes the desk and asks.
  const ask = page.locator('.stage-ask')
  await expect(ask.getByRole('button')).toHaveText(['Phác lại từ đầu', 'Làm phần còn thiếu'])
  expect(agent.calls.commands).toEqual([])
})

test("another officer's run has no controls", async ({ page }) => {
  const other = { ...runRow('loi'), created_by: 'chuyenvien.khac' }
  const agent = await mockAgent(page, { code: OTHER, runs: [other], events: FAILED_RUN })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(strip(page).locator('.job-fails')).toContainText('Lỗi: Đề xuất quy tắc')
  await expect(page.getByRole('button', { name: /^Thử lại/ })).toHaveCount(0)
  await openChat(page)
  const chat = chatOf(page)
  const closed = chat.locator('.ag-closed')
  await expect(closed.getByText('Đây là lượt của chuyenvien.khac. Muốn nhờ trợ lý làm hay sửa, bạn bắt đầu lượt của bạn.')).toBeVisible()
  await expect(chat.getByRole('button', { name: 'Thử lại' })).toHaveCount(0)
  await expect(chat.getByText('Bấm «Thử lại» để làm lại việc này.')).toHaveCount(0)
  await expect(chat.getByRole('button', { name: 'Dừng' })).toHaveCount(0)
  await expect(messageBox(page)).toHaveCount(0)
  await closed.getByRole('button', { name: 'Lượt mới' }).click()
  await expect(messageBox(page)).toBeFocused()
  expect(agent.calls.commands).toEqual([])
})

// The stream ends at the question, and only its own officer can answer it: the page of anyone else reads the run again now and
// then (every 10 s), so it sees the run move on without a reload.
test("another officer's waiting run holds nothing: the cover shows and moves on without a reload", async ({ page }) => {
  const asked = [
    began(),
    ev(2, 'ask', { id: 'mode', question: 'Thủ tục đã có quy trình. Bạn muốn làm gì?', choices: [{ id: 'full', label: 'Phác lại từ đầu' }, { id: 'missing', label: 'Làm phần còn thiếu' }] }),
  ]
  const agent = await mockAgent(page, { code: OTHER, runs: [{ ...runRow('cho'), created_by: 'chuyenvien.khac' }], events: asked })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(page.getByRole('tablist', { name: 'Các phần của thủ tục' })).toBeVisible()
  await expect(page.locator('.stage')).toHaveCount(0)
  await expect(page.locator('.job-strip[data-collapsed] .job-say')).toHaveText('Trợ lý đang chờ chuyenvien.khac trả lời')
  await expect(page.getByRole('button', { name: 'Dừng' })).toHaveCount(0)
  agent.add([ev(3, 'answer', { id: 'mode', choice: 'missing' }), ev(4, 'run.done', { todo: [] })])
  // Read again from the question on, not from the first event.
  await expect.poll(() => agent.calls.streams, { timeout: 20000 }).toContain(2)
  await expect(page.getByText('Trợ lý đang chờ chuyenvien.khac trả lời')).toHaveCount(0)
  expect(agent.calls.commands).toEqual([])
})

test('the officer can stop a run that waits for an answer', async ({ page }) => {
  const asked = [began(), ev(2, 'ask', { id: 'da-co', question: 'Bạn muốn làm gì?', choices: [{ id: 'thieu', label: 'Làm phần còn thiếu' }] })]
  const agent = await mockAgent(page, { code: OTHER, runs: [runRow('cho')], events: asked })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(page.locator('.stage-ask')).toBeVisible()
  await strip(page).getByRole('button', { name: 'Dừng' }).click()
  await expect.poll(() => agent.calls.commands.map((c) => c.name)).toEqual(['cancel'])
})

test('the chat stays open when a message turns the cover into the stage, and the end of the run is told', async ({ page }) => {
  const agent = await mockAgent(page, { code: OTHER, runs: [runRow('xong')], events: RUN_25_11 })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await openChat(page)
  await send(page, REVISE_ASK)
  await expect.poll(() => agent.calls.commands.length).toBe(1)
  agent.add(REVISE_25_11)
  await expect(page.getByRole('tablist', { name: 'Các phần của thủ tục' })).toBeVisible()
  await expect(chatOf(page)).toBeVisible()
  // The status region outlives the change of mode, so it is still in the page after the run ended.
  await expect(page.getByRole('status').filter({ hasText: /trước khi trình/ }).first()).toBeAttached()
  // The focus stays in the chat that is open, not on the page body and not lost to the cover.
  await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')))).toBe(true)
})

test('«← Danh sách thủ tục» takes the stage back to the list', async ({ page }) => {
  await mockAgent(page, { code: OTHER, runs: [runRow('chay')], events: [began(), start(2, 'tra_ma_thu_tuc')] })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(page.locator('.stage')).toBeVisible()
  await page.getByRole('button', { name: '← Danh sách thủ tục' }).click()
  await expect(page.getByRole('button', { name: 'Thêm thủ tục', exact: true })).toBeVisible()
})

test('a link to a procedure the province does not have opens the empty desk with its code', async ({ page }) => {
  const missing = '9.999999'
  await mockAgent(page, { code: missing, events: [], lookup: 'missing' })
  await page.goto(`/thiet-ke?ma=${missing}`)
  await expect(page.locator('#desk-code')).toHaveValue(missing)
})

test('«← Danh sách thủ tục» on the empty desk asks before it drops what was typed', async ({ page }) => {
  await mockAgent(page, { code: SERVICE, events: [] })
  await page.goto('/thiet-ke')
  await page.getByRole('button', { name: 'Thêm thủ tục', exact: true }).click()
  await page.getByLabel('Mã thủ tục').fill(SERVICE)
  await page.getByRole('button', { name: '← Danh sách thủ tục' }).click()
  const keep = page.getByRole('button', { name: 'Tiếp tục sửa' })
  await expect(keep).toBeVisible()
  await keep.click()
  await expect(page.getByLabel('Mã thủ tục')).toHaveValue(SERVICE)
  await page.getByRole('button', { name: '← Danh sách thủ tục' }).click()
  await page.getByRole('button', { name: 'Bỏ thay đổi' }).click()
  await expect(page.getByRole('button', { name: 'Thêm thủ tục', exact: true })).toBeVisible()
})

// The same run with what the trace shows of the sketch: its skill and how long it took.
const SKETCH_SKILL = 'phac-quy-trinh-qd3424'
const TRACED_RUN = FULL_RUN.map((event) => {
  if (event.data.step !== 'phac_quy_trinh') return event
  if (event.type === 'step.start') return { ...event, data: { ...event.data, skills: [{ name: SKETCH_SKILL, sha256: null }] } }
  return event.type === 'step.done' ? { ...event, data: { ...event.data, ms: 16521 } } : event
})

test('the trace shows the waterfall and the details of a step', async ({ page }) => {
  await mockAgent(page, { code: SERVICE, runs: [runRow('xong')], events: TRACED_RUN })
  await page.goto(`/thiet-ke?ma=${SERVICE}`)

  await strip(page).getByRole('button', { name: 'Xem dấu vết' }).click()

  const trace = page.getByRole('dialog', { name: 'Dấu vết' })
  await expect(trace).toBeVisible()
  const detail = trace.getByRole('region', { name: 'Chi tiết việc đang chọn' })
  await expect(trace.locator('.ag-row')).toHaveCount(10)
  await trace.locator('.ag-row').filter({ hasText: 'Phác quy trình' }).click()
  await expect(detail.getByText(SKETCH_SKILL)).toBeVisible()
  await expect(detail.getByText('16,5 s')).toBeVisible()
  await trace.locator('.ag-row[aria-current]').press('ArrowDown')
  await expect(detail.getByRole('heading', { level: 3 })).toHaveText('Đề xuất quy tắc')
  await expect(trace.locator('.ag-row[aria-current]')).toBeFocused()
})

// The real run of 25/11 and the sentence that revised it. The workflow route gives the chart as it was until the message is
// sent, then the revised one, with the status the chart draws and no card compares.
const REVISE_ASK = REVISE_25_11[0].data.prompt
const reviseWith = (data) => REVISE_25_11.map((e) => (e.type === 'step.done' && e.data.step === 'sua_quy_trinh' ? { ...e, data: { ...e.data, data: { ...e.data.data, ...data } } } : e))
async function revise(page, events = REVISE_25_11) {
  const agent = await mockAgent(page, { code: OTHER, runs: [runRow('xong')], events: RUN_25_11 })
  await page.route(`**/designer/services/${OTHER}/workflow`, (route) => {
    const steps = (agent.calls.commands.length ? S8 : S7end).map((s) => ({ ...s, status: 'ai' }))
    const draft = { id: '00000000-0000-4000-8000-00000000e2e8', status: 'nhap', body: { prompt: '', sources: [], lanes: [], steps } }
    return route.fulfill({ json: { approved: null, approvedAt: null, draft } })
  })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await openChat(page)
  await expect(chatOf(page).locator('.ag-end')).toBeVisible()
  await send(page, REVISE_ASK)
  await expect.poll(() => agent.calls.commands).toEqual([{ name: 'messages', body: { prompt: REVISE_ASK } }])
  // The revision runs on the stage; when it ends the cover is back and the chat is still open for its cards.
  agent.add(events)
  await expect(page.getByRole('tablist', { name: 'Các phần của thủ tục' })).toBeVisible()
  await expect(chatOf(page)).toBeVisible()
  return toolCard(page, 'Sửa quy trình theo yêu cầu')
}
const chartOf = (page) => page.getByRole('region', { name: 'Biểu đồ quy trình' })

test('a revise card lists what changed', async ({ page }) => {
  const revised = await revise(page)
  await expect(revised.getByRole('listitem')).toHaveText(['Thêm: Lãnh đạo ký duyệt', 'Không đổi: 7 bước'])
  await expect(revised.getByText('Thấy chưa đúng ý? Nhắn lại, mỗi lần một yêu cầu.')).toBeVisible()
  // The second structure check still finds an error: its card says it and leads to the chart.
  const checked = toolCard(page, 'Kiểm lại cấu trúc quy trình').last()
  await expect(checked.getByRole('listitem')).toHaveText(['Bước «Lãnh đạo ký duyệt» không tới được từ bước bắt đầu.'])
  await checked.getByRole('button', { name: 'Rà Quy trình' }).click()
  await page.keyboard.press('Escape')

  const added = chartOf(page).locator('g.wf-node[data-id="b8"]')
  await expect(added).toHaveClass(/wf-glow/)
  await expect(chartOf(page).locator('g.wf-glow')).toHaveCount(1)
  await added.click()
  await page.getByRole('button', { name: 'Giữ', exact: true }).click()
  await expect(added).not.toHaveClass(/wf-glow/)
})

test('a revise card says what could not be done, and a reload drops the marks', async ({ page }) => {
  const refused = 'Bước «Trả kết quả» đã được giữ, không sửa hoặc bỏ được.'
  const revised = await revise(page, reviseWith({ refused: [refused] }))
  await expect(revised.getByRole('listitem')).toHaveText(['Thêm: Lãnh đạo ký duyệt', 'Không đổi: 7 bước', `Không làm được: ${refused}`])
  await revised.getByRole('button', { name: 'Rà Quy trình' }).click()
  await page.keyboard.press('Escape')
  await expect(chartOf(page).locator('g.wf-glow')).toHaveCount(1)
  await page.reload()
  await expect(chartOf(page).locator('g.wf-node[data-id="b8"]')).toBeVisible()
  await expect(chartOf(page).locator('g.wf-glow')).toHaveCount(0)
})

test('the tools fold lists the twelve tools', async ({ page }) => {
  await mockAgent(page, { code: SERVICE })
  await page.goto(`/thiet-ke?ma=${SERVICE}`)

  await openChat(page)
  await chatOf(page).getByRole('button', { name: '12 công cụ' }).click()

  const fold = chatOf(page).getByRole('group', { name: 'Công cụ và kỹ năng của trợ lý' })
  const listed = fold.getByRole('list', { name: 'Công cụ', exact: true }).getByRole('listitem')
  await expect(listed).toHaveCount(12)
  await expect(listed.getByText('Ghi bản nháp', { exact: true }).first()).toBeVisible()
  await fold.getByRole('button', { name: SKETCH_SKILL }).click()
  await expect(fold.locator('.ag-skill-body')).not.toBeEmpty()
})

// Under 1100px the stage is one column and the tabs of the cover are one row that scrolls sideways, with buttons to move it.
test.describe('on one column', () => {
  test.use({ viewport: { width: 1000, height: 900 } })

  test('the stage is one column and the tabs of the cover scroll sideways', async ({ page }) => {
    const agent = await mockAgent(page, { code: OTHER, runs: [runRow('chay')], events: FULL_RUN.slice(0, 12), upTo: 17 })
    await page.goto(`/thiet-ke?ma=${OTHER}`)
    await expect(page.locator('.stage')).toBeVisible()
    const columns = await page.locator('.stage-main').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)
    expect(columns).toBe(1)
    agent.add([ev(46, 'run.done', { todo: [] })])
    agent.serve(Infinity)
    await expect(page.getByRole('tablist', { name: 'Các phần của thủ tục' })).toBeVisible()
    const tabs = page.locator('.cv-tabs')
    expect(await tabs.evaluate((el) => getComputedStyle(el).overflowX)).toMatch(/auto|scroll/)
  })
})

// Step 6 «Chạy thử» against mocked trial routes: the server's run is played from fixed answers, so no Flowable instance or model is
// needed here (scripts/e2e.sh runs a real one). The workflow has an AI step and a gate with two branches.
const TRIAL_ID = '00000000-0000-4000-8000-00000000e2e6'
const TRIAL_HASH = 'e'.repeat(64)
const TRIAL_LUONG = {
  lanes: [{ id: 'mot-cua', name: 'Bộ phận một cửa', color: 0 }, { id: 'tro-ly-ai', name: 'Trợ lý AI', color: 6 }, { id: 'lanh-dao', name: 'Lãnh đạo phòng', color: 1 }],
  steps: [
    { id: 't1', kind: 'start', title: 'Tiếp nhận hồ sơ', lane: 'mot-cua', next: [{ to: 't2' }] },
    { id: 't2', kind: 'task', title: 'Kiểm tra thành phần hồ sơ', lane: 'mot-cua', time: { text: null, hours: 2, days: null }, next: [{ to: 't3' }] },
    { id: 't3', kind: 'ai', does: 'doc-giay', title: 'Đọc giấy tờ', lane: 'tro-ly-ai', next: [{ to: 't4' }] },
    { id: 't4', kind: 'gate', title: 'Xác nhận kết quả đọc', lane: 'lanh-dao', time: { text: null, hours: 1, days: null }, next: [{ to: 't5', label: 'Đạt' }, { to: 't6', label: 'Chưa đạt: trả bổ sung' }] },
    { id: 't5', kind: 'end', title: 'Trả kết quả', lane: 'mot-cua', next: [] },
    { id: 't6', kind: 'end', title: 'Trả hồ sơ bổ sung', lane: 'mot-cua', next: [] },
  ].map((s) => ({ time: NO_TIME, src: NO_SRC, status: 'kept', ...s })),
}
const TRIAL_LOG = [
  { stepId: 't1', kind: 'start', hours: 0, text: 'Tiếp nhận hồ sơ thử', ok: true },
  { stepId: 't2', kind: 'task', hours: 2, text: 'Kiểm tra thành phần hồ sơ', ok: true },
  { stepId: 't3', kind: 'ai', hours: 2, text: 'Đọc được 2 giấy tờ\nCăn cước: đã nhận ra\nGiấy khai sinh: đã nhận ra', ok: true, minutes: 0.5 },
]
const TRIAL_END = [
  { stepId: 't4', kind: 'gate', hours: 3, text: 'Chọn nhánh «Đạt»', ok: true, to: 't5' },
  { stepId: 't5', kind: 'end', hours: 3, text: 'Trả kết quả', ok: true },
]

// The run waits at the gate until a branch is chosen, then ends on it. `calls` records what the page sent.
async function mockTrial(page, { code, runBy }) {
  const calls = { started: [], chosen: [], latest: [] }
  let phase = 'none' // none, gate, done
  const answer = () => ({
    id: TRIAL_ID, ref: code, luongHash: TRIAL_HASH, runBy,
    status: phase === 'done' ? 'xong' : 'dang-chay',
    state: phase === 'done'
      ? { busy: false, at: 't5', waiting: null, hours: 3, log: [...TRIAL_LOG, ...TRIAL_END] }
      : { busy: false, at: 't4', waiting: { stepId: 't4', kind: 'gate', role: 'Lãnh đạo phòng', branches: [{ to: 't5', label: 'Đạt' }, { to: 't6', label: 'Chưa đạt: trả bổ sung' }] }, hours: 2, log: TRIAL_LOG },
    result: phase === 'done' ? { hours: 3, aiSteps: 1, aiMinutes: 0.5, slowest: { stepId: 't2', hours: 2 }, overdueFrom: null, deadlineHours: 40, gates: 1 } : null,
  })
  const path = (p) => new RegExp(`/api/designer/${p}(\\?.*)?$`)
  await page.route(path(`services/${code}/trials/source`), (r) => r.fulfill({ json: { luong: TRIAL_LUONG, luongHash: TRIAL_HASH, facts: [] } }))
  await page.route(path(`services/${code}/trials/latest`), (r) => {
    calls.latest.push(new URL(r.request().url()).searchParams.get('hash'))
    return phase === 'done'
      ? r.fulfill({ json: { run: { id: TRIAL_ID, runBy, finishedAt: new Date().toISOString(), result: answer().result }, matches: true } })
      : r.fulfill({ status: 204 })
  })
  await page.route(path(`services/${code}/trials`), (r) => {
    calls.started.push(r.request().postDataJSON())
    phase = 'gate'
    return r.fulfill({ status: 202, json: { id: TRIAL_ID } })
  })
  await page.route(path(`trials/${TRIAL_ID}`), (r) => r.fulfill({ json: answer() }))
  await page.route(path(`trials/${TRIAL_ID}/choose`), (r) => {
    calls.chosen.push(r.request().postDataJSON())
    phase = 'done'
    return r.fulfill({ json: { busy: true, at: 't4', waiting: null, hours: 3, log: [...TRIAL_LOG, TRIAL_END[0]] } })
  })
  return calls
}

test('a trial run stops at the gate and ends on a branch', async ({ page }) => {
  const calls = await mockTrial(page, { code: OTHER, runBy: 'chuyenvien.an' })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  // Opens on the cover: no run of this workflow yet.
  await expect(page.locator('.xb-warn').getByText('Chưa chạy thử bản quy trình này')).toBeVisible()
  await openPart(page, 'Quy trình')
  await expect(page.locator('.cover-trial')).toContainText('Không bắt buộc, chưa chạy')
  await openPart(page, 'Chạy thử')
  await page.getByLabel('Bộ hồ sơ mẫu').selectOption({ label: 'Bộ mẫu: Căn cước, Giấy khai sinh' })
  await page.getByRole('button', { name: 'Chạy', exact: true }).click()
  await page.getByRole('group', { name: 'Tốc độ phát lại' }).getByRole('button', { name: '×5' }).click()
  await expect(page.getByRole('group', { name: 'Tốc độ phát lại' }).getByRole('button', { name: '×5' })).toHaveAttribute('aria-pressed', 'true')

  const gate = page.getByRole('region', { name: 'Xác nhận kết quả đọc' })
  await expect(gate.getByText('Bạn đóng vai Lãnh đạo phòng. Chọn nhánh để hồ sơ đi tiếp.')).toBeVisible()
  const now = page.locator('.trial g.wf-node[aria-current="step"]')
  await expect(now).toHaveAccessibleName(/^Bước 4,.*, đang ở đây$/)
  // The chart scrolls inside itself so the box the file waits at is in view.
  const inView = () => now.evaluate((node) => {
    const n = node.getBoundingClientRect()
    const v = node.closest('.wf-chart').getBoundingClientRect()
    return n.left >= v.left && n.right <= v.right && n.top >= v.top && n.bottom <= v.bottom
  })
  await expect.poll(inView).toBe(true)
  await expect(page.getByLabel('Nhật ký lượt chạy').getByRole('status')).toContainText('đang chờ')
  await gate.getByRole('button', { name: 'Đạt', exact: true }).click()

  const result = page.getByRole('region', { name: 'Kết quả chạy thử' })
  await expect(result.locator('dt')).toHaveCount(5)
  await expect(result).toContainText('3 giờ làm việc')
  await expect(result.getByRole('button', { name: 'Chạy lại' })).toBeVisible()
  expect(calls.started).toEqual([{ sample: 'hai-giay', facts: {} }])
  expect(calls.chosen).toEqual([{ branch: 't5' }])

  // The finished run is of the workflow now in the draft: the card says so and the board has no warning.
  await page.getByRole('button', { name: 'Quy trình', exact: true }).click()
  await expect(page.locator('.cover-trial')).toContainText('Đã chạy thử khớp')
  await expect(page.locator('.cover-trial')).toContainText(/Đã chạy .* bởi chuyenvien\.an$/)
  await expect(page.getByText('Chưa chạy thử bản quy trình này')).toHaveCount(0)
  expect(calls.latest.at(-1)).toBe(TRIAL_HASH)
})

test.describe('as a lanh-dao-so', () => {
  test.use({ storageState: authFile('ld') })
  test('a lanh-dao-so can run a trial', async ({ page }) => {
    await mockTrial(page, { code: OTHER, runBy: 'lanhdao.so' })
    await page.goto(`/thiet-ke?ma=${OTHER}`)
    await openPart(page, 'Chạy thử')
    await expect(page.getByRole('button', { name: 'Chạy', exact: true })).toBeEnabled()
  })

  test('the Lãnh đạo reads the run and the cover without any button that acts', async ({ page }) => {
    await mockAgent(page, { code: OTHER, runs: [runRow('loi')], events: FAILED_RUN })
    await page.goto(`/thiet-ke?ma=${OTHER}`)
    await expect(strip(page).locator('.job-fails')).toContainText('Lỗi: Đề xuất quy tắc')
    for (const name of [/^Thử lại/, 'Dừng', 'Nhắn trợ lý', 'Trình duyệt']) await expect(page.getByRole('button', { name })).toHaveCount(0)
    await expect(page.locator('#xb-todo')).toHaveCount(0)
    await expect(page.getByRole('tab')).toHaveCount(4)
  })
})

test('the cover shows four tabs, each with its state in words', async ({ page }) => {
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  const tabs = page.getByRole('tab')
  await expect(tabs).toHaveCount(4)
  const labels = ['Tờ khai', 'Giấy tờ', 'Quy trình', 'Quy tắc']
  for (const [i, label] of labels.entries()) {
    await expect(tabs.nth(i).locator('.cv-tab-name')).toHaveText(label)
    // Every state is told in words next to its icon, never by the icon or a colour alone.
    await expect(tabs.nth(i).locator('.cv-tab-state')).not.toBeEmpty()
  }
})

// The tabs are all mounted and only hidden, and the tab on show is in the address: a reload comes back to it, Back to the one before.
test('a reload on a tab comes back to it, and Back returns to the tab before', async ({ page }) => {
  await page.goto('/thiet-ke')
  await page.getByRole('list', { name: 'Các thủ tục' }).getByRole('listitem').filter({ hasText: OTHER }).getByRole('button', { name: /^Mở / }).click()
  await openPart(page, 'Quy trình')
  await expect(page).toHaveURL(/[?&]phan=quy-trinh/)
  await page.reload()
  await expect(tab(page, 'Quy trình')).toHaveAttribute('aria-selected', 'true')
  // Back over the page's own entries: the silent sign-in check of the shell sometimes leaves an entry of its hidden frame in
  // the session history after a reload (history.length grows by one, navigation.entries() does not), and page.goBack() would
  // step that one first.
  await page.evaluate(() => navigation.back().committed)
  await expect(tab(page, 'Quy trình')).toHaveAttribute('aria-selected', 'false')
  await expect(tab(page, 'Tờ khai')).toHaveAttribute('aria-selected', 'true')
})

test('Tab reaches «Dựng» and the arrows move between the tabs of the cover', async ({ page }) => {
  await mockAgent(page, { code: SERVICE, events: [began()] })
  await furnish(page, SERVICE, [FORM])
  await expect(build(page)).toBeEnabled()
  await page.getByLabel('Mã thủ tục').focus()
  let reached = false
  for (let i = 0; i < 40 && !reached; i++) {
    await page.keyboard.press('Tab')
    reached = await build(page).evaluate((el) => el === document.activeElement)
  }
  expect(reached, 'Tab arrives at «Dựng»').toBe(true)

  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await tab(page, 'Tờ khai').click()
  await page.keyboard.press('ArrowRight')
  await expect(tab(page, 'Giấy tờ')).toBeFocused()
  await expect(tab(page, 'Giấy tờ')).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(tab(page, 'Quy tắc')).toBeFocused()
  await expect(tab(page, 'Quy tắc')).toHaveAttribute('aria-selected', 'true')
})

// Under reduced motion the cells of the form land at once and the stage shows its last state; no step of the chart flies.
test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('the stage shows the cells at once', async ({ page }) => {
    const items = Array.from({ length: 10 }, (_, i) => ({ t: 'item', key: `f${i}`, kind: 'field', value: { id: `t${i}`, label: `Ô ${i + 1}`, type: 'text', required: true }, quote: `Ô ${i + 1}` }))
    const events = [began(), start(2, 'doc_to_khai'), done(3, 'doc_to_khai', 'Đã đọc 10 ô cần điền.', { items })]
    await mockAgent(page, { code: OTHER, runs: [runRow('chay')], events })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(`/thiet-ke?ma=${OTHER}`)
    const count = page.locator('.stage-count')
    await expect(count).toBeVisible() // how long the page takes to mount is not what is measured
    await expect(count).toHaveText('Đã thấy 10 ô', { timeout: 300 }) // a count-up would start below ten
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true)
  })

  test('with reduced motion the notice is there at once', async ({ page }) => {
    await noteFlights(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const sent = page.waitForResponse((r) => r.url().endsWith(`/api/designer/services/${OTHER}/submit`), { timeout: 60_000 })
    await sendFromCover(page)
    await sent
    // Counted from the server's answer: only the page's two re-reads stand between it and the notice.
    await expect(sentNotice(page)).toBeFocused({ timeout: 2_000 })
    await expect(page.locator('#xb-todo')).toHaveText('Đang chờ Lãnh đạo Sở duyệt.')
    expect(await flightsOf(page)).toEqual([])
    await clearWaiting()
  })
})

// The three screens of the desk at the two widths the design is drawn for: nothing runs past the page sideways, every button is
// 44px or more, and the job strip lies below the stage. Screenshots go to SHOTS when it is set, for a look by eye.
for (const width of [1440, 900]) {
  test(`the desk keeps its layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const shot = async (name) => {
      if (!process.env.SHOTS) return
      mkdirSync(process.env.SHOTS, { recursive: true })
      await page.screenshot({ path: join(process.env.SHOTS, `${name}-${width}.png`), fullPage: true })
    }
    const sound = async (where) => {
      const { wide, small } = await page.evaluate(() => ({
        wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        small: [...document.querySelectorAll('.btn, .icon-btn, .cv-tab, .job-open')].filter((el) => el.offsetParent && !el.closest('[hidden]')).map((el) => [el.textContent.trim().slice(0, 30) || el.getAttribute('aria-label'), Math.round(el.getBoundingClientRect().height)]).filter(([, h]) => h < 44),
      }))
      expect(wide, `${where}: nothing runs past the page sideways`).toBeLessThanOrEqual(1)
      expect(small, `${where}: buttons under 44px`).toEqual([])
    }
    const items = Array.from({ length: 5 }, (_, i) => ({ t: 'item', key: `f${i}`, kind: 'field', value: { id: `t${i}`, label: `Họ và tên ${i + 1}`, type: 'text', required: true }, quote: `Họ và tên ${i + 1}` }))
    const events = [...FULL_RUN.slice(0, 7), ...FULL_RUN.slice(7).filter((e) => e.seq !== 17), done(17, 'doc_to_khai', 'Đã đọc 5 ô cần điền trong tệp «to-khai-mau.docx».', { items })]
    const agent = await mockAgent(page, { code: SERVICE, events, upTo: 17 })
    await furnish(page, SERVICE)
    await expect(build(page)).toBeEnabled()
    await shot('ban-trong')
    await sound('empty desk')
    await build(page).click()
    await expect(page.locator('.stage')).toBeVisible()
    await expect(jobState(page, 'Đọc mẫu tờ khai')).toHaveText('Xong')
    await expect(page.locator('.stage-count')).toHaveText('Đã thấy 5 ô')
    await shot('san-khau')
    await sound('stage')
    await expectStripAtFoot(page)
    // The stage keeps the height of the strip at its end, so its last content scrolls clear of it.
    const room = await page.evaluate(() => ({ pad: parseFloat(getComputedStyle(document.querySelector('.stage')).paddingBottom), strip: document.querySelector('.job-strip').offsetHeight }))
    expect(room.pad).toBeGreaterThanOrEqual(room.strip - 1)
    await chatButton(page).click()
    await shot('san-khau-ngan-keo')
    await page.keyboard.press('Escape')
    agent.serve(Infinity)
    await expect(page.getByRole('tablist', { name: 'Các phần của thủ tục' })).toBeVisible()
    await page.waitForTimeout(500)
    await shot('bia')
    await sound('cover')
    // Under 1100px the tabs are a row that scrolls, with a button for each way it can still go; wide, nothing is hidden.
    const next = page.getByRole('button', { name: 'Tab sau' })
    const prev = page.getByRole('button', { name: 'Tab trước' })
    if (width < 1100) {
      await expect(next).toBeVisible()
      await expect(prev).toBeHidden()
      expect((await next.boundingBox()).height).toBeGreaterThanOrEqual(44)
      await next.click()
      await expect(prev).toBeVisible()
      await shot('bia-cuon')
      // By keyboard to the end of the row: the button that hides hands the focus on, so it is never lost to the page.
      await next.focus()
      for (let i = 0; i < 8 && (await next.isVisible()); i++) {
        await page.keyboard.press('Enter')
        await page.waitForTimeout(600)
        expect(await page.evaluate(() => document.activeElement === document.body), 'the focus is not lost').toBe(false)
      }
      await expect(next).toBeHidden()
      await expect(prev).toBeFocused()
    } else {
      await expect(next).toBeHidden()
      await expect(prev).toBeHidden()
    }
  })
}

// The sample uses the fixed code 2.000635, so its draft is thrown away around each test and no later run (nor main) keeps it.
test.describe('the sample', () => {
  const SAMPLE = '2.000635'
  const reset = () => staffApi('cv', `/designer/services/${SAMPLE}/reset`, { method: 'POST' }).catch((e) => { if (!/HTTP 404/.test(e.message)) throw e })
  const draftOf = async () => (await staffApi('cv', '/designer/services')).find((r) => r.code === SAMPLE)?.draft
  const sampleButton = (page) => page.getByRole('button', { name: 'Thử với tài liệu mẫu' })
  // The empty desk as the sample fills it: the code in its box and one file on each of the first two trays.
  async function expectFilled(page) {
    await expect(page.getByLabel('Mã thủ tục')).toHaveValue(SAMPLE)
    await expect(page.locator('.desk-tray').nth(0).locator('.desk-file-name')).toHaveCount(1)
    await expect(page.locator('.desk-tray').nth(1).locator('.desk-file-name')).toHaveCount(1)
    await expect(page.locator('.desk-tray').nth(2).locator('.desk-file-name')).toHaveCount(0)
  }
  test.beforeEach(reset)
  test.afterEach(async ({ page }) => {
    await page.close()
    await reset()
  })

  test('Thử với tài liệu mẫu fills the trays of the empty desk', async ({ page }) => {
    let starts = 0
    const agent = await mockAgent(page, { code: SAMPLE, onStart: () => { starts += 1 } })
    await page.goto('/thiet-ke')
    await sampleButton(page).click()
    await expectFilled(page)
    await expect.poll(() => new URL(page.url()).searchParams.get('ma')).toBe(SAMPLE)
    await page.waitForTimeout(500) // nothing is sent until the officer presses «Dựng»
    expect(starts).toBe(0)
    expect(agent.calls.files).toEqual([])
  })

  test('Thử với tài liệu mẫu fills the empty desk even when the sample ran before', async ({ page }) => {
    // Demo 2026-12-02: a run of the sample from an earlier day opened the cover of that run, empty, instead of the filled desk.
    await mockAgent(page, { code: SAMPLE, runs: [runRow('xong')] })
    await page.goto('/thiet-ke')
    await sampleButton(page).click()
    await expectFilled(page)
  })

  test('the sample asks before it starts over', async ({ page }) => {
    const row = (await staffApi('cv', '/designer/services')).find((r) => r.code === SAMPLE)
    await staffApi('cv', `/designer/services/${SAMPLE}`, { method: 'PUT', body: row?.draft ?? row?.jsonld ?? { ...SNAPSHOT, 'x:jurisdiction': 'noi-cu-tru' } })
    // The one write of this test that must reach the server is that of «Làm lại từ đầu».
    await mockAgent(page, { code: SAMPLE, pass: /\/2\.000635\/reset$/ })
    await page.goto('/thiet-ke')
    await sampleButton(page).click()
    const ask = page.getByRole('alertdialog', { name: `Đã có bản nháp mẫu ${SAMPLE}.` })
    await expect(ask.getByRole('button', { name: 'Mở bản đang làm' })).toBeFocused()
    // Escape opens nothing and throws nothing away: back to the list, the draft still there.
    await page.keyboard.press('Escape')
    await expect(sampleButton(page)).toBeFocused()
    expect(await draftOf()).toBeTruthy()
    await sampleButton(page).click()
    await expect(ask.getByRole('button', { name: 'Làm lại từ đầu' })).toHaveClass(/btn-danger/)
    await ask.getByRole('button', { name: 'Làm lại từ đầu' }).click()
    await expectFilled(page)
    expect(await draftOf()).toBeFalsy()
  })
})

// The server stores suggestions only as the assistant makes them: the routes here stand for those stored rows.
test('a failed save of a suggestion shows why and the next save clears it', async ({ page }) => {
  const rule = (n) => ({ ...SUGGESTION, id: `de-xuat-${n}`, then: [{ op: 'note', text: `Nhắc ${n}.` }] })
  const stored = [rule(1), rule(2), rule(3)]
  let release
  const held = new Promise((resolve) => { release = resolve })
  let puts = 0
  await page.route(/\/rules\/[^/]+\/suggestions$/, (route) => route.fulfill({ json: [{ article: ARTICLE, rules: stored }] }))
  await page.route(/\/rules\/[^/]+\/suggestions\/[^/]+$/, async (route) => {
    puts += 1
    if (puts === 1) return route.fulfill({ status: 500, json: { error: 'Máy chủ bận.' } })
    await held
    return route.fulfill({ json: { rules: route.request().postDataJSON().rules } })
  })
  const panel = await openRules(page)
  const use = panel.getByRole('button', { name: 'Dùng đề xuất' })
  const drop = panel.getByRole('button', { name: 'Bỏ', exact: true })
  await drop.first().click()
  await expect(panel.getByText('Chưa lưu được thay đổi của đề xuất.')).toBeVisible()
  await expect(use).toHaveCount(3)
  await drop.first().click()
  await expect(use).toHaveCount(2)
  await expect(use.first()).toBeDisabled()
  await expect(panel.getByText('Chưa lưu được thay đổi của đề xuất.')).toHaveCount(0)
  release()
  await expect(use.first()).toBeEnabled()
  expect(puts).toBe(2)
})

test('rule suggestions survive a reload', async ({ page }) => {
  const second = { ...SUGGESTION, id: 'de-xuat-2', then: [{ op: 'note', text: 'Nhắc mang theo giấy tờ tuỳ thân.' }] }
  let stored = [SUGGESTION, second]
  const puts = []
  await page.route(/\/rules\/[^/]+\/suggestions$/, (route) => route.fulfill({ json: [{ article: ARTICLE, rules: stored }] }))
  await page.route(/\/rules\/[^/]+\/suggestions\/[^/]+$/, (route) => {
    const sent = route.request().postDataJSON()
    puts.push({ url: route.request().url(), rules: sent.rules })
    stored = sent.rules
    return route.fulfill({ json: { rules: sent.rules } })
  })
  const panel = await openRules(page)
  await expect(panel.getByRole('button', { name: 'Dùng đề xuất' })).toHaveCount(2)
  await openRules(page) // opens the page again, as a reload does
  await expect(panel.getByRole('button', { name: 'Dùng đề xuất' })).toHaveCount(2)
  await panel.getByRole('button', { name: 'Bỏ', exact: true }).first().click()
  await expect(panel.getByRole('button', { name: 'Dùng đề xuất' })).toHaveCount(1)
  await expect.poll(() => puts.length).toBe(1)
  expect(puts[0].rules).toHaveLength(1)
  expect(puts[0].url).toContain(encodeURIComponent(ARTICLE))
})

// A group of suggestions asked about an approved answer (HD-…): a new option for a question and the rules that need it. Stored rows are
// played by the routes; the draft the kept option lands in is played too, so the rules of 1.004873 stay as they are.
const HD = 'HD-4873'
const NEW_OPTION = 'e2e-moi'
const FROM = '00000000-0000-4000-8000-0000000e2e02' // the id of the answered question, as the server writes it on the option
async function openHdGroup(page, { extra = [] } = {}) {
  const { ruleSet } = await staffApi('cv', `/rules/${SERVICE}`)
  const fact = ruleSet.facts[0]
  const option = { fact: fact.id, value: NEW_OPTION, label: 'Hoàn cảnh thử', from: FROM }
  const needs = { ...SUGGESTION, id: 'de-xuat-hd', when: { any: [{ fact: fact.id, in: [NEW_OPTION] }] }, then: [{ op: 'note', text: 'Nhắc cho hoàn cảnh thử.' }] }
  let stored = { article: ARTICLE, source: HD, option, rules: [needs, ...extra] }
  const puts = []
  const saved = [] // the rule sets the page saved as its draft
  await page.route(/\/rules\/[^/]+\/suggestions$/, (route) => route.fulfill({ json: [stored] }))
  await page.route(/\/rules\/[^/]+\/suggestions\/[^/?]+(\?.*)?$/, (route) => {
    const sent = route.request().postDataJSON()
    puts.push({ url: route.request().url(), ...sent })
    stored = { ...stored, rules: sent.rules, option: sent.option }
    return route.fulfill({ json: { rules: sent.rules } })
  })
  await page.route(/\/api\/drafts(\/[^/]+)?$/, (route) => {
    if (!['PUT', 'POST'].includes(route.request().method())) return route.continue()
    const { body } = route.request().postDataJSON()
    saved.push(body)
    return route.fulfill({ json: { id: 'mock', status: 'nhap', body } })
  })
  // Once a draft was saved, a reload reads it back, with the answer its option came from named as the server names it.
  await page.route(/\/api\/rules\/[^/?]+(\?.*)?$/, async (route) => {
    if (!saved.length) return route.continue()
    const real = await (await route.fetch()).json()
    return route.fulfill({ json: { ...real, draft: { id: 'mock', status: 'nhap', body: saved.at(-1) }, origins: { [FROM]: HD } } })
  })
  return { panel: await openRules(page), puts, saved, fact }
}

test('a suggestion from an answer shows its HD chip, and its rule waits for the new option', async ({ page }) => {
  const { panel, puts, saved, fact } = await openHdGroup(page)
  const suggest = panel.getByRole('region', { name: 'AI đề xuất từ điều luật' })
  await expect(suggest.getByText(`Từ câu trả lời ${HD}`)).toBeVisible()
  const option = suggest.getByRole('group', { name: 'Lựa chọn mới' })
  await expect(option).toContainText('Hoàn cảnh thử')
  await shoot(page, 'quy-tac-hd')
  const use = suggest.getByRole('button', { name: 'Dùng đề xuất' })
  const rules = panel.locator('.rules-nav-item')
  const before = await rules.count()
  // The rule needs an option that is not kept yet: the button says so and does nothing.
  await expect(use).toHaveAttribute('aria-disabled', 'true')
  await expect(suggest.getByText('Giữ lựa chọn mới trước')).toBeVisible()
  await use.click({ force: true }) // aria-disabled, so a click is allowed and does nothing
  await expect(rules).toHaveCount(before)
  expect(puts).toHaveLength(0)

  await option.getByRole('button', { name: 'Giữ lựa chọn' }).click()
  await expect.poll(() => puts.length).toBe(1)
  expect(puts[0].url).toContain(`?nguon=${HD}`)
  expect(puts[0].option).toBeNull()
  await expect(option).toHaveCount(0)
  await expect(use).not.toHaveAttribute('aria-disabled', 'true')
  // Kept and not reloaded: a rule the officer puts the option on by hand names the answer at once.
  const choice = panel.getByRole('article', { name: 'Quy tắc 1', exact: true }).getByRole('group', { name: 'Giá trị của điều kiện 1' }).getByRole('button', { name: 'Hoàn cảnh thử' })
  await choice.click()
  await expect(rules.first()).toContainText(`Từ câu trả lời ${HD}`)
  await choice.click()
  await expect(rules.first()).not.toContainText('Từ câu trả lời')
  await use.click()
  await expect(rules).toHaveCount(before + 1)
  await rules.last().scrollIntoViewIfNeeded()
  await shoot(page, 'quy-tac-hd-dung')
  // The rule made from the answer carries the chip in the list of rules.
  await expect(panel.getByRole('navigation', { name: 'Các quy tắc' }).getByText(`Từ câu trả lời ${HD}`)).toBeVisible()
  await expect.poll(() => puts.length).toBe(2)
  expect(puts[1].rules).toEqual([])
  // The draft keeps the question id as the origin of the option, and after a reload the chip still names the answer by its code.
  await expect.poll(() => saved.at(-1)?.rules.length).toBe(before + 1)
  expect(saved.at(-1).facts.find((f) => f.id === fact.id).options.find((o) => o.value === NEW_OPTION).from).toBe(FROM)
  const reloaded = (await openRules(page)).getByRole('navigation', { name: 'Các quy tắc' }).locator('.rules-nav-item')
  await expect(reloaded).toHaveCount(before + 1)
  await expect(reloaded.last()).toContainText(`Từ câu trả lời ${HD}`)
  await expect(reloaded.last()).not.toContainText(FROM)
})

test('dropping the new option drops the rules that need it and keeps the others', async ({ page }) => {
  const other = { ...SUGGESTION, id: 'de-xuat-khac', then: [{ op: 'note', text: 'Nhắc không cần lựa chọn mới.' }] }
  const { panel, puts } = await openHdGroup(page, { extra: [other] })
  const suggest = panel.getByRole('region', { name: 'AI đề xuất từ điều luật' })
  await expect(suggest.getByRole('button', { name: 'Dùng đề xuất' })).toHaveCount(2)
  await suggest.getByRole('button', { name: 'Bỏ lựa chọn' }).click()
  await expect(suggest.getByRole('group', { name: 'Lựa chọn mới' })).toHaveCount(0)
  await expect(suggest.getByRole('button', { name: 'Dùng đề xuất' })).toHaveCount(1)
  await expect(suggest.getByText('Nhắc không cần lựa chọn mới.')).toBeVisible()
  await expect.poll(() => puts.length).toBe(1)
  expect(puts[0].url).toContain(`?nguon=${HD}`)
  expect(puts[0].option).toBeNull()
  expect(puts[0].rules.map((r) => r.id)).toEqual(['de-xuat-khac'])
})

// The form tab on two pages. The procedure and its reading are real rows (the code starts with e2e-, so the teardown removes them);
// only the file the reading was made from is served by the test, as the object store is not seeded.
const KHAI = 'e2e-tk'
const READING = '00000000-0000-4000-8000-0000000e2e01'
const KHAI_LINES = ['TỜ KHAI MẪU (dùng để kiểm thử)', 'Họ, chữ đệm, tên: ……', 'Ngày, tháng, năm sinh: ……', 'Số định danh cá nhân: ……', 'Nơi cư trú: ……', 'Loại giấy yêu cầu cấp bản sao: ……']
const KHAI_LABELS = ['Họ, chữ đệm, tên', 'Ngày, tháng, năm sinh', 'Số định danh cá nhân', 'Nơi cư trú', 'Loại giấy yêu cầu cấp bản sao']
const KHAI_ITEMS = KHAI_LABELS.map((label, i) => ({
  key: `f${i + 1}`, kind: 'field', span: { from: i + 2, to: i + 2 }, flags: [], quote: KHAI_LINES[i + 1], quoteStatus: 'verbatim',
  value: { id: `truong${i + 1}`, type: i === 1 ? 'date' : 'text', label, required: true },
}))
const sqlText = (value) => `'${JSON.stringify(value).replace(/'/g, "''")}'::jsonb`

// A procedure with the given fields, and (when `reading`) an unreviewed reading of the sample form for it.
async function seedKhai({ reading = true, fields = [], items = KHAI_ITEMS } = {}) {
  await staffApi('cv', `/designer/services/${KHAI}`, { method: 'PUT', body: { ...SNAPSHOT, identifier: KHAI, name: 'Thủ tục thử tờ khai', 'x:fields': fields } })
  const lines = KHAI_LINES.map((text, i) => ({ n: i + 1, p: 1, text }))
  const sql = `DELETE FROM api.service_readings WHERE service_code='${KHAI}';${reading
    ? `INSERT INTO api.service_readings (id, service_code, kind, file_name, file_sha256, file_bytes, pages, chars, model, lines, items, created_by)
       VALUES ('${READING}','${KHAI}','form','to-khai-mau.docx',repeat('a',64),1000,1,100,'e2e',${sqlText(lines)},${sqlText(items)},'chuyenvien.an');`
    : ''}`
  const done = spawnSync('docker', ['compose', 'exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q'], { input: sql, encoding: 'utf8', cwd: fileURLToPath(new URL('..', import.meta.url)) })
  if (done.status !== 0) throw new Error(`could not seed the reading: ${done.stderr}`)
}
const savedFields = async () => (await staffApi('cv', '/designer/services')).find((r) => r.code === KHAI)?.draft?.['x:fields'] ?? []
const decisionsOf = async () => (await staffApi('cv', `/designer/services/${KHAI}/readings/${READING}`)).decisions

async function openKhai(page) {
  await page.route(`**/api/readings/${READING}/source`, (route) => route.fulfill({ body: readFileSync(FORM), contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }))
  await page.goto(`/thiet-ke?ma=${KHAI}&phan=to-khai`)
}
const left = (page) => page.locator('.book-page').first()
const right = (page) => page.locator('.book-page').nth(1)
const count = (page) => page.locator('.cell-bar .cell-count')
const bar = (page) => page.getByRole('group', { name: /^Ô đang chọn/ })
const pagesBox = (page) => page.getByRole('group', { name: /^Tờ khai: bản gốc và bản người dân/ })

test.describe('the form tab', () => {
  test('choosing a cell on the left lights its twin on the right and draws the line', async ({ page }) => {
    await seedKhai()
    await openKhai(page)
    await expect(count(page)).toHaveText('Còn 5/5')
    await expect(page.locator('svg.book-link path')).toHaveCount(1) // the first open cell is chosen when the review opens
    await left(page).locator('[data-cell="f3"]').first().click()
    await expect(left(page).locator('[data-cell="f3"][data-selected]').first()).toBeVisible()
    await expect(right(page).locator('[data-cell="f3"][data-selected]')).toBeVisible()
    await expect(bar(page)).toContainText('Số định danh cá nhân')
    await expect(page.locator('svg.book-link path')).toHaveCount(1)
    await expect(page.locator('svg.book-link')).toHaveAttribute('aria-hidden', 'true')
  })

  test('Giữ, Sửa and Bỏ work by their buttons and by Enter, E and Delete, and each is saved at once', async ({ page }) => {
    await seedKhai()
    await openKhai(page)
    await expect(count(page)).toHaveText('Còn 5/5')
    await bar(page).getByRole('button', { name: /^Giữ/ }).click()
    await expect(count(page)).toHaveText('Còn 4/5')
    await expect(bar(page)).toContainText('Ngày, tháng, năm sinh')
    await pagesBox(page).focus()
    await page.keyboard.press('Enter')
    await expect(count(page)).toHaveText('Còn 3/5')
    // «Sửa» by its button: the label is changed and the cell is kept.
    await bar(page).getByRole('button', { name: /^Sửa/ }).click()
    await page.getByLabel('Nhãn', { exact: true }).fill('Số CCCD')
    await page.getByRole('button', { name: 'Lưu', exact: true }).click()
    await expect(count(page)).toHaveText('Còn 2/5')
    // «E» opens the same editor; Escape leaves the cell as it was.
    await pagesBox(page).focus()
    await page.keyboard.press('e')
    await expect(page.getByLabel('Nhãn', { exact: true })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByLabel('Nhãn', { exact: true })).toHaveCount(0)
    await expect(count(page)).toHaveText('Còn 2/5')
    await expect(pagesBox(page)).toBeFocused() // Escape gives the focus back, so Delete works at once
    await page.keyboard.press('Delete')
    await expect(count(page)).toHaveText('Còn 1/5')
    await expect.poll(decisionsOf).toEqual({
      f1: { action: 'accept' }, f2: { action: 'accept' }, f3: { action: 'edit', value: { id: 'truong3', type: 'text', label: 'Số CCCD', required: true, options: [] } }, f4: { action: 'reject' },
    })
  })

  test('two decided cells and the count are still there after a reload', async ({ page }) => {
    await seedKhai()
    await openKhai(page)
    await bar(page).getByRole('button', { name: /^Giữ/ }).click()
    await bar(page).getByRole('button', { name: /^Bỏ/ }).click()
    await expect(count(page)).toHaveText('Còn 3/5')
    await expect.poll(decisionsOf).toEqual({ f1: { action: 'accept' }, f2: { action: 'reject' } })
    await page.reload()
    await expect(count(page)).toHaveText('Còn 3/5')
    await expect(left(page).locator('mark[data-cell="f1"].mark-kept')).toHaveCount(1)
    await expect(left(page).locator('mark[data-cell="f3"].mark-ai')).toHaveCount(1)
    // The cell turned down is off the citizen's copy, the kept one is on it.
    await expect(right(page).locator('[data-cell="f2"]')).toHaveCount(0)
    await expect(right(page).locator('[data-cell="f1"]')).toHaveCount(1)
  })

  test('deciding the last cell applies what was kept and turns the page; «Xem bản gốc» turns it back', async ({ page }) => {
    await seedKhai()
    await openKhai(page)
    await expect(count(page)).toHaveText('Còn 5/5')
    const saved = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith(`/designer/services/${KHAI}`))
    await bar(page).getByRole('button', { name: /^Bỏ/ }).click()
    for (let i = 4; i > 0; i--) await bar(page).getByRole('button', { name: /^Giữ/ }).click()
    const body = (await saved).postDataJSON()
    expect(body['x:fields'].map((f) => f.label)).toEqual(KHAI_LABELS.slice(1))
    const tab = page.locator('.form-tab')
    await expect(tab).toHaveAttribute('data-rest', '')
    await expect(page.locator('.book')).toHaveCount(0)
    await expect(tab.locator('.sheet-row')).toHaveCount(4)
    await expect(page.getByRole('status').filter({ hasText: /Đã áp dụng 4 trường/ })).toBeVisible()
    await expect.poll(async () => (await savedFields()).map((f) => f.label)).toEqual(KHAI_LABELS.slice(1))
    // The original is looked at, not reviewed: no bar, and the button names the way back.
    await page.getByRole('button', { name: 'Xem bản gốc' }).click()
    await expect(tab.locator('.sheet-doc')).toContainText('TỜ KHAI MẪU')
    await expect(tab.locator('.cell-bar')).toHaveCount(0)
    await page.getByRole('button', { name: 'Bản người dân' }).click()
    await expect(tab.locator('.sheet-row')).toHaveCount(4)
  })

  test('a cell decided by hand on the citizen\'s copy: add, rename, move and drop, and a reload keeps them', async ({ page }) => {
    await seedKhai({ reading: false, fields: KHAI_ITEMS.slice(0, 3).map((i) => i.value) })
    await openKhai(page)
    const rows = page.locator('.citizen-editor .sheet-row')
    await expect(rows).toHaveCount(3)
    await rows.nth(0).click()
    await bar(page).getByLabel(/^Nhãn trường/).fill('Họ và tên người khai')
    await bar(page).getByRole('button', { name: /xuống$/ }).click()
    await expect(rows.nth(1)).toContainText('Họ và tên người khai')
    await rows.nth(2).click()
    await bar(page).getByRole('button', { name: 'Bỏ ô', exact: true }).click()
    await page.getByRole('button', { name: 'Bỏ ô', exact: true }).click()
    await expect(rows).toHaveCount(2)
    await page.getByRole('button', { name: 'Thêm ô' }).click()
    await expect(rows).toHaveCount(3)
    await page.keyboard.type('Nghề nghiệp')
    await bar(page).getByRole('button', { name: /^Đưa trường 3 lên/ }).click()
    await expect.poll(async () => (await savedFields()).map((f) => f.label)).toEqual(['Ngày, tháng, năm sinh', 'Nghề nghiệp', 'Họ và tên người khai'])
    await page.reload()
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(1)).toContainText('Nghề nghiệp')
    await expect(rows.nth(2)).toContainText('Họ và tên người khai')
  })

  test('a decision the server refused to save goes back to undecided and says so', async ({ page }) => {
    await seedKhai()
    await openKhai(page)
    await expect(count(page)).toHaveText('Còn 5/5')
    await page.route(/\/readings\/[^/]+\/decisions\/f1$/, (route) => route.fulfill({ status: 500, json: { message: 'Máy chủ gặp sự cố.' } }))
    await bar(page).getByRole('button', { name: /^Giữ/ }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'Chưa lưu được ô «Họ, chữ đệm, tên»' })).toBeVisible()
    await expect(count(page)).toHaveText('Còn 5/5')
    await expect(left(page).locator('mark[data-cell="f1"].mark-ai')).toHaveCount(1)
    expect(await decisionsOf()).toEqual({})
  })

  test('«Bỏ lần đọc này» asks first, drops the reading and leaves the citizen\'s copy', async ({ page }) => {
    await seedKhai()
    await openKhai(page)
    await expect(count(page)).toHaveText('Còn 5/5')
    await page.getByRole('button', { name: 'Bỏ lần đọc này' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'Bỏ lần đọc này?' })).toBeVisible()
    await page.getByRole('button', { name: 'Giữ lại' }).click()
    await expect(count(page)).toHaveText('Còn 5/5')
    await page.getByRole('button', { name: 'Bỏ lần đọc này' }).click()
    await page.getByRole('button', { name: 'Bỏ', exact: true }).click()
    await expect(page.locator('.book')).toHaveCount(0)
    await expect(page.locator('.form-tab')).toHaveAttribute('data-rest', '')
    await page.reload()
    await expect(page.locator('.form-tab')).toBeVisible()
    await expect(page.locator('.book')).toHaveCount(0)
  })

  test('a reading with no cell turns straight to the citizen\'s copy', async ({ page }) => {
    await seedKhai({ items: [], fields: KHAI_ITEMS.slice(0, 2).map((i) => i.value) })
    await openKhai(page)
    await expect(page.locator('.form-tab')).toHaveAttribute('data-rest', '')
    await expect(page.locator('.book')).toHaveCount(0)
    await expect(page.locator('.citizen-editor .sheet-row')).toHaveCount(2)
  })

  test('a reading applied elsewhere closes the book and the tab shows the citizen\'s copy', async ({ page }) => {
    await seedKhai({ fields: KHAI_ITEMS.slice(0, 2).map((i) => i.value) })
    await openKhai(page)
    await expect(count(page)).toHaveText('Còn 5/5')
    await page.route(/\/readings\/[^/]+\/decisions\/f1$/, (route) => route.fulfill({ status: 409, json: { message: 'Lần đọc đã được áp dụng.' } }))
    await bar(page).getByRole('button', { name: /^Giữ/ }).click()
    await expect(page.locator('.book')).toHaveCount(0)
    await expect(page.locator('.form-tab')).toHaveAttribute('data-rest', '')
    await expect(page.locator('.citizen-editor .sheet-row')).toHaveCount(2)
  })
})

// The paper stack, the steps the citizen sees and the workflow tab, on procedures of their own (e2e-*, removed by the teardown).
const GT = 'e2e-gt'
const QT = 'e2e-qt'
const ROOT = fileURLToPath(new URL('..', import.meta.url))
function psql(sql) {
  const done = spawnSync('docker', ['compose', 'exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q'], { input: sql, encoding: 'utf8', cwd: ROOT })
  if (done.status !== 0) throw new Error(`psql failed: ${done.stderr}`)
}
const putService = (code, extra) => staffApi('cv', `/designer/services/${code}`, { method: 'PUT', body: { ...SNAPSHOT, identifier: code, name: 'Thủ tục thử giấy tờ', documentsRequired: [], 'x:fields': [], ...extra } })
const storedDraft = async (code) => (await staffApi('cv', '/designer/services')).find((r) => r.code === code)?.draft
// An unreviewed reading of `kind` (papers come from a file, steps from typed text, so they have none).
function seedReading(code, kind, items) {
  const file = kind === 'steps' ? 'NULL,NULL,NULL,NULL,NULL' : `'qt-cap-ban-sao.docx',repeat('b',64),1000,1,100`
  psql(`DELETE FROM api.service_readings WHERE service_code='${code}';
    INSERT INTO api.service_readings (id, service_code, kind, file_name, file_sha256, file_bytes, pages, chars, model, lines, items, created_by)
    VALUES ('00000000-0000-4000-8000-0000000e2e0${kind === 'steps' ? 2 : 3}','${code}','${kind}',${file},'e2e',${sqlText([])},${sqlText(items)},'chuyenvien.an');`)
}
const paperItem = (n, name, required = true, quote = name) => ({ key: `p${n}`, kind: 'paper', value: { name, required }, quote, span: { from: n, to: n }, quoteStatus: 'verbatim', flags: [] })
const stepItem = (n, title, note) => ({ key: `s${n}`, kind: 'step', value: { title, ...(note ? { note } : {}) }, flags: [] })
const valuesOf = (list) => () => list.evaluateAll((els) => els.map((e) => e.value))
const sugar = (page, label) => page.getByRole('region', { name: label })
const card = (box, key) => box.locator(`.sg-card[data-key="${key}"]`)
const decide = async (box, key, name) => {
  await card(box, key).click()
  await card(box, key).getByRole('button', { name, exact: true }).click()
}

test.describe('the paper stack and the papers the assistant read', () => {
  const stack = (page) => page.getByRole('list', { name: 'Giấy tờ phải nộp', exact: true })
  const names = (page) => stack(page).getByRole('textbox', { name: /^Giấy tờ \d+$/ })

  test('Giữ, Bỏ and Sửa «Bắt buộc» decide the papers; the last one puts them on the stack; a reload in the middle keeps the decisions', async ({ page }) => {
    await putService(GT)
    seedReading(GT, 'papers', [paperItem(1, 'Tờ khai theo mẫu'), paperItem(2, 'Bản sao sổ hộ khẩu'), paperItem(3, 'Giấy uỷ quyền', true, 'Giấy uỷ quyền nếu nộp thay')])
    await page.goto(`/thiet-ke?ma=${GT}&phan=giay-to`)
    const box = sugar(page, 'Giấy tờ do AI trích')
    await expect(box.locator('.cell-count')).toHaveText('Còn 3/3')
    await decide(box, 'p1', 'Giữ')
    await expect(box.locator('.cell-count')).toHaveText('Còn 2/3')
    await page.reload()
    await expect(box.locator('.cell-count')).toHaveText('Còn 2/3')
    await expect(card(box, 'p1')).toHaveAttribute('data-state', 'kept')
    await decide(box, 'p2', 'Bỏ')
    await card(box, 'p3').click()
    await card(box, 'p3').getByRole('button', { name: 'Sửa', exact: true }).click()
    await card(box, 'p3').getByLabel('Bắt buộc').uncheck()
    await card(box, 'p3').getByRole('button', { name: 'Lưu', exact: true }).click()
    await expect(box).toHaveCount(0)
    await expect(stack(page).locator('.pile-card')).toHaveCount(2)
    await expect.poll(valuesOf(names(page))).toEqual(['Tờ khai theo mẫu', 'Giấy uỷ quyền'])
    await expect(stack(page).locator('.pile-card').nth(1).locator('.pile-chip')).toHaveAttribute('data-required', 'no')
    await expect.poll(async () => (await storedDraft(GT))?.documentsRequired?.map((d) => [d.name, d.required])).toEqual([['Tờ khai theo mẫu', true], ['Giấy uỷ quyền', false]])
  })

  test('a stack edited while the papers apply keeps the edit and adds the new papers once', async ({ page }) => {
    await putService(GT, { documentsRequired: [{ key: 'giay-to-1', name: 'Giấy một', required: true }] })
    seedReading(GT, 'papers', [paperItem(1, 'Tờ khai theo mẫu'), paperItem(2, 'Giấy uỷ quyền')])
    await page.goto(`/thiet-ke?ma=${GT}&phan=giay-to`)
    const box = sugar(page, 'Giấy tờ do AI trích')
    await expect(box.locator('.cell-count')).toHaveText('Còn 2/2')
    let release
    const held = new Promise((resolve) => { release = resolve })
    await page.route(/\/readings\/[^/]+\/apply$/, async (route) => { await held; await route.continue() })
    await decide(box, 'p1', 'Giữ')
    await decide(box, 'p2', 'Giữ')
    // The apply is on its way: the officer renames the first paper meanwhile.
    await names(page).first().fill('Giấy một đã sửa')
    release()
    await expect(box).toHaveCount(0)
    await expect.poll(valuesOf(names(page))).toEqual(['Giấy một đã sửa', 'Tờ khai theo mẫu', 'Giấy uỷ quyền'])
    await expect(page.getByText('Đã thêm 2 giấy tờ vào danh sách')).toBeVisible()
    await expect.poll(async () => (await storedDraft(GT))?.documentsRequired?.map((d) => d.name)).toEqual(['Giấy một đã sửa', 'Tờ khai theo mẫu', 'Giấy uỷ quyền'])
  })

  test('add, rename, move up, drop (after a confirm) and a reload keeps the stack', async ({ page }) => {
    await putService(GT, { documentsRequired: [{ key: 'giay-to-1', name: 'Giấy một', required: true }, { key: 'giay-to-2', name: 'Giấy hai', required: false }] })
    await page.goto(`/thiet-ke?ma=${GT}&phan=giay-to`)
    await expect(stack(page).locator('.pile-card')).toHaveCount(2)
    if (process.env.SHOTS) {
      // A long name shows whole, on two lines, on a row of its own.
      const long = 'Giấy tờ tùy thân (xuất trình bản chính): Hộ chiếu, Thẻ căn cước, Thẻ căn cước công dân hoặc giấy chứng minh nhân dân còn giá trị sử dụng'
      await page.getByRole('textbox', { name: 'Giấy tờ 2', exact: true }).fill(long)
      mkdirSync(process.env.SHOTS, { recursive: true })
      for (const width of [1440, 900]) {
        await page.setViewportSize({ width, height: 900 })
        await page.waitForTimeout(400)
        await page.screenshot({ path: join(process.env.SHOTS, `giay-to-${width}.png`), fullPage: true })
      }
      await page.setViewportSize({ width: 1600, height: 900 })
      await page.getByRole('textbox', { name: 'Giấy tờ 2', exact: true }).fill('Giấy hai')
    }
    await page.getByRole('button', { name: 'Thêm giấy tờ' }).click()
    await expect(stack(page).locator('.pile-card')).toHaveCount(3)
    await page.getByRole('textbox', { name: 'Giấy tờ 3', exact: true }).fill('Giấy ba')
    await page.getByRole('button', { name: 'Đưa giấy tờ 3 lên' }).click()
    await expect.poll(valuesOf(names(page))).toEqual(['Giấy một', 'Giấy ba', 'Giấy hai'])
    await page.getByRole('button', { name: 'Bỏ giấy tờ 1' }).click()
    await page.getByRole('group', { name: /^Bỏ .*\?$/ }).getByRole('button', { name: 'Bỏ', exact: true }).click()
    await expect.poll(valuesOf(names(page))).toEqual(['Giấy ba', 'Giấy hai'])
    await expect.poll(async () => (await storedDraft(GT))?.documentsRequired?.map((d) => d.name)).toEqual(['Giấy ba', 'Giấy hai'])
    await page.reload()
    await expect.poll(valuesOf(names(page))).toEqual(['Giấy ba', 'Giấy hai'])
  })
})

test('the steps the assistant sketched replace «Các bước người dân thấy» once all are decided', async ({ page }) => {
  await putService(QT, { 'x:steps': [{ title: 'Bước cũ' }] })
  seedReading(QT, 'steps', [stepItem(1, 'Nộp hồ sơ', 'Mang giấy tờ theo danh sách'), stepItem(2, 'Chờ xử lý'), stepItem(3, 'Nhận kết quả')])
  await page.goto(`/thiet-ke?ma=${QT}&phan=quy-trinh`)
  const box = sugar(page, 'Các bước người dân thấy do AI phác')
  await expect(box.locator('.cell-count')).toHaveText('Còn 3/3')
  for (const key of ['s1', 's2', 's3']) await decide(box, key, 'Giữ')
  const steps = page.getByRole('group', { name: 'Các bước người dân thấy' })
  const titles = steps.getByRole('textbox', { name: /^Tiêu đề bước \d+$/ })
  await expect.poll(valuesOf(titles)).toEqual(['Nộp hồ sơ', 'Chờ xử lý', 'Nhận kết quả'])
  await expect.poll(async () => (await storedDraft(QT))?.['x:steps']?.map((x) => x.title)).toEqual(['Nộp hồ sơ', 'Chờ xử lý', 'Nhận kết quả'])
})

test.describe('the workflow tab', () => {
  const task = (id, title, to, over = {}) => ({ id, kind: 'task', title, lane: 'mot-cua', time: { text: '8 giờ làm việc', hours: 8, days: null }, next: to.map((t) => ({ to: t })), src: { source: null, from: null, to: null, quote: '' }, status: 'kept', ...over })
  const FORKED = {
    lanes: [{ id: 'mot-cua', name: 'Bộ phận Một cửa', color: 0 }],
    steps: [task('b1', 'Tiếp nhận', ['b2'], { kind: 'start' }), task('b2', 'Kiểm tra hồ sơ', ['b3', 'b4']), task('b3', 'Bổ sung hồ sơ', ['b5']), task('b4', 'Xử lý hồ sơ', ['b5']), task('b5', 'Trả kết quả', [], { kind: 'end' })],
    sources: [],
  }
  const chart = (page) => page.getByRole('region', { name: 'Biểu đồ quy trình' })
  const saved = async () => (await staffApi('cv', `/designer/services/${QT}/workflow`)).draft?.body?.steps
  async function open(page) {
    await putService(QT)
    const old = (await staffApi('cv', `/designer/services/${QT}/workflow`)).draft
    await staffApi('cv', old ? `/drafts/${old.id}` : '/drafts', old ? { method: 'PUT', body: { body: FORKED } } : { method: 'POST', body: { kind: 'quy-trinh', ref: QT, body: FORKED } })
    await page.goto(`/thiet-ke?ma=${QT}&phan=quy-trinh`)
    await expect(chart(page).locator('g.wf-node[data-id="b2"]')).toBeVisible()
  }

  test('a fork with no label is drawn dashed with a badge; the badge opens «Bước kế tiếp» and a label ends it', async ({ page }) => {
    await open(page)
    await expect(chart(page).locator('path[stroke-dasharray="8 6"], path[style*="stroke-dasharray"]')).not.toHaveCount(0)
    const badge = chart(page).getByRole('button', { name: /^Hồ sơ đi đường nào\? Bước 2$/ })
    await expect(badge).toBeVisible()
    if (process.env.SHOTS) {
      mkdirSync(process.env.SHOTS, { recursive: true })
      for (const width of [1440, 900]) {
        await page.setViewportSize({ width, height: 900 })
        await page.waitForTimeout(400)
        await page.screenshot({ path: join(process.env.SHOTS, `quy-trinh-nhanh-${width}.png`), fullPage: true })
      }
      await page.setViewportSize({ width: 1600, height: 900 })
    }
    expect((await badge.boundingBox()).height).toBeGreaterThanOrEqual(44)
    await badge.click()
    await expect(page.getByRole('group', { name: 'Bước kế tiếp' })).toBeFocused()
    await page.getByLabel('Nhãn nhánh 1').fill('Đủ hồ sơ')
    await page.getByLabel('Nhãn nhánh 2').fill('Thiếu hồ sơ')
    await page.getByRole('button', { name: 'Lưu sửa' }).click()
    await expect(badge).toHaveCount(0)
    await expect(chart(page).locator('path[style*="stroke-dasharray"]')).toHaveCount(0)
    await expect.poll(async () => (await saved())?.find((s) => s.id === 'b2')?.next).toEqual([{ to: 'b3', label: 'Đủ hồ sơ' }, { to: 'b4', label: 'Thiếu hồ sơ' }])
  })

  test('dropping a step inside the fork makes no shortcut arrow, and the ruler says how long the main path is', async ({ page }) => {
    await open(page)
    await expect(page.locator('.wf-ruler-text')).toContainText('Đường chính mất khoảng')
    await chart(page).locator('g.wf-node[data-id="b3"]').click()
    await page.getByRole('complementary', { name: 'Chi tiết bước' }).getByRole('button', { name: 'Bỏ', exact: true }).click()
    await expect(chart(page).locator('g.wf-node[data-id="b3"]')).toHaveCount(0)
    await expect.poll(async () => (await saved())?.find((s) => s.id === 'b2')?.next).toEqual([{ to: 'b4' }])
  })
})
