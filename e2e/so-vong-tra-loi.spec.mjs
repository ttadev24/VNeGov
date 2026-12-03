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
import { LLM_MS, MARRIED_BEFORE, ask, basisLinks, sendToOfficer } from './lib/citizen.mjs'
import { SERVICE, approvedItem, authFile, lowContrast, publicApi, sendQuestion, staffApi } from './lib/stack.mjs'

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
// The question's row of the queue table, the view "Bảng" of Hàng việc. A page that reads the table opens with "Bảng" saved, as an
// officer who picked it would. The table shows ten rows a page by deadline, so the row is found through the search first.
const queueRow = (page, code) => page.getByRole('table', { name: 'Danh sách câu hỏi' }).getByRole('row').filter({ hasText: code })
async function findRow(page, code) {
  await page.getByRole('searchbox', { name: 'Tìm câu hỏi hoặc mã theo dõi' }).fill(code)
  return queueRow(page, code)
}
const TABLE_VIEW = () => localStorage.setItem('vnegov.queueView', 'bang')
// Hàng việc opens on the table (DESIGN.md section 5, Queue table); the desk's tests open it as an officer who picked the desk.
// Only when nothing is saved, so a test that switches the view keeps its choice over a reload.
const DESK_VIEW = () => { if (!localStorage.getItem('vnegov.queueView')) localStorage.setItem('vnegov.queueView', 'ban') }
async function deskContext(browser, role, options = {}) {
  const context = await browser.newContext({ storageState: authFile(role), ...options })
  await context.addInitScript(DESK_VIEW)
  return context
}
async function staffPage(browser, role) {
  const context = await browser.newContext({ storageState: authFile(role) })
  await context.addInitScript(TABLE_VIEW)
  return context.newPage()
}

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
  const cv = await staffPage(browser, 'cv')
  const ld = await staffPage(browser, 'ld')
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
    await (await findRow(cv, code)).getByRole('button').click()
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
    await expect((await findRow(cv, code)).getByText('Chờ duyệt', { exact: true })).toBeVisible()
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
    await expect(detail.getByText(ADDED.trim(), { exact: false }).first()).toBeVisible()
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
  const cv = await staffPage(browser, 'cv')
  await cv.goto('/so/hang-viec')
  await (await findRow(cv, code)).getByRole('button').click()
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
  const cv = await staffPage(browser, 'cv')
  const citizen = await (await browser.newContext()).newPage()
  const compose = cv.getByRole('textbox', { name: 'Câu hỏi cho người dân' })
  let id

  await test.step('the Chuyên viên takes the new question into Làm rõ', async () => {
    await cv.goto('/so/hang-viec')
    await (await findRow(cv, code)).getByRole('button').click()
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
    await expect((await findRow(cv, code)).getByText('Người dân đã trả lời', { exact: true })).toBeVisible()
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

// Design 2026-11-30-v5-hang-viec, sections 6 and 7: the desk of Hàng việc (the table is the default since the design team's mockup,
// so these tests open the desk through deskContext). The strip and the cards are read
// from fixed rows and clusters, so the counts do not depend on what else is open on the stack; the pane uses real questions.
const VN = (days, time) => `${new Date(Date.now() + days * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })}T${time}+07:00`
const fakeId = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const fakeRow = (n, status, dueAt) => ({
  id: fakeId(n), code: `HD-TEST-${String(n).padStart(4, '0')}`, question: `Câu hỏi mẫu số ${n} của bàn thư (kiểm thử)`, status, dueAt,
  overdue: false, source: 'nguoi-dan', waitExpired: false, citizenWrote: false, notifies: false, similarCount: 0, draftedBy: null,
  createdAt: new Date(Date.now() - 86_400_000).toISOString(),
})
function deskFixture() {
  const late = Array.from({ length: 26 }, (_, i) => fakeRow(i + 1, 'moi', new Date(Date.now() - (i + 1) * 3_600_000).toISOString()))
  const today = [fakeRow(30, 'moi', VN(0, '23:59:00'))]
  const tomorrow = [fakeRow(31, 'dang-soan', VN(1, '12:00:00')), fakeRow(32, 'moi', VN(1, '12:00:00'))]
  const later = [fakeRow(33, 'cho-duyet', VN(4, '12:00:00'))]
  const waiting = [fakeRow(34, 'cho-dan', VN(-2, '12:00:00')), fakeRow(35, 'cho-dan', VN(-1, '12:00:00'))]
  const cluster = (rows, dueAt, knowledge = null) => ({
    id: rows[0].id, representative: { id: rows[0].id, code: rows[0].code, question: rows[0].question }, serviceCode: null,
    people: rows.length, dueAt, rows: rows.map((r) => r.id), knowledge,
  })
  const rows = [...late, ...today, ...tomorrow, ...later, ...waiting]
  // Listed out of order: the desk puts the nearest deadline first and the card with none last.
  const clusters = [cluster(waiting, null), cluster(later, later[0].dueAt), cluster(today, today[0].dueAt, { id: 'KT-9999', title: 'Mục mẫu' }),
    cluster(tomorrow, tomorrow[0].dueAt), cluster(late, late.at(-1).dueAt)]
  return { rows, clusters: { clusters, grouped: true, capped: false } }
}
const strip = (page) => page.getByRole('group', { name: 'Lọc theo hạn trả lời' })
const cards = (page) => page.getByRole('list', { name: 'Các cụm câu hỏi' }).getByRole('listitem')
const card = (page, question) => cards(page).filter({ has: page.getByRole('heading', { name: question, exact: true }) })
const clusterPane = (page) => page.getByRole('region', { name: 'Cụm câu hỏi' })

/** The cluster the server put a question in, once the clusters hold it. */
async function clusterOf(id) {
  let found
  await expect.poll(async () => {
    found = (await staffApi('cv', '/questions/clusters')).clusters.find((c) => c.rows.includes(id))
    return Boolean(found)
  }, { timeout: 30_000 }).toBe(true)
  return found
}

const openId = async (code) => (await staffApi('cv', '/questions')).find((q) => q.code === code).id

test('Hàng việc opens on the list: the lane figures, ten rows a page, and a figure or a line of «Cần chú ý» shows its questions', async ({ browser }) => {
  const page = await (await browser.newContext({ storageState: authFile('cv') })).newPage()
  const { rows, clusters } = deskFixture()
  await page.route('**/api/questions', (route) => (route.request().method() === 'GET' ? route.fulfill({ json: rows }) : route.fallback()))
  await page.route('**/api/questions/clusters', (route) => route.fulfill({ json: clusters }))
  await page.goto('/so/hang-viec')
  await expect(page.getByRole('group', { name: 'Cách hiển thị' }).getByRole('button', { name: 'Bảng' })).toHaveAttribute('aria-pressed', 'true')

  const figures = page.getByRole('group', { name: 'Số câu theo trạng thái' }).getByRole('button')
  await expect(figures).toHaveCount(4)
  await expect(figures.first()).toContainText('28')
  await expect(figures.first()).toContainText('26 câu quá hạn')
  const table = page.getByRole('table', { name: 'Danh sách câu hỏi' })
  await expect(table.getByRole('row')).toHaveCount(11)
  await expect(page.getByText('Hiển thị 1–10 trên 32 câu hỏi')).toBeVisible()
  await page.getByRole('navigation', { name: 'Phân trang' }).getByRole('button', { name: 'Trang 4' }).click()
  await expect(page.getByText('Hiển thị 31–32 trên 32 câu hỏi')).toBeVisible()

  await figures.nth(3).click()
  await expect(page.getByRole('group', { name: 'Lọc theo trạng thái' }).getByRole('button', { name: 'Chờ duyệt (1)' })).toHaveAttribute('aria-pressed', 'true')
  await expect(table.getByRole('row')).toHaveCount(2)

  await page.getByRole('button', { name: /26 câu đã quá hạn trả lời/ }).click()
  await expect(page.getByRole('combobox', { name: /Hạn trả lời/ })).toHaveValue('qua-han')
  await expect(page.getByText('Hiển thị 1–10 trên 26 câu hỏi')).toBeVisible()
})

test('the desk shows the five deadline groups and filters by one', async ({ browser }) => {
  const page = await (await deskContext(browser, 'cv')).newPage()
  const { rows, clusters } = deskFixture()
  await page.route('**/api/questions', (route) => (route.request().method() === 'GET' ? route.fulfill({ json: rows }) : route.fallback()))
  await page.route('**/api/questions/clusters', (route) => route.fulfill({ json: clusters }))
  await page.goto('/so/hang-viec')
  await expect(page.getByRole('group', { name: 'Cách hiển thị' }).getByRole('button', { name: 'Bàn thư' })).toHaveAttribute('aria-pressed', 'true')

  const groups = strip(page).getByRole('button')
  await expect(groups).toHaveCount(5)
  const names = ['Quá hạn 26', 'Hôm nay 1', 'Mai 2', 'Sau 1', 'Chờ dân 2']
  for (const [i, name] of names.entries()) await expect(groups.nth(i)).toHaveAccessibleName(name)
  // More than 24 questions: 24 dots and the rest as a number.
  await expect(groups.first()).toContainText('+2')

  const question = (n) => `Câu hỏi mẫu số ${n} của bàn thư (kiểm thử)`
  await expect(cards(page)).toHaveCount(5)
  await expect(cards(page).getByRole('heading')).toHaveText([question(1), question(30), question(31), question(33), question(34)])
  await expect(card(page, question(1))).toContainText('26 người hỏi')
  await expect(card(page, question(30))).toContainText('KT-9999 có thể trả lời cụm này')

  const tomorrow = groups.nth(2)
  await tomorrow.click()
  await expect(tomorrow).toHaveAttribute('aria-pressed', 'true')
  await expect(cards(page).getByRole('heading')).toHaveText([question(31)])
  await tomorrow.click()
  await expect(tomorrow).toHaveAttribute('aria-pressed', 'false')
  await expect(cards(page)).toHaveCount(5)

  await groups.nth(4).click()
  await expect(cards(page)).toHaveCount(1)
  await expect(card(page, question(34))).toContainText('Tạm dừng')
  await expect(card(page, question(34))).toContainText('2 người hỏi')
})

test('a cluster opens its questions with no address', async ({ browser }) => {
  const stamp2 = Date.now().toString(36)
  const asked = [`Tôi làm mất giấy khai sinh của con, xin cấp lại bản sao thế nào? (kiểm thử ${stamp2} a)`,
    `Tôi làm mất giấy khai sinh của con, xin cấp lại bản sao như thế nào? (kiểm thử ${stamp2} b)`]
  const first = await publicApi('/questions', { method: 'POST', body: { question: asked[0], context: { reason: 'no-basis' }, email: 'nguoi-hoi@example.test' } })
  const second = await sendQuestion(asked[1])
  const ids = [await openId(first.code), await openId(second.code)]
  let cluster
  await expect.poll(async () => {
    cluster = (await staffApi('cv', '/questions/clusters')).clusters.find((c) => c.rows.includes(ids[0]))
    return ids.every((id) => cluster?.rows.includes(id))
  }, { message: 'the two questions are one cluster', timeout: 30_000 }).toBe(true)

  const page = await (await deskContext(browser, 'cv')).newPage()
  await page.goto('/so/hang-viec')
  await card(page, cluster.representative.question).getByRole('button', { name: 'Xem cụm' }).click()
  const pane = clusterPane(page)
  await expect(pane).toBeVisible()
  const bubbles = pane.getByRole('list', { name: 'Câu hỏi của người dân' }).getByRole('button')
  await expect(bubbles).toHaveCount(cluster.rows.length)
  for (const question of asked) await expect(bubbles.filter({ hasText: question })).toHaveCount(1)
  await expect(bubbles.filter({ hasText: cluster.representative.question })).toHaveAttribute('aria-pressed', 'true')
  // The answer slip of the selected question: a new one is classified first, by the specialist. (An older open question of an
  // earlier run may lead the cluster, in whatever state it was left.)
  if (ids.includes(cluster.id)) await expect(pane.getByRole('button', { name: 'Soạn trả lời mới' })).toBeVisible()
  await expect(pane).not.toContainText('@')
  await expect(pane).not.toContainText('example.test')

  await bubbles.filter({ hasText: asked[1] }).click()
  await expect(bubbles.filter({ hasText: asked[1] })).toHaveAttribute('aria-pressed', 'true')
  await expect(pane.getByRole('heading', { name: asked[1] })).toBeVisible()
})

test('when clusters cannot be read the table is shown with a line saying so', async ({ browser }) => {
  const page = await (await deskContext(browser, 'cv')).newPage()
  await page.route('**/api/questions/clusters', (route) => route.fulfill({ status: 500, json: { error: 'Lỗi thử' } }))
  await page.goto('/so/hang-viec')
  await expect(page.getByText('Không đọc được các cụm câu hỏi, nên hàng việc hiện ở dạng Bảng.')).toBeVisible()
  await expect(page.getByRole('table', { name: 'Danh sách câu hỏi' })).toBeVisible()
  await expect(strip(page)).toHaveCount(0)
  // The officer's choice stays the desk: it comes back once the clusters can be read.
  expect(await page.evaluate(() => localStorage.getItem('vnegov.queueView'))).toBe('ban')
})

test('the desk works with the keyboard alone', async ({ browser }) => {
  const question = `Tôi muốn đổi tên đệm cho con đã đăng ký khai sinh, cần giấy gì? (kiểm thử ${Date.now().toString(36)})`
  const { code } = await sendQuestion(question)
  const cluster = await clusterOf(await openId(code))
  const page = await (await deskContext(browser, 'cv')).newPage()
  await page.goto('/so/hang-viec')
  const views = page.getByRole('group', { name: 'Cách hiển thị' })
  await expect(card(page, cluster.representative.question)).toBeVisible()

  // Tab order: the view switch, the search of the list, then the strip.
  await views.getByRole('button', { name: 'Bàn thư' }).focus()
  await page.keyboard.press('Tab')
  await expect(views.getByRole('button', { name: 'Bảng' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(views.getByRole('button', { name: 'Cột' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('searchbox', { name: 'Tìm câu hỏi hoặc mã theo dõi' })).toBeFocused()
  await page.keyboard.press('Tab')
  const late = strip(page).getByRole('button').first()
  await expect(late).toBeFocused()
  await page.keyboard.press('Space')
  await expect(late).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Space')
  await expect(late).toHaveAttribute('aria-pressed', 'false')

  const open = card(page, cluster.representative.question).getByRole('button', { name: 'Xem cụm' })
  await open.focus()
  await page.keyboard.press('Enter')
  const pane = clusterPane(page)
  await expect(pane.getByRole('heading', { name: 'Cụm câu hỏi' })).toBeFocused()
  await page.keyboard.press('Tab')
  const close = pane.getByRole('button', { name: 'Đóng cụm' })
  await expect(close).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(pane.getByRole('list', { name: 'Câu hỏi của người dân' }).getByRole('button').first()).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')
  await expect(pane).toHaveCount(0)
  await expect(open).toBeFocused()
})

test('the pane closes when its cluster is gone and the heading takes the focus', async ({ browser }) => {
  test.setTimeout(2 * 60_000)
  const question = `Hộ tịch viên có ký thay khi người yêu cầu ốm không? (kiểm thử ${Date.now().toString(36)})`
  const { code } = await sendQuestion(question)
  const cluster = await clusterOf(await openId(code))
  const page = await (await deskContext(browser, 'cv')).newPage()
  await page.goto('/so/hang-viec')
  await card(page, cluster.representative.question).getByRole('button', { name: 'Xem cụm' }).click()
  await expect(clusterPane(page).getByRole('heading', { name: 'Cụm câu hỏi' })).toBeFocused()

  // The next read of the desk has neither the cluster nor its questions, as when they were answered elsewhere.
  await page.route('**/api/questions', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    const rows = await (await route.fetch()).json()
    return route.fulfill({ json: rows.filter((r) => !cluster.rows.includes(r.id)) })
  })
  await page.route('**/api/questions/clusters', async (route) => {
    const read = await (await route.fetch()).json()
    await route.fulfill({ json: { ...read, clusters: read.clusters.filter((c) => c.id !== cluster.id) } })
  })
  // The desk reads itself again every 15 seconds.
  await expect(clusterPane(page)).toHaveCount(0, { timeout: 40_000 })
  await expect(page.getByRole('heading', { name: 'Hàng việc', level: 1 })).toBeFocused()
})

// Review of the desk: a refresh, a regrouping or a click must never take away what the officer is typing in the slip. Two real
// questions are held as one cluster by a route on the clusters read; the second one is being drafted, with a saved draft, so the
// slip opens without the model.
async function draftingPair() {
  const s = Date.now().toString(36)
  const asked = [`Xin trích lục khai tử bản sao ở đâu? (kiểm thử ${s} a)`, `Xin trích lục khai tử bản sao nộp ở đâu? (kiểm thử ${s} b)`]
  const ids = []
  for (const question of asked) ids.push(await openId((await sendQuestion(question)).code))
  await staffApi('cv', `/questions/${ids[1]}/classify`, { method: 'POST', body: { action: 'draft' } })
  await staffApi('cv', `/questions/${ids[1]}/draft`, { method: 'PUT', body: { title: asked[1], text: 'Bản nháp đã lưu.', citations: [] } })
  return { asked, ids }
}
const asCluster = (ids, question) => ({ id: ids[0], representative: { id: ids[0], code: 'HD-XXXX-XXXX', question }, serviceCode: null, people: ids.length, dueAt: null, rows: ids, knowledge: null })
/** The clusters of a read, with those holding any of `ids` replaced by `own`. */
const replacing = (read, ids, own = []) => [...own, ...read.clusters.filter((c) => !c.rows.some((id) => ids.includes(id)))]
/** Serves the clusters read as `shape()` says at the time of the request. */
async function clustersAs(page, shape) {
  await page.route('**/api/questions/clusters', async (route) => {
    const read = await (await route.fetch()).json()
    await route.fulfill(shape(read))
  })
}
const nextClustersRead = (page) => page.waitForResponse((r) => r.url().endsWith('/api/questions/clusters'), { timeout: 40_000 })

test('text typed in the slip survives a refresh that regroups the cluster', async ({ browser }) => {
  test.setTimeout(3 * 60_000)
  const { asked, ids } = await draftingPair()
  let shape = (read) => ({ json: { ...read, clusters: replacing(read, ids, [asCluster(ids, asked[0])]) } })
  const page = await (await deskContext(browser, 'cv')).newPage()
  await clustersAs(page, (read) => shape(read))
  await page.goto('/so/hang-viec')
  await card(page, asked[0]).getByRole('button', { name: 'Xem cụm' }).click()
  const pane = clusterPane(page)
  await pane.getByRole('button').filter({ hasText: asked[1] }).click()
  const text = pane.getByRole('textbox', { name: 'Câu trả lời cho người dân' })
  await expect(text).toHaveValue('Bản nháp đã lưu.')
  await text.fill('Bản nháp đã lưu. Phần đang gõ dở.')

  // The oldest question leaves the cluster: the cluster now goes by the id of the second one.
  shape = (read) => ({ json: { ...read, clusters: replacing(read, ids, [asCluster([ids[1]], asked[1])]) } })
  await nextClustersRead(page)
  await expect(pane).toBeVisible()
  await expect(text).toHaveValue('Bản nháp đã lưu. Phần đang gõ dở.')
  // Grouping fails on the next read: every question alone.
  shape = (read) => ({ json: { ...read, grouped: false, clusters: replacing(read, ids, [asCluster([ids[0]], asked[0]), asCluster([ids[1]], asked[1])]) } })
  await nextClustersRead(page)
  await expect(page.getByText('Chưa gom được câu giống nhau')).toBeVisible()
  await expect(text).toHaveValue('Bản nháp đã lưu. Phần đang gõ dở.')
  // The question is taken out of the queue elsewhere: the text stays on screen with a notice.
  await page.route('**/api/questions', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    const rows = await (await route.fetch()).json()
    return route.fulfill({ json: rows.filter((r) => r.id !== ids[1]) })
  })
  shape = (read) => ({ json: { ...read, clusters: replacing(read, [ids[1]]) } })
  await nextClustersRead(page)
  await expect(pane.getByText(/đã rời hàng việc/)).toBeVisible()
  await expect(text).toHaveValue('Bản nháp đã lưu. Phần đang gõ dở.')
})

test('a click away from unsaved text asks first', async ({ browser }) => {
  test.setTimeout(3 * 60_000)
  const { asked, ids } = await draftingPair()
  const page = await (await deskContext(browser, 'cv')).newPage()
  await clustersAs(page, (read) => ({ json: { ...read, clusters: replacing(read, ids, [asCluster(ids, asked[0])]) } }))
  await page.goto('/so/hang-viec')
  await card(page, asked[0]).getByRole('button', { name: 'Xem cụm' }).click()
  const pane = clusterPane(page)
  const bubbles = pane.getByRole('list', { name: 'Câu hỏi của người dân' }).getByRole('button')
  await bubbles.filter({ hasText: asked[1] }).click()
  const text = pane.getByRole('textbox', { name: 'Câu trả lời cho người dân' })
  await text.fill('Phần đang gõ dở.')

  // Another bubble: asked first, and keeping the text keeps the slip.
  await bubbles.filter({ hasText: asked[0] }).click()
  const keep = page.getByRole('button', { name: 'Giữ để soạn tiếp' })
  await expect(page.getByText('Phần bạn đang gõ chưa được lưu và sẽ mất.')).toBeVisible()
  await expect(keep).toBeFocused()
  await keep.click()
  await expect(text).toHaveValue('Phần đang gõ dở.')
  await expect(bubbles.filter({ hasText: asked[1] })).toHaveAttribute('aria-pressed', 'true')
  // A view switch asks too.
  await page.getByRole('group', { name: 'Cách hiển thị' }).getByRole('button', { name: 'Bảng' }).click()
  await expect(keep).toBeVisible()
  await keep.click()
  await expect(text).toHaveValue('Phần đang gõ dở.')
  // "Đóng", then letting the text go, closes the pane.
  await pane.getByRole('button', { name: 'Đóng cụm' }).click()
  await page.getByRole('button', { name: 'Bỏ phần đang gõ' }).click()
  await expect(pane).toHaveCount(0)
})

test('a failed refresh keeps the desk honest', async ({ browser }) => {
  const page = await (await deskContext(browser, 'cv')).newPage()
  const { rows, clusters } = deskFixture()
  let fail = false
  const late = fakeRow(50, 'moi', new Date(Date.now() - 600_000).toISOString())
  await page.route('**/api/questions', (route) => (route.request().method() === 'GET' ? route.fulfill({ json: fail ? [...rows, late] : rows }) : route.fallback()))
  await page.route('**/api/questions/clusters', (route) => (fail ? route.fulfill({ status: 500, json: { error: 'Lỗi thử' } }) : route.fulfill({ json: clusters })))
  await page.goto('/so/hang-viec')
  await expect(cards(page)).toHaveCount(5)
  fail = true
  // The next refresh cannot read the clusters: the table with the line, and the question that came meanwhile is in it.
  await expect(page.getByText('Không đọc được các cụm câu hỏi, nên hàng việc hiện ở dạng Bảng.')).toBeVisible({ timeout: 40_000 })
  await expect(page.getByRole('table', { name: 'Danh sách câu hỏi' }).getByRole('row').filter({ hasText: late.code })).toHaveCount(1)
  fail = false
  await expect(cards(page)).toHaveCount(5, { timeout: 40_000 })
})

test('a row of the fallback table opens in the slip and asks before unsaved text is dropped', async ({ browser }) => {
  test.setTimeout(3 * 60_000)
  const { asked, ids } = await draftingPair()
  let fail = false
  const page = await (await deskContext(browser, 'cv')).newPage()
  await clustersAs(page, (read) => (fail
    ? { status: 500, json: { error: 'Lỗi thử' } }
    : { json: { ...read, clusters: replacing(read, ids, [asCluster(ids, asked[0])]) } }))
  await page.goto('/so/hang-viec')
  await card(page, asked[0]).getByRole('button', { name: 'Xem cụm' }).click()
  const pane = clusterPane(page)
  await pane.getByRole('list', { name: 'Câu hỏi của người dân' }).getByRole('button').filter({ hasText: asked[1] }).click()
  const text = pane.getByRole('textbox', { name: 'Câu trả lời cho người dân' })
  await text.fill('Phần đang gõ dở.')

  // The clusters cannot be read on the next refresh: the rows come back as the table, and the slip stays.
  fail = true
  await expect(page.getByText('Không đọc được các cụm câu hỏi, nên hàng việc hiện ở dạng Bảng.')).toBeVisible({ timeout: 40_000 })
  await expect(text).toHaveValue('Phần đang gõ dở.')
  const table = page.getByRole('table', { name: 'Danh sách câu hỏi' })
  const url = page.url()

  // A new question of the table asks first, and keeping the text keeps the slip, with no second pane beside it.
  await table.getByRole('button', { name: asked[0] }).click()
  const keep = page.getByRole('button', { name: 'Giữ để soạn tiếp' })
  await expect(keep).toBeFocused()
  await expect(page.locator('#h-pane')).toHaveCount(0)
  await keep.click()
  await expect(text).toHaveValue('Phần đang gõ dở.')
  expect(page.url()).toBe(url)

  // Letting the text go opens that question in the slip itself, on the same page.
  await table.getByRole('button', { name: asked[0] }).click()
  await page.getByRole('button', { name: 'Bỏ phần đang gõ' }).click()
  await expect(pane.getByRole('button', { name: 'Soạn trả lời mới' })).toBeVisible()
  await expect(page.locator('#h-pane')).toHaveCount(1)
  expect(page.url()).toBe(url)
  // A question being drafted opens in the slip too, not on the drafting screen.
  await table.getByRole('button', { name: asked[1] }).click()
  await expect(pane.getByRole('textbox', { name: 'Câu trả lời cho người dân' })).toHaveValue('Bản nháp đã lưu.')
  expect(page.url()).toBe(url)
})

test('«Xem cụm» of the open card brings the stacked pane back into view', async ({ browser }) => {
  const page = await (await deskContext(browser, 'cv', { viewport: { width: 600, height: 800 } })).newPage()
  const { rows, clusters } = deskFixture()
  await page.route('**/api/questions', (route) => (route.request().method() === 'GET' ? route.fulfill({ json: rows }) : route.fallback()))
  await page.route('**/api/questions/clusters', (route) => route.fulfill({ json: clusters }))
  await page.goto('/so/hang-viec')
  const open = card(page, 'Câu hỏi mẫu số 30 của bàn thư (kiểm thử)').getByRole('button', { name: 'Xem cụm' })
  await open.click()
  const title = clusterPane(page).getByRole('heading', { name: 'Cụm câu hỏi' })
  await expect(title).toBeFocused()
  await expect(title).toBeInViewport()

  // Back up at the cards, the same card's «Xem cụm» goes down to the pane it opened.
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(title).not.toBeInViewport()
  await open.click()
  await expect(title).toBeFocused()
  await expect(title).toBeInViewport()
})

test('the pane title takes the focus when the slip changes under it', async ({ browser }) => {
  test.setTimeout(3 * 60_000)
  const question = `Đăng ký giám hộ cho cháu mồ côi cần những gì? (kiểm thử ${Date.now().toString(36)})`
  const { code } = await sendQuestion(question)
  const cluster = await clusterOf(await openId(code))
  const page = await (await deskContext(browser, 'cv')).newPage()
  await page.goto('/so/hang-viec')
  await card(page, cluster.representative.question).getByRole('button', { name: 'Xem cụm' }).click()
  const pane = clusterPane(page)
  await pane.getByRole('button').filter({ hasText: question }).click()
  await pane.getByRole('button', { name: 'Cần làm rõ với người dân' }).click()
  await expect(pane.getByRole('textbox', { name: 'Câu hỏi cho người dân' })).toBeVisible()
  await expect(pane.getByRole('heading', { name: 'Cụm câu hỏi' })).toBeFocused()
})

// The queue read has a query when it is filtered, so the route is matched by its path.
const queueRead = (url) => url.pathname === '/api/questions'

test('«Bỏ lọc» drops the picked question, so its pane never stands beside the desk', async ({ browser }) => {
  const page = await (await deskContext(browser, 'cv')).newPage()
  const { rows, clusters } = deskFixture()
  await page.route(queueRead, (route) => (route.request().method() === 'GET' ? route.fulfill({ json: rows }) : route.fallback()))
  await page.route('**/api/questions/clusters', (route) => route.fulfill({ json: clusters }))
  await page.goto('/so/hang-viec?status=moi')
  // The list shows ten rows a page in the order of the deadline: the most overdue question stands first.
  const picked = rows[25]
  await page.getByRole('table', { name: 'Danh sách câu hỏi' }).getByRole('button', { name: picked.question }).click()
  await expect(page.locator('#h-pane')).toHaveText(picked.question)
  await page.getByRole('link', { name: 'Bỏ lọc' }).click()
  await expect(cards(page)).toHaveCount(5)
  await expect(page.locator('#h-pane')).toHaveCount(0)
})

test('a filter that comes back keeps the desk while text is unsaved', async ({ browser }) => {
  test.setTimeout(3 * 60_000)
  const { asked, ids } = await draftingPair()
  const page = await (await deskContext(browser, 'cv')).newPage()
  await clustersAs(page, (read) => ({ json: { ...read, clusters: replacing(read, ids, [asCluster(ids, asked[0])]) } }))
  await page.goto('/so/hang-viec?status=dang-soan')
  await page.getByRole('link', { name: 'Bỏ lọc' }).click()
  await card(page, asked[0]).getByRole('button', { name: 'Xem cụm' }).click()
  const pane = clusterPane(page)
  await pane.getByRole('list', { name: 'Câu hỏi của người dân' }).getByRole('button').filter({ hasText: asked[1] }).click()
  const text = pane.getByRole('textbox', { name: 'Câu trả lời cho người dân' })
  await text.fill('Phần đang gõ dở.')

  // The browser's Back button brings the filtered address back: the filter is named, the desk and its text stay.
  await page.goBack()
  await expect(page.getByText('Đang lọc: Đang soạn')).toBeVisible()
  await expect(text).toHaveValue('Phần đang gõ dở.')
  await page.getByRole('group', { name: 'Cách hiển thị' }).getByRole('button', { name: 'Bảng' }).click()
  await expect(page.getByRole('button', { name: 'Giữ để soạn tiếp' })).toBeVisible()
})

test('«Thử lại» after a refused AI draft asks for the draft again, never an older save', async ({ browser }) => {
  test.setTimeout(3 * 60_000)
  const { ids } = await draftingPair()
  const page = await (await deskContext(browser, 'cv')).newPage()
  const refused = 'Câu hỏi này do cán bộ khác đang soạn, nên không soạn nháp AI thay được.'
  let drafts = 0
  let saves = 0
  page.on('request', (r) => { if (r.method() === 'PUT' && r.url().endsWith(`/api/questions/${ids[1]}/draft`)) saves += 1 })
  await page.route('**/api/questions/*/draft-ai', (route) => {
    drafts += 1
    return route.fulfill({ status: 409, json: { message: refused } })
  })
  await page.goto(`/so/hang-viec?id=${ids[1]}`)
  await page.getByRole('textbox', { name: 'Câu trả lời cho người dân' }).fill('Bản nháp đã lưu. Sửa thêm.')
  const save = page.getByRole('button', { name: 'Lưu và kiểm' })
  await save.click()
  await expect(save).toBeDisabled()
  await page.getByRole('button', { name: 'Soạn lại' }).click()
  await expect(page.getByText(refused)).toBeVisible()
  await page.getByRole('button', { name: 'Thử lại' }).click()
  await expect.poll(() => drafts).toBe(2)
  expect(saves).toBe(1)
})

test('a retried submit never sends text older than the screen', async ({ browser }) => {
  test.setTimeout(3 * 60_000)
  const { ids } = await draftingPair()
  const page = await (await deskContext(browser, 'cv')).newPage()
  let submits = 0
  // The saved draft cites nothing, so its checks are served as passed to open the submit button without a model.
  await page.route(`**/api/questions/${ids[1]}`, async (route) => {
    const read = await (await route.fetch()).json()
    await route.fulfill({ json: { ...read, checks: { citations: true, numbers: true, inForce: true } } })
  })
  // The first submit fails; a second one would be accepted, and the screen would leave with the typed text.
  await page.route(`**/api/questions/${ids[1]}/submit`, (route) => {
    submits += 1
    return route.fulfill(submits === 1 ? { status: 500, json: { message: 'Lỗi thử' } } : { json: {} })
  })
  await page.goto(`/so/hang-viec?id=${ids[1]}`)
  const submit = page.getByRole('button', { name: 'Trình Lãnh đạo Sở' })
  await submit.click()
  const retry = page.getByRole('button', { name: 'Thử lại' })
  await expect(retry).toBeVisible()
  const text = page.getByRole('textbox', { name: 'Câu trả lời cho người dân' })
  await text.fill('Bản nháp đã lưu. Sửa sau lần trình hỏng.')
  await retry.click()
  await expect(retry).toHaveCount(0)
  await expect(page.getByText('Chưa trình được: hãy bấm Lưu và kiểm.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Lưu và kiểm' })).toBeFocused()
  await expect(submit).toBeDisabled()
  await expect(text).toHaveValue('Bản nháp đã lưu. Sửa sau lần trình hỏng.')
  expect(submits).toBe(1)
})

test('a typed title survives «Soạn lại» and still asks before it is dropped', async ({ browser }) => {
  test.setTimeout(3 * 60_000)
  const { asked, ids } = await draftingPair()
  const page = await (await deskContext(browser, 'cv')).newPage()
  await clustersAs(page, (read) => ({ json: { ...read, clusters: replacing(read, ids, [asCluster(ids, asked[0])]) } }))
  await page.route('**/api/questions/*/draft-ai', (route) => route.fulfill({ json: { text: 'Bản nháp mới của máy.', citations: [], checks: { citations: false, numbers: true, inForce: true } } }))
  await page.goto('/so/hang-viec')
  await card(page, asked[0]).getByRole('button', { name: 'Xem cụm' }).click()
  const pane = clusterPane(page)
  const bubbles = pane.getByRole('list', { name: 'Câu hỏi của người dân' }).getByRole('button')
  await bubbles.filter({ hasText: asked[1] }).click()
  const title = pane.getByRole('textbox', { name: 'Tiêu đề mục tri thức' })
  await title.fill('Tiêu đề đang gõ dở')
  await pane.getByRole('button', { name: 'Soạn lại' }).click()
  await pane.locator('.so-actbar-confirm').getByRole('button', { name: 'Soạn lại' }).click()
  await expect(pane.getByRole('textbox', { name: 'Câu trả lời cho người dân' })).toHaveValue('Bản nháp mới của máy.')
  await expect(title).toHaveValue('Tiêu đề đang gõ dở')

  await bubbles.filter({ hasText: asked[0] }).click()
  await expect(page.getByRole('button', { name: 'Giữ để soạn tiếp' })).toBeVisible()
  await expect(title).toHaveValue('Tiêu đề đang gõ dở')
})

// Design 2026-11-26-tien-kiem-design, section 6: a question sent from a pre-check file shows the officer the situation, never the
// declaration. The file and its question are made through the public API, as "Gửi Sở" makes them, so no model is called.
test('a pre-check question has its chip and the "Hoàn cảnh" block instead of free text', async ({ browser }) => {
  const mark = Date.now().toString(36)
  const other = `Tôi ly hôn ở nước ngoài, bản án chưa được công nhận (kiểm thử ${mark})`
  const paper = 'Bản án ly hôn nước ngoài'
  const FIRST_FACT = 'tinh-trang-truoc'
  const unknownPapers = [{ source: 'anh-1', name: paper }]
  const { precheck } = await publicApi(`/precheck/${SERVICE}/check`, { method: 'POST', body: { others: { [FIRST_FACT]: other } } })
  const rest = precheck.questions.filter((q) => q.id !== FIRST_FACT)
  const facts = Object.fromEntries(rest.map((q) => [q.id, q.options[0].value]))
  const file = await publicApi('/checklists', { method: 'POST', body: { serviceCode: SERVICE, wardCode: '26740', facts, others: { [FIRST_FACT]: other }, unknownPapers, form: { holderName: 'Nguyễn Văn Mẫu' } } })
  const lines = { facts: rest.map((q) => q.id), others: { [FIRST_FACT]: other }, papers: [paper] }
  const { code } = await publicApi('/questions', { method: 'POST', body: { checklist: file.code, lines } })
  const id = await openId(code)
  const { question, context } = await staffApi('cv', `/questions/${id}`)
  expect(Object.keys(context.facts).sort()).toEqual([...lines.facts].sort())
  expect(context).not.toHaveProperty('wardCode')

  const page = await (await deskContext(browser, 'cv')).newPage()
  const pane = clusterPane(page)
  const open = async () => {
    const cluster = await clusterOf(id)
    await page.goto('/so/hang-viec')
    await card(page, cluster.representative.question).getByRole('button', { name: 'Xem cụm' }).click()
    await pane.getByRole('list', { name: 'Câu hỏi của người dân' }).getByRole('button').filter({ hasText: mark }).click()
    await expect(pane.getByRole('heading', { name: question })).toBeVisible()
  }
  const situation = pane.getByRole('region', { name: 'Hoàn cảnh' })
  const shows = async () => {
    await expect(pane.locator('.chip').filter({ hasText: 'Từ tiền kiểm' })).toBeVisible()
    await expect(situation.getByRole('term')).toHaveText([...rest.map((q) => q.question), precheck.questions.find((q) => q.id === FIRST_FACT).question])
    await expect(situation.getByRole('definition').first()).toHaveText(rest[0].options[0].label)
    await expect(situation.locator('.so-other dd')).toHaveText(`Trường hợp khác: ${other}`)
    await expect(situation.getByText(`Giấy máy chưa biết loại: ${paper}`)).toBeVisible()
    await expect(pane).not.toContainText(file.code)
    await expect(pane).not.toContainText('Nguyễn Văn Mẫu')
    await expect(pane.getByText('Dữ kiện đã ghi từ lựa chọn của người dân')).toHaveCount(0)
  }

  await test.step('a new question: the classify pane', async () => {
    await open()
    await expect(pane.getByRole('button', { name: 'Soạn trả lời mới' })).toBeVisible()
    await shows()
    await expect(pane.getByText('Chưa có tin nào giữa Sở và người dân.')).toHaveCount(0)
    expect(await page.evaluate(lowContrast)).toEqual([])
  })

  await test.step('the clarification stage: the Clarify pane in the slip', async () => {
    await pane.getByRole('button', { name: 'Cần làm rõ với người dân' }).click()
    await expect(pane.getByRole('button', { name: 'Đã rõ, soạn trả lời' })).toBeVisible()
    await shows()
  })

  await test.step('drafting: the slip of the draft, saved first so no model is asked', async () => {
    await staffApi('cv', `/questions/${id}/clear`, { method: 'POST' })
    await staffApi('cv', `/questions/${id}/draft`, { method: 'PUT', body: { title: `Hồ sơ kiểm trước (kiểm thử ${mark})`, text: 'Bản nháp đã lưu.', citations: [] } })
    await open()
    await expect(pane.getByRole('textbox', { name: 'Câu trả lời cho người dân' })).toBeVisible()
    await shows()
    await expect(pane.getByText('Chưa có tin nào giữa Sở và người dân.')).toHaveCount(0)
  })
})

// Design 2026-11-30-v5-hang-viec, sections 5 to 7: "Phân phát" hands one approved answer to the people with the same case after
// one review. A right answer must never reach the wrong person, so only a same case is ticked by itself. The first test uses real
// questions and a real approved entry; no model is asked, as the draft is written through the API.
const attachSheet = (page) => page.getByRole('dialog')
const pick = (page, question) => attachSheet(page).getByRole('checkbox', { name: question })
const sheetRowOf = (page, question) => attachSheet(page).getByRole('listitem').filter({ hasText: question })

test('one approved answer is handed to the same case in one confirmation and the different case stays', async ({ browser }) => {
  test.setTimeout(6 * 60_000)
  const mark = Date.now().toString(36)
  const { precheck } = await publicApi(`/precheck/${SERVICE}/check`, { method: 'POST', body: {} })
  const [first] = precheck.questions
  const facts = Object.fromEntries(precheck.questions.map((q) => [q.id, q.options[0].value]))
  const asked = 'Tôi đi xuất khẩu lao động ở Nhật Bản, công ty đòi giấy xác nhận độc thân thì xin ở đâu?'
  const ask = (letter) => `${asked} (kiểm thử ${mark} ${letter})`
  const { knowledgeId } = await approvedItem({
    question: ask('goc'), context: { serviceCode: SERVICE, facts },
    title: `Xin giấy xác nhận độc thân để đi lao động ở Nhật Bản (kiểm thử ${mark})`,
    text: 'Người đi lao động ở Nhật Bản xin giấy xác nhận tình trạng hôn nhân tại Ủy ban nhân dân cấp xã nơi cư trú.',
    citations: [{ id: `service:${SERVICE}` }],
  })
  const questions = [ask('a'), ask('b'), ask('c')]
  const codes = []
  for (const [i, question] of questions.entries()) {
    const own = i === 2 ? { ...facts, [first.id]: first.options[1].value } : facts
    codes.push((await sendQuestion(question, { serviceCode: SERVICE, facts: own })).code)
  }
  const ids = []
  for (const code of codes) ids.push(await openId(code))
  // The entry is searchable only once it is indexed, and what the server found before that is kept for a minute.
  let cluster
  await expect.poll(async () => {
    cluster = (await staffApi('cv', '/questions/clusters')).clusters.find((c) => c.rows.includes(ids[0]))
    return { together: ids.every((id) => cluster?.rows.includes(id)), knowledge: cluster?.knowledge?.id }
  }, { message: 'the three questions are one cluster that suggests the new entry', timeout: 3 * 60_000, intervals: [5_000] })
    .toEqual({ together: true, knowledge: knowledgeId })
  const read = await staffApi('cv', `/questions/clusters/${cluster.id}/attach?knowledge=${knowledgeId}`)
  const staying = read.rows.length - 2

  const page = await (await deskContext(browser, 'cv')).newPage()
  await page.goto('/so/hang-viec')
  await card(page, cluster.representative.question).getByRole('button', { name: `Phân phát ${knowledgeId}` }).click()
  const sheet = attachSheet(page)
  await expect(sheet).toHaveAccessibleName(`Gắn ${knowledgeId} cho 2 câu`)
  await expect(sheet.getByRole('button', { name: 'Thôi' })).toBeFocused()
  await expect(sheet).toContainText('Người đi lao động ở Nhật Bản xin giấy xác nhận tình trạng hôn nhân')
  for (const question of questions.slice(0, 2)) {
    await expect(pick(page, question)).toBeChecked()
    await expect(sheetRowOf(page, question)).toContainText('Cùng thủ tục, cùng hoàn cảnh')
  }
  await expect(pick(page, questions[2])).not.toBeChecked()
  await expect(sheetRowOf(page, questions[2])).toContainText(`Khác: ${first.question} ${first.options[0].label} / ${first.options[1].label}`)
  await expect(sheet.getByRole('checkbox', { checked: true })).toHaveCount(2)
  await expect(sheet).toContainText(`${staying} câu để lại hàng việc`)

  await sheet.getByRole('button', { name: 'Gắn cho 2 câu' }).click()
  await expect(sheet).toHaveCount(0)
  for (const id of ids.slice(0, 2)) {
    expect(await staffApi('cv', `/questions/${id}`)).toMatchObject({ status: 'da-tra-loi', knowledgeId })
  }
  expect((await staffApi('cv', `/questions/${ids[2]}`)).status).toBe('moi')
  // The card of the question that stayed takes the focus; its representative is now one of those left.
  const left = await clusterOf(ids[2])
  expect(left.rows).not.toContain(ids[0])
  await expect(card(page, left.representative.question).getByRole('button', { name: 'Xem cụm' })).toBeFocused()
})

// A desk of fixed rows with one cluster that suggests an entry, and its sheet: two same cases, one different, one unclear and one
// being drafted. `gone` are the questions answered since: the desk reads no longer hold them, and the cluster takes the id of its
// oldest question left. `answer(ids)` makes the results of each attach call; `sent` and `reads` record the calls.
const SHEET_ENTRY = { id: 'KT-9999', title: 'Mục mẫu', answer: 'Câu trả lời đã duyệt của Sở (bản mẫu của bàn thư).' }
const succeed = (ids) => ids.map((id) => ({ id, ok: true }))
async function sheetDesk(page, { answer = succeed, listed } = {}) {
  const rows = [1, 2, 3, 4, 5].map((n) => fakeRow(n, n === 5 ? 'dang-soan' : 'moi', VN(2, '12:00:00')))
  const desk = { rows, gone: new Set(), sent: [], reads: 0 }
  const open = () => rows.filter((r) => !desk.gone.has(r.id))
  const sheetRows = [
    { same: true, differs: [], unknown: [] },
    { same: true, differs: [], unknown: [] },
    { same: false, differs: [{ question: 'Trước đây đã kết hôn?', a: 'Đã ly hôn', b: 'Trường hợp khác' }], unknown: [] },
    { same: false, differs: [], unknown: [] },
    { same: true, differs: [], unknown: [] },
  ].map((words, i) => ({ id: rows[i].id, code: rows[i].code, question: rows[i].question, ...words, attachable: i !== 4, reason: i === 4 ? 'Đang soạn' : null }))
  await page.route('**/api/questions', (route) => (route.request().method() === 'GET' ? route.fulfill({ json: open() }) : route.fallback()))
  await page.route('**/api/questions/clusters', (route) => {
    const [head] = open()
    const clusters = head ? [{ ...asCluster(open().map((r) => r.id), head.question), dueAt: head.dueAt, knowledge: { id: SHEET_ENTRY.id, title: SHEET_ENTRY.title } }] : []
    return route.fulfill({ json: { clusters, grouped: true, capped: false } })
  })
  await page.route('**/api/questions/clusters/*/attach?*', (route) => {
    desk.reads += 1
    return route.fulfill({ json: { knowledge: SHEET_ENTRY, rows: sheetRows.slice(0, listed) } })
  })
  await page.route('**/api/questions/attach', (route) => {
    const body = route.request().postDataJSON()
    desk.sent.push(body)
    const results = answer(body.ids, desk.sent.length)
    for (const r of results) if (r.ok) desk.gone.add(r.id)
    return route.fulfill({ json: { results } })
  })
  return desk
}
const openSheet = async (page, question) => {
  await card(page, question).getByRole('button', { name: `Phân phát ${SHEET_ENTRY.id}` }).click()
  await expect(attachSheet(page).getByRole('checkbox')).toHaveCount(4)
}

test('a row that fails stays with its reason and can be retried', async ({ browser }) => {
  const page = await (await deskContext(browser, 'cv')).newPage()
  const desk = await sheetDesk(page, { answer: (ids, call) => (call === 1 ? [{ id: ids[0], ok: true }, { id: ids[1], ok: false, error: NO_STEP }] : succeed(ids)) })
  const [one, two, three, four, five] = desk.rows
  await page.goto('/so/hang-viec')
  await openSheet(page, one.question)
  const sheet = attachSheet(page)
  await expect(sheetRowOf(page, three.question)).toContainText('Khác: Trước đây đã kết hôn? Đã ly hôn / Trường hợp khác')
  await expect(sheetRowOf(page, four.question)).toContainText('Chưa rõ hoàn cảnh')
  await expect(sheetRowOf(page, five.question)).toContainText('Đang soạn, không gắn được')
  await expect(sheetRowOf(page, five.question).getByRole('checkbox')).toHaveCount(0)
  await expect(sheet).toContainText('3 câu để lại hàng việc')
  await expect(sheet).not.toContainText('ít hơn')

  await sheet.getByRole('button', { name: 'Gắn cho 2 câu' }).click()
  await expect(sheetRowOf(page, two.question).getByRole('alert')).toContainText(NO_STEP)
  await expect(sheetRowOf(page, one.question)).toHaveCount(0)
  await expect(pick(page, two.question)).toBeChecked()
  await expect(sheet).toHaveAccessibleName('Gắn KT-9999 cho 1 câu')

  // "Thử lại" sends only the failed row, even with another one ticked by hand, which stays for the officer to confirm.
  await pick(page, three.question).check()
  await sheet.getByRole('button', { name: 'Thử lại' }).click()
  await expect(sheetRowOf(page, two.question)).toHaveCount(0)
  await expect(pick(page, three.question)).toBeChecked()
  await expect(sheet.getByRole('button', { name: 'Thử lại' })).toHaveCount(0)
  await expect(sheet.getByRole('alert')).toHaveCount(0)
  expect(desk.sent).toEqual([{ knowledgeId: 'KT-9999', ids: [one.id, two.id] }, { knowledgeId: 'KT-9999', ids: [two.id] }])

  await sheet.getByRole('button', { name: 'Gắn cho 1 câu' }).click()
  await expect(sheet).toHaveCount(0)
  expect(desk.sent.at(-1)).toEqual({ knowledgeId: 'KT-9999', ids: [three.id] })
  expect(desk.reads, 'the list is read once for each opening').toBe(1)
  await expect(card(page, four.question).getByRole('button', { name: 'Xem cụm' })).toBeFocused()
})

test('a tick made by hand survives the 15 second refresh', async ({ browser }) => {
  test.setTimeout(2 * 60_000)
  const page = await (await deskContext(browser, 'cv')).newPage()
  const desk = await sheetDesk(page)
  const [one, two, three] = desk.rows
  await page.goto('/so/hang-viec')
  await openSheet(page, one.question)
  await pick(page, three.question).check()
  await pick(page, two.question).uncheck()

  // The oldest question leaves the cluster, so the next read gives the cluster another id.
  const regrouped = nextClustersRead(page)
  desk.gone.add(one.id)
  await regrouped
  await expect(page.locator(`[data-cluster="${two.id}"]`)).toHaveCount(1)
  await expect(pick(page, three.question)).toBeChecked()
  await expect(pick(page, two.question)).not.toBeChecked()
  await expect(pick(page, one.question)).toBeChecked()
  await expect(attachSheet(page)).toHaveAccessibleName('Gắn KT-9999 cho 2 câu')
  expect(desk.reads, 'the sheet does not read its list again').toBe(1)

  await page.keyboard.press('Escape')
  await expect(attachSheet(page)).toHaveCount(0)
  await expect(card(page, two.question).getByRole('button', { name: 'Phân phát KT-9999' })).toBeFocused()
  expect(desk.sent, 'nothing is attached without the press').toEqual([])
})

test('the leader sees no "Phân phát"', async ({ browser }) => {
  for (const role of ['cv', 'ld']) {
    const page = await (await deskContext(browser, role)).newPage()
    const desk = await sheetDesk(page)
    await page.goto('/so/hang-viec')
    const own = card(page, desk.rows[0].question)
    await expect(own).toContainText('KT-9999 có thể trả lời cụm này')
    await own.getByRole('button', { name: 'Xem cụm' }).click()
    await expect(clusterPane(page)).toBeVisible()
    // The card and the open pane each have one for the specialist, and neither has one for the leader.
    await expect(page.getByRole('button', { name: /Phân phát/ })).toHaveCount(role === 'cv' ? 2 : 0)
  }
})

test('the screen heading takes the focus when the attach leaves no card', async ({ browser }) => {
  const page = await (await deskContext(browser, 'cv')).newPage()
  const desk = await sheetDesk(page)
  await page.goto('/so/hang-viec')
  await openSheet(page, desk.rows[0].question)
  const sheet = attachSheet(page)
  for (const row of desk.rows.slice(2, 4)) await pick(page, row.question).check()
  // The question being drafted is answered elsewhere meanwhile, so nothing of the cluster is left.
  desk.gone.add(desk.rows[4].id)
  await sheet.getByRole('button', { name: 'Gắn cho 4 câu' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Hàng việc', level: 1 })).toBeFocused()
})

const MOVED = 'Câu hỏi đã được phân loại'
const NO_STEP = 'Quy trình của câu hỏi chưa ở bước này'
const OUTCOME_UNKNOWN = 'Chưa rõ câu này đã được gắn hay chưa vì không nhận được kết quả từ máy chủ.'
const staffPageOf = async (browser) => (await deskContext(browser, 'cv')).newPage()

test('a partial failure that empties the queue keeps the sheet and its reason', async ({ browser }) => {
  const page = await staffPageOf(browser)
  // The failed question and the rows not sent are answered elsewhere meanwhile, so the queue holds nothing.
  const desk = await sheetDesk(page, { answer: (ids) => {
    for (const row of desk.rows) desk.gone.add(row.id)
    return [{ id: ids[0], ok: true }, { id: ids[1], ok: false, error: MOVED, final: true }]
  } })
  await page.goto('/so/hang-viec')
  await openSheet(page, desk.rows[0].question)
  const sheet = attachSheet(page)
  await sheet.getByRole('button', { name: 'Gắn cho 2 câu' }).click()
  await expect(page.locator('.cluster-card')).toHaveCount(0)
  await expect(sheetRowOf(page, desk.rows[1].question).getByRole('alert')).toContainText(MOVED)
  await expect(page.getByText('Chưa có câu hỏi nào cần Sở xử lý.')).toHaveCount(0)

  await sheet.getByRole('button', { name: 'Thôi' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByText('Chưa có câu hỏi nào cần Sở xử lý.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Hàng việc', level: 1 })).toBeFocused()
})

test('a sheet whose cluster has changed says to open it again from the card', async ({ browser }) => {
  const page = await staffPageOf(browser)
  const desk = await sheetDesk(page)
  await page.route('**/api/questions/clusters/*/attach?*', (route) => route.fulfill({ status: 404, json: { message: 'Không tìm thấy câu hỏi' } }))
  await page.goto('/so/hang-viec')
  const opener = card(page, desk.rows[0].question).getByRole('button', { name: 'Phân phát KT-9999' })
  await expect(opener).toBeVisible()
  // Read again at once, well before the 15 second refresh.
  const reread = page.waitForResponse((r) => queueRead(new URL(r.url())), { timeout: 5_000 })
  await opener.click()
  const sheet = attachSheet(page)
  await expect(sheet.getByRole('alert')).toContainText('Cụm câu hỏi này đã đổi, nên phiếu không đọc được nữa.')
  await expect(sheet.getByRole('alert')).toContainText('mở lại «Phân phát» từ thẻ vừa cập nhật')
  await expect(sheet.getByRole('button', { name: 'Thử lại' })).toHaveCount(0)
  await reread
  await sheet.getByRole('button', { name: 'Thôi' }).click()
  await expect(opener).toBeFocused()
})

test('a row handled elsewhere loses its tick and its retry and keeps the reason', async ({ browser }) => {
  const page = await staffPageOf(browser)
  const desk = await sheetDesk(page, { answer: (ids) => [{ id: ids[0], ok: true }, { id: ids[1], ok: false, error: MOVED, final: true }] })
  const [one, two] = desk.rows
  await page.goto('/so/hang-viec')
  await openSheet(page, one.question)
  const sheet = attachSheet(page)
  await sheet.getByRole('button', { name: 'Gắn cho 2 câu' }).click()
  const taken = sheetRowOf(page, two.question)
  await expect(taken.getByRole('alert')).toHaveText(`Chưa gắn được: ${MOVED}`)
  await expect(taken.getByRole('checkbox')).toHaveCount(0)
  await expect(taken).not.toContainText('Cùng thủ tục, cùng hoàn cảnh')
  await expect(sheet.getByRole('button', { name: 'Thử lại' })).toHaveCount(0)
  await expect(sheet.getByRole('button', { name: 'Gắn cho 0 câu' })).toBeDisabled()
  await expect(sheet.getByRole('button', { name: 'Thôi' })).toBeFocused()
})

test('a sheet whose entry can no longer be used says why and offers no retry', async ({ browser }) => {
  const LAPSED = 'Mục tri thức này trích luật đã hết hiệu lực, hãy soạn câu trả lời mới'
  const page = await staffPageOf(browser)
  const desk = await sheetDesk(page)
  await page.route('**/api/questions/clusters/*/attach?*', (route) => route.fulfill({ status: 400, json: { message: LAPSED } }))
  await page.goto('/so/hang-viec')
  const opener = card(page, desk.rows[0].question).getByRole('button', { name: 'Phân phát KT-9999' })
  await expect(opener).toBeVisible()
  const reread = page.waitForResponse((r) => queueRead(new URL(r.url())), { timeout: 5_000 })
  await opener.click()
  const sheet = attachSheet(page)
  await expect(sheet.getByRole('alert')).toContainText(`${LAPSED}.`)
  await expect(sheet.getByRole('alert')).toContainText('Chưa câu nào được gắn. Hãy bấm Thôi để về hàng việc.')
  await expect(sheet.getByRole('button', { name: 'Thử lại' })).toHaveCount(0)
  await reread
  await sheet.getByRole('button', { name: 'Thôi' }).click()
  await expect(opener).toBeFocused()
})

test('a sheet with fewer rows than its card says so', async ({ browser }) => {
  const page = await staffPageOf(browser)
  const desk = await sheetDesk(page, { listed: 2 })
  await page.goto('/so/hang-viec')
  await card(page, desk.rows[0].question).getByRole('button', { name: `Phân phát ${SHEET_ENTRY.id}` }).click()
  const sheet = attachSheet(page)
  await expect(sheet.getByRole('checkbox')).toHaveCount(2)
  await expect(sheet).toContainText('Phiếu có 2 câu, ít hơn 5 câu trên thẻ vừa bấm, vì cụm đã đổi từ lần đọc trước. Câu không có trong phiếu thì lần này không được gắn.')
})

test('a send with no answer says the outcome is unknown and reads the desk again', async ({ browser }) => {
  const page = await staffPageOf(browser)
  const desk = await sheetDesk(page)
  const [one, two, three] = desk.rows
  // The server attached the first question, and its answer was lost on the way.
  await page.route('**/api/questions/attach', (route) => {
    desk.gone.add(one.id)
    return route.fulfill({ status: 504, contentType: 'text/html', body: '<h1>Gateway Time-out</h1>' })
  })
  await page.goto('/so/hang-viec')
  await openSheet(page, one.question)
  await attachSheet(page).getByRole('button', { name: 'Gắn cho 2 câu' }).click()
  for (const row of [one, two]) {
    await expect(sheetRowOf(page, row.question).getByRole('alert')).toHaveText(OUTCOME_UNKNOWN)
    await expect(pick(page, row.question)).toBeChecked()
  }
  await expect(page.locator(`[data-cluster="${two.id}"]`)).toHaveCount(1, { timeout: 5_000 })
  await expect(page.locator(`[data-cluster="${three.id}"]`)).toHaveCount(0)
})

test('a repeated failure is said again, and a failed row left unticked keeps the sheet open', async ({ browser }) => {
  const page = await staffPageOf(browser)
  const desk = await sheetDesk(page)
  const [, two, three] = desk.rows
  let calls = 0
  let release
  const held = new Promise((resolve) => { release = resolve })
  await page.route('**/api/questions/attach', async (route) => {
    calls += 1
    if (calls === 2) await held
    const results = route.request().postDataJSON().ids.map((id) => (id === two.id ? { id, ok: false, error: NO_STEP } : { id, ok: true }))
    for (const r of results) if (r.ok) desk.gone.add(r.id)
    return route.fulfill({ json: { results } })
  })
  await page.goto('/so/hang-viec')
  await openSheet(page, desk.rows[0].question)
  const sheet = attachSheet(page)
  const reason = sheetRowOf(page, two.question).getByRole('alert')
  await sheet.getByRole('button', { name: 'Gắn cho 2 câu' }).click()
  await expect(reason).toContainText(NO_STEP)

  await sheet.getByRole('button', { name: 'Thử lại' }).click()
  await expect(sheet.getByRole('button', { name: 'Đang gắn…' })).toBeVisible()
  await expect(reason).toHaveCount(0)
  await expect(sheet.getByRole('button', { name: 'Thử lại' })).toBeFocused()
  release()
  await expect(reason).toContainText(NO_STEP)

  await pick(page, two.question).uncheck()
  await pick(page, three.question).check()
  await sheet.getByRole('button', { name: 'Gắn cho 1 câu' }).click()
  await expect(sheetRowOf(page, three.question)).toHaveCount(0)
  await expect(reason).toContainText(NO_STEP)
  await expect(sheet.getByRole('button', { name: 'Thôi' })).toBeFocused()
})

test('a filter that comes back keeps the desk while the attach sheet is open', async ({ browser }) => {
  const page = await staffPageOf(browser)
  const desk = await sheetDesk(page, { answer: (ids) => [{ id: ids[0], ok: true }, { id: ids[1], ok: false, error: NO_STEP }] })
  await page.route(queueRead, (route) => (route.request().method() === 'GET' ? route.fulfill({ json: desk.rows.filter((r) => !desk.gone.has(r.id)) }) : route.fallback()))
  await page.goto('/so/hang-viec?status=moi')
  await page.getByRole('link', { name: 'Bỏ lọc' }).click()
  await openSheet(page, desk.rows[0].question)
  await attachSheet(page).getByRole('button', { name: 'Gắn cho 2 câu' }).click()
  const reason = sheetRowOf(page, desk.rows[1].question).getByRole('alert')
  await expect(reason).toContainText(NO_STEP)

  // The browser's Back button brings the filtered address back, which would otherwise open "Bảng" under the sheet.
  await page.goBack()
  await expect(page.getByText(/^Đang lọc:/)).toBeVisible()
  await expect(page.getByRole('group', { name: 'Cách hiển thị' }).locator('[aria-pressed="true"]')).toHaveText('Bàn thư')
  await expect(reason).toContainText(NO_STEP)
})

// Only a new question can be attached, and its slip has nothing to type: text in the slip belongs to another question of the
// cluster and must outlive the attach.
test('attaching the rest of a cluster keeps the text typed in the slip', async ({ browser }) => {
  test.setTimeout(2 * 60_000)
  const { asked, ids } = await draftingPair()
  const page = await (await deskContext(browser, 'cv')).newPage()
  const knowledge = { id: SHEET_ENTRY.id, title: SHEET_ENTRY.title }
  let held = ids
  await clustersAs(page, (read) => ({ json: { ...read, clusters: replacing(read, ids, [{ ...asCluster(held, asked[ids.indexOf(held[0])]), knowledge }]) } }))
  const rows = ids.map((id, i) => ({ id, code: `HD-TEST-000${i}`, question: asked[i], same: true, differs: [], unknown: [], attachable: i === 0, reason: i === 0 ? null : 'Đang soạn' }))
  await page.route('**/api/questions/clusters/*/attach?*', (route) => route.fulfill({ json: { knowledge: SHEET_ENTRY, rows } }))
  await page.route('**/api/questions/attach', (route) => {
    held = [ids[1]]
    return route.fulfill({ json: { results: succeed(route.request().postDataJSON().ids) } })
  })
  await page.goto('/so/hang-viec')
  await card(page, asked[0]).getByRole('button', { name: 'Xem cụm' }).click()
  const pane = clusterPane(page)
  await pane.getByRole('list', { name: 'Câu hỏi của người dân' }).getByRole('button').filter({ hasText: asked[1] }).click()
  const text = pane.getByRole('textbox', { name: 'Câu trả lời cho người dân' })
  await text.fill('Phần đang gõ dở, chưa lưu.')

  await pane.getByRole('button', { name: 'Phân phát KT-9999' }).click()
  await attachSheet(page).getByRole('button', { name: 'Gắn cho 1 câu' }).click()
  await expect(attachSheet(page)).toHaveCount(0)
  await expect(card(page, asked[1]).getByRole('button', { name: 'Xem cụm' })).toBeFocused()
  await expect(text).toHaveValue('Phần đang gõ dở, chưa lưu.')
})
