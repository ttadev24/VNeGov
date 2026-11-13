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
import { LLM_MS, ask } from './lib/citizen.mjs'
import { authFile, sendQuestion, staffApi } from './lib/stack.mjs'

// Design 2026-11-13-luong-moi, section 7: a citizen's question without basis goes round the Sở (Chuyên viên drafts, Lãnh đạo
// returns it once, then approves), comes back to the citizen, and the next citizen gets the answer from the knowledge store.
// The passport question is out of scope for every procedure (app/eval/assistant-cases.json, o02).
const QUESTION = 'Làm hộ chiếu phổ thông lần đầu mất bao lâu?'
const TITLE = 'Thời gian làm hộ chiếu phổ thông lần đầu'
const REASON = 'Cần nói rõ người dân liên hệ cơ quan nào.'
const ADDED = ' Người dân liên hệ cơ quan quản lý xuất nhập cảnh để được hướng dẫn.'
// A fixed answer with no figure, grounded in a published procedure, as scripts/e2e.sh uses when the model's draft fails its checks.
const FALLBACK = 'Hộ chiếu phổ thông không thuộc các thủ tục do phường, xã giải quyết, nên hệ thống này chưa hướng dẫn được. Xin liên hệ cơ quan quản lý xuất nhập cảnh.'
const FALLBACK_SOURCE = 'service:1.001193'
const PASSED = ['Trích dẫn hợp lệ', 'Con số khớp nguồn', 'Căn cứ còn hiệu lực']

const checks = (page) => page.getByRole('list', { name: 'Kết quả máy kiểm' }).getByRole('listitem')

async function saveAndCheck(page) {
  await page.getByRole('button', { name: 'Lưu và kiểm' }).click()
  await expect(page.getByRole('button', { name: 'Lưu và kiểm' })).toBeDisabled() // saved: nothing left to save
  await expect(checks(page)).toHaveCount(3)
}

test('a question goes round the Sở with four eyes and the next citizen is answered from the knowledge store', async ({ browser }) => {
  test.setTimeout(15 * 60_000)
  const citizen = await (await browser.newContext()).newPage()
  const cv = await (await browser.newContext({ storageState: authFile('cv') })).newPage()
  const ld = await (await browser.newContext({ storageState: authFile('ld') })).newPage()
  let code, id, knowledgeId
  // On a store that already answers this question (an earlier run, or scripts/e2e.sh), the re-ask may cite the older item.
  const earlier = (await staffApi('ld', '/knowledge')).some((k) => k.status === 'dang-dung' && /hộ chiếu/i.test(k.title))

  await test.step('the citizen asks, has no sure answer, and sends the question to the Sở', async () => {
    await citizen.goto('/hoi-dap')
    const reply = await ask(citizen, QUESTION)
    // A stack that already approved this question answers it from the store; the citizen can still ask an officer from there.
    await reply.getByRole('button', { name: 'Hỏi cán bộ' }).click()
    await expect(reply.getByText('Đã gửi cho Sở', { exact: true })).toBeVisible()
    code = (await reply.locator('code').textContent()).trim()
  })

  await test.step('the Chuyên viên finds it under Mới, classifies it as a new answer and gets the AI draft with its checks', async () => {
    await cv.goto('/so/hang-viec')
    const lane = cv.getByRole('region', { name: /^Mới/ })
    await lane.getByRole('button').filter({ hasText: code }).click()
    const pane = cv.getByRole('region', { name: QUESTION })
    await expect(pane.getByText(code)).toBeVisible()
    await pane.getByRole('button', { name: 'Soạn trả lời mới' }).click()
    await expect(cv).toHaveURL(/\/so\/hang-viec\?id=/)
    id = new URL(cv.url()).searchParams.get('id')
    await expect(cv.getByRole('heading', { name: 'Soạn trả lời', level: 1 })).toBeVisible()
    // The draft is asked for on opening; it ends as a draft with chips, or as a note that the specialist writes it by hand.
    const drafted = cv.getByText('Bản nháp AI', { exact: true })
    await expect(drafted.or(cv.getByText('Hãy tự soạn câu trả lời từ nguồn'))).toBeVisible({ timeout: LLM_MS })
    await expect(drafted, 'the model drafted an answer').toBeVisible()
    await expect(checks(cv)).toHaveCount(3)
  })

  await test.step('the Chuyên viên writes the title in general words, saves, and submits once the three checks pass', async () => {
    await cv.getByRole('textbox', { name: 'Tiêu đề mục tri thức' }).fill(TITLE)
    await saveAndCheck(cv)
    if (!(await checks(cv).allTextContents()).every((t, i) => t.includes(PASSED[i]))) {
      // The screen has no way to add a source the model did not find (see the last test of this file), so the fixed draft of
      // scripts/e2e.sh is saved through the API and the flow goes on in the browser from there.
      test.info().annotations.push({ type: 'workaround', description: `AI draft failed its checks (${(await checks(cv).allTextContents()).join(' | ')}); fixed draft saved through the API` })
      await staffApi('cv', `/questions/${id}/draft`, { method: 'PUT', body: { title: TITLE, text: FALLBACK, citations: [{ id: FALLBACK_SOURCE }] } })
      await cv.reload()
    }
    await expect(checks(cv)).toHaveText(PASSED.map((t) => new RegExp(t)))
    await cv.getByRole('button', { name: 'Trình Lãnh đạo Sở' }).click()
    await expect(cv).toHaveURL(/\/so\/hang-viec$/)
    const card = cv.getByRole('region', { name: /^Chờ duyệt/ }).getByRole('button').filter({ hasText: code })
    await expect(card.getByText('Đã trình')).toBeVisible()
  })

  await test.step('the Chuyên viên cannot approve: the approval page is closed to the role and the server refuses the call', async () => {
    await cv.goto('/so/duyet')
    await expect(cv.getByText('Tài khoản của bạn không có vai Lãnh đạo Sở nên không mở được trang này.')).toBeVisible()
    await expect(cv.getByRole('button', { name: 'Duyệt và phát hành' })).toHaveCount(0)
    await expect(staffApi('cv', `/questions/${id}/approve`, { method: 'POST', body: {} })).rejects.toThrow(/HTTP 403/)
  })

  const openInBox = async () => {
    await ld.goto('/so/duyet')
    await ld.getByRole('button').filter({ hasText: TITLE }).filter({ hasText: 'Câu trả lời' }).first().click()
    const detail = ld.getByRole('region', { name: TITLE })
    await expect(detail).toBeVisible()
    return detail
  }

  await test.step('the Lãnh đạo sees the three effects, and the return dialog refuses a reason under 5 characters', async () => {
    const detail = await openInBox()
    await expect(detail.getByText(/^Soạn bởi /)).toBeVisible()
    const effects = detail.getByRole('region', { name: 'Ba việc sẽ xảy ra khi bấm Duyệt' }).getByRole('listitem')
    await expect(effects).toHaveCount(3)
    await expect(effects).toContainText(['Thành mục tri thức', `Qua mã theo dõi ${code}`, 'Ghi sổ duyệt chỉ thêm'])

    await detail.getByRole('button', { name: 'Trả về kèm lý do' }).click()
    const dialog = ld.getByRole('dialog', { name: 'Trả về kèm lý do' })
    await dialog.getByRole('textbox', { name: 'Lý do trả về' }).fill('abc')
    await expect(dialog.getByRole('button', { name: 'Trả về', exact: true })).toBeDisabled()
    await expect(dialog.getByText('Lý do cần ít nhất 5 ký tự')).toBeVisible()
    await dialog.getByRole('textbox', { name: 'Lý do trả về' }).fill(REASON)
    await dialog.getByRole('button', { name: 'Trả về', exact: true }).click()
    await expect(dialog).toBeHidden()
    await expect(ld.getByText(`Đã trả "${TITLE}" về chuyên viên kèm lý do.`)).toBeVisible()
  })

  await test.step('the Chuyên viên reads the reason, adds what was asked and submits again', async () => {
    await cv.goto(`/so/hang-viec?id=${id}`)
    await expect(cv.getByText(`Lãnh đạo Sở trả về: ${REASON}`)).toBeVisible()
    const text = cv.getByRole('textbox', { name: 'Câu trả lời cho người dân' })
    await text.fill(`${await text.inputValue()}${ADDED}`)
    await saveAndCheck(cv)
    await expect(checks(cv)).toHaveText(PASSED.map((t) => new RegExp(t)))
    await cv.getByRole('button', { name: 'Trình Lãnh đạo Sở' }).click()
    await expect(cv).toHaveURL(/\/so\/hang-viec$/)
  })

  await test.step('the Lãnh đạo approves; the answer becomes a knowledge item', async () => {
    const detail = await openInBox()
    await expect(detail.getByText(ADDED.trim(), { exact: false })).toBeVisible()
    await detail.getByRole('button', { name: 'Duyệt và phát hành' }).click()
    const notice = ld.getByText(/^Đã duyệt và phát hành ".*", mã tri thức KT-\d+\.$/)
    await expect(notice).toBeVisible()
    knowledgeId = /KT-\d+/.exec(await notice.textContent())[0]
  })

  await test.step('the citizen opens the code and reads the approved answer', async () => {
    await expect(async () => {
      await citizen.goto(`/theo-doi?ma=${code}`)
      await expect(citizen.getByRole('region', { name: 'Câu trả lời của Sở' })).toBeVisible({ timeout: 5000 })
    }).toPass({ timeout: 60_000 })
    const answer = citizen.getByRole('region', { name: 'Câu trả lời của Sở' })
    await expect(answer.getByText('Đã được Lãnh đạo Sở duyệt')).toBeVisible()
    await expect(answer).toContainText(ADDED.trim())
    await expect(citizen.getByRole('list', { name: 'Tiến độ câu hỏi' }).getByRole('listitem').last()).toHaveAttribute('data-state', 'done')
  })

  await test.step('asked again, the assistant answers from the knowledge store and says it is the Sở\'s answer', async () => {
    // The item reaches retrieval a moment after the approval (embedding), and the assistant reloads its lists every 30 seconds.
    await expect(async () => {
      await citizen.evaluate(() => sessionStorage.clear())
      await citizen.goto('/hoi-dap')
      const reply = await ask(citizen, QUESTION)
      await expect(reply.getByRole('complementary', { name: 'Căn cứ' }).getByRole('link', { name: 'theo trả lời của Sở Tư pháp' }).first()).toBeVisible({ timeout: 1000 })
    }).toPass({ intervals: [20_000], timeout: 5 * 60_000 })
    const cited = await citizen.getByRole('link', { name: 'theo trả lời của Sở Tư pháp' }).evaluateAll((as) => as.map((a) => a.getAttribute('href')))
    test.info().annotations.push({ type: 'knowledge', description: `approved ${knowledgeId}; the second answer cites ${cited.join(', ')}` })
    expect(cited.every((h) => /^\/id\/hoi-dap\/KT-\d+$/.test(h))).toBe(true)
    if (!earlier) expect(cited, 'the item just approved is the one cited').toContain(`/id/hoi-dap/${knowledgeId}`)
  })
})

// Screen 9 lets the Chuyên viên remove a source but not add one, and the checks refuse a draft without a known source, so a
// question the model found nothing for (the very questions sent to the Sở) cannot be answered from the screen.
test('the Chuyên viên can add a source the AI did not find', async ({ browser }) => {
  const { code } = await sendQuestion(QUESTION)
  const row = (await staffApi('cv', '/questions')).find((q) => q.code === code)
  await staffApi('cv', `/questions/${row.id}/classify`, { method: 'POST', body: { action: 'draft' } })
  await staffApi('cv', `/questions/${row.id}/draft`, { method: 'PUT', body: { title: TITLE, text: FALLBACK, citations: [] } })
  const cv = await (await browser.newContext({ storageState: authFile('cv') })).newPage()
  await cv.goto(`/so/hang-viec?id=${row.id}`)
  await expect(cv.getByRole('heading', { name: 'Soạn trả lời', level: 1 })).toBeVisible()
  await expect(cv.getByText('Chưa trích căn cứ nào.')).toBeVisible()
  await expect(cv.getByRole('textbox', { name: /Tìm điều luật/ }), 'a way to find and add a source').toBeVisible()
})
