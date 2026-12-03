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
import { publicApi, sendQuestion, staffApi } from './lib/stack.mjs'
import { LARGE_OFFERED } from '../app/web/lib/largeText.js'

// Design 2026-11-13-luong-moi, section 6.4, and 2026-11-16-lam-ro-voi-nguoi-dan, section 6.5: the citizen follows a question by
// its code, without an account, sees who holds it, answers the Sở in place and writes more to it. The Sở's side is driven through
// the API here (so-vong-tra-loi.spec.mjs drives its screens); none of these flows needs the model.
const stamp = Date.now().toString(36)
const ASK = 'Bạn xin hộ chiếu lần đầu hay xin cấp lại?'
const CHOICES = ['Lần đầu', 'Cấp lại']
// The questions these flows send are out of scope for every procedure and carry the run's stamp, and the approved draft only says
// the system cannot guide (as scripts/e2e.sh scenario 2 saves it): the item an approval makes answers only this run's question and
// tells nothing the data does not hold. No figure, citing a published procedure, so it passes the three checks without the model.
const DRAFT = {
  title: `Xin cấp hộ chiếu phổ thông (kiểm thử ${stamp})`,
  text: 'Cấp hộ chiếu không thuộc các thủ tục do phường, xã giải quyết, nên hệ thống này chưa hướng dẫn được. Xin liên hệ cơ quan quản lý xuất nhập cảnh.',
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
const progress = (page) => page.getByRole('region', { name: 'Tiến độ' })
const stepsOf = (page) => progress(page).getByRole('list', { name: 'Các bước' }).locator(':scope > li')
// The exchange lives inside the steps: one list of messages per step that has any (a done "Làm rõ" keeps its list folded until opened).
// Every send of the tracking page asks first (DESIGN.md section 5, Confirm before sending); this taps the dialog's action.
const confirmSend = async (page, action = 'Gửi cho Sở') => {
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: action, exact: true }).click()
  await expect(dialog).toHaveCount(0)
}
const thread = (page) => progress(page).getByRole('list', { name: /^Trao đổi ở bước/ })
const roleStrip = (page) => page.getByRole('list', { name: 'Ai đang giữ câu hỏi' })

test('a question sent to the Sở is found by its code and shows where it stands', async ({ page }) => {
  const question = 'Tôi muốn hỏi thêm về thủ tục chứng thực bản sao, nhờ cán bộ hướng dẫn.'
  const { code } = await sendQuestion(question, { reason: 'Người dân muốn hỏi cán bộ sau câu trả lời' })

  await page.goto('/theo-doi')
  await page.getByRole('textbox', { name: 'Mã theo dõi' }).fill(code)
  await page.getByRole('button', { name: 'Tra cứu', exact: true }).click()
  await expect(page).toHaveURL(`/theo-doi?ma=${code}`)
  await expect(page.getByText(code, { exact: true }).first()).toBeVisible()
  await expect(page.getByText(question)).toBeVisible()
  await expect(holder(page, 'Sở đã nhận câu hỏi')).toBeVisible()

  // A question nobody has taken yet: sent, and every step after it still to come.
  const steps = stepsOf(page)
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
  await expect(page.getByRole('alert').filter({ hasText: 'Không tìm thấy' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Mã theo dõi' })).toBeVisible()
})

test('the holder card follows the question from the Sở to the citizen and back, to the approved answer', async ({ page }) => {
  test.setTimeout(4 * 60_000)
  const { code, id } = await newQuestion('Xin cấp hộ chiếu phổ thông cần những giấy tờ gì?')
  const steps = stepsOf(page)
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
    await expect(steps.filter({ hasText: 'Làm rõ' })).toContainText('Đang chờ bạn')
    // The strip of roles on the holder card marks the citizen as the one who holds the question.
    await expect(roleStrip(page).locator(':scope > [aria-current="true"] b')).toHaveText('Bạn')
    // A second message in the same wait is added to the exchange; the wait goes on.
    await post('cv', `/questions/${id}/ask-citizen`, { text: 'Bạn cho biết thêm bạn cần hộ chiếu để làm gì.' })
    await expect(thread(page).getByRole('listitem')).toHaveCount(2)
    await expect(thread(page).getByRole('listitem')).toContainText([ASK, 'Bạn cho biết thêm bạn cần hộ chiếu để làm gì.'])
    await expect(page.getByRole('button', { name: 'Viết thêm cho Sở' })).toHaveCount(0) // the holder card holds the one box now
    // The card answers the newest message of the Sở, which has no choices: only the typed box is left.
    await expect(page.getByRole('list', { name: 'Các lựa chọn' })).toHaveCount(0)
  })

  await test.step('a typed answer ends the wait, and the focus goes to the sentence that says who holds the question', async () => {
    await page.getByRole('textbox', { name: 'Câu trả lời của bạn' }).fill('Tôi xin lần đầu, năm nay đi du lịch.')
    // The dialog quotes what will be sent; "Thôi" sends nothing, keeps the text and gives the focus back to "Gửi".
    await page.getByRole('button', { name: 'Gửi', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Gửi câu trả lời cho Sở?' })
    await expect(dialog).toContainText('Tôi xin lần đầu, năm nay đi du lịch.')
    await dialog.getByRole('button', { name: 'Thôi' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Gửi', exact: true })).toBeFocused()
    await expect(page.getByRole('textbox', { name: 'Câu trả lời của bạn' })).toHaveValue('Tôi xin lần đầu, năm nay đi du lịch.')
    await expect(holder(page, 'Sở đang chờ bạn trả lời')).toBeVisible()
    await page.getByRole('button', { name: 'Gửi', exact: true }).click()
    await confirmSend(page)
    await expect(holder(page, 'Chuyên viên Sở đang đọc câu trả lời của bạn')).toBeFocused()
    await expect(thread(page).getByRole('listitem').last()).toContainText('Tôi xin lần đầu, năm nay đi du lịch.')
    await expect(thread(page).getByRole('listitem').last()).not.toContainText('Bạn chọn')
    await expect(roleStrip(page).locator(':scope > [aria-current="true"] b')).toHaveText('Chuyên viên Sở')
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
    // The exchange stays to read, folded now that the clarify step is done; the question takes no more messages.
    const fold = steps.filter({ hasText: 'Làm rõ' }).getByRole('button', { name: 'Xem 3 tin trao đổi' })
    await expect(fold).toHaveAttribute('aria-expanded', 'false')
    await fold.click()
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
  const { code, id } = await newQuestion('Gia hạn hộ chiếu sắp hết hạn làm ở đâu?')
  await page.goto(`/theo-doi?ma=${code}`)
  const more = page.getByRole('textbox', { name: 'Viết thêm cho Sở' })
  const opener = page.getByRole('button', { name: 'Viết thêm cho Sở' })

  await test.step('a note to a question nobody holds yet goes into the exchange', async () => {
    await opener.click()
    await expect(more).toBeFocused()
    await more.fill('Hộ chiếu của tôi còn hạn hai tháng.')
    await progress(page).getByRole('button', { name: 'Gửi', exact: true }).click()
    await confirmSend(page)
    await expect(thread(page).getByRole('listitem')).toHaveCount(1)
    await expect(thread(page).getByRole('listitem')).toContainText('Bạn')
    await expect(opener).toBeFocused()
  })

  await test.step('the Sở asks while a note is open: the note moves to the holder card\'s box', async () => {
    await opener.click()
    await more.fill('Tôi ở trong nước')
    await post('cv', `/questions/${id}/classify`, { action: 'clarify' })
    await post('cv', `/questions/${id}/ask-citizen`, { text: 'Bạn đang ở trong nước hay ở nước ngoài?' })
    await expect(holder(page, 'Sở đang chờ bạn trả lời')).toBeVisible()
    const box = page.getByRole('textbox', { name: 'Câu trả lời của bạn' })
    await expect(box).toHaveValue('Tôi ở trong nước')
    await expect(box).toBeFocused()
    await expect(more).toHaveCount(0)
    await box.fill('Tôi ở trong nước, tại Thành phố.')
    await page.getByRole('button', { name: 'Gửi', exact: true }).click()
    await confirmSend(page)
    await expect(holder(page, 'Chuyên viên Sở đang đọc câu trả lời của bạn')).toBeVisible()
  })

  await test.step('a note sent while the Sở drafts stays in sight, under "Tất cả" and under "Chỉ trao đổi"', async () => {
    await post('cv', `/questions/${id}/clear`)
    await expect(holder(page, /^Chuyên viên Sở đang soạn/)).toBeVisible()
    // The note lands in the done "Làm rõ" step, which folds its messages: sending opens it.
    await opener.click()
    await more.fill('Tôi cần hộ chiếu trước tháng sau.')
    await progress(page).getByRole('button', { name: 'Gửi', exact: true }).click()
    await confirmSend(page)
    await expect(thread(page).getByRole('listitem').filter({ hasText: 'Tôi cần hộ chiếu trước tháng sau.' })).toBeVisible()
    await expect(stepsOf(page).filter({ hasText: 'Làm rõ' }).getByRole('button', { name: 'Thu gọn' })).toHaveAttribute('aria-expanded', 'true')
    await expect(opener).toBeFocused()
    // "Chỉ trao đổi" keeps the current step, which holds the opener, though it has no message of its own.
    await progress(page).getByRole('button', { name: 'Chỉ trao đổi' }).click()
    await opener.click()
    await more.fill('Tôi nộp hồ sơ ở phường được không?')
    await progress(page).getByRole('button', { name: 'Gửi', exact: true }).click()
    await confirmSend(page)
    await expect(thread(page).getByRole('listitem').filter({ hasText: 'Tôi nộp hồ sơ ở phường được không?' })).toBeVisible()
    await expect(opener).toBeFocused()
    await progress(page).getByRole('button', { name: 'Tất cả' }).click()
  })

  await test.step('a note left open when the question goes for approval stays, read-only, with a line saying so', async () => {
    await opener.click()
    await more.fill('Xin hỏi thêm về nơi nộp')
    await staffApi('cv', `/questions/${id}/draft`, { method: 'PUT', body: DRAFT })
    await post('cv', `/questions/${id}/submit`)
    await expect(holder(page, 'Lãnh đạo Sở đang duyệt')).toBeVisible()
    await expect(more).toHaveValue('Xin hỏi thêm về nơi nộp')
    await expect(more).toHaveAttribute('readonly', '')
    await expect(page.getByText('Câu hỏi này không còn nhận tin nữa.', { exact: false })).toBeVisible()
    await expect(progress(page).getByRole('button', { name: 'Gửi', exact: true })).toHaveCount(0)
  })
})

test('a choice the citizen taps is kept in the exchange as "Bạn chọn", and the question moves to the Sở', async ({ page }) => {
  const { code, id } = await newQuestion('Xin cấp hộ chiếu cho con dưới 14 tuổi cần những gì?')
  await post('cv', `/questions/${id}/classify`, { action: 'clarify' })
  await post('cv', `/questions/${id}/ask-citizen`, { text: ASK, options: CHOICES })
  await page.goto(`/theo-doi?ma=${code}`)
  await expect(holder(page, 'Sở đang chờ bạn trả lời')).toBeVisible()
  await page.getByRole('list', { name: 'Các lựa chọn' }).getByRole('button', { name: CHOICES[1] }).click()
  await confirmSend(page)
  await expect(holder(page, 'Chuyên viên Sở đang đọc câu trả lời của bạn')).toBeVisible()
  await expect(thread(page).getByRole('listitem')).toHaveCount(2)
  const answer = thread(page).getByRole('listitem').last()
  await expect(answer).toContainText(CHOICES[1])
  await expect(answer).toContainText('Bạn chọn')
  await expect(thread(page).getByRole('listitem').first()).not.toContainText('Bạn chọn')
  await expect(roleStrip(page).locator(':scope > [aria-current="true"] b')).toHaveText('Chuyên viên Sở')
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
  test.skip(!LARGE_OFFERED, 'Chữ lớn is turned off (LARGE_OFFERED in app/web/lib/largeText.js)')
  const { code, id } = await newQuestion('Tôi già rồi, xin hộ chiếu có phải đi xa không?')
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
  await confirmSend(page)
  await expect(step.getByRole('heading', { name: 'Chuyên viên Sở đang đọc câu trả lời của bác' })).toBeVisible()
  await expect(step.getByRole('list', { name: 'Các lựa chọn' })).toHaveCount(0)
})
