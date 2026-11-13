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
import { LLM_MS, MARRIED_BEFORE, ask, askMarriage, chat, lastReply } from './lib/citizen.mjs'
import { SERVICE, publicApi } from './lib/stack.mjs'

// Design 2026-11-13-luong-moi, section 6.1 (answers in blocks, asking back) and 6.4 (Hỏi cán bộ). Runs at 1280 and 360 px.
// Out of scope for every procedure, in no case of app/eval/assistant-cases.json, scripts/e2e.sh or scripts/seed-demo.py, and
// stamped per run: nothing approves an answer to it, so it stays without basis, and the questions it leaves in the queue of the
// Sở are told apart from an evaluation case.
const OUT_OF_SCOPE = `Xin giấy chứng nhận vệ sinh an toàn thực phẩm cho quán ăn cần gì? (đợt thử ${Date.now().toString(36)})`
const WIDE = 1024 // app/web/app/screens/ask.css: the basis takes its own column from this width

test('a question asked on the home page lands on Hỏi đáp; without basis it goes to an officer with a tracking code', async ({ page }) => {
  test.setTimeout(LLM_MS + 60_000)
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Câu hỏi về thủ tục' }).fill(OUT_OF_SCOPE)
  await page.getByRole('textbox', { name: 'Câu hỏi về thủ tục' }).press('Enter')
  await expect(page).toHaveURL(/\/hoi-dap$/) // ?hoi= is dropped once read, so a reload does not ask again
  await expect(chat(page).getByText(OUT_OF_SCOPE, { exact: true })).toBeVisible()

  // Without basis the assistant either says so or, when the model asks back (hoi_lai), offers its options; both cards carry
  // Hỏi cán bộ. An answer card is a wrong outcome: it is in the race only so the test fails at once rather than at the timeout.
  const reply = lastReply(page)
  const noBasis = reply.getByText('Chưa có câu trả lời chắc chắn')
  const askBack = reply.getByRole('group')
  const answer = reply.locator('.answer-card')
  await expect(noBasis.or(askBack).or(answer)).toBeVisible({ timeout: LLM_MS })
  await expect(answer, 'a question without basis gets no answer card').toHaveCount(0)
  const branch = (await noBasis.isVisible()) ? 'no-basis' : 'ask-back'
  test.info().annotations.push({ type: 'outcome', description: branch === 'no-basis' ? 'no basis, then Hỏi cán bộ' : `the model asked back (${await askBack.getAttribute('aria-label')}), then Hỏi cán bộ` })
  await reply.getByRole('button', { name: 'Hỏi cán bộ', exact: true }).click()
  await expect(reply.getByText('Đã gửi cho Sở', { exact: true })).toBeVisible()
  const code = (await reply.locator('code').textContent()).trim()
  expect(code).toMatch(/^HD-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  await expect(reply.getByRole('link', { name: 'Theo dõi câu hỏi' })).toHaveAttribute('href', `/theo-doi?ma=${code}`)
  expect((await publicApi(`/questions/${code}`)).question).toBe(OUT_OF_SCOPE)
})

// The model asks back on its own (hoi_lai) only now and then, so the reply is fixed here: the first POST /public/ask is answered
// with what aiClarify and routes/public.js send, and every other call, Hỏi cán bộ's /public/questions among them, reaches the stack.
// `speech` is left out: its sentences are signed by the server, and without them the page shows the text without reading it.
const todayVN = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
const AI_ASK_BACK = {
  kind: 'clarify',
  source: 'ai',
  text: 'Bạn hỏi về thủ tục nào? (kiểm thử)',
  options: [{ value: 'A (kiểm thử)', label: 'A (kiểm thử)' }, { value: 'B (kiểm thử)', label: 'B (kiểm thử)' }],
}
const RULE_ASK_BACK = {
  kind: 'clarify',
  source: 'rule',
  text: MARRIED_BEFORE,
  options: [{ value: 'chua', label: 'Chưa từng' }, { value: 'ly-hon', label: 'Đã ly hôn' }, { value: 'vo-chong-chet', label: 'Vợ/chồng đã mất' }],
  fact: 'tinh-trang-truoc',
  serviceCode: SERVICE,
}
const askReturns = (page, body) => page.route('**/public/ask', async (route) => {
  if (route.request().method() !== 'POST') return route.fallback()
  await route.fulfill({ json: { ...body, asOf: todayVN() } })
}, { times: 1 })

test('the assistant\'s own ask-back offers Hỏi cán bộ, which sends the question to the Sở with a tracking code', async ({ page }) => {
  const question = `Tôi cần hỏi một thủ tục chưa rõ tên (kiểm thử ${Math.floor(Date.now() / 1000)})`
  await askReturns(page, AI_ASK_BACK)
  await page.goto('/hoi-dap')
  const reply = await ask(page, question)

  const options = reply.getByRole('group', { name: AI_ASK_BACK.text })
  await expect(options.getByRole('button')).toHaveText(AI_ASK_BACK.options.map((o) => o.label))
  await reply.getByRole('button', { name: 'Hỏi cán bộ', exact: true }).click()
  await expect(reply.getByText('Đã gửi cho Sở', { exact: true })).toBeVisible()
  const code = (await reply.locator('code').textContent()).trim()
  expect(code).toMatch(/^HD-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  await expect(reply.getByRole('link', { name: 'Theo dõi câu hỏi' })).toHaveAttribute('href', `/theo-doi?ma=${code}`)
  expect((await publicApi(`/questions/${code}`)).question).toBe(question)

  await page.goto(`/theo-doi?ma=${code}`)
  await expect(page.getByText(code, { exact: true })).toBeVisible()
  await expect(page.getByText(question)).toBeVisible()
})

// A rule's options cover every case, so its question back offers no officer.
test('an ask-back from the rules of a procedure offers no Hỏi cán bộ', async ({ page }) => {
  await askReturns(page, RULE_ASK_BACK)
  await page.goto('/hoi-dap')
  const reply = await ask(page, `Tôi xin giấy xác nhận tình trạng hôn nhân (kiểm thử ${Math.floor(Date.now() / 1000)})`)
  await expect(reply.getByRole('group', { name: MARRIED_BEFORE }).getByRole('button')).toHaveText(RULE_ASK_BACK.options.map((o) => o.label))
  await expect(reply.getByRole('button', { name: 'Hỏi cán bộ', exact: true })).toHaveCount(0)
})

test('the marriage-status question asks back from the rules, then answers in blocks from the procedure data', async ({ page }) => {
  test.setTimeout(3 * LLM_MS)
  await page.goto('/hoi-dap')
  const { reply, asked } = await askMarriage(page)
  expect(asked[0], 'the first question back comes from the rules of 1.004873, not from the model').toBe(MARRIED_BEFORE)

  const card = reply.getByRole('article')
  await expect(card).toBeVisible()
  await expect(card.getByText('Phường Bến Nghé nay thuộc Phường Sài Gòn')).toBeVisible() // the server states where the old ward went, from area data

  // The fee of the facts strip is the price of the procedure's own record.
  const ld = await (await page.request.get(`/id/service/${SERVICE}`, { headers: { Accept: 'application/ld+json' } })).json()
  const fee = `${ld.offers.price.toLocaleString('vi-VN')} đồng`
  const facts = card.locator('dl.blk-facts') // the strip is a description list without a name of its own
  await expect(facts.getByRole('term').filter({ hasText: 'Lệ phí' })).toBeVisible()
  await expect(facts.getByRole('definition').filter({ hasText: fee })).toBeVisible()

  const docs = card.getByRole('region', { name: 'Giấy tờ cần chuẩn bị' })
  await expect(docs.getByRole('listitem').first()).toBeVisible()
  await expect(docs.getByText('Bắt buộc').first()).toBeVisible()
  const steps = card.getByRole('region', { name: 'Các bước giải quyết' })
  await expect(steps.getByRole('listitem')).toHaveCount(ld['x:steps'].length)

  const basis = reply.getByRole('complementary', { name: 'Căn cứ' })
  const links = basis.getByRole('link')
  await expect(links.first()).toBeVisible()
  for (const href of await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')))) {
    expect(href).toMatch(/^\/id\/(law|service|area|hoi-dap)\//)
    expect((await page.request.get(href, { headers: { Accept: 'text/html' } })).status(), href).toBe(200)
  }

  await expect(card.getByRole('link', { name: 'Tính hồ sơ của tôi' })).toHaveAttribute('href', `/phieu?thu-tuc=${SERVICE}`)
  await expect(card.getByRole('link', { name: 'Tải giấy tờ' })).toHaveAttribute('href', '/doc-giay')
  await expect(card.getByRole('link', { name: 'Cổng Dịch vụ công' })).toHaveAttribute('href', ld['dcterms:source'])
  await expect(card.getByRole('button', { name: 'Hỏi cán bộ' })).toBeVisible()

  // Section 6.1: blocks stacked on a phone, the basis in its own column on the right of a wide screen.
  const main = await card.locator('.answer-main').boundingBox() // the column of the blocks has no role
  const side = await basis.boundingBox()
  if (page.viewportSize().width >= WIDE) {
    expect(side.x, 'the basis stands right of the blocks').toBeGreaterThanOrEqual(main.x + main.width)
    expect(side.y).toBeLessThan(main.y + main.height)
  } else {
    expect(side.y, 'the basis follows the blocks').toBeGreaterThanOrEqual(main.y + main.height)
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, 'no sideways scroll').toBeLessThanOrEqual(0)
})
