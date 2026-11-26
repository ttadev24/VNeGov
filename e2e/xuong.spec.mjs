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
import { readFileSync } from 'node:fs'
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

// 1600px wide, so a procedure opens on two columns: the chat on the left and the five cards on the right.
test.use({ storageState: authFile('cv'), viewport: { width: 1600, height: 900 } })

// The board lists the five parts as cards; each card has an h3, its state in words and one button.
const card = (page, label) => page.getByRole('list', { name: 'Các phần của thủ tục' }).getByRole('listitem').filter({ has: page.getByRole('heading', { name: label, level: 3, exact: true }) })
const openPart = (page, label) => card(page, label).getByRole('button', { name: /^(Mở|Sửa) / }).click()
const cardState = (page, label) => card(page, label).locator('.xb-state')
// Back from a part screen to the board; a no-op when the board is already on screen. A part screen still opening may not show its
// Back button at the first look: then the look is tried again.
async function toBoard(page) {
  const back = page.getByRole('button', { name: 'Bảng rà', exact: true })
  const board = page.getByRole('list', { name: 'Các phần của thủ tục' })
  await expect(async () => {
    if (await back.isVisible()) await back.click({ timeout: 1000 })
    await expect(board).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 15_000 })
}
// «Thông tin» opens in place on the board; its button says whether it is open.
async function openInfo(page) {
  await toBoard(page)
  const button = card(page, 'Thông tin').getByRole('button', { name: 'Sửa Thông tin' })
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click()
}

async function openRules(page) {
  await page.goto(`/thiet-ke?ma=${SERVICE}`)
  await expect(page.getByRole('heading', { name: 'Cấp Giấy xác nhận tình trạng hôn nhân', level: 2 })).toBeVisible()
  await openPart(page, 'Quy tắc')
  const panel = page.getByRole('region', { name: 'Quy tắc', exact: true })
  await expect(panel.getByRole('navigation', { name: 'Các quy tắc' })).toBeVisible()
  return panel
}

// A run that stopped half-way may leave a draft: one waiting would lock the tab, one with the paraphrase would open instead of the
// rules in use. It is sent back and set to the rules in use, through the API, before anything is tested.
test.beforeAll(async () => {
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
  await expect(detail.getByRole('list', { name: 'Quy tắc trong bản thảo' }).getByText(`Quy tắc ${before.rules[0].id}`)).toBeVisible()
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
  await expect(page.getByRole('list', { name: 'Các phần của thủ tục' })).toBeVisible()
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
  await expect(titles).toHaveCount(n)
  await expect(steps.getByRole('textbox', { name: `Tiêu đề bước ${n}` })).toHaveValue(last)
  await toBoard(page)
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

test('an existing procedure opens on the board', async ({ page }) => {
  // The tests above put OTHER's values back, which leaves a draft equal to the procedure in force: the board would then say
  // nothing changed. Thrown away first, so the run does not depend on what ran before.
  await staffApi('cv', `/designer/services/${OTHER}/reset`, { method: 'POST' })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(page.getByRole('list', { name: 'Các phần của thủ tục' }).getByRole('listitem')).toHaveCount(5)
  await expect(page.locator('#xb-todo')).toHaveText(/^Còn \d+ việc trước khi trình$|^Không còn việc nào trước khi trình$/)
  await expect(page.getByRole('button', { name: 'Trình duyệt' })).toBeVisible()
})

// «Trình duyệt» on the board sends the parts that changed as one bundle; the Lãnh đạo sees one card and approves it as one. A
// leftover waiting bundle of OTHER (from a run that stopped half-way) is sent back first, since a part already waiting refuses
// the new submit. OTHER has no rules nor workflow of its own: those cards say so, but a part that only lacks something is no
// work left, so the button opens, as the server takes the procedure without them.

test('a changed fee is submitted as a bundle and the Lãnh đạo approves it as one card', async ({ page, browser }) => {
  const waiting = (await staffApi('cv', '/drafts')).filter((d) => d.ref === OTHER && d.status === 'cho-duyet')
  for (const d of waiting) await staffApi('ld', d.bundle ? `/bundles/${d.bundle}/return` : `/drafts/${d.id}/return`, { method: 'POST', body: { reason: 'Dọn bản của lần kiểm thử trước.' } })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(cardState(page, 'Quy tắc')).toHaveText('Chưa có quy tắc')
  await expect(cardState(page, 'Quy trình')).toHaveText('Chưa có quy trình')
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
  await expect(page.getByRole('textbox', { name: 'Nhắn cho trợ lý' })).toBeDisabled()
  await expect(page.getByText('Thủ tục có phần đang chờ duyệt.')).toBeVisible()
  await expect(page.getByRole('spinbutton', { name: /^Lệ phí/ })).toBeDisabled()

  const ld = await (await browser.newContext({ storageState: authFile('ld') })).newPage()
  await ld.goto('/so/duyet')
  const card = ld.getByRole('button').filter({ hasText: 'Gói thủ tục' }).filter({ hasText: OTHER })
  await expect(card).toHaveCount(1)
  await card.click()
  await ld.getByRole('button', { name: 'Duyệt và phát hành' }).click()
  await expect(ld.getByText(/Đã duyệt và phát hành/)).toBeVisible()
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
  { kind: 'thu-tuc', part: 'giay-to', message: '«Tờ khai»: Còn 5 trường AI đọc từ «to-khai-mau.docx» chưa rà. Hãy rà xong hoặc bỏ lần đọc đó.', pending: true },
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
const toolCard = (page, title) => chatOf(page).locator('.ag-tool').filter({ has: page.getByText(title, { exact: true }) })
const toolState = (page, title) => toolCard(page, title).locator('.ag-tool-state')
async function send(page, text) {
  await messageBox(page).fill(text)
  await messageBox(page).press('Enter')
}

// The code typed is one the system has, so the page also reads that procedure back as the run goes: nothing of it may be written.
test('a new procedure starts from the chat with a code and two files', async ({ page }) => {
  let started
  const agent = await mockAgent(page, { code: SERVICE, events: FULL_RUN, upTo: 28, onStart: (body) => { started = body } })
  await page.goto('/thiet-ke')
  await page.getByRole('button', { name: 'Thêm thủ tục', exact: true }).click()
  const chat = chatOf(page)
  await expect(chat.getByText('Chào bạn. Bạn muốn dựng thủ tục nào?', { exact: false })).toBeVisible()
  const chooser = page.waitForEvent('filechooser')
  await chat.getByRole('button', { name: 'Đính kèm tài liệu' }).click()
  await (await chooser).setFiles([FORM, PROCESS])
  await expect(chat.getByRole('combobox', { name: 'Loại tài liệu, to-khai-mau.docx' })).toHaveValue('to-khai')
  await expect(chat.getByRole('combobox', { name: 'Loại tài liệu, qt-cap-ban-sao.docx' })).toHaveValue('quy-trinh')
  await send(page, `${SERVICE} dựng từ hai tệp này`)

  // The stream stops after the sketched workflow: the status line tells the last step that ended.
  await expect(page.getByRole('status').filter({ hasText: 'Xong:' })).toHaveText('Xong: Phác quy trình')
  expect(started).toEqual({ prompt: 'dựng từ hai tệp này', files: [{ id: 'file-1' }, { id: 'file-2' }] })
  expect(agent.calls.files.map((f) => `${f.name} ${f.label}`)).toEqual(['to-khai-mau.docx to-khai', 'qt-cap-ban-sao.docx quy-trinh'])
  await expect.poll(() => new URL(page.url()).searchParams.get('ma')).toBe(SERVICE)
  agent.serve(Infinity)
  await expect(toolState(page, 'Tra mã thủ tục')).toHaveText('Xong')
  await expect(toolCard(page, 'Tự sửa cấu trúc quy trình').getByText(SELF_FIX)).toBeVisible()
  const end = chat.locator('.ag-end')
  await expect(end.getByText('Còn 3 việc trước khi trình', { exact: true })).toBeVisible()
  await expect(end.getByRole('listitem')).toHaveText(TODO.map((t) => t.message))

  // The page took the procedure it found; once the run is over it saves nothing of its own over it (the autosave waits 1.5 s).
  await expect(page.getByRole('heading', { name: 'Cấp Giấy xác nhận tình trạng hôn nhân', level: 2 })).toBeVisible()
  await page.waitForTimeout(3000)
  expect(agent.writes).toEqual([])
  // Nothing was typed here, so there is nothing to say was left out.
  await expect(page.getByText('đã có thủ tục trong hệ thống', { exact: false })).toHaveCount(0)
})

// A new procedure may be typed into before the chat gets its code. A code the system already has shows what is stored, whole:
// nothing typed is saved over it, and the page says which boxes were left out.
test('what was typed into a new procedure gives way to the stored one, and the page names it', async ({ page }) => {
  const events = [
    began(), start(2, 'tra_ma_thu_tuc'),
    done(3, 'tra_ma_thu_tuc', 'Thủ tục này đã có trong hệ thống, giữ nguyên nội dung đang có.', { source: 'row' }),
    ev(4, 'run.done', { todo: [] }),
  ]
  const agent = await mockAgent(page, { code: SERVICE, events })
  await page.goto('/thiet-ke')
  await page.getByRole('button', { name: 'Thêm thủ tục', exact: true }).click()
  await openInfo(page)
  const name = page.getByRole('textbox', { name: /^Tên thủ tục/ })
  await name.fill('Tên tôi tự gõ')
  await openPart(page, 'Quy trình')
  const steps = page.getByRole('group', { name: 'Các bước người dân thấy' })
  await steps.getByRole('button', { name: 'Thêm bước' }).click()
  await steps.getByRole('textbox', { name: 'Tiêu đề bước 1' }).fill('Bước tôi tự gõ')
  await toBoard(page)
  await send(page, SERVICE)

  await expect(page.getByRole('status').filter({ hasText: 'đã có thủ tục trong hệ thống' })).toHaveText(
    `Mã ${SERVICE} đã có thủ tục trong hệ thống, nên bạn đang thấy nội dung đã lưu của thủ tục đó. Chưa áp dụng những mục bạn vừa nhập: «Tên thủ tục», «Các bước người dân thấy».`)
  await expect(page.getByRole('heading', { name: 'Cấp Giấy xác nhận tình trạng hôn nhân', level: 2 })).toBeVisible()
  await expect(name).toHaveValue('Cấp Giấy xác nhận tình trạng hôn nhân')
  const row = (await staffApi('cv', '/designer/services')).find((r) => r.code === SERVICE)
  const stored = (row.draft ?? row.jsonld)['x:steps'] ?? []
  await openPart(page, 'Quy trình')
  await expect(steps.getByRole('textbox', { name: /^Tiêu đề bước \d+$/ })).toHaveCount(stored.length)
  expect(await steps.getByRole('textbox', { name: /^Tiêu đề bước \d+$/ }).evaluateAll((boxes) => boxes.map((box) => box.value))).toEqual(stored.map((s) => s.title))
  // The autosave waits 1.5 s after a change: nothing of what was typed goes to the server.
  await page.waitForTimeout(3000)
  expect(agent.writes).toEqual([])
})

test('a code outside the catalogue asks the name and the place', async ({ page }) => {
  const code = '9.000001'
  let started
  const agent = await mockAgent(page, { code, lookup: 'missing', events: [began()], onStart: (body) => { started = body } })
  await page.goto('/thiet-ke')
  await page.getByRole('button', { name: 'Thêm thủ tục', exact: true }).click()
  const chat = chatOf(page)
  await send(page, code)
  await expect(chat.getByText(`Mã ${code} chưa có trong danh mục quốc gia. Bạn vẫn dựng được. Thủ tục tên là gì?`)).toBeVisible()
  await send(page, 'Thủ tục ngoài danh mục kiểm thử')
  await expect(chat.getByText('Hồ sơ nộp ở đâu?')).toBeVisible()
  await chat.getByRole('button', { name: 'Bất kỳ đâu', exact: true }).click()
  await expect.poll(() => started).toMatchObject({ name: 'Thủ tục ngoài danh mục kiểm thử', jurisdiction: 'bat-ky', files: [] })
  expect(agent.writes).toEqual([])
})

test('a failed step offers Thử lại and the retry reopens the stream', async ({ page }) => {
  const failed = [
    began(),
    start(2, 'de_xuat_quy_tac'),
    ev(3, 'step.error', { step: 'de_xuat_quy_tac', code: 'llm', message: 'Mô hình chưa dùng được.', hint: 'Bấm «Thử lại» để làm lại việc này.' }),
    ev(4, 'run.error', { code: 'llm', message: 'Mô hình chưa dùng được.' }),
  ]
  const agent = await mockAgent(page, { code: OTHER, runs: [runRow('loi')], events: failed })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(toolState(page, 'Đề xuất quy tắc')).toHaveText('Lỗi')
  await toolCard(page, 'Đề xuất quy tắc').getByRole('button', { name: 'Thử lại' }).click()
  await expect.poll(() => agent.calls.commands).toEqual([{ name: 'retry', body: { step: 'de_xuat_quy_tac' } }])
  await expect.poll(() => agent.calls.streams.length).toBeGreaterThan(1)
  expect(agent.calls.streams.at(-1)).toBe(4)
  agent.add([start(5, 'de_xuat_quy_tac'), done(6, 'de_xuat_quy_tac', 'Đề xuất 4 quy tắc từ 2 Điều luật.'), ev(7, 'run.done', { todo: [] })])
  // The card of the first try keeps what it showed; the retry has a card of its own.
  await expect(toolState(page, 'Đề xuất quy tắc')).toHaveText(['Lỗi', 'Xong'])
  await expect(chatOf(page).getByRole('button', { name: 'Thử lại' })).toHaveCount(0)
})

test('an ask card waits for the officer', async ({ page }) => {
  const asked = [
    began(),
    ev(2, 'ask', { id: 'da-co', question: 'Thủ tục đã có một phần. Bạn muốn làm gì?', choices: [{ id: 'thieu', label: 'Làm phần còn thiếu' }, { id: 'lai', label: 'Làm lại tất cả' }] }),
  ]
  const agent = await mockAgent(page, { code: OTHER, runs: [runRow('cho')], events: asked })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  const ask = chatOf(page).locator('.ag-ask')
  await expect(ask.getByRole('button')).toHaveText(['Làm phần còn thiếu', 'Làm lại tất cả'])
  await openPart(page, 'Quy trình')
  await expect(page.getByText('Trợ lý đang chờ bạn', { exact: true })).toBeAttached()
  await page.getByRole('button', { name: 'Mở khung trợ lý' }).click()
  await ask.getByRole('button', { name: 'Làm phần còn thiếu' }).click()
  await expect.poll(() => agent.calls.commands).toEqual([{ name: 'answer', body: { choice: 'thieu' } }])
  agent.add([ev(3, 'answer', { id: 'da-co', choice: 'thieu' }), ev(4, 'run.done', { todo: [] })])
  await expect(ask.getByRole('button')).toHaveCount(0)
  await expect(page.getByText('Trợ lý đang chờ bạn', { exact: true })).toHaveCount(0)
})

// The status region stays in the page with a part open and the chat folded: a question of the run is still told.
test('a question of the run is told while a part hides the chat', async ({ page }) => {
  const events = [
    began(), start(2, 'phac_quy_trinh'), done(3, 'phac_quy_trinh', 'Đã phác 7 bước.'),
    ev(4, 'ask', { id: 'mode', question: 'Thủ tục đã có quy trình. Bạn muốn làm gì?', choices: [{ id: 'full', label: 'Phác lại từ đầu' }] }),
  ]
  const agent = await mockAgent(page, { code: OTHER, runs: [runRow('chay')], events, upTo: 3 })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(toolState(page, 'Phác quy trình')).toHaveText('Xong')
  await openPart(page, 'Giấy tờ và tờ khai')
  await expect(messageBox(page)).toBeHidden()
  agent.serve(4)
  await expect(page.getByRole('status').filter({ hasText: 'Trợ lý đang chờ bạn:' })).toHaveText('Trợ lý đang chờ bạn: Thủ tục đã có quy trình. Bạn muốn làm gì?')
})

test('a reload in the middle of a run shows the same cards', async ({ page }) => {
  const half = [began(), start(2, 'tra_ma_thu_tuc'), done(3, 'tra_ma_thu_tuc', 'Thủ tục này đã có trong hệ thống.'), start(4, 'doc_to_khai')]
  await mockAgent(page, { code: OTHER, runs: [runRow('chay')], events: half })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  const cards = chatOf(page).locator('.ag-tool-title')
  const states = chatOf(page).locator('.ag-tool-state')
  await expect(cards).toHaveText(['Tra mã thủ tục', 'Đọc mẫu tờ khai'])
  await expect(states).toHaveText(['Xong', 'Đang chạy…'])
  await page.reload()
  await expect(cards).toHaveText(['Tra mã thủ tục', 'Đọc mẫu tờ khai'])
  await expect(states).toHaveText(['Xong', 'Đang chạy…'])
})

// Each message holds visually hidden words. A long talk scrolls inside the chat: none of it may make the page taller than the shell.
test('a long run keeps the page as tall as the shell', async ({ page }) => {
  const sentence = 'Tôi đã đọc xong phần này của thủ tục và ghi lại những gì cần rà, bạn xem từng thẻ ở dưới rồi mở phần tương ứng để sửa.'
  const long = [began(), ...Array.from({ length: 30 }, (_, i) => say(i + 2, 'bat-dau', `${i + 1}. ${sentence}`)), ev(32, 'run.done', { todo: [] })]
  await mockAgent(page, { code: OTHER, runs: [runRow('xong')], events: long })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(chatOf(page).locator('.ag-msg')).toHaveCount(30)
  const { doc, shell } = await page.evaluate(() => ({
    doc: document.documentElement.scrollHeight,
    shell: Math.ceil(document.querySelector('.so-shell-main').getBoundingClientRect().bottom + window.scrollY),
  }))
  expect(doc).toBeLessThanOrEqual(shell + 1)
})

test('opening a part folds the chat into the strip and the strip opens it again', async ({ page }) => {
  const sketched = [began(), start(2, 'phac_quy_trinh'), done(3, 'phac_quy_trinh', 'Đã phác 7 bước.'), ev(4, 'run.done', { todo: [] })]
  await mockAgent(page, { code: OTHER, runs: [runRow('xong')], events: sketched })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await toolCard(page, 'Phác quy trình').getByRole('button', { name: 'Rà Quy trình' }).click()
  await expect(page.getByRole('heading', { name: 'Quy trình', level: 2, exact: true })).toBeVisible()
  const strip = page.getByRole('button', { name: 'Mở khung trợ lý' })
  await expect(messageBox(page)).toBeHidden()
  await expect(strip).toHaveAttribute('aria-expanded', 'false')
  await strip.click()
  await expect(messageBox(page)).toBeVisible()
  await expect(strip).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(messageBox(page)).toBeHidden()
  await expect(strip).toBeFocused()
})

test('a 409 on send offers the run that is going', async ({ page }) => {
  // The list holds no run when the page opens; the one going shows once the start has been refused.
  const agent = await mockAgent(page, {
    code: OTHER, events: [began(), start(2, 'phac_quy_trinh')],
    onStart: () => {
      agent.setRuns([runRow('chay')])
      return { status: 409, json: { message: BUSY } }
    },
  })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await send(page, 'Phác lại quy trình')
  const chat = chatOf(page)
  await expect(chat.getByText(BUSY)).toBeVisible()
  await expect(messageBox(page)).toHaveValue('Phác lại quy trình')
  const before = agent.calls.lists
  await chat.getByRole('button', { name: 'Xem lượt đang chạy' }).click()
  await expect(toolState(page, 'Phác quy trình')).toHaveText('Đang chạy…')
  expect(agent.calls.lists).toBe(before + 1)
  expect(agent.calls.streams[0]).toBe(0)
  await expect(chat.getByRole('button', { name: 'Xem lượt đang chạy' })).toHaveCount(0)
})

test('a part reloads only when its own step ends', async ({ page }) => {
  const events = [
    began(), start(2, 'phac_quy_trinh'), start(3, 'de_xuat_quy_tac'),
    done(4, 'phac_quy_trinh', 'Đã phác 7 bước.'),
    ev(5, 'step.progress', { step: 'de_xuat_quy_tac', text: 'Đang đề xuất quy tắc' }),
    done(6, 'de_xuat_quy_tac', 'Đề xuất 4 quy tắc từ 2 Điều luật.'),
  ]
  const reads = { workflow: 0, rules: 0, suggestions: 0 }
  const paths = { [`/api/designer/services/${OTHER}/workflow`]: 'workflow', [`/api/rules/${OTHER}`]: 'rules', [`/api/rules/${OTHER}/suggestions`]: 'suggestions' }
  page.on('request', (r) => {
    const part = r.method() === 'GET' && paths[new URL(r.url()).pathname]
    if (part) reads[part] += 1
  })
  const agent = await mockAgent(page, { code: OTHER, runs: [runRow('chay')], events, upTo: 3 })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await expect(toolState(page, 'Đề xuất quy tắc')).toHaveText('Đang chạy…')
  await expect.poll(() => Object.values(reads).every((n) => n > 0)).toBe(true)
  // A second read on opening would be counted before the base is taken; the waits below give a read that should not happen time to.
  await page.waitForTimeout(1000)
  const base = { ...reads }
  const afterWorkflow = { ...base, workflow: base.workflow + 1 }
  agent.serve(4)
  await expect.poll(() => reads).toEqual(afterWorkflow)
  agent.serve(5)
  await expect(toolCard(page, 'Đề xuất quy tắc').getByText('Đang đề xuất quy tắc')).toBeVisible()
  await page.waitForTimeout(1000)
  expect(reads).toEqual(afterWorkflow)
  agent.serve(6)
  const afterRules = { ...afterWorkflow, suggestions: base.suggestions + 1 }
  await expect.poll(() => reads).toEqual(afterRules)
  await page.waitForTimeout(1000)
  expect(reads).toEqual(afterRules)
  // A check of the structure only reads the chart, so the chart is not read again after it.
  agent.add([start(7, 'kiem_cau_truc'), done(8, 'kiem_cau_truc', 'Quy trình còn 1 lỗi cấu trúc.', { errors: ['Chưa có bước kết thúc'] })])
  agent.serve(8)
  await expect(toolState(page, 'Kiểm cấu trúc quy trình')).toHaveText('Xong')
  await page.waitForTimeout(1000)
  expect(reads).toEqual(afterRules)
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
  await expect(toolState(page, 'Kiểm gói trước khi trình')).toHaveText('Xong')
  await page.waitForTimeout(3000)
  // One list on opening, then at most one read in flight and one after it; one check on opening, then one for the burst,
  // which may wait behind the first.
  expect(reads.list).toBeLessThanOrEqual(3)
  expect(reads.check).toBeLessThanOrEqual(3)
})

// What a failed read-back was for is still unread: a retry that left it out would take the server's copy as saved, and the
// next autosave would write the old values over what the assistant wrote.
test('a failed read-back is read again by «Thử lại», and the next save carries what the assistant wrote', async ({ page }) => {
  const written = 'Tên thủ tục trợ lý vừa ghi (kiểm thử đọc lại)'
  const events = [
    began(), start(2, 'tra_ma_thu_tuc'),
    done(3, 'tra_ma_thu_tuc', 'Thủ tục này đã có trong hệ thống, giữ nguyên nội dung đang có.', { source: 'row' }),
    ev(4, 'run.done', { todo: [] }),
  ]
  const agent = await mockAgent(page, { code: OTHER, runs: [runRow('chay')], events, upTo: 2 })
  // The list read at page open goes to the server; the one the step fires fails; the one after it holds what was written.
  let list = 'open'
  await page.route((url) => url.pathname === '/api/designer/services', async (route) => {
    if (route.request().method() !== 'GET' || list === 'open') return route.fallback()
    if (list === 'fail') {
      list = 'written'
      return route.fulfill({ status: 500, json: { message: 'Máy chủ đang bận.' } })
    }
    const response = await route.fetch()
    const rows = (await response.json()).map((row) => (row.code === OTHER ? { ...row, draft: { ...(row.draft ?? row.jsonld), name: written } } : row))
    return route.fulfill({ response, json: rows })
  })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await openInfo(page)
  const name = page.getByRole('textbox', { name: /^Tên thủ tục/ })
  const fee = page.getByRole('spinbutton', { name: /^Lệ phí/ })
  await expect(name).not.toHaveValue('')
  await expect(fee).not.toHaveValue('')
  const before = await name.inputValue()
  expect(before).not.toBe(written)
  const typed = String(Number(await fee.inputValue()) + 1)

  list = 'fail'
  agent.serve(Infinity)
  const unread = page.getByRole('alert').filter({ hasText: 'Chưa đọc lại được phần trợ lý vừa ghi' })
  await expect(unread).toContainText('Máy chủ đang bận.')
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

test('older runs stand above as fold lines', async ({ page }) => {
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
  // A card of an earlier run opens in place: the trace is that of the run on show.
  const row = fold.locator('.ag-tool-row').first()
  await row.click()
  await expect(row).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('tab', { name: 'Thủ tục', exact: true })).toHaveAttribute('aria-selected', 'true')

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
  const chat = chatOf(page)
  await expect(toolState(page, 'Tra mã thủ tục')).toHaveText('Xong')
  await expect(chat.locator('.ag-earlier > summary')).toHaveText(/chuyenvien\.an · Chờ bạn$/)
  await chat.getByRole('button', { name: /^Mở lượt này/ }).click()
  const ask = chat.locator('.ag-ask')
  await expect(ask.getByRole('button')).toHaveText(['Phác lại từ đầu', 'Làm phần còn thiếu'])
  // The other officer's run is now the fold line, and it offers nothing.
  await expect(chat.locator('.ag-earlier > summary')).toHaveText(/chuyenvien\.khac · Xong$/)
  await expect(chat.getByRole('button', { name: /^Mở lượt này/ })).toHaveCount(0)
  expect(agent.calls.commands).toEqual([])
})

test("another officer's run has no controls", async ({ page }) => {
  const other = { ...runRow('loi'), created_by: 'chuyenvien.khac' }
  const agent = await mockAgent(page, { code: OTHER, runs: [other], events: FAILED_RUN })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  const chat = chatOf(page)
  await expect(toolState(page, 'Đề xuất quy tắc')).toHaveText('Lỗi')
  const closed = chat.locator('.ag-closed')
  await expect(closed.getByText('Đây là lượt của chuyenvien.khac. Muốn nhờ trợ lý làm hay sửa, bạn bắt đầu lượt của bạn.')).toBeVisible()
  await expect(chat.getByRole('button', { name: 'Thử lại' })).toHaveCount(0)
  // Nor the hint that sends the reader to it, on the card or on the board.
  await expect(chat.getByText('Bấm «Thử lại» để làm lại việc này.')).toHaveCount(0)
  await expect(page.getByText('Mở phần này và điền tay, hoặc bắt đầu lượt mới trong khung trợ lý.')).toBeVisible()
  await expect(chat.getByRole('button', { name: 'Dừng' })).toHaveCount(0)
  await expect(messageBox(page)).toHaveCount(0)
  await closed.getByRole('button', { name: 'Lượt mới' }).click()
  await expect(messageBox(page)).toBeFocused()
  expect(agent.calls.commands).toEqual([])
})

// The stream ends at the question, and only its own officer can answer it: the page of anyone else reads the run again now and
// then (every 10 s), so it sees the run move on without a reload.
test("another officer's waiting run moves on in the view without a reload", async ({ page }) => {
  const asked = [
    began(),
    ev(2, 'ask', { id: 'mode', question: 'Thủ tục đã có quy trình. Bạn muốn làm gì?', choices: [{ id: 'full', label: 'Phác lại từ đầu' }, { id: 'missing', label: 'Làm phần còn thiếu' }] }),
  ]
  const agent = await mockAgent(page, { code: OTHER, runs: [{ ...runRow('cho'), created_by: 'chuyenvien.khac' }], events: asked })
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  const chat = chatOf(page)
  await expect(chat.locator('.ag-ask')).toContainText('Thủ tục đã có quy trình.')
  await expect(chat.locator('.ag-ask').getByRole('button')).toHaveCount(0)
  agent.add([ev(3, 'answer', { id: 'mode', choice: 'missing' }), ev(4, 'run.done', { todo: [] })])
  await expect(chat.locator('.ag-end').getByText('Lúc lượt chạy xong, không còn việc nào', { exact: true })).toBeVisible({ timeout: 15000 })
  // Read again from the question on, not from the first event.
  expect(agent.calls.streams).toContain(2)
  expect(agent.calls.commands).toEqual([])
})

test.describe('under 1100px', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('one column under 1100px', async ({ page }) => {
    await mockAgent(page, { code: OTHER, runs: [runRow('loi')], events: FAILED_RUN })
    await page.goto(`/thiet-ke?ma=${OTHER}`)
    const row = toolCard(page, 'Phác quy trình').locator('.ag-tool-row')
    await expect(row).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByRole('tablist', { name: 'Thủ tục và dấu vết' })).toHaveCount(0)
    await row.click()
    await expect(row).toHaveAttribute('aria-expanded', 'true')
    await expect(toolCard(page, 'Phác quy trình').locator('.ag-detail-body')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Xem toàn bộ thủ tục' })).toBeVisible()
  })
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

  await toolCard(page, 'Phác quy trình').locator('.ag-tool-row').click()

  await expect(page.getByRole('tab', { name: 'Dấu vết' })).toHaveAttribute('aria-selected', 'true')
  const trace = page.getByRole('tabpanel', { name: 'Dấu vết' })
  const detail = trace.getByRole('region', { name: 'Chi tiết việc đang chọn' })
  await expect(trace.locator('.ag-row')).toHaveCount(10)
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
  await expect(chatOf(page).locator('.ag-end')).toBeVisible()
  await send(page, REVISE_ASK)
  await expect.poll(() => agent.calls.commands).toEqual([{ name: 'messages', body: { prompt: REVISE_ASK } }])
  agent.add(events)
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
  await expect(chartOf(page).locator('g.wf-glow')).toHaveCount(1)
  await page.reload()
  await expect(chartOf(page).locator('g.wf-node[data-id="b8"]')).toBeVisible()
  await expect(chartOf(page).locator('g.wf-glow')).toHaveCount(0)
})

test('the tools fold lists the ten tools', async ({ page }) => {
  await mockAgent(page, { code: SERVICE })
  await page.goto(`/thiet-ke?ma=${SERVICE}`)

  await chatOf(page).getByRole('button', { name: '10 công cụ' }).click()

  const fold = chatOf(page).getByRole('group', { name: 'Công cụ và kỹ năng của trợ lý' })
  const listed = fold.getByRole('list', { name: 'Công cụ', exact: true }).getByRole('listitem')
  await expect(listed).toHaveCount(10)
  await expect(listed.getByText('Ghi bản nháp', { exact: true }).first()).toBeVisible()
  await fold.getByRole('button', { name: SKETCH_SKILL }).click()
  await expect(fold.locator('.ag-skill-body')).not.toBeEmpty()
})

test.describe('on one column', () => {
  test.use({ viewport: { width: 1000, height: 900 } })

  test('one column shows the chat with «Xem toàn bộ thủ tục»', async ({ page }) => {
    await page.goto(`/thiet-ke?ma=${OTHER}`)
    const board = page.getByRole('list', { name: 'Các phần của thủ tục' })
    await expect(messageBox(page)).toBeVisible()
    await expect(board).toBeHidden()
    await page.getByRole('button', { name: 'Xem toàn bộ thủ tục' }).click()
    await expect(board.getByRole('listitem')).toHaveCount(5)
    await expect(messageBox(page)).toBeHidden()
    await expect(page).toHaveURL(/[?&]phan=bang-ra/)
    await page.getByRole('button', { name: 'Về khung trợ lý' }).click()
    await expect(messageBox(page)).toBeVisible()
    await expect(board).toBeHidden()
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
  // Opens on the board: no run of this workflow yet.
  await expect(page.locator('.xb-warn').getByText('Chưa chạy thử bản quy trình này')).toBeVisible()
  await expect(cardState(page, 'Chạy thử')).toHaveText('Không bắt buộc, chưa chạy')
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
  await toBoard(page)
  await expect(cardState(page, 'Chạy thử')).toHaveText('Đã chạy thử khớp')
  await expect(page.getByText(/^Đã chạy .* bởi chuyenvien\.an$/)).toBeVisible()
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

  test('the Lãnh đạo reads the chat without a composer', async ({ page }) => {
    await mockAgent(page, { code: OTHER, runs: [runRow('loi')], events: FAILED_RUN })
    await page.goto(`/thiet-ke?ma=${OTHER}`)
    const chat = chatOf(page)
    await expect(toolState(page, 'Đề xuất quy tắc')).toHaveText('Lỗi')
    await expect(chat.getByText('Lãnh đạo Sở chỉ xem lượt chạy của trợ lý.')).toBeVisible()
    await expect(messageBox(page)).toHaveCount(0)
    for (const name of ['Thử lại', 'Dừng', 'Lượt mới']) await expect(chat.getByRole('button', { name })).toHaveCount(0)
  })
})

test('the board shows five cards', async ({ page }) => {
  await page.goto('/thiet-ke')
  await page.getByRole('button', { name: 'Thêm thủ tục', exact: true }).click()
  await toBoard(page)
  const cards = page.getByRole('list', { name: 'Các phần của thủ tục' }).getByRole('listitem')
  await expect(cards).toHaveCount(5)
  const labels = ['Thông tin', 'Giấy tờ và tờ khai', 'Quy tắc', 'Quy trình', 'Chạy thử']
  for (const [i, label] of labels.entries()) {
    await expect(cards.nth(i).getByRole('heading', { level: 3 })).toHaveText(label)
    // Every state is told in words next to its icon, never by the icon or a colour alone.
    await expect(cards.nth(i).locator('.xb-state')).not.toBeEmpty()
  }
})

// The parts stay mounted and only hidden, and the screen on show is in the address: a reload comes back to it, Back to the board.
test('a reload on a part screen comes back to it, and Back returns to the board', async ({ page }) => {
  await page.goto('/thiet-ke')
  await page.getByRole('list', { name: 'Các thủ tục' }).getByRole('listitem').filter({ hasText: OTHER }).getByRole('button', { name: /^Mở / }).click()
  await openPart(page, 'Quy trình')
  await expect(page).toHaveURL(/[?&]phan=quy-trinh/)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Quy trình', level: 2, exact: true })).toBeVisible()
  // Back over the page's own entries: the silent sign-in check of the shell sometimes leaves an entry of its hidden frame in
  // the session history after a reload (history.length grows by one, navigation.entries() does not), and page.goBack() would
  // step that one first.
  await page.evaluate(() => navigation.back().committed)
  await expect(page.getByRole('list', { name: 'Các phần của thủ tục' })).toBeVisible()
  await expect(page).not.toHaveURL(/[?&]phan=/)
  await expect(card(page, 'Quy trình').getByRole('button', { name: 'Mở Quy trình' })).toBeFocused()
})

// The sample uses the fixed code 2.000635, so its draft is thrown away around each test and no later run (nor main) keeps it.
test.describe('the sample', () => {
  const SAMPLE = '2.000635'
  const reset = () => staffApi('cv', `/designer/services/${SAMPLE}/reset`, { method: 'POST' }).catch((e) => { if (!/HTTP 404/.test(e.message)) throw e })
  const draftOf = async () => (await staffApi('cv', '/designer/services')).find((r) => r.code === SAMPLE)?.draft
  const sampleButton = (page) => page.getByRole('button', { name: 'Thử với tài liệu mẫu' })
  // The box as the sample fills it: its sentence and the two files with their labels.
  async function expectFilled(page) {
    await expect(messageBox(page)).toHaveValue('Dựng thủ tục từ hai tệp mẫu này')
    await expect(chatOf(page).getByRole('combobox').locator('option:checked')).toHaveText(['Mẫu tờ khai', 'Quy trình nội bộ'])
  }
  test.beforeEach(reset)
  test.afterEach(async ({ page }) => {
    await page.close()
    await reset()
  })

  test('Thử với tài liệu mẫu fills the composer', async ({ page }) => {
    let starts = 0
    const agent = await mockAgent(page, { code: SAMPLE, onStart: () => { starts += 1 } })
    await page.goto('/thiet-ke')
    await sampleButton(page).click()
    await expectFilled(page)
    await expect.poll(() => new URL(page.url()).searchParams.get('ma')).toBe(SAMPLE)
    await page.waitForTimeout(500) // nothing is sent until the officer presses «Gửi»
    expect(starts).toBe(0)
    expect(agent.calls.files).toEqual([])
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

// A form reading nobody applied or dropped is kept by the server: after a reload «Giấy tờ và tờ khai» offers it again, with every card.
test('an unreviewed form reading survives a reload', async ({ page }) => {
  const id = '00000000-0000-4000-8000-00000000e2e7'
  const labels = ['Họ, chữ đệm, tên', 'Số định danh cá nhân']
  const lines = labels.map((label, i) => ({ n: i + 1, p: 1, text: `${label}: ……` }))
  const items = labels.map((label, i) => ({
    t: 'item', key: `f${i + 1}`, kind: 'field', value: { id: `truong${i + 1}`, label, type: 'text', required: true },
    quote: label, span: { from: i + 1, to: i + 1 }, quoteStatus: 'verbatim', flags: [],
  }))
  const row = { id, kind: 'form', file_name: 'mau-don.docx', applied_at: null, dismissed_at: null }
  const result = page.getByRole('region', { name: 'Kết quả AI đọc' })
  await page.route(/\/designer\/services\/[^/]+\/readings$/, (route) => route.fulfill({ json: [row] }))
  await page.route(/\/designer\/services\/[^/]+\/readings\/[^/]+$/, (route) => route.fulfill({ json: { id, name: 'mau-don.docx', pages: 1, lines, items } }))
  for (const opening of ['first opening', 'after a reload']) {
    await page.goto(`/thiet-ke?ma=${OTHER}`) // the page opens from its address, as after a reload
    await openPart(page, 'Giấy tờ và tờ khai')
    await expect(page.getByText('Còn kết quả AI đọc từ «mau-don.docx» chưa rà.'), opening).toBeVisible()
    await page.getByRole('button', { name: 'Rà tiếp' }).click()
    await expect(result.getByText('Đã đọc xong 2 trường'), opening).toBeVisible()
    await expect(result.getByRole('listitem'), opening).toHaveCount(2)
  }
})
