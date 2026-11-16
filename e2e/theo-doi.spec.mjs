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
import { publicApi, sendQuestion, staffApi } from './lib/stack.mjs'

// Design 2026-11-13-luong-moi, section 6.4, and 2026-11-16-lam-ro-voi-nguoi-dan, section 6.5: the citizen follows a question by
// its code, without an account, sees who holds it, answers the Sở in place and writes more to it. The Sở's side is driven through
// the API here (so-vong-tra-loi.spec.mjs drives its screens); none of these flows needs the model.
const stamp = Date.now().toString(36)
const ASK = 'Bạn đã đăng ký khai sinh ở phường hay xã nào trước đây?'
const CHOICES = ['Phường trong Thành phố', 'Nơi khác']
// A fixed draft that passes the three checks without the model: no figure, citing a published procedure (as approvedItem does).
const DRAFT = {
  title: `Nơi cấp bản sao Giấy khai sinh (kiểm thử ${stamp})`,
  text: 'Bản sao Giấy khai sinh được cấp tại nơi đã đăng ký khai sinh trước đây. Xin mang theo giấy tờ tùy thân khi đến làm thủ tục.',
  citations: [{ id: 'service:1.001193' }],
}

const post = (role, path, body = {}) => staffApi(role, path, { method: 'POST', body })

/** A question sent as "Hỏi cán bộ" sends it, with its id in the queue. */
async function newQuestion(question, context = { reason: 'Người dân muốn hỏi cán bộ' }) {
  const { code } = await sendQuestion(`${question} (đợt thử ${stamp})`, context)
  const row = (await staffApi('cv', '/questions')).find((q) => q.code === code)
  if (!row) throw new Error(`question ${code} is not in the queue`)
  return { code, id: row.id }
}

const holder = (page, name) => page.getByRole('heading', { name, level: 2 })
const thread = (page) => page.getByRole('region', { name: /^Trao đổi với Sở/ })

test('a question sent to the Sở is found by its code and shows where it stands', async ({ page }) => {
  const question = 'Tôi muốn hỏi thêm về thủ tục chứng thực bản sao, nhờ cán bộ hướng dẫn.'
  const { code } = await sendQuestion(question, { reason: 'Người dân muốn hỏi cán bộ sau câu trả lời' })

  await page.goto('/theo-doi')
  await page.getByRole('textbox', { name: 'Mã theo dõi' }).fill(code)
  await page.getByRole('button', { name: 'Xem tiến độ' }).click()
  await expect(page).toHaveURL(`/theo-doi?ma=${code}`)
  await expect(page.getByText(code, { exact: true })).toBeVisible()
  await expect(page.getByText(question)).toBeVisible()
  await expect(holder(page, 'Sở đã nhận câu hỏi')).toBeVisible()

  // A question nobody has taken yet: sent, and every step after it still to come.
  const steps = page.getByRole('region', { name: 'Tiến độ' }).getByRole('listitem')
  await expect(steps).toHaveText([/Đã gửi/, /Chuyên viên Sở soạn/, /Lãnh đạo Sở duyệt/, /Đã trả lời/])
  await expect(steps.nth(0)).toHaveAttribute('data-state', 'done')
  await expect(steps.nth(1)).toHaveAttribute('data-state', 'todo')
  await expect(page.getByRole('region', { name: 'Câu trả lời của Sở' })).toHaveCount(0)

  // The link of the tracking code opens the same view directly.
  await page.goto(`/theo-doi?ma=${code}`)
  await expect(steps.nth(0)).toHaveAttribute('data-state', 'done')
})

test('an unknown code is told, and the form stays to try another', async ({ page }) => {
  await page.goto('/theo-doi?ma=HD-0000-0000')
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Mã theo dõi' })).toBeVisible()
})

test('the holder card follows the question from the Sở to the citizen and back, to the approved answer', async ({ page }) => {
  test.setTimeout(4 * 60_000)
  const { code, id } = await newQuestion('Tôi cần xin cấp lại bản sao Giấy khai sinh thì làm thế nào?')
  const steps = page.getByRole('region', { name: 'Tiến độ' }).getByRole('listitem')
  await page.goto(`/theo-doi?ma=${code}`)
  await expect(holder(page, 'Sở đã nhận câu hỏi')).toBeVisible()

  await test.step('the Sở asks with two choices: the card holds its question, the choices and the box, and the exchange has it all', async () => {
    await post('cv', `/questions/${id}/classify`, { action: 'clarify' })
    await post('cv', `/questions/${id}/ask-citizen`, { text: ASK, options: CHOICES })
    // The page reads the question again every 5 seconds by itself.
    await expect(holder(page, 'Sở đang chờ bạn trả lời')).toBeVisible()
    await expect(page.getByRole('list', { name: 'Các lựa chọn' }).getByRole('button')).toHaveText(CHOICES)
    await expect(page.getByRole('textbox', { name: 'Hoặc gõ câu trả lời' })).toBeVisible()
    await expect(steps.filter({ hasText: 'Làm rõ' })).toHaveAttribute('aria-current', 'step')
    await expect(steps.filter({ hasText: 'Làm rõ' })).toContainText('đang chờ bạn')
    // A second message in the same wait is added to the exchange; the wait goes on.
    await post('cv', `/questions/${id}/ask-citizen`, { text: 'Nếu nhớ, bạn cho biết thêm năm đăng ký.' })
    await expect(thread(page).getByRole('listitem')).toHaveCount(2)
    await expect(thread(page).getByRole('listitem')).toContainText([ASK, 'Nếu nhớ, bạn cho biết thêm năm đăng ký.'])
    await expect(page.getByRole('button', { name: 'Viết thêm cho Sở' })).toHaveCount(0) // the holder card holds the one box now
    // The card answers the newest message of the Sở, which has no choices: only the typed box is left.
    await expect(page.getByRole('list', { name: 'Các lựa chọn' })).toHaveCount(0)
  })

  await test.step('a typed answer ends the wait, and the focus goes to the sentence that says who holds the question', async () => {
    await page.getByRole('textbox', { name: 'Câu trả lời của bạn' }).fill('Tôi đăng ký ở Bình Định, năm 1990.')
    await page.getByRole('button', { name: 'Gửi', exact: true }).click()
    await expect(holder(page, 'Chuyên viên Sở đang đọc câu trả lời của bạn')).toBeFocused()
    await expect(thread(page).getByRole('listitem').last()).toContainText('Tôi đăng ký ở Bình Định, năm 1990.')
    // A typed answer is a message, never a fact.
    expect((await staffApi('cv', `/questions/${id}`)).context.facts ?? {}).toEqual({})
  })

  await test.step('the Sở drafts, then the Lãnh đạo Sở reviews it', async () => {
    await post('cv', `/questions/${id}/clear`)
    await expect(holder(page, /^Chuyên viên Sở đang soạn, dự kiến trả lời trước /)).toBeVisible()
    const saved = await staffApi('cv', `/questions/${id}/draft`, { method: 'PUT', body: DRAFT })
    expect(saved.checks).toEqual({ citations: true, numbers: true, inForce: true })
    await post('cv', `/questions/${id}/submit`)
    await expect(holder(page, 'Lãnh đạo Sở đang duyệt')).toBeVisible()
    // The exchange stays to read; the question takes no more messages.
    await expect(thread(page).getByRole('listitem')).toHaveCount(3)
    await expect(page.getByRole('button', { name: 'Viết thêm cho Sở' })).toHaveCount(0)
  })

  await test.step('approved, the page shows the answer and every step done', async () => {
    await post('ld', `/questions/${id}/approve`)
    await expect(holder(page, 'Đã có câu trả lời')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Câu trả lời của Sở' })).toContainText(DRAFT.text)
    await expect(steps.last()).toHaveAttribute('data-state', 'done')
    await expect(steps.filter({ hasText: 'Làm rõ' })).toHaveAttribute('data-state', 'done')
  })
})

test('"Viết thêm cho Sở" sends a message, hands an open note over when the Sở asks, and turns read-only when messages stop', async ({ page }) => {
  test.setTimeout(4 * 60_000)
  const { code, id } = await newQuestion('Đăng ký khai tử cho người mất ở bệnh viện cần giấy gì?')
  await page.goto(`/theo-doi?ma=${code}`)
  const more = page.getByRole('textbox', { name: 'Viết thêm cho Sở' })
  const opener = page.getByRole('button', { name: 'Viết thêm cho Sở' })

  await test.step('a note to a question nobody holds yet goes into the exchange', async () => {
    await opener.click()
    await expect(more).toBeFocused()
    await more.fill('Người mất là bố tôi, mất tại Bệnh viện Chợ Rẫy.')
    await thread(page).getByRole('button', { name: 'Gửi', exact: true }).click()
    await expect(thread(page).getByRole('listitem')).toHaveCount(1)
    await expect(thread(page).getByRole('listitem')).toContainText('Bạn')
    await expect(opener).toBeFocused()
  })

  await test.step('the Sở asks while a note is open: the note moves to the holder card\'s box', async () => {
    await opener.click()
    await more.fill('Tôi là con trai')
    await post('cv', `/questions/${id}/classify`, { action: 'clarify' })
    await post('cv', `/questions/${id}/ask-citizen`, { text: 'Bạn có Giấy báo tử của bệnh viện chưa?' })
    await expect(holder(page, 'Sở đang chờ bạn trả lời')).toBeVisible()
    const box = page.getByRole('textbox', { name: 'Câu trả lời của bạn' })
    await expect(box).toHaveValue('Tôi là con trai')
    await expect(box).toBeFocused()
    await expect(more).toHaveCount(0)
    await box.fill('Tôi là con trai, đã có Giấy báo tử.')
    await page.getByRole('button', { name: 'Gửi', exact: true }).click()
    await expect(holder(page, 'Chuyên viên Sở đang đọc câu trả lời của bạn')).toBeVisible()
  })

  await test.step('a note left open when the question goes for approval stays, read-only, with a line saying so', async () => {
    await post('cv', `/questions/${id}/clear`)
    await expect(holder(page, /^Chuyên viên Sở đang soạn/)).toBeVisible()
    await opener.click()
    await more.fill('Xin hỏi thêm về lệ phí')
    await staffApi('cv', `/questions/${id}/draft`, { method: 'PUT', body: { ...DRAFT, title: `Giấy tờ đăng ký khai tử (kiểm thử ${stamp})` } })
    await post('cv', `/questions/${id}/submit`)
    await expect(holder(page, 'Lãnh đạo Sở đang duyệt')).toBeVisible()
    await expect(more).toHaveValue('Xin hỏi thêm về lệ phí')
    await expect(more).toHaveAttribute('readonly', '')
    await expect(page.getByText('Câu hỏi này không còn nhận tin nữa.', { exact: false })).toBeVisible()
    await expect(thread(page).getByRole('button', { name: 'Gửi', exact: true })).toHaveCount(0)
  })
})

test('the codes opened on this device are listed under the code box, and "Xoá khỏi máy này" forgets them', async ({ page }) => {
  const { code } = await newQuestion('Chứng thực chữ ký trên giấy uỷ quyền làm ở đâu?')
  await page.goto(`/theo-doi?ma=${code}`)
  await expect(holder(page, 'Sở đã nhận câu hỏi')).toBeVisible()
  await page.getByRole('button', { name: 'Xem mã khác' }).click()

  const recent = page.getByRole('region', { name: 'Câu hỏi gần đây trên máy này' })
  await expect(recent.getByRole('link', { name: code })).toBeVisible()
  await expect(recent).toContainText(/Gửi ngày \d{2}\/\d{2}\/\d{4}/)
  await recent.getByRole('link', { name: code }).click()
  await expect(holder(page, 'Sở đã nhận câu hỏi')).toBeVisible()
  await expect(page).toHaveURL(`/theo-doi?ma=${code}`)

  await page.getByRole('button', { name: 'Xem mã khác' }).click()
  await recent.getByRole('button', { name: 'Xoá khỏi máy này' }).click()
  await expect(recent).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('vnegov.hoi-ma'))).toBeNull()
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Mã theo dõi' })).toBeVisible()
  await expect(recent).toHaveCount(0)
})

test('a server without SMTP shows no word about e-mail on the tracking page', async ({ page }) => {
  test.skip((await publicApi('/assistant')).mailOn, 'this stack sends e-mail (SMTP_HOST is set)')
  const { code, id } = await newQuestion('Xin trích lục bản sao giấy chứng nhận kết hôn ở đâu?')
  expect(await publicApi(`/questions/${code}`)).toMatchObject({ canEmail: false, hasEmail: false })
  await page.goto(`/theo-doi?ma=${code}`)
  await expect(holder(page, 'Sở đã nhận câu hỏi')).toBeVisible()
  await expect(page.locator('main')).not.toContainText(/e-?mail/i)
  await post('cv', `/questions/${id}/classify`, { action: 'clarify' })
  await post('cv', `/questions/${id}/ask-citizen`, { text: 'Bạn đăng ký kết hôn năm nào?' })
  await expect(holder(page, 'Sở đang chờ bạn trả lời')).toBeVisible()
  await expect(page.locator('main')).not.toContainText(/e-?mail/i)
  await expect(page.getByRole('textbox', { name: /email/i })).toHaveCount(0)
})

// DESIGN.md section 7, Tracking in Chữ lớn: one task per screen, the citizen called "bác", every control at least 64 px high.
test('in Chữ lớn the holder screen asks bác, takes a tap on a choice, and its controls are at least 64 px high', async ({ page }) => {
  const { code, id } = await newQuestion('Tôi già rồi, xin cấp lại giấy khai sinh có cần về quê không?')
  await post('cv', `/questions/${id}/classify`, { action: 'clarify' })
  await post('cv', `/questions/${id}/ask-citizen`, { text: ASK, options: CHOICES })
  await page.goto('/?chu-lon=1')
  await expect(page.getByRole('heading', { name: 'Bác cần làm giấy tờ gì?' })).toBeVisible()
  await page.goto(`/theo-doi?ma=${code}`)

  const step = page.locator('section.step')
  await expect(step.getByRole('heading', { name: 'Sở đang chờ bác trả lời' })).toBeVisible()
  await expect(step.getByText(ASK)).toBeVisible()
  for (const target of await step.locator('button, a, input').all()) {
    if (!(await target.isVisible())) continue
    const box = await target.boundingBox()
    const name = (await target.getAttribute('aria-label')) ?? (await target.textContent()).trim() ?? 'input'
    expect(box.height, `"${name}" is ${box.height}px high`).toBeGreaterThanOrEqual(63.5)
  }
  await step.getByRole('list', { name: 'Các lựa chọn' }).getByRole('button', { name: CHOICES[1] }).click()
  await expect(step.getByRole('heading', { name: 'Chuyên viên Sở đang đọc câu trả lời của bác' })).toBeVisible()
  await expect(step.getByRole('list', { name: 'Các lựa chọn' })).toHaveCount(0)
})
