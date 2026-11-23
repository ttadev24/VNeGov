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
import { LLM_MS, MARRIED_BEFORE, ask, basisLinks, sendToOfficer } from './lib/citizen.mjs'
import { SERVICE, authFile, sendQuestion, staffApi } from './lib/stack.mjs'

// Design 2026-11-13-luong-moi, section 7: a citizen's question without basis goes round the Sở (Chuyên viên drafts, Lãnh đạo
// returns it once, then approves), comes back to the citizen, and the next citizen gets the answer from the knowledge store.
// The driving-licence question is out of scope for every procedure. It is in no case of app/eval/assistant-cases.json,
// scripts/e2e.sh or scripts/seed-demo.py, and carries the run's stamp, so the item each run approves answers only that run's
// question and never an evaluation case.
const stamp = Date.now().toString(36)
const QUESTION = `Xin cấp giấy phép lái xe hạng B lần đầu cần hồ sơ gì? (đợt thử ${stamp})`
const FAMILY = 'Hồ sơ cấp giấy phép lái xe hạng B lần đầu'
const TITLE = `${FAMILY} (kiểm thử ${stamp})`
const REASON = 'Cần nói rõ người dân liên hệ cơ quan nào.'
const ADDED = ' Người dân liên hệ Sở Xây dựng hoặc cơ sở đào tạo lái xe để được hướng dẫn.'
// What the Chuyên viên writes when the model found no source: no figure, citing a published procedure and an article in force.
const BY_HAND = 'Cấp giấy phép lái xe không thuộc các thủ tục do phường, xã giải quyết, nên hệ thống này chưa hướng dẫn được. Xin liên hệ cơ quan cấp giấy phép lái xe.'
const BY_HAND_SERVICE = { code: '1.001193', label: 'Thủ tục Đăng ký khai sinh' }
const BY_HAND_ARTICLE = { query: '123/2015', label: /Điều 22/ }
const PASSED = ['Trích dẫn hợp lệ', 'Con số khớp nguồn', 'Căn cứ còn hiệu lực']

const checks = (page) => page.getByRole('list', { name: 'Kết quả máy kiểm' }).getByRole('listitem')
// The question's row of the queue table, the default view of Hàng việc.
const queueRow = (page, code) => page.getByRole('table', { name: 'Danh sách câu hỏi' }).getByRole('row').filter({ hasText: code })

/**
 * The Chuyên viên answers by hand from sources the model did not find: drops what the draft cited, writes the answer, and cites a
 * procedure and an article through "Thêm căn cứ" (screen 9). Returns the labels of what is cited.
 */
async function citeByHand(page) {
  const chips = page.getByRole('list', { name: 'Căn cứ đã trích' }).getByRole('button', { name: /^Bỏ căn cứ / })
  while (await chips.count()) await chips.first().click()
  await expect(page.getByText('Chưa trích căn cứ nào.')).toBeVisible()
  await page.getByRole('textbox', { name: 'Câu trả lời cho người dân' }).fill(BY_HAND)
  const add = page.getByRole('group', { name: 'Thêm căn cứ' })
  await add.getByRole('combobox', { name: 'Hoặc trích một thủ tục đang công bố' }).selectOption(BY_HAND_SERVICE.code)
  await add.getByRole('button', { name: 'Thêm thủ tục' }).click()
  await add.getByRole('textbox', { name: /Tìm điều luật/ }).fill(BY_HAND_ARTICLE.query)
  await add.getByRole('button', { name: 'Tìm' }).click()
  await add.getByRole('list', { name: 'Kết quả tìm điều luật' }).getByRole('listitem').filter({ hasText: BY_HAND_ARTICLE.label }).first().getByRole('button', { name: 'Chọn' }).click()
  const cited = page.getByRole('list', { name: 'Căn cứ đã trích' }).getByRole('listitem')
  await expect(cited).toHaveCount(2)
  await expect(cited.first()).toContainText(BY_HAND_SERVICE.label)
  await expect(cited.last()).toContainText(BY_HAND_ARTICLE.label)
}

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

  await test.step('the citizen asks, has no sure answer, and sends the question to the Sở', async () => {
    await citizen.goto('/hoi-dap')
    const reply = await ask(citizen, QUESTION)
    // A stack that already approved this question answers it from the store; the citizen can still ask an officer from there.
    await sendToOfficer(reply)
    await expect(reply.getByText('Đã gửi cho Sở', { exact: true })).toBeVisible()
    code = (await reply.locator('code').textContent()).trim()
  })

  await test.step('the Chuyên viên finds it under Mới, classifies it as a new answer and gets the AI draft with its checks', async () => {
    await cv.goto('/so/hang-viec')
    await queueRow(cv, code).getByRole('button').click()
    const pane = cv.getByRole('region', { name: QUESTION })
    await expect(pane.getByText(code)).toBeVisible()
    await pane.getByRole('button', { name: 'Soạn trả lời mới' }).click()
    await expect(cv).toHaveURL(/\/so\/hang-viec\?id=/)
    id = new URL(cv.url()).searchParams.get('id')
    await expect(cv.getByRole('heading', { name: 'Soạn trả lời', level: 1 })).toBeVisible()
    // The draft is asked for on opening; it ends as a draft with chips, or as a note that the specialist writes it by hand.
    const drafted = cv.getByText('Bản nháp AI', { exact: true })
    await expect(drafted.or(cv.getByText('Hãy tự soạn từ nguồn'))).toBeVisible({ timeout: LLM_MS })
    if (await drafted.isVisible()) await expect(checks(cv)).toHaveCount(3)
    // The model may answer outside its tool (seen: the call written as text); the screen then asks the specialist to write it.
    else test.info().annotations.push({ type: 'model', description: 'no AI draft; the specialist writes the answer by hand' })
  })

  await test.step('the Chuyên viên writes the title in general words, saves, and submits once the three checks pass', async () => {
    await cv.getByRole('textbox', { name: 'Tiêu đề mục tri thức' }).fill(TITLE)
    if (await cv.getByText('Bản nháp AI', { exact: true }).isVisible()) await saveAndCheck(cv)
    if ((await checks(cv).count()) !== 3 || !(await checks(cv).allTextContents()).every((t, i) => t.includes(PASSED[i]))) {
      // The model found nothing it could cite (a question without basis usually reaches the Sở so): the specialist cites by hand.
      test.info().annotations.push({ type: 'model', description: `AI draft failed its checks (${(await checks(cv).allTextContents()).join(' | ')}); cited by hand` })
      await citeByHand(cv)
      await saveAndCheck(cv)
    }
    await expect(checks(cv)).toHaveText(PASSED.map((t) => new RegExp(t)))
    await cv.getByRole('button', { name: 'Trình Lãnh đạo Sở' }).click()
    await expect(cv).toHaveURL(/\/so\/hang-viec$/)
    await expect(queueRow(cv, code).getByText('Chờ duyệt', { exact: true })).toBeVisible()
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
    await expect(citizen.getByRole('region', { name: 'Tiến độ' }).getByRole('list', { name: 'Các bước' }).locator(':scope > li').last()).toHaveAttribute('data-state', 'done')
  })

  await test.step('asked again, the assistant answers from the knowledge store and says it is the Sở\'s answer', async () => {
    // The item reaches retrieval a moment after the approval (embedding), and the assistant reloads its lists every 30 seconds.
    let cited = []
    await expect(async () => {
      await citizen.evaluate(() => sessionStorage.clear())
      await citizen.goto('/hoi-dap')
      const reply = await ask(citizen, QUESTION)
      await expect(reply.locator('.answer-card')).toBeVisible({ timeout: 1000 })
      cited = (await basisLinks(reply)).filter((l) => l.name.includes('theo trả lời của Sở Tư pháp')).map((l) => l.href)
      expect(cited.length, 'the answer cites the Sở\'s answer').toBeGreaterThan(0)
    }).toPass({ intervals: [20_000], timeout: 5 * 60_000 })
    test.info().annotations.push({ type: 'knowledge', description: `approved ${knowledgeId}; the second answer cites ${cited.join(', ')}` })
    expect(cited.every((h) => /^\/id\/hoi-dap\/KT-\d+$/.test(h))).toBe(true)
    // A database that already ran this spec holds an earlier item for the same question, differing only by its stamp; retrieval
    // may rank that one first. Only such an earlier item of this question stands in for the one just approved.
    if (cited.includes(`/id/hoi-dap/${knowledgeId}`)) return
    const number = (h) => Number(/KT-(\d+)$/.exec(h)[1])
    for (const href of cited) {
      const item = await (await citizen.request.get(href, { headers: { Accept: 'application/ld+json' } })).json()
      expect(item.name.startsWith(`${FAMILY} (`) && number(href) < number(knowledgeId), `${href} is neither ${knowledgeId} nor an earlier item of this question`).toBe(true)
    }
  })
})

// The model finds nothing to cite for a question without basis, and the checks refuse a draft without a known source, so screen 9
// must let the specialist add one.
test('the Chuyên viên can cite a source the AI did not find', async ({ browser }) => {
  test.setTimeout(LLM_MS + 60_000)
  const { code } = await sendQuestion(QUESTION)
  const cv = await (await browser.newContext({ storageState: authFile('cv') })).newPage()
  await cv.goto('/so/hang-viec')
  await queueRow(cv, code).getByRole('button').click()
  await cv.getByRole('region', { name: QUESTION }).getByRole('button', { name: 'Soạn trả lời mới' }).click()
  await expect(cv.getByText('Bản nháp AI', { exact: true }).or(cv.getByText('Hãy tự soạn từ nguồn'))).toBeVisible({ timeout: LLM_MS })
  await cv.getByRole('textbox', { name: 'Tiêu đề mục tri thức' }).fill(TITLE)
  await citeByHand(cv)
  await saveAndCheck(cv)
  await expect(checks(cv)).toHaveText(PASSED.map((t) => new RegExp(t)))
  // The server rebuilt each label from the id it keeps.
  await expect(cv.getByRole('list', { name: 'Căn cứ đã trích' }).getByRole('listitem')).toHaveCount(2)
  await expect(cv.getByRole('button', { name: 'Trình Lãnh đạo Sở' })).toBeEnabled()
})

// Design 2026-11-16-lam-ro-voi-nguoi-dan, section 6.9: from the question to "Đã rõ" the Clarify stage needs no model when the
// officer uses the rule suggestion, so this runs on a stack without the LLM. The citizen answers on the tracking page in another
// browser context, and the choice becomes a fact of the question.
test('the Chuyên viên clarifies a question with the citizen from the rule suggestion, and drafts once it is clear', async ({ browser }) => {
  const question = `Tôi cần giấy xác nhận tình trạng hôn nhân thì chuẩn bị gì? (đợt thử ${stamp})`
  const { code } = await sendQuestion(question, { reason: 'Người dân muốn hỏi cán bộ', serviceCode: SERVICE })
  const cv = await (await browser.newContext({ storageState: authFile('cv') })).newPage()
  const citizen = await (await browser.newContext()).newPage()
  const compose = cv.getByRole('textbox', { name: 'Câu hỏi cho người dân' })
  let id

  await test.step('the Chuyên viên takes the new question into Làm rõ', async () => {
    await cv.goto('/so/hang-viec')
    await queueRow(cv, code).getByRole('button').click()
    await cv.getByRole('region', { name: question }).getByRole('button', { name: 'Cần làm rõ với người dân' }).click()
    await expect(cv).toHaveURL(/\/so\/hang-viec\?id=/)
    id = new URL(cv.url()).searchParams.get('id')
    await expect(cv.getByRole('heading', { name: 'Làm rõ với người dân', level: 1 })).toBeVisible()
  })

  const pane = cv.getByRole('region', { name: question })
  // One row per message; the choices the Sở offered are a list inside the row.
  const messages = (where) => where.getByRole('list', { name: 'Trao đổi với người dân' }).locator(':scope > li')
  await test.step('"Dùng" pours the rule question into the box with its fixed choices, and "Gửi cho người dân" asks the citizen', async () => {
    const suggestion = pane.getByRole('listitem').filter({ hasText: 'Từ quy tắc' })
    await expect(suggestion).toContainText(MARRIED_BEFORE)
    await suggestion.getByRole('button', { name: 'Dùng' }).click()
    await expect(compose).toHaveValue(MARRIED_BEFORE)
    await expect(pane.getByRole('list', { name: 'Lựa chọn từ quy tắc' }).getByRole('listitem')).toHaveText(['Chưa từng', 'Đã ly hôn', 'Vợ/chồng đã mất'])
    await pane.getByRole('button', { name: 'Gửi cho người dân' }).click()
    await expect(pane.getByText(/^Đang chờ người dân trả lời\./)).toBeVisible()
    await expect(messages(pane)).toHaveCount(1)
    await expect(messages(pane).first()).toContainText(MARRIED_BEFORE)
    // The officer can write again at once: the focus is back in the emptied box.
    await expect(compose).toHaveValue('')
    await expect(compose).toBeFocused()
  })

  await test.step('the tracking page says the Sở waits for the citizen, with the three choices; the citizen taps "Đã ly hôn"', async () => {
    await citizen.goto(`/theo-doi?ma=${code}`)
    await expect(citizen.getByRole('heading', { name: 'Sở đang chờ bạn trả lời', level: 2 })).toBeVisible()
    await expect(citizen.getByText(MARRIED_BEFORE).first()).toBeVisible()
    const choices = citizen.getByRole('list', { name: 'Các lựa chọn' }).getByRole('button')
    await expect(choices).toHaveText(['Chưa từng', 'Đã ly hôn', 'Vợ/chồng đã mất'])
    await choices.filter({ hasText: 'Đã ly hôn' }).click()
    // The tracking page asks before it sends the choice.
    await citizen.getByRole('dialog').getByRole('button', { name: 'Gửi cho Sở', exact: true }).click()
    const holder = citizen.getByRole('heading', { name: 'Chuyên viên Sở đang đọc câu trả lời của bạn', level: 2 })
    await expect(holder).toBeVisible()
    await expect(holder).toBeFocused()
    await expect(citizen.getByRole('list', { name: 'Các lựa chọn' })).toHaveCount(0)
  })

  await test.step('the open Clarify pane shows the answer by itself and the fact it recorded', async () => {
    // The pane reads the question again every 5 seconds while the citizen is asked.
    await expect(pane.getByText('Người dân đã trả lời.', { exact: true })).toBeVisible({ timeout: 15_000 })
    await expect(messages(pane)).toHaveCount(2)
    await expect(messages(pane).last()).toHaveAttribute('data-from', 'dan')
    await expect(messages(pane).last()).toContainText('Đã ly hôn')
    await expect(pane.getByText('Dữ kiện đã ghi từ lựa chọn của người dân')).toBeVisible()
    const detail = await staffApi('cv', `/questions/${id}`)
    expect(detail.context.facts).toMatchObject({ 'tinh-trang-truoc': 'ly-hon' })
  })

  await test.step('the queue labels the question "Người dân đã trả lời"', async () => {
    await cv.goto('/so/hang-viec')
    await expect(queueRow(cv, code).getByText('Người dân đã trả lời', { exact: true })).toBeVisible()
  })

  await test.step('"Đã rõ, soạn trả lời" opens the drafting screen with the exchange', async () => {
    await cv.goto(`/so/hang-viec?id=${id}`)
    await pane.getByRole('button', { name: 'Đã rõ, soạn trả lời' }).click()
    await expect(cv.getByRole('heading', { name: 'Soạn trả lời', level: 1 })).toBeVisible()
    await expect(messages(cv)).toHaveCount(2)
    await expect(messages(cv).first()).toContainText(MARRIED_BEFORE)
    await expect(cv.getByRole('textbox', { name: 'Câu trả lời cho người dân' })).toBeVisible()
    expect((await staffApi('cv', `/questions/${id}`)).status).toBe('dang-soan')
  })
})
