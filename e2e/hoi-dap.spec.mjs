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
import { ENTRY, FRESH, QUOTE, SPOKEN, YESTERDAY, answerPath, dmy, fakeAsk, fits, heard, holdSpeech, speakOn } from './lib/basis.mjs'
import { DRAFT_MS, LLM_MS, MARRIED_BEFORE, OFFICER_BOX, ask, askBack, askMarriage, basisLinks, chat, choose, fold, lastReply, officerDialog, openFold, sendToOfficer, suggest, typeReply } from './lib/citizen.mjs'
import { SERVICE, publicApi, staffApi } from './lib/stack.mjs'
import { LARGE_OFFERED } from '../app/web/lib/largeText.js'

// Design 2026-11-13-luong-moi, section 6.1 (answers in blocks, asking back) and 6.4 (Hỏi cán bộ). Runs at 1280 and 360 px.
// Out of scope for every procedure, in no case of app/eval/assistant-cases.json, scripts/e2e.sh or scripts/seed-demo.py, and
// stamped per run: nothing approves an answer to it, so it stays without basis, and the questions it leaves in the queue of the
// Sở are told apart from an evaluation case.
const OUT_OF_SCOPE = `Xin giấy chứng nhận vệ sinh an toàn thực phẩm cho quán ăn cần gì? (đợt thử ${Date.now().toString(36)})`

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
  const asked = askBack(reply)
  const answer = reply.locator('.answer-card')
  await expect(noBasis.or(asked).or(answer)).toBeVisible({ timeout: LLM_MS })
  await expect(answer, 'a question without basis gets no answer card').toHaveCount(0)
  const branch = (await noBasis.isVisible()) ? 'no-basis' : 'ask-back'
  test.info().annotations.push({ type: 'outcome', description: branch === 'no-basis' ? 'no basis, then Hỏi cán bộ' : `the model asked back (${await asked.getAttribute('aria-label')}), then Hỏi cán bộ` })
  await sendToOfficer(reply)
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
  await sendToOfficer(reply)
  await expect(reply.getByText('Đã gửi cho Sở', { exact: true })).toBeVisible()
  const code = (await reply.locator('code').textContent()).trim()
  expect(code).toMatch(/^HD-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  await expect(reply.getByRole('link', { name: 'Theo dõi câu hỏi' })).toHaveAttribute('href', `/theo-doi?ma=${code}`)
  expect((await publicApi(`/questions/${code}`)).question).toBe(question)

  await page.goto(`/theo-doi?ma=${code}`)
  // The redone tracking page shows the code in its search box, its summary and its link: the first is enough.
  await expect(page.getByText(code, { exact: true }).first()).toBeVisible()
  await expect(page.getByText(question)).toBeVisible()
})

// Three questions on one matter: the dialog holds the model's summary, or the last question when the summary does not come (no
// model on the stack), and the two earlier questions go along word for word for the officer.
test('Hỏi cán bộ after three questions sends a summary or the last question, with the earlier words attached', async ({ page }) => {
  const stamp = Math.floor(Date.now() / 1000)
  const questions = [
    `Con tôi sinh năm 2025 ở bệnh viện quận (kiểm thử ${stamp})`,
    `Cha mẹ cháu chưa đăng ký kết hôn (kiểm thử ${stamp})`,
    `Vậy làm khai sinh cho cháu cần những giấy gì? (kiểm thử ${stamp})`,
  ]
  await page.goto('/hoi-dap')
  let reply
  for (const question of questions) {
    await askReturns(page, AI_ASK_BACK)
    reply = await ask(page, question)
  }
  await reply.getByRole('button', { name: 'Hỏi cán bộ', exact: true }).click()
  const dialog = officerDialog(page)
  const box = dialog.getByRole('textbox', { name: OFFICER_BOX })
  await expect(box).toBeEnabled({ timeout: DRAFT_MS })
  // The dialog is drawn in the page body: the chat's cards and the question box hold no e-mail box of their own.
  for (const outside of [chat(page), page.locator('.composer')]) {
    await expect(outside.locator('.officer-mail'), 'no e-mail box outside the dialog').toHaveCount(0)
    await expect(outside.getByText('Email (không bắt buộc)'), 'no e-mail label outside the dialog').toHaveCount(0)
  }
  const summarised = dialog.getByText('Tóm tắt từ 3 câu bạn đã hỏi. Hãy đọc và sửa nếu chưa đúng.', { exact: true })
  const fallback = dialog.getByText('Chưa tóm tắt được. Ô đang là câu cuối của bạn; các câu trước vẫn gửi kèm bên dưới.', { exact: true })
  await expect(summarised.or(fallback)).toBeVisible()
  const isSummary = await summarised.isVisible()
  test.info().annotations.push({ type: 'draft', description: isSummary ? 'summarised by the model' : 'not summarised, the last question kept' })
  if (!isSummary) await expect(box).toHaveValue(questions[2])
  await expect(dialog.getByText('Gửi kèm nguyên văn 2 câu bạn đã hỏi')).toBeVisible()
  await dialog.getByRole('button', { name: 'Gửi cho Sở' }).click()
  await expect(dialog).toBeHidden()

  await expect(reply.getByText('Đã gửi cho Sở', { exact: true })).toBeVisible()
  const code = (await reply.locator('code').textContent()).trim()
  expect((await publicApi(`/questions/${code}`)).question.length).toBeGreaterThanOrEqual(5)
  const row = (await staffApi('cv', '/questions')).find((q) => q.code === code)
  expect(row, `question ${code} is in the queue`).toBeTruthy()
  const { askedBefore } = await staffApi('cv', `/questions/${row.id}`)
  expect(askedBefore).toMatchObject({ turns: questions.slice(0, 2), papers: [], summarized: isSummary })
})

test('the dialog closes on Escape and gives focus back to Hỏi cán bộ', async ({ page }) => {
  await askReturns(page, AI_ASK_BACK)
  await page.goto('/hoi-dap')
  const reply = await ask(page, `Tôi muốn hỏi cán bộ một việc (kiểm thử ${Math.floor(Date.now() / 1000)})`)
  const officer = reply.getByRole('button', { name: 'Hỏi cán bộ', exact: true })
  await officer.click()
  const dialog = officerDialog(page)
  await expect(dialog.getByRole('textbox', { name: OFFICER_BOX })).toBeFocused() // one question: nothing to summarise
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(officer).toBeFocused()
  await expect(reply.getByText('Đã gửi cho Sở', { exact: true }), 'nothing was sent').toHaveCount(0)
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

  // The fee of the facts line is the price of the procedure's own record; a zero fee reads "Miễn phí".
  const ld = await (await page.request.get(`/id/service/${SERVICE}`, { headers: { Accept: 'application/ld+json' } })).json()
  const fee = ld.offers.price ? `${ld.offers.price.toLocaleString('vi-VN')} đồng` : 'Miễn phí'
  const facts = card.locator('dl.facts-line') // the line is a description list without a name of its own
  await expect(facts.getByRole('term').filter({ hasText: 'Lệ phí' })).toBeVisible()
  await expect(facts.getByRole('definition').filter({ hasText: fee })).toBeVisible()

  // Papers, steps and basis are folded at first, each with its count; opened, they show what the procedure's record lists.
  await expect(fold(card, 'Giấy tờ cần chuẩn bị').getByRole('listitem').first(), 'the papers are folded at first').toBeHidden()
  const docs = await openFold(card, 'Giấy tờ cần chuẩn bị')
  await expect(docs.getByRole('listitem').first()).toBeVisible()
  await expect(docs.getByText('Bắt buộc', { exact: true }).first()).toBeVisible()
  await expect(docs.locator('summary .fold-count')).toHaveText(`${await docs.getByRole('listitem').count()} mục`)
  const steps = await openFold(card, 'Các bước')
  await expect(steps.getByRole('listitem')).toHaveCount(ld['x:steps'].length)
  await expect(steps.locator('summary .fold-count')).toHaveText(`${ld['x:steps'].length} mục`)

  const links = await basisLinks(reply)
  expect(links.length, 'the basis has links').toBeGreaterThan(0)
  for (const { href } of links) {
    expect(href).toMatch(/^\/id\/(law|service|area|hoi-dap)\//)
    expect((await page.request.get(href, { headers: { Accept: 'text/html' } })).status(), href).toBe(200)
  }
  // A chip under the answer opens the excerpt of its basis line in place, with the link to the law.
  const chip = card.locator('.answer-cites').getByRole('button', { name: /^Căn cứ số \d+$/ }).first()
  await chip.click()
  await expect(chip).toHaveAttribute('aria-expanded', 'true')
  await expect(card.locator('.cite-quote').getByRole('link')).toHaveAttribute('href', /^\/id\//)

  await expect(card.getByRole('link', { name: 'Chuẩn bị hồ sơ' })).toHaveAttribute('href', `/phieu?thu-tuc=${SERVICE}`)
  // The paper upload is at the question box, as a button that opens the file picker in place, and the portal is left to the
  // procedure's page: neither is in the card any more.
  await expect(card.getByRole('link', { name: 'Tải giấy tờ' })).toHaveCount(0)
  await expect(page.locator('.composer').getByRole('button', { name: 'Tải giấy tờ' })).toBeVisible()
  await expect(page.locator('.composer').getByRole('link', { name: 'Tải giấy tờ' })).toHaveCount(0)
  await expect(card.getByRole('link', { name: 'Cổng Dịch vụ công' })).toHaveCount(0)
  await expect(card.getByRole('button', { name: 'Hỏi cán bộ' })).toBeVisible()

  // DESIGN.md section 5, Answer card: one column at every width, the folds under the answer.
  const text = await card.locator('.answer-text').boundingBox()
  const folds = await card.locator('.answer-folds').boundingBox()
  expect(folds.y, 'the folds follow the answer').toBeGreaterThanOrEqual(text.y + text.height)
  expect(Math.abs(folds.x - text.x), 'the folds stand in the column of the answer').toBeLessThanOrEqual(1)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, 'no sideways scroll').toBeLessThanOrEqual(0)
})

// The reply to a hello answers no question: it offers questions to tap, and neither it nor the question box offers the officer.
test('a hello gets a greeting with questions to tap, and Hỏi cán bộ only at a question long enough for an officer', async ({ page }) => {
  test.setTimeout(LLM_MS + 60_000)
  await page.goto('/hoi-dap')
  const reply = await ask(page, 'hi')
  const card = reply.locator('article.greeting-card')
  await expect(card).toBeVisible()
  const chips = card.getByRole('list', { name: 'Câu hỏi gợi ý' }).getByRole('button')
  await expect(chips.first()).toBeVisible()
  expect(await chips.count(), 'the greeting offers questions to tap').toBeGreaterThanOrEqual(2)

  // Hỏi cán bộ is not repeated under every message: not under a greeting, and in the question box only for a real question.
  const officer = page.getByRole('button', { name: 'Hỏi cán bộ', exact: true })
  await expect(officer).toHaveCount(0)
  const box = page.getByRole('textbox', { name: 'Câu hỏi của bạn' })
  await box.fill('chào')
  await expect(officer).toHaveCount(0)
  await box.fill('Tôi cần hỏi về thủ tục chứng thực')
  await expect(page.locator('.composer').getByRole('button', { name: 'Hỏi cán bộ', exact: true })).toBeVisible()
  await expect(officer, 'one Hỏi cán bộ on the page, at the question box').toHaveCount(1)
})

// The server asks for the old ward's name when the question needs it (ask-ward): there are no buttons, only the box to type it.
test('asked which new ward an old one became, the assistant asks the old name, and the typed name gives the new ward', async ({ page }) => {
  test.setTimeout(2 * LLM_MS + 60_000)
  await page.goto('/hoi-dap')
  const asked = await ask(page, 'Phường cũ của tôi nay là phường nào?')
  await expect(asked.getByRole('textbox', { name: 'Hoặc gõ câu trả lời' })).toBeVisible()
  await expect(askBack(asked), 'the old name has no buttons').toHaveCount(0)
  await expect(asked.getByRole('button', { name: 'Hỏi cán bộ', exact: true }), 'no officer under a ward question').toHaveCount(0)

  const answer = await typeReply(page, 'Bến Nghé')
  await expect(chat(page).locator('.msg.me').last()).toHaveText('Bến Nghé') // the typed reply stands in the chat as typed
  const card = answer.locator('.answer-card')
  await expect(card, 'the typed old name gets an answer, not the ward question again').toBeVisible()
  await expect(card).toContainText('Phường Sài Gòn') // Bến Nghé (Quận 1) is now part of Phường Sài Gòn, from area data
})

test('a ward the citizen does not remember gets the way to the map of the new wards', async ({ page }) => {
  test.setTimeout(2 * LLM_MS + 60_000)
  await page.goto('/hoi-dap')
  await ask(page, 'Phường cũ của tôi nay là phường nào?')
  const help = await typeReply(page, 'không nhớ')
  await expect(help.getByRole('link', { name: 'Xem bản đồ phường mới' })).toHaveAttribute('href', '/do-thi')
  await expect(help.getByRole('button', { name: 'Hỏi cán bộ', exact: true })).toHaveCount(0)
})

// Out of scope for every procedure and stamped as a test, like OUT_OF_SCOPE: the Sở never approves an answer to it.
const NO_BASIS_QUESTION = `Cách chăm sóc cá koi trong hồ kính ở nhà thế nào? (kiểm thử ${Date.now().toString(36)})`

test('a question without basis offers questions the assistant can answer, and a tap on one is answered', async ({ page }) => {
  test.setTimeout(8 * LLM_MS + 60_000)
  // The model asks back on its own now and then (hoi_lai, see the first test), and this test is about the reply without basis:
  // an ask-back is answered as a citizen would, twice at most, and then a new session asks the question again (two sessions).
  const CLARIFY = 'Tôi chỉ hỏi cách nuôi cá cảnh ở nhà, không liên quan đến thủ tục hành chính nào.'
  await page.goto('/hoi-dap')
  let reply
  const askedBack = []
  const settled = async () => {
    const noBasis = reply.getByText('Chưa có câu trả lời chắc chắn')
    await expect(noBasis.or(askBack(reply))).toBeVisible()
    return noBasis.isVisible()
  }
  for (let session = 1; session <= 2; session++) {
    reply = await ask(page, session === 1 ? NO_BASIS_QUESTION : `${NO_BASIS_QUESTION} (lần ${session})`)
    let done = await settled()
    for (let round = 0; round < 2 && !done; round++) {
      askedBack.push(await askBack(reply).getAttribute('aria-label'))
      reply = await typeReply(page, CLARIFY)
      done = await settled()
    }
    if (done || session === 2) break
    await page.evaluate(() => sessionStorage.clear())
    await page.goto('/hoi-dap')
  }
  if (askedBack.length) test.info().annotations.push({ type: 'asked back first', description: askedBack.join(' / ') })
  await expect(reply.getByText('Chưa có câu trả lời chắc chắn')).toBeVisible()
  await expect(reply.getByRole('button', { name: 'Hỏi cán bộ', exact: true })).toBeVisible()
  // The model may add a general note; it is then marked as no legal basis.
  const note = reply.locator('.nobasis-note')
  test.info().annotations.push({ type: 'note', description: (await note.count()) ? 'with a general note' : 'without a note' })
  if (await note.count()) await expect(note.getByText('Tham khảo, chưa có căn cứ pháp lý.', { exact: false })).toBeVisible()

  const chips = reply.getByRole('list', { name: 'Câu hỏi gợi ý' }).getByRole('button')
  await expect(chips.first()).toBeVisible()
  expect(await chips.count(), 'two questions at least').toBeGreaterThanOrEqual(2)
  const picked = (await chips.first().textContent()).trim()
  let answer = await suggest(page, picked)
  await expect(chat(page).locator('.msg.me').last()).toHaveText(picked) // asked as a new question of the citizen
  // A procedure with rules asks the citizen's case first (the marriage status one does); its first option is taken.
  const asked = []
  for (let round = 0; round < 3 && await askBack(answer).count(); round++) {
    asked.push(await askBack(answer).getAttribute('aria-label'))
    answer = await choose(page, 0)
  }
  test.info().annotations.push({ type: 'suggestion', description: `${picked}${asked.length ? `, asked back: ${asked.join(' / ')}` : ''}` })
  await expect(answer.locator('.answer-card'), 'a suggested question has a basis').toBeVisible()
})

// DESIGN.md section 5, Motion: a new answer fades and rises in, and not at all under prefers-reduced-motion.
for (const [motion, expected] of [['no-preference', 'answer-in'], ['reduce', 'none']]) {
  test.describe(`with prefers-reduced-motion: ${motion}`, () => {
    test(`a new answer has the animation ${expected}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: motion })
      await askReturns(page, AI_ASK_BACK)
      await page.goto('/hoi-dap')
      const reply = await ask(page, `Câu hỏi đo chuyển động (kiểm thử ${Date.now()})`)
      expect(await reply.evaluate((el) => getComputedStyle(el).animationName)).toBe(expected)
    })
  })
}

// DESIGN.md section 5, Button: one primary button in the chat, on the newest answer; the ask box sends with "Hỏi", a secondary
// button, and the typed reply to a question asked back with "Gửi".
const PROCEDURE_ANSWER = {
  kind: 'answer',
  text: 'Bạn mang tờ khai và giấy tờ tùy thân tới UBND phường nơi cư trú (kiểm thử).',
  serviceCode: SERVICE,
  citations: [],
  blocks: [{ type: 'actions', items: [{ kind: 'checklist' }, { kind: 'ask-officer' }] }],
}

test('only the newest answer keeps "Chuẩn bị hồ sơ" as the primary button', async ({ page }) => {
  await page.goto('/hoi-dap')
  const send = page.locator('.composer').getByRole('button', { name: 'Gửi câu hỏi', exact: true })
  await expect(send).toHaveText('Gửi câu hỏi')
  // The question box is outside the conversation; in the redone Hỏi đáp its send button is red, as in the design team's mockup.
  await askReturns(page, PROCEDURE_ANSWER)
  await ask(page, `Câu hỏi thứ nhất (kiểm thử ${Date.now()})`)
  await askReturns(page, PROCEDURE_ANSWER)
  const newest = await ask(page, `Câu hỏi thứ hai (kiểm thử ${Date.now()})`)
  const primary = chat(page).locator('.btn-primary')
  await expect(primary).toHaveCount(1)
  await expect(newest.locator('.btn-primary')).toHaveText('Chuẩn bị hồ sơ')
})

test('the typed reply to a question asked back is sent with "Gửi"', async ({ page }) => {
  await askReturns(page, AI_ASK_BACK)
  await page.goto('/hoi-dap')
  const reply = await ask(page, `Câu hỏi được hỏi lại (kiểm thử ${Date.now()})`)
  await expect(reply.locator('.blk-choice-type').getByRole('button', { name: 'Gửi', exact: true })).toBeVisible()
})

// Sample papers marked MẪU (app/data/sample-papers), attached through the question box as a citizen does.
const READ_MS = 120_000 // OCR, then the model picks the lines
const REPLY_MS = 180_000 // then the server checks the papers and the model writes the lead
const paper = (name) => fileURLToPath(new URL(`../app/data/sample-papers/${name}`, import.meta.url))
const composer = (page) => page.locator('.composer')
const attached = (page) => page.getByRole('list', { name: 'Tệp gửi kèm' })

async function attach(page, ...files) {
  const chooser = page.waitForEvent('filechooser')
  await composer(page).getByRole('button', { name: 'Tải giấy tờ' }).click()
  await (await chooser).setFiles(files.map(paper))
}

// Fix of 2026-11-16 (ADR 0031): a question sent with photos is answered after the paper reply, every paper read on the page rides
// with the questions after it whether confirmed or not, and the turn of photos survives a reload of the tab.
const ANSWER_MS = READ_MS + REPLY_MS + LLM_MS
const paperReply = (page) => page.locator('.paper-reply')
const answers = (page) => chat(page).locator('.answer-card:not(.paper-reply)') // the paper reply is built like an answer card

/** Attaches the files, types `message` and sends them together, as a citizen asks about the photos they attach. */
async function sendPhotosWith(page, message, ...files) {
  await attach(page, ...files)
  await expect(attached(page).getByRole('listitem')).toHaveCount(files.length)
  await page.getByRole('textbox', { name: 'Câu hỏi của bạn' }).fill(message)
  await composer(page).getByRole('button', { name: 'Gửi câu hỏi', exact: true }).click()
  await expect(attached(page)).toHaveCount(0)
}

// The suite asks from one address, past the 10 questions a minute of /public/ask: a refused question is asked again with the
// page's own "Thử lại" until the minute has passed, as citizen.mjs does for typed questions.
const RATE_LIMITED = 'Bạn hỏi hơi nhanh, vui lòng đợi một phút.'
async function answerAfter(page, before) {
  await expect(async () => {
    await expect(chat(page)).toHaveAttribute('aria-busy', 'false', { timeout: LLM_MS })
    const last = chat(page).locator('.msg.ai:not([role=status])').last()
    if (await last.getByText(RATE_LIMITED).count()) {
      await last.getByRole('button', { name: 'Thử lại' }).click()
      await expect(chat(page)).toHaveAttribute('aria-busy', 'false', { timeout: LLM_MS })
    }
    expect(await answers(page).count(), 'the answer card arrived').toBe(before + 1)
  }).toPass({ intervals: [20_000], timeout: 150_000 + LLM_MS })
  return answers(page).last()
}

/** Taps one of the paper reply's own questions and waits for the answer card after it. */
async function tapPaperChip(page, question) {
  const before = await answers(page).count()
  await paperReply(page).getByRole('list', { name: 'Câu hỏi gợi ý' }).getByRole('button', { name: question }).click()
  return answerAfter(page, before)
}

test('a diploma sent with "is it still valid" gets the paper reply, then the server\'s answer; later questions stay on the diploma', async ({ page }) => {
  test.setTimeout(ANSWER_MS + 3 * LLM_MS + 3 * 150_000)
  await page.goto('/hoi-dap')
  await sendPhotosWith(page, 'giấy tờ của tôi còn hiệu lực không', 'van-bang.png')
  await expect(page.locator('.msg-photos')).toContainText('giấy tờ của tôi còn hiệu lực không')
  await expect(page.locator('.paper-card').first().getByRole('heading', { name: 'Bằng tốt nghiệp/Văn bằng' })).toBeVisible({ timeout: READ_MS })
  await expect(paperReply(page)).toBeVisible({ timeout: REPLY_MS })
  const valid = await answerAfter(page, 0)
  await expect(valid).toContainText('Bằng tốt nghiệp/Văn bằng: trên giấy không ghi thời hạn sử dụng.', { timeout: LLM_MS })
  await expect(page.locator('.msg.me')).toHaveCount(1) // the question was shown above the photo, not asked again in a bubble

  // Not confirmed: the diploma still rides with the next question, which is about it, never about another procedure's paper.
  await expect(page.getByRole('button', { name: 'Xác nhận, thêm vào phiếu' })).toBeVisible()
  const typed = await ask(page, 'Giấy này dùng để làm thủ tục gì?')
  await expect(typed).toContainText('Văn bằng')
  await expect(typed).not.toContainText('tình trạng hôn nhân')
  const tapped = await tapPaperChip(page, 'Bằng tốt nghiệp này dùng làm được thủ tục gì?')
  await expect(tapped).toContainText('Văn bằng')
  await expect(tapped).not.toContainText('tình trạng hôn nhân')
})

test('a photo sent with "đây là gì" gets the paper card and one reply saying what it is, no answer repeating it', async ({ page }) => {
  test.setTimeout(READ_MS + REPLY_MS + 30_000)
  await page.goto('/hoi-dap')
  await sendPhotosWith(page, 'đây là gì', 'van-bang.png')
  await expect(page.locator('.paper-card').first().getByRole('heading', { name: 'Bằng tốt nghiệp/Văn bằng' })).toBeVisible({ timeout: READ_MS })
  await expect(paperReply(page)).toBeVisible({ timeout: REPLY_MS })
  // Before the fix the message was asked at once after the reply, and its answer card came within seconds.
  await page.waitForTimeout(15_000)
  await expect(answers(page)).toHaveCount(0)
  await expect(page.locator('.msg.me')).toHaveCount(1)
})

test('a card sent with "còn hạn không?" is answered from the date printed on it', async ({ page }) => {
  test.setTimeout(ANSWER_MS + 150_000)
  await page.goto('/hoi-dap')
  await sendPhotosWith(page, 'còn hạn không?', 'can-cuoc.png')
  await expect(page.locator('.paper-card').first().getByRole('heading', { name: 'Căn cước/Căn cước công dân' })).toBeVisible({ timeout: READ_MS })
  await expect(paperReply(page)).toBeVisible({ timeout: REPLY_MS })
  const answer = await answerAfter(page, 0)
  await expect(answer).toContainText('Có giá trị đến 14/03/2030')
  await expect(answer).toContainText(/còn hạn|hết hạn/)
  await expect(answer).toContainText('cơ quan tiếp nhận hồ sơ quyết định')
})

test('"giấy này để làm gì" with a photo is answered about the paper, and the turn survives a reload', async ({ page }) => {
  test.setTimeout(ANSWER_MS + 2 * LLM_MS + 2 * 150_000)
  await page.goto('/hoi-dap')
  await sendPhotosWith(page, 'giấy này để làm gì', 'van-bang.png')
  const card = page.locator('.paper-card').first()
  await expect(card.getByRole('heading', { name: 'Bằng tốt nghiệp/Văn bằng' })).toBeVisible({ timeout: READ_MS })
  await expect(paperReply(page)).toBeVisible({ timeout: REPLY_MS })
  await expect(await answerAfter(page, 0)).toContainText('Chưa thủ tục nào đang có trên hệ thống yêu cầu Bằng tốt nghiệp/Văn bằng')
  const lead = await paperReply(page).locator('.answer-text').textContent()

  // A reload keeps the words, the card as read, the reply and the answer; the photo itself is gone, its name stands in for it.
  await page.reload()
  await expect(page.locator('.msg-photos')).toContainText('giấy này để làm gì')
  await expect(page.locator('.msg-photos')).toContainText('van-bang.png')
  await expect(page.locator('.msg-photos img')).toHaveCount(0)
  await expect(page.locator('.paper-card').first().getByRole('heading', { name: 'Bằng tốt nghiệp/Văn bằng' })).toBeVisible()
  await expect(paperReply(page)).toContainText(lead.trim())
  await expect(answers(page).last()).toContainText('Chưa thủ tục nào đang có trên hệ thống yêu cầu Bằng tốt nghiệp/Văn bằng')
  await expect(answers(page)).toHaveCount(1) // the question is not asked again on the reload

  // The paper read before the reload still rides with a follow-up.
  const after = await ask(page, 'Giấy này dùng để làm thủ tục gì?')
  await expect(after).toContainText('Văn bằng')
  await expect(after).not.toContainText('tình trạng hôn nhân')
  const local = await page.evaluate(() => JSON.stringify({ ...localStorage }))
  expect(local, 'nothing read from the photo reaches localStorage').not.toContain('PHAN GIA BẢO')
})

test('in Chữ lớn the words sent with a photo are asked when the citizen leaves the paper screen with "Hỏi tiếp"', async ({ page }) => {
  test.skip(!LARGE_OFFERED, 'Chữ lớn is turned off (LARGE_OFFERED in app/web/lib/largeText.js)')
  test.setTimeout(ANSWER_MS + 2 * 150_000)
  await page.goto('/?chu-lon=1')
  const asking = page.getByRole('region', { name: 'Bác cần làm giấy tờ gì?' })
  await asking.getByRole('textbox', { name: 'Hoặc gõ câu hỏi của bác' }).fill('giấy này để làm gì')
  const chooser = page.waitForEvent('filechooser')
  await asking.getByRole('button', { name: 'Chụp giấy tờ' }).click()
  await (await chooser).setFiles(paper('van-bang.png'))
  const papers = page.getByRole('region', { name: 'Giấy bác vừa gửi' })
  await expect(papers.getByRole('heading', { name: 'Bằng tốt nghiệp/Văn bằng' })).toBeVisible({ timeout: READ_MS })
  await expect(papers.locator('.paper-reply')).toBeVisible({ timeout: REPLY_MS })
  // The cards stay to be confirmed: nothing is asked until the citizen moves on.
  await expect(papers.getByRole('button', { name: 'Xác nhận, thêm vào phiếu' })).toBeVisible()
  await papers.getByRole('button', { name: 'Hỏi tiếp' }).click()
  await expect(async () => {
    const failed = page.getByRole('region', { name: 'Chưa hỏi được' })
    if (await failed.getByText(RATE_LIMITED).count()) await failed.getByRole('button', { name: 'Thử lại' }).click()
    await expect(page.getByRole('region', { name: 'Câu trả lời' })).toContainText('Chưa thủ tục nào đang có trên hệ thống yêu cầu Bằng tốt nghiệp/Văn bằng', { timeout: LLM_MS })
  }).toPass({ intervals: [20_000], timeout: 150_000 + LLM_MS })
})

// Design 2026-11-17-hoi-dap-hai-cot: the session bar, the side panels and the tools under an answer. Every test fixes what
// /public/ask, /public/papers/read and /public/papers/reply return, so none of them needs the model.
const NO_BASIS = { kind: 'no-basis', text: 'Trợ lý chưa tìm thấy căn cứ cho câu này (kiểm thử).', suggestions: [] }
const PAPER_READING = {
  kind: 'paper',
  docType: 'can-cuoc',
  name: 'Căn cước (kiểm thử)',
  provider: 'local',
  pages: [{ width: 100, height: 100 }],
  fields: [{ id: 'holderName', label: 'Họ và tên', value: 'NGUYEN VAN MAU', checked: true, page: 0, box: [0.1, 0.1, 0.5, 0.2] }],
}
const PAPER_REPLY = { text: 'Đây là một giấy tờ mẫu (kiểm thử).', blocks: [], suggestions: [] }
const stubPapers = async (page) => {
  await page.route('**/public/papers/read**', (route) => (route.request().method() === 'POST' ? route.fulfill({ json: PAPER_READING }) : route.fallback()))
  await page.route('**/public/papers/reply', (route) => (route.request().method() === 'POST' ? route.fulfill({ json: PAPER_REPLY }) : route.fallback()))
}
const sessionKey = (page, key) => page.evaluate((k) => sessionStorage.getItem(k), key)
const sideSession = (page) => page.locator('aside[aria-label="Trong phiên này"]')
const wide = (page) => page.viewportSize().width >= 1280

test('a new conversation empties the chat and keeps the papers', async ({ page }) => {
  await stubPapers(page)
  await askReturns(page, NO_BASIS)
  await page.goto('/hoi-dap')
  await ask(page, `Câu hỏi trước khi hỏi mới (kiểm thử ${Date.now()})`)
  await sendPhotosWith(page, 'đây là gì', 'can-cuoc.png')
  await expect(page.locator('.paper-card').first().getByRole('heading', { name: PAPER_READING.name })).toBeVisible()
  await page.getByRole('button', { name: 'Xác nhận, thêm vào phiếu' }).click()
  await expect(page.getByText('Đã thêm vào phiếu')).toBeVisible()
  if (wide(page)) await expect(sideSession(page).getByRole('heading', { name: 'Giấy tờ đã đọc' })).toBeVisible()

  await page.getByRole('button', { name: 'Cuộc hỏi mới' }).click()
  await expect(chat(page).locator('.msg, .msg-photos, .paper-card')).toHaveCount(0)
  expect(JSON.parse((await sessionKey(page, 'chat')) ?? '[]'), 'the stored chat is empty').toHaveLength(0)
  expect(await sessionKey(page, 'vnegov.giay'), 'the confirmed paper stays on the device').not.toBeNull()
  if (wide(page)) {
    await expect(sideSession(page).getByRole('heading', { name: 'Giấy tờ đã đọc' })).toBeVisible()
    // The card that carried its name left with the chat, so the panel falls back to its general name.
    await expect(sideSession(page).getByRole('listitem').filter({ hasText: 'Đã xác nhận' })).toHaveCount(1)
  }
})

test('"Sửa câu hỏi" replaces the pair, and emptying the box instead abandons the edit', async ({ page }) => {
  await page.route('**/public/ask', (route) => (route.request().method() === 'POST' ? route.fulfill({ json: { ...NO_BASIS, asOf: todayVN() } }) : route.fallback()))
  await page.goto('/hoi-dap')
  const box = page.getByRole('textbox', { name: 'Câu hỏi của bạn' })
  const mine = chat(page).locator('.msg.me')
  await ask(page, 'Câu hỏi thứ nhất (kiểm thử)')

  await page.getByRole('button', { name: 'Sửa câu hỏi' }).click()
  await expect(box).toHaveValue('Câu hỏi thứ nhất (kiểm thử)')
  await box.fill('Câu hỏi đã sửa (kiểm thử)')
  await composer(page).getByRole('button', { name: 'Gửi câu hỏi', exact: true }).click()
  await expect(mine).toHaveText(['Câu hỏi đã sửa (kiểm thử)'])

  // Tap "Sửa câu hỏi", then clear the box: the edit is given up, and the next question is a new one that deletes nothing.
  await expect(chat(page)).toHaveAttribute('aria-busy', 'false')
  await page.getByRole('button', { name: 'Sửa câu hỏi' }).click()
  await box.fill('')
  await box.fill('Câu hỏi khác hẳn (kiểm thử)')
  await composer(page).getByRole('button', { name: 'Gửi câu hỏi', exact: true }).click()
  await expect(mine).toHaveText(['Câu hỏi đã sửa (kiểm thử)', 'Câu hỏi khác hẳn (kiểm thử)'])
})

test('a new conversation while a photo is being read cancels the read: no card, no reply call, and the box asks again', async ({ page }) => {
  const READ_DELAY = 3000
  const replies = []
  page.on('request', (request) => { if (request.url().includes('/public/papers/reply')) replies.push(request.url()) })
  await page.route('**/public/papers/read**', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    await new Promise((resolve) => setTimeout(resolve, READ_DELAY))
    // The page has given up by then, so the browser no longer takes the reading.
    await route.fulfill({ json: PAPER_READING }).catch(() => {})
  })
  await page.goto('/hoi-dap')
  await sendPhotosWith(page, 'đây là gì', 'can-cuoc.png')
  await expect(chat(page)).toHaveAttribute('aria-busy', 'true')

  await page.getByRole('button', { name: 'Cuộc hỏi mới' }).click()
  await expect(chat(page).locator('.msg, .msg-photos, .paper-card, .skeleton')).toHaveCount(0)
  await expect(chat(page)).toHaveAttribute('aria-busy', 'false')
  await page.getByRole('textbox', { name: 'Câu hỏi của bạn' }).fill('Câu hỏi sau khi bỏ lượt ảnh')
  await expect(composer(page).getByRole('button', { name: 'Gửi câu hỏi', exact: true })).toBeEnabled()

  await page.waitForTimeout(READ_DELAY + 2000) // the reading would have arrived by now
  expect(replies, 'a read that was cancelled asks for no reply').toHaveLength(0)
  await expect(chat(page).locator('.msg, .msg-photos, .paper-card')).toHaveCount(0)
})

test('ending the session leaves only a receipt of codes', async ({ page }) => {
  await stubPapers(page)
  await askReturns(page, NO_BASIS)
  await page.goto('/hoi-dap')
  await ask(page, `Câu hỏi trước khi kết thúc (kiểm thử ${Date.now()})`)
  await sendPhotosWith(page, 'đây là gì', 'can-cuoc.png')
  await expect(page.locator('.paper-card').first().getByRole('heading', { name: PAPER_READING.name })).toBeVisible()
  await page.getByRole('button', { name: 'Xác nhận, thêm vào phiếu' }).click()
  await expect(page.getByText('Đã thêm vào phiếu')).toBeVisible()
  // What /phieu and the conversation leave in the tab, so the keys checked below hold something before the session ends.
  await page.evaluate(() => {
    sessionStorage.setItem('vnegov.asOf', '2027-03-01')
    sessionStorage.setItem('vnegov.phieu', JSON.stringify({ '1.004873': 'PCB-AAAA-BB' }))
    sessionStorage.setItem('vnegov.hoi', JSON.stringify({ '1.004873': { wardCode: '26734', facts: {} } }))
  })
  for (const key of ['vnegov.giay', 'vnegov.phieu', 'vnegov.hoi', 'vnegov.phien']) expect(await sessionKey(page, key), `${key} holds something before the end`).not.toBeNull()

  await page.getByRole('button', { name: 'Kết thúc phiên' }).click()
  const dialog = page.getByRole('dialog', { name: 'Kết thúc phiên hỏi?' })
  await dialog.getByRole('button', { name: 'Kết thúc và xoá' }).click()
  await expect(page.getByRole('heading', { name: 'Đã kết thúc phiên hỏi' })).toBeVisible()
  await expect(page.getByText('Biên nhận chỉ có mã, không có ảnh hay số giấy tờ.')).toBeVisible()
  // The page writes the emptied chat back as "[]", so an empty chat is either no key or "[]".
  for (const key of ['chat', 'officer-marks']) expect([null, '[]'], `${key} holds nothing`).toContain(await sessionKey(page, key))
  // Until "Cuộc hỏi mới" on the receipt, the session mark is not made again either.
  for (const key of ['vnegov.giay', 'vnegov.phieu', 'vnegov.hoi', 'vnegov.phien', 'vnegov.asOf']) expect(await sessionKey(page, key), `${key} is gone`).toBeNull()

  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Câu hỏi của bạn' })).toBeVisible()
  await expect(chat(page).locator('.msg, .msg-photos, .paper-card')).toHaveCount(0)
})

test('stop leaves no error card', async ({ page }) => {
  await page.route('**/public/ask', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    await new Promise((resolve) => setTimeout(resolve, 5000))
    // The page has given up by then, so the browser no longer takes the reply.
    await route.fulfill({ json: { ...NO_BASIS, asOf: todayVN() } }).catch(() => {})
  }, { times: 1 })
  await page.goto('/hoi-dap')
  await page.getByRole('textbox', { name: 'Câu hỏi của bạn' }).fill(`Câu hỏi bị dừng (kiểm thử ${Date.now()})`)
  await page.locator('.composer').getByRole('button', { name: 'Gửi câu hỏi', exact: true }).click()
  await page.locator('.composer').getByRole('button', { name: 'Dừng', exact: true }).click()
  await expect(chat(page).getByText('Đã dừng. Bạn có thể hỏi lại.')).toBeVisible()
  await expect(page.locator(".notice-card[data-tone='error']")).toHaveCount(0)
})

test('copy and feedback stay on this device', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await askReturns(page, PROCEDURE_ANSWER)
  await page.goto('/hoi-dap')
  const reply = await ask(page, `Câu hỏi để chép (kiểm thử ${Date.now()})`)
  const tools = reply.locator('.answer-tools')
  const requests = []
  // Next prefetches the pages of the links in view (a HEAD, then _rsc requests and the chunks they need), and the prefetch of the
  // answer's "Chuẩn bị hồ sơ" can still be under way; only the page's own calls count here.
  const prefetch = (r, url) => r.method() === 'HEAD' || url.searchParams.has('_rsc') || url.pathname.startsWith('/_next/static/')
  page.on('request', (r) => { const url = new URL(r.url()); if (!prefetch(r, url)) requests.push(`${r.method()} ${url.pathname}`) })

  await tools.getByRole('button', { name: 'Sao chép' }).click()
  await expect(tools.getByRole('button', { name: 'Đã chép' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(PROCEDURE_ANSWER.text)
  const helpful = tools.getByRole('button', { name: 'Hữu ích' })
  await helpful.click()
  await expect(helpful).toHaveAttribute('aria-pressed', 'true')
  await tools.getByRole('button', { name: 'Chưa đúng' }).click()
  await expect(tools.getByRole('button', { name: 'Chưa đúng' })).toHaveAttribute('aria-pressed', 'true')
  await expect(helpful).toHaveAttribute('aria-pressed', 'false')
  await page.waitForTimeout(1000)
  expect(requests, 'copy and feedback send nothing').toEqual([])
})

test('only the newest turn offers Hỏi cán bộ', async ({ page }) => {
  await askReturns(page, NO_BASIS)
  await page.goto('/hoi-dap')
  await ask(page, `Câu hỏi thứ nhất chưa có căn cứ (kiểm thử ${Date.now()})`)
  await askReturns(page, NO_BASIS)
  await ask(page, `Câu hỏi thứ hai chưa có căn cứ (kiểm thử ${Date.now()})`)
  await expect(chat(page).getByRole('button', { name: 'Hỏi cán bộ', exact: true })).toHaveCount(1)
  await expect(chat(page).locator('.btn-primary').filter({ hasText: 'Hỏi cán bộ' })).toHaveCount(1)
})

test('a sent code stays on an older turn', async ({ page }) => {
  await askReturns(page, NO_BASIS)
  await page.goto('/hoi-dap')
  await ask(page, `Câu hỏi sẽ gửi Sở (kiểm thử ${Date.now()})`)
  const first = chat(page).locator('.msg.ai:not([role=status])').first() // the newest reply (lastReply) becomes another one on the second question
  await sendToOfficer(first)
  await expect(first.getByText('Đã gửi cho Sở', { exact: true })).toBeVisible()
  const code = (await first.locator('code').textContent()).trim()
  expect(code).toMatch(/^HD-[A-Z0-9]{4}-[A-Z0-9]{4}$/)

  await askReturns(page, NO_BASIS)
  await ask(page, `Câu hỏi thứ hai sau khi gửi (kiểm thử ${Date.now()})`)
  await expect(first.getByText('Đã gửi cho Sở', { exact: true })).toBeVisible()
  await expect(first.locator('code')).toHaveText(code)
  await expect(first.getByRole('button', { name: 'Hỏi cán bộ', exact: true })).toHaveCount(0)
})

test('three columns only on wide screens', async ({ page }) => {
  test.skip(!wide(page), 'the panels are checked at four widths from the desktop project')
  // From 1024px the page is drawn at 85%, so a 1024px window lays out about 1200px of page: room for the session column.
  for (const [width, shown] of [[1280, true], [1024, true], [900, false], [360, false]]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/hoi-dap')
    await expect(page.getByRole('textbox', { name: 'Câu hỏi của bạn' })).toBeVisible()
    if (shown) await expect(sideSession(page), `visible at ${width}`).toBeVisible()
    else await expect(sideSession(page), `hidden at ${width}`).toBeHidden()
  }
})

test('the left panel stays inside its column with a long question', async ({ page }) => {
  test.skip(!wide(page), 'the panels show on wide screens only')
  await askReturns(page, NO_BASIS)
  await page.goto('/hoi-dap')
  await ask(page, `Tôi muốn hỏi một câu rất dài về thủ tục đăng ký khai sinh cho con của tôi sinh ở bệnh viện quận (kiểm thử ${Date.now()})`)
  const column = await sideSession(page).evaluate((aside) => {
    const column = aside.getBoundingClientRect()
    return [...aside.querySelectorAll('.ask-side-block')].map((block) => ({ block: block.getBoundingClientRect().width, column: column.width }))
  })
  expect(column.length, 'the panel has blocks').toBeGreaterThan(0)
  for (const { block, column: width } of column) expect(block, 'a block is no wider than its column').toBeLessThanOrEqual(width)
})

// Fix of 2026-12-05: in a short window the history shrank below its own heading and papers, which spilled over "Câu hỏi gợi ý".
test('in a short window the history holds its papers and questions above the suggestions', async ({ page }) => {
  test.skip(!wide(page), 'the panels show on wide screens only')
  await page.setViewportSize({ width: 1280, height: 600 })
  await stubPapers(page)
  await askReturns(page, NO_BASIS)
  await page.goto('/hoi-dap')
  // Three sheet codes of this tab fill "Mã của bạn", so the column has less room than it needs and has to share it.
  await page.evaluate(() => sessionStorage.setItem('vnegov.phieu', JSON.stringify({ '1.004746': 'PCB-KT01-AA', '1.000894': 'PCB-KT02-BB', '1.001193': 'PCB-KT03-CC' })))
  await ask(page, `Câu hỏi trước khi gửi giấy (kiểm thử ${Date.now()})`)
  await sendPhotosWith(page, 'đây là gì', 'can-cuoc.png')
  await page.getByRole('button', { name: 'Xác nhận, thêm vào phiếu' }).click()
  await expect(sideSession(page).getByRole('heading', { name: 'Giấy tờ đã đọc' })).toBeVisible()
  await expect(sideSession(page).getByRole('heading', { name: 'Mã của bạn' })).toBeVisible()
  const history = sideSession(page).locator('section[aria-labelledby="side-session"]')
  const { bottom, contentBottom, next } = await history.evaluate((block) => ({
    bottom: block.getBoundingClientRect().bottom,
    contentBottom: Math.max(...[...block.children].map((c) => c.getBoundingClientRect().bottom)),
    next: block.nextElementSibling.getBoundingClientRect().top,
  }))
  expect(contentBottom, 'the papers and questions stay inside the history').toBeLessThanOrEqual(bottom + 1)
  expect(next, '"Câu hỏi gợi ý" starts below the history').toBeGreaterThanOrEqual(bottom)
})

// Fix of 2026-11-18: in the reading column a paper's fields were squeezed to one letter a line, and a new turn landed behind the ask
// box. A field the AI read alone carries the long chip "AI đọc, hãy kiểm tra lại".
const PAPER_FOR_AI = {
  ...PAPER_READING,
  docType: 'van-bang',
  name: 'Bằng tốt nghiệp/Văn bằng (kiểm thử)',
  fields: [
    { id: 'title', label: 'Tên văn bằng Cử nhân', value: 'Bachelor of Arts', checked: false, page: 0, box: [0.1, 0.1, 0.5, 0.2] },
    { id: 'major', label: 'Ngành đào tạo', value: 'Ngôn ngữ Anh', checked: false, page: 0, box: [0.1, 0.3, 0.5, 0.4] },
    { id: 'holderName', label: 'Họ và tên', value: 'NGUYEN VAN MAU', checked: true, page: 0, box: [0.5, 0.5, 0.8, 0.6] },
  ],
}
const LONG_NO_BASIS = { ...NO_BASIS, text: NO_BASIS.text.repeat(5) }
// Above 1024px the page is drawn at 85% (DESIGN.md section 4, Scale): a rect is in window px, a width is read in the page's own px.
const box = (locator) => locator.evaluate((el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, width: r.width / (el.currentCSSZoom || 1) } })

test('a paper read in the chat keeps its fields readable', async ({ page }) => {
  await page.route('**/public/papers/read**', (route) => (route.request().method() === 'POST' ? route.fulfill({ json: PAPER_FOR_AI }) : route.fallback()))
  await page.route('**/public/papers/reply', (route) => (route.request().method() === 'POST' ? route.fulfill({ json: PAPER_REPLY }) : route.fallback()))
  await page.goto('/hoi-dap')
  await sendPhotosWith(page, 'đây là gì', 'van-bang.png')
  await expect(page.locator('.field-confirm')).toHaveCount(3)
  for (const row of await page.locator('.field-body').all()) {
    expect((await box(row)).width, 'the label and value of a field get a readable width').toBeGreaterThanOrEqual(160)
  }
})

// DESIGN.md section 5, Chat frame and Conversation scrolling (design 2026-11-18-hoi-dap-khung-ung-dung): Hỏi đáp is a frame as
// high as the window in which only the conversation scrolls; a sent question comes up to the top of it and an answer never moves it.
const TALL_NO_BASIS = { ...NO_BASIS, text: NO_BASIS.text.repeat(20) }
const conversation = (page) => page.getByRole('region', { name: 'Cuộc hỏi' })
const askBox = (page) => page.getByRole('textbox', { name: 'Câu hỏi của bạn' })
/** The /public/ask stub of `body`, answered after `ms`, so what the page does before the answer can be measured. */
const askReturnsAfter = (page, body, ms) => page.route('**/public/ask', async (route) => {
  if (route.request().method() !== 'POST') return route.fallback()
  await new Promise((resolve) => setTimeout(resolve, ms))
  await route.fulfill({ json: { ...body, asOf: todayVN() } }).catch(() => {})
}, { times: 1 })
/** How far the citizen's newest bubble (words or photos) stands under the top of the conversation, and where the box is scrolled. */
const newestQuestion = (page) => page.evaluate(() => {
  const box = document.querySelector('.ask-scroll')
  const mine = [...box.querySelectorAll('.msg.me[id], .msg-photos')].at(-1)
  return { offset: mine.getBoundingClientRect().top - box.getBoundingClientRect().top, scrollTop: box.scrollTop }
})
/** How far turn `id` stands under the top of what scrolls: the conversation in the frame, else the page under its top bar. */
const placeOf = (page, id) => page.evaluate((q) => {
  const box = document.querySelector('.ask-scroll')
  const top = getComputedStyle(box).overflowY === 'auto' ? box.getBoundingClientRect().top : Math.max(0, document.querySelector('.top-bar').getBoundingClientRect().bottom)
  return Math.round(document.getElementById(q).getBoundingClientRect().top - top)
}, id)
async function tallTurns(page, count, body = TALL_NO_BASIS) {
  for (let n = 1; n <= count; n++) {
    await askReturns(page, body)
    await ask(page, `Câu hỏi thứ ${n} để cuộc hỏi dài ra (kiểm thử ${Date.now()})`)
  }
}
/** Types `question` and sends it without waiting for the answer. */
async function send(page, question) {
  const before = await chat(page).locator('.msg.me').count()
  await askBox(page).fill(question)
  await composer(page).getByRole('button', { name: 'Gửi câu hỏi', exact: true }).click()
  await expect(chat(page).locator('.msg.me')).toHaveCount(before + 1)
}
const answered = (page) => expect(chat(page)).toHaveAttribute('aria-busy', 'false')

// These tests load the page many times, and /public/voice takes 60 calls a minute from the one address the whole suite asks from;
// nothing here reads aloud, so the page is told the server cannot speak and the budget is left to the flows that read aloud.
const NO_VOICE = { speak: false }
test.describe('the frame', () => {
  test.beforeEach(({ page }) => page.route('**/public/voice', (route) => route.fulfill({ json: NO_VOICE })))

  test('a new turn starts at the top of the conversation, above the ask box', async ({ page }) => {
    await page.route('**/public/papers/read**', (route) => (route.request().method() === 'POST' ? route.fulfill({ json: PAPER_FOR_AI }) : route.fallback()))
    await page.route('**/public/papers/reply', (route) => (route.request().method() === 'POST' ? route.fulfill({ json: PAPER_REPLY }) : route.fallback()))
    await page.goto('/hoi-dap')
    const dockTop = async () => (await box(page.locator('.ask-dock'))).top
    for (const n of [1, 2]) {
      await askReturns(page, LONG_NO_BASIS)
      await ask(page, `Câu hỏi thứ ${n} để trang dài ra (kiểm thử ${Date.now()})`)
      const { offset } = await newestQuestion(page)
      expect(offset, `question ${n} stands at the top of the conversation`).toBeGreaterThanOrEqual(0)
      expect(offset, `question ${n} stands at the top of the conversation`).toBeLessThanOrEqual(24)
      expect((await box(chat(page).locator('.msg.ai').last())).top, `answer ${n} starts above the ask box`).toBeLessThan(await dockTop())
    }
    await sendPhotosWith(page, 'đây là gì', 'van-bang.png')
    await expect(paperReply(page)).toBeVisible()
    const { offset } = await newestQuestion(page)
    expect(offset, 'the photos sent stand at the top of the conversation').toBeGreaterThanOrEqual(0)
    expect(offset, 'the photos sent stand at the top of the conversation').toBeLessThanOrEqual(24)
    const card = await box(page.locator('.paper-card').last())
    expect(card.top, 'the paper card starts above the ask box').toBeLessThan(await dockTop())
    expect(card.top, 'and inside the conversation').toBeGreaterThanOrEqual((await box(conversation(page))).top)
  })

  test('the frame is at least the window high and the conversation scrolls; the footer is under the frame', async ({ page }) => {
    test.skip(page.viewportSize().height < 600, 'a window under 600px high scrolls the page')
    await page.goto('/hoi-dap')
    await tallTurns(page, 3)
    const m = await page.evaluate(() => {
      const box = document.querySelector('.ask-scroll')
      const answers = box.querySelectorAll('.msg.ai')
      const content = answers[answers.length - 1].getBoundingClientRect().bottom - box.querySelector('.ask-chat').getBoundingClientRect().top
      box.scrollTop = 0
      box.scrollTop = 200
      window.scrollTo(0, 0)
      const frame = document.querySelector('.shell-content').getBoundingClientRect().bottom
      const foot = document.querySelector('.site-foot').getBoundingClientRect().top
      return { frame, foot, inner: innerHeight, scrollHeight: box.scrollHeight, clientHeight: box.clientHeight, content, moved: box.scrollTop }
    })
    expect(m.frame, 'the frame reaches the foot of the window').toBeGreaterThanOrEqual(m.inner - 1)
    expect(m.foot, 'the footer starts under the frame').toBeGreaterThanOrEqual(m.frame - 1)
    expect(m.content, 'the turns alone are higher than the conversation').toBeGreaterThan(m.clientHeight)
    expect(m.scrollHeight, 'the conversation has more than it shows').toBeGreaterThan(m.clientHeight)
    expect(m.moved, 'the conversation scrolls').toBe(200)
  })

  test('a sent question goes to the top and the answer does not move it', async ({ page }) => {
    await page.goto('/hoi-dap')
    await tallTurns(page, 2, LONG_NO_BASIS)
    await askReturnsAfter(page, LONG_NO_BASIS, 1500)
    await send(page, `Câu hỏi thứ ba (kiểm thử ${Date.now()})`)
    await expect(chat(page)).toHaveAttribute('aria-busy', 'true')
    const sent = await newestQuestion(page)
    expect(sent.offset, 'the question stands at the top of the conversation').toBeGreaterThanOrEqual(0)
    expect(sent.offset, 'the question stands at the top of the conversation').toBeLessThanOrEqual(24)
    expect(sent.scrollTop, 'the send scrolled the conversation').toBeGreaterThan(0)
    await expect(chat(page).locator('.msg.ai:not([role=status])')).toHaveCount(3)
    await answered(page)
    expect((await newestQuestion(page)).scrollTop, 'the answer did not scroll the conversation').toBe(sent.scrollTop)
  })

  test('an answer that comes while reading above leaves the place alone', async ({ page }) => {
    await page.goto('/hoi-dap')
    // The newest question must stand more than one height of the conversation below the top for the button to show.
    await tallTurns(page, 4)
    await askReturnsAfter(page, LONG_NO_BASIS, 1500)
    await send(page, `Câu hỏi khi đang đọc phía trên (kiểm thử ${Date.now()})`)
    await conversation(page).evaluate((el) => { el.scrollTop = 0 })
    await expect(page.getByRole('button', { name: 'Về câu mới nhất' })).toBeVisible()
    await expect(chat(page).locator('.msg.ai:not([role=status])')).toHaveCount(5)
    await answered(page)
    expect(await conversation(page).evaluate((el) => el.scrollTop), 'the answer left the place being read').toBe(0)
    await page.getByRole('button', { name: 'Có câu trả lời mới' }).click()
    await expect.poll(async () => (await newestQuestion(page)).offset, { message: 'the button brings the newest question to the top' }).toBeLessThanOrEqual(24)
    expect((await newestQuestion(page)).offset).toBeGreaterThanOrEqual(0)
  })

  test('a long question goes to the top by its first line', async ({ page }) => {
    await page.goto('/hoi-dap')
    await tallTurns(page, 1, LONG_NO_BASIS)
    await askReturnsAfter(page, NO_BASIS, 1500)
    await send(page, `Tôi muốn hỏi về thủ tục (kiểm thử ${Date.now()}) `.repeat(40).slice(0, 1200))
    const { offset } = await newestQuestion(page)
    expect(offset, 'the first line of the question stands at the top').toBeGreaterThanOrEqual(0)
    expect(offset, 'the first line of the question stands at the top').toBeLessThanOrEqual(24)
    await answered(page)
  })

  test('the chat is wide and the columns follow the width', async ({ page }) => {
    test.skip(!wide(page), 'the widths are checked from the desktop project')
    const right = page.locator('aside[aria-label="Việc tiếp theo"]')
    for (const [width, height, chatMin, left, shown] of [[2130, 780, 880, true, true], [1280, 800, 588, true, false], [1500, 900, 588, true, true]]) {
      await page.setViewportSize({ width, height })
      await page.goto('/hoi-dap')
      await expect(askBox(page)).toBeVisible()
      expect((await box(page.locator('.ask-chatcol'))).width, `the chat at ${width}px`).toBeGreaterThan(chatMin)
      if (left) await expect(sideSession(page), `the session column at ${width}px`).toBeVisible()
      if (shown) await expect(right, `the right column at ${width}px`).toBeVisible()
      else await expect(right, `no right column at ${width}px`).toBeHidden()
    }
  })

  test('the session column folds and stays folded', async ({ page }) => {
    test.skip(!wide(page), 'the session column shows on wide screens only')
    // At this width the chat is narrower than its 880px text with the column open, so folding it moves the turns.
    await page.setViewportSize({ width: 1150, height: 900 })
    await page.goto('/hoi-dap')
    await tallTurns(page, 3)
    await sideSession(page).getByRole('button', { name: 'Thu gọn cột phiên' }).click()
    await page.reload()
    const unfold = sideSession(page).getByRole('button', { name: 'Mở cột phiên' })
    await expect(unfold).toBeVisible()
    await expect(unfold).toHaveAttribute('aria-expanded', 'false')
    expect((await box(sideSession(page))).width, 'the folded column is 56px wide').toBeCloseTo(56, 1)
    // The conversation opens at its newest question, measured with the column folded.
    const { offset } = await newestQuestion(page)
    expect(offset, 'the newest question stands at the top of the conversation').toBeGreaterThanOrEqual(0)
    expect(offset, 'the newest question stands at the top of the conversation').toBeLessThanOrEqual(24)
    await unfold.click()
    await expect(sideSession(page).getByRole('button', { name: 'Thu gọn cột phiên' })).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('vnegov.cotPhien')), 'open is the default, nothing kept').toBeNull()
  })

  test('a question picked in the session column comes up and takes the focus', async ({ page }) => {
    test.skip(!wide(page), 'the session column shows on wide screens only')
    await page.goto('/hoi-dap')
    await tallTurns(page, 4)
    const rows = sideSession(page).locator('.ask-side-turn')
    await expect(rows).toHaveCount(4)
    for (const n of [0, 1]) {
      const row = rows.nth(n)
      const id = (await row.getAttribute('href')).slice(1)
      await row.click()
      // The first question cannot go higher than the chat's own top padding, so it stands 24px down; the others 16px.
      await expect.poll(async () => { const o = await placeOf(page, id); return o >= 0 && o <= 24 ? 'at the top' : o }, { message: `question ${n + 1} comes up` }).toBe('at the top')
      await expect(row, `row ${n + 1} is marked as the one being read`).toHaveAttribute('aria-current', 'true')
      expect(await page.evaluate(() => document.activeElement?.id), `the focus is on question ${n + 1}`).toBe(id)
    }
    // The keyboard reaches the fold button, and its ring is drawn whole inside the column that scrolls.
    let onFold = false
    for (let i = 0; i < 40 && !onFold; i++) {
      await page.keyboard.press('Shift+Tab')
      onFold = await page.evaluate(() => document.activeElement?.classList.contains('ask-fold'))
    }
    expect(onFold, 'Shift+Tab reaches the fold button').toBe(true)
    const ring = await page.evaluate(() => {
      const el = document.activeElement
      const s = getComputedStyle(el)
      // The outline is read in the page's own px and the rects in window px: the page is drawn at 85% from 1024px.
      const zoom = el.currentCSSZoom || 1
      const out = (parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset)) * zoom
      const r = el.getBoundingClientRect()
      let clip = el.parentElement
      while (clip && getComputedStyle(clip).overflowY === 'visible' && getComputedStyle(clip).overflowX === 'visible') clip = clip.parentElement
      const c = clip.getBoundingClientRect()
      return { visible: el.matches(':focus-visible') && s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) * zoom >= 1.5,
        inside: r.left - out >= c.left && r.right + out <= c.right && r.top - out >= c.top && r.bottom + out <= c.bottom }
    })
    expect(ring, 'the fold button shows a whole focus ring').toEqual({ visible: true, inside: true })
  })

  test('the question being read stays in place when the window crosses 600px high', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/hoi-dap')
    await tallTurns(page, 4)
    // The second question: the first and the newest would come back to the top by chance.
    const id = await chat(page).locator('.msg.me[id]').nth(1).getAttribute('id')
    await conversation(page).evaluate((box, q) => { box.scrollTop += (document.getElementById(q).getBoundingClientRect().top - box.getBoundingClientRect().top) / (box.currentCSSZoom || 1) - 16 }, id)
    await expect(sideSession(page).locator('.ask-side-turn[aria-current="true"]'), 'the second question is the one being read').toHaveAttribute('href', `#${id}`)
    const inPlace = async (message) => expect.poll(async () => { const o = await placeOf(page, id); return o >= 0 && o <= 24 ? 'at the top' : o }, { message }).toBe('at the top')
    await page.setViewportSize({ width: 740, height: 360 })
    await inPlace('in a short window the page shows the question under the top bar')
    await page.setViewportSize({ width: 1280, height: 800 })
    await inPlace('back in the frame the conversation shows the question at its top')
  })

  test('a short window scrolls the page', async ({ page }) => {
    await page.setViewportSize({ width: 740, height: 360 })
    await page.goto('/hoi-dap')
    await tallTurns(page, 3)
    const m = await page.evaluate(() => ({ page: document.scrollingElement.scrollHeight, inner: innerHeight, box: getComputedStyle(document.querySelector('.ask-scroll')).overflowY }))
    expect(m.page, 'the page is higher than the window').toBeGreaterThan(m.inner)
    expect(m.box, 'the conversation does not scroll by itself').not.toBe('auto')
    // Read from the top: the jump button stands at the foot of the window, above the phone bar.
    await page.evaluate(() => window.scrollTo(0, 0))
    const jump = page.getByRole('button', { name: 'Về câu mới nhất' })
    await expect(jump).toBeVisible()
    const foot = await page.evaluate(() => document.querySelector('.bottom-bar')?.getBoundingClientRect().top ?? innerHeight)
    const at = await box(jump)
    expect(at.top, 'the jump button is in the window').toBeGreaterThanOrEqual(0)
    expect(at.bottom, 'the jump button is above the phone bar').toBeLessThanOrEqual(foot)
    await askReturns(page, NO_BASIS)
    await askBox(page).scrollIntoViewIfNeeded()
    await ask(page, `Câu hỏi trong cửa sổ thấp (kiểm thử ${Date.now()})`)
    await expect(chat(page).locator('.msg.me')).toHaveCount(4)
  })

  test('the frame leaves with Chữ lớn and the receipt', async ({ page }) => {
    // In the frame only the conversation scrolls; Chữ lớn and the receipt leave the frame and the page scrolls as a whole.
    const frame = () => page.evaluate(() => {
      const scroll = document.querySelector('.ask-scroll')
      return { app: Boolean(document.querySelector('.ask-app')), own: Boolean(scroll) && getComputedStyle(scroll).overflowY === 'auto' }
    })
    await askReturns(page, NO_BASIS)
    await page.goto('/hoi-dap')
    await ask(page, `Câu hỏi trước khi đổi chế độ (kiểm thử ${Date.now()})`)
    expect(await frame(), 'the frame').toEqual({ app: true, own: true })

    if (LARGE_OFFERED) {
      const large = page.locator('.top-bar').getByRole('button', { name: 'Chữ lớn' })
      await large.click()
      await expect(large).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('.ask-app')).toHaveCount(0)
      expect((await frame()).own, 'Chữ lớn scrolls the page').toBe(false)
      await large.click()
      await expect(large).toHaveAttribute('aria-pressed', 'false')
      await expect(askBox(page)).toBeVisible()
      expect(await frame(), 'the frame is back').toEqual({ app: true, own: true })
    }

    await page.getByRole('button', { name: 'Kết thúc phiên' }).click()
    await page.getByRole('dialog', { name: 'Kết thúc phiên hỏi?' }).getByRole('button', { name: 'Kết thúc và xoá' }).click()
    await expect(page.getByRole('heading', { name: 'Đã kết thúc phiên hỏi' })).toBeVisible()
    const receipt = await frame()
    expect(receipt.app, 'no frame on the receipt').toBe(false)
    expect(receipt.own, 'the receipt scrolls the page').toBe(false)
    await page.locator('.session-receipt').getByRole('button', { name: 'Cuộc hỏi mới' }).click()
    await expect(askBox(page)).toBeVisible()
    expect(await frame(), 'the frame is back after the receipt').toEqual({ app: true, own: true })
  })
})

// Design 2026-11-30-duong-can-cu-design, section 6: the answer names the approved entry it rests on.
test('an answer from an approved entry shows its chip and path', async ({ page }) => {
  await speakOn(page)
  const tokens = await heard(page)
  await fakeAsk(page, answerPath())
  await page.goto('/hoi-dap')
  const card = (await ask(page, `Giấy tờ tùy thân nào (kiểm thử ${Date.now()})`)).locator('.answer-card')
  const chip = card.locator('.chip').filter({ hasText: 'Theo câu trả lời Sở đã duyệt' })
  await expect(chip).toBeVisible()
  await expect(chip).toHaveAttribute('data-tone', 'ok')
  await expect(fold(card, 'Căn cứ pháp lý')).toHaveCount(1)
  const path = fold(card, 'Đường căn cứ')
  await expect(path).not.toHaveAttribute('open')
  await path.locator('summary').click()
  const links = path.locator('ol.basis-path > li')
  await expect(links).toHaveText([/Thủ tục/, /Điều 22/, new RegExp(`${ENTRY} .*Lãnh đạo Sở`)])
  await expect(links.last()).toContainText(FRESH)
  await expect(path.getByRole('link', { name: new RegExp(ENTRY) })).toHaveAttribute('href', `/id/hoi-dap/${ENTRY}`)
  await path.getByRole('button', { name: /Điều 22/ }).click()
  await expect(path.locator('.cite-quote q')).toHaveText(QUOTE)
  await fits(path, 44)
  await path.getByRole('button', { name: 'Nghe', exact: true }).click()
  await expect.poll(() => tokens).toEqual([SPOKEN])

  // A turn saved yesterday still says "today" in its data and in its signed words: the day shows, and nothing reads them.
  await fakeAsk(page, answerPath(YESTERDAY))
  const old = (await ask(page, `Vẫn câu đó, đường của hôm qua (kiểm thử ${Date.now()})`)).locator('.answer-card')
  await page.reload()
  await expect(old.locator('.chip').filter({ hasText: 'Theo câu trả lời Sở đã duyệt' })).toBeVisible()
  const before = await openFold(old, 'Đường căn cứ')
  await expect(before.locator('ol.basis-path > li').last()).toContainText(`Sở duyệt ${dmy(YESTERDAY)}`)
  await expect(before).not.toContainText(FRESH)
  await expect(before.getByRole('button', { name: 'Nghe', exact: true })).toHaveCount(0)
})

test('closing «Đường căn cứ» stops the reading of the path', async ({ page }) => {
  await speakOn(page)
  const asked = await holdSpeech(page)
  await fakeAsk(page, answerPath())
  await page.goto('/hoi-dap')
  const card = (await ask(page, `Đường đang đọc thì gấp lại (kiểm thử ${Date.now()})`)).locator('.answer-card')
  const path = await openFold(card, 'Đường căn cứ')
  await path.getByRole('button', { name: 'Nghe', exact: true }).click()
  await expect(path.getByRole('button', { name: 'Dừng', exact: true })).toBeVisible()
  expect(await asked()).toEqual(['reading'])
  await path.locator('summary').click()
  await expect.poll(asked).toEqual(['stopped'])
})
