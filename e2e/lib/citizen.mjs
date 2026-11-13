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

/** Asks `question` in the box of /hoi-dap and returns the reply. */
export async function ask(page, question) {
  const before = await replies(page).count()
  await page.getByRole('textbox', { name: 'Câu hỏi của bạn' }).fill(question)
  await page.getByRole('button', { name: 'Gửi câu hỏi' }).click()
  return nextReply(page, before)
}

/** Taps `option` (its label, or its position) of the question the latest reply asks back, and returns the reply after it. */
export async function choose(page, option) {
  const before = await replies(page).count()
  const options = lastReply(page).getByRole('group').getByRole('button')
  await (typeof option === 'number' ? options.nth(option) : options.filter({ hasText: option })).click()
  return nextReply(page, before)
}

/**
 * The marriage-status question of scenario 1, answered as a divorced citizen would: "Đã ly hôn" to the question about an earlier
 * marriage, the first option to any other question asked back. Returns { reply, asked }: the answer and the questions asked back.
 */
export async function askMarriage(page) {
  let reply = await ask(page, MARRIAGE)
  const asked = []
  for (let round = 0; round < 3; round++) {
    const group = reply.getByRole('group')
    if (await group.count() === 0) break
    const question = await group.getAttribute('aria-label')
    asked.push(question)
    reply = await choose(page, question === MARRIED_BEFORE ? 'Đã ly hôn' : 0)
  }
  return { reply, asked }
}
