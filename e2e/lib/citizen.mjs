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
import { expect } from '@playwright/test'

// The citizen's side of Hỏi đáp, as a person uses it: type, send, read the reply, tap an option.
export const MARRIAGE = 'Tôi ở phường Bến Nghé cũ, xin giấy xác nhận tình trạng hôn nhân để kết hôn'
export const MARRIED_BEFORE = 'Trước đây bạn đã từng kết hôn chưa?'
export const LLM_MS = 180_000 // one reply of the model, the first of a run included (a cold model took 40 s)

export const chat = (page) => page.getByRole('log', { name: 'Cuộc trò chuyện' })
// Replies have no role of their own; .msg.ai is the reply bubble of the chat log (app/web/app/(main)/hoi-dap/page.js).
const replies = (page) => chat(page).locator('.msg.ai:not([role=status])')
export const lastReply = (page) => replies(page).last()

/** Waits until the reply that follows `before` replies has arrived, and returns it. */
async function arrived(page, before) {
  await expect(replies(page)).toHaveCount(before + 1, { timeout: LLM_MS })
  await expect(chat(page)).toHaveAttribute('aria-busy', 'false', { timeout: LLM_MS })
  return lastReply(page)
}

// /public/ask takes 10 questions a minute from one address, and the whole suite asks from one. A refused question is asked again
// with the page's own "Thử lại", as a citizen would after the notice, until the minute has passed.
const RATE_LIMITED = 'Bạn hỏi hơi nhanh, vui lòng đợi một phút.'
async function nextReply(page, before) {
  let reply = await arrived(page, before)
  await expect(async () => {
    if (await reply.getByText(RATE_LIMITED).count() === 0) return
    const count = await replies(page).count()
    await reply.getByRole('button', { name: 'Thử lại' }).click()
    reply = await arrived(page, count)
    expect(await reply.getByText(RATE_LIMITED).count(), 'still over the question limit').toBe(0)
  }).toPass({ intervals: [20_000], timeout: 150_000 })
  return reply
}

/**
 * Opens a page of the sheet. Its first call (the check of /phieu?thu-tuc=) takes 30 a minute from one address, and the suite opens more,
 * so a page that says the citizen asked too fast is asked again with its own "Thử lại" after a pause, as a citizen would.
 */
export async function gotoLimited(page, path) {
  await page.goto(path)
  const limited = page.getByRole('alert').filter({ hasText: RATE_LIMITED })
  await expect(async () => {
    if (await limited.count() > 0) {
      await page.getByRole('button', { name: 'Thử lại' }).click()
      await page.waitForTimeout(1500)
    }
    expect(await limited.count(), 'still over the limit of the check').toBe(0)
  }).toPass({ intervals: [10_000, 15_000, 20_000], timeout: 120_000 })
}

// The ask-officer dialog behind every "Hỏi cán bộ" (DESIGN.md section 5, Ask-officer dialog).
export const officerDialog = (page) => page.getByRole('dialog', { name: 'Gửi câu hỏi cho cán bộ Sở' })
export const OFFICER_BOX = 'Câu hỏi gửi Sở'
export const DRAFT_MS = 15_000 // the page gives up on the summary after 9 s and keeps the last question

/** Presses "Hỏi cán bộ" in `scope`, waits until the dialog's question box is ready and sends it with "Gửi cho Sở". */
export async function sendToOfficer(scope) {
  await scope.getByRole('button', { name: 'Hỏi cán bộ', exact: true }).click()
  const dialog = officerDialog(scope.page())
  await expect(dialog.getByRole('textbox', { name: OFFICER_BOX })).toBeEnabled({ timeout: DRAFT_MS })
  await dialog.getByRole('button', { name: 'Gửi cho Sở' }).click()
  await expect(dialog).toBeHidden()
}

/** Asks `question` in the box of /hoi-dap and returns the reply. */
export async function ask(page, question) {
  const before = await replies(page).count()
  await page.getByRole('textbox', { name: 'Câu hỏi của bạn' }).fill(question)
  await page.locator('.composer').getByRole('button', { name: 'Gửi câu hỏi', exact: true }).click()
  return nextReply(page, before)
}

// The options of a question asked back. Chromium gives the folds of an answer card (<details>) the role group as well, so the
// group is looked for inside the question's own block.
export const askBack = (reply) => reply.locator('.blk-choice').getByRole('group')

/** Taps `option` (its label, or its position) of the question the latest reply asks back, and returns the reply after it. */
export async function choose(page, option) {
  const before = await replies(page).count()
  const options = askBack(lastReply(page)).getByRole('button')
  await (typeof option === 'number' ? options.nth(option) : options.filter({ hasText: option })).click()
  return nextReply(page, before)
}

/** Types `text` in the box under the question the latest reply asks back, sends it, and returns the reply after it. */
export async function typeReply(page, text) {
  const before = await replies(page).count()
  await lastReply(page).getByRole('textbox', { name: 'Hoặc gõ câu trả lời' }).fill(text)
  await lastReply(page).locator('.blk-choice-type').getByRole('button', { name: 'Gửi', exact: true }).click()
  return nextReply(page, before)
}

/** Taps the suggested question `question` of the latest reply (or the first one), and returns the reply to it. */
export async function suggest(page, question) {
  const before = await replies(page).count()
  const chips = lastReply(page).getByRole('list', { name: 'Câu hỏi gợi ý' }).getByRole('button')
  await (question ? chips.filter({ hasText: question }) : chips.first()).click()
  return nextReply(page, before)
}

// A folded group of an answer card ("Giấy tờ cần chuẩn bị", "Các bước", "Căn cứ pháp lý"); its summary holds the title and count.
export const fold = (card, title) => card.locator('details.fold').filter({ has: card.page().locator('summary .fold-title', { hasText: title }) })

/** Opens the fold `title` of an answer card when it is closed, and returns it. */
export async function openFold(card, title) {
  const group = fold(card, title)
  if (await group.getAttribute('open') === null) await group.locator('summary').click()
  await expect(group).toHaveAttribute('open', '')
  return group
}

/**
 * The basis links of the answer card in `reply`, as { name, href }. The basis is in the fold "Căn cứ pháp lý" when the card has
 * one; without it (an answer with no procedure whose every line has a chip) each line's link shows only once its chip is open.
 */
export async function basisLinks(reply) {
  const card = reply.locator('.answer-card')
  const read = (links) => links.evaluateAll((as) => as.map((a) => ({ name: a.textContent.trim(), href: a.getAttribute('href') })))
  if (await fold(card, 'Căn cứ pháp lý').count()) return read((await openFold(card, 'Căn cứ pháp lý')).getByRole('link'))
  const out = []
  for (const chip of await card.locator('.answer-cites').getByRole('button', { name: /^Căn cứ số \d+$/ }).all()) {
    await chip.click()
    await expect(chip).toHaveAttribute('aria-expanded', 'true')
    out.push(...await read(card.locator('.cite-quote').getByRole('link')))
  }
  return out
}

/**
 * The marriage-status question of scenario 1, answered as a divorced citizen would: "Đã ly hôn" to the question about an earlier
 * marriage, the first option to any other question asked back. Returns { reply, asked }: the answer and the questions asked back.
 */
export async function askMarriage(page) {
  let reply = await ask(page, MARRIAGE)
  const asked = []
  for (let round = 0; round < 3; round++) {
    const group = askBack(reply)
    if (await group.count() === 0) break
    const question = await group.getAttribute('aria-label')
    asked.push(question)
    reply = await choose(page, question === MARRIED_BEFORE ? 'Đã ly hôn' : 0)
  }
  return { reply, asked }
}
