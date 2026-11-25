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
import { SERVICE, authFile, staffApi } from './lib/stack.mjs'

// Design 2026-11-13-luong-moi, section 8 and screen 12: the rules of a procedure as NẾU and THÌ blocks with a verbatim quote, a
// trial box that runs the server's own checklist, and drafts that go to the Lãnh đạo. The rules of 1.004873 end each run as they
// started (the quote is put back before submitting, and only an unchanged rule set is approved), so Hỏi đáp and the sheet keep
// their answers. The steps and the save of the procedure tab use another procedure, which no other spec reads.
const OTHER = '2.000815'
const DIVORCE_ITEM = 'Thông tin Bản án/Quyết định ly hôn'
const PARAPHRASE = 'Người đã ly hôn thì phải nộp thêm bản án ly hôn của tòa án cho cán bộ.'

test.use({ storageState: authFile('cv') })

// The board lists the five parts as cards; each card has an h3, its state in words and one button.
const card = (page, label) => page.getByRole('list', { name: 'Các phần của thủ tục' }).getByRole('listitem').filter({ has: page.getByRole('heading', { name: label, level: 3, exact: true }) })
const openPart = (page, label) => card(page, label).getByRole('button', { name: /^(Mở|Sửa) / }).click()
const cardState = (page, label) => card(page, label).locator('.xb-state')
// Back from a part screen to the board; a no-op when the board is already on screen. A sketch takes the start screen to the
// board by itself once it saves, which may hide the Back button between the look and the click: then the click is tried again.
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
  const steps = page.getByRole('group', { name: 'Các bước giải quyết' })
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
  // A waiting bundle reads only: the button stays shut and says why, and nothing offers to sketch more.
  await expect(page.locator('#xb-todo')).toHaveText('Đang chờ Lãnh đạo Sở duyệt.')
  await expect(page.getByRole('button', { name: 'Trình duyệt' })).toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByRole('button', { name: 'Thêm tài liệu và phác tiếp' })).toHaveCount(0)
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

// Step 1 of a new procedure: one press of «Phác thủ tục» looks the code up, saves the draft and starts the three jobs that read it.
// Every AI route is mocked, so no model is needed. The save goes to the real server and leaves a draft row named e2e-<time>: the
// stack of CI is built again for each run, and the drafts are never published, so nothing reads them.
const FIXTURES = fileURLToPath(new URL('../app/test-fixtures/', import.meta.url))
const FORM = join(FIXTURES, 'to-khai-mau.docx')
const PROCESS = join(FIXTURES, 'qt-cap-ban-sao.docx')
const SNAPSHOT = JSON.parse(readFileSync(new URL('../app/data/snapshots/services/2.000635.jsonld', import.meta.url), 'utf8'))
const ARTICLE = 'luat-ho-tich-2014/dieu-5' // in the snapshot's legislation and in the law store
const NO_TIME = { text: null, hours: null, days: null }
const NO_SRC = { source: null, from: null, to: null, quote: '' }
const ndjson = (lines) => ({ contentType: 'application/x-ndjson', body: lines.map((l) => JSON.stringify(l)).join('\n') + '\n' })
const READING = [
  { t: 'text', id: 'mock', name: 'to-khai-mau.docx', pages: 1, chars: 40, lines: [{ n: 1, p: 1, text: 'Họ, chữ đệm, tên: ……' }, { n: 2, p: 1, text: 'Số định danh cá nhân: ……' }] },
  ...['Họ, chữ đệm, tên', 'Số định danh cá nhân'].map((label, i) => ({
    t: 'item', key: `f${i + 1}`, kind: 'field', value: { id: `truong${i + 1}`, label, type: 'text', required: true },
    quote: label, span: { from: i + 1, to: i + 1 }, quoteStatus: 'verbatim', flags: [],
  })),
  { t: 'done', model: 'mock', seconds: 1, promptTokens: 1, count: 2 },
]
const LUONG = {
  lanes: [{ id: 'mot-cua', name: 'Bộ phận một cửa', color: 0 }],
  steps: [['b1', 'start', 'Nhận hồ sơ', 'b2'], ['b2', 'task', 'Kiểm tra giấy tờ', 'b3'], ['b3', 'end', 'Trả kết quả', null]].map(([id, kind, title, to]) => (
    { id, kind, title, lane: 'mot-cua', time: NO_TIME, next: to ? [{ to }] : [], status: 'ai', src: NO_SRC })),
}
const SUGGESTION = {
  id: 'de-xuat', when: { any: [{ fact: 'tinh-trang', in: ['ly-hon'] }] }, then: [{ op: 'note', text: 'Nhắc nộp bản án ly hôn.' }],
  basis: { article: ARTICLE, quote: 'Mọi sự kiện hộ tịch của cá nhân phải được đăng ký đầy đủ' },
}

// What each mocked route was asked, and how the suggestion route answers (a status code, changed by a test while it runs). The
// lookup of `code` answers from the snapshot, or 404 as for a code outside the catalogue.
async function mockAi(page, { code, suggest = 200, reading = READING, lookup = 'snapshot', sketchDelay = 0 }) {
  const calls = { readings: 0, sketch: 0, suggest: 0 }
  const state = { suggest, reading }
  const json = (route, body, status = 200) => route.fulfill({ status, json: body })
  await page.route(`**/designer/lookup/${code}`, (route) => {
    if (lookup === 404) return json(route, { error: `Mã ${code} không có trong ảnh chụp đi kèm.` }, 404)
    const service = { ...SNAPSHOT, identifier: code }
    return json(route, {
      code, source: 'snapshot', locked: false, ref: null, reviewed: false, service,
      nationalFields: Object.keys(service).filter((k) => k !== '@type'),
      citations: [{ id: ARTICLE, status: 'ok', label: 'Luật Hộ tịch 2014, Điều 5' }], existing: false, status: null,
    })
  })
  await page.route(/\/readings\?kind=form/, (route) => { calls.readings += 1; return route.fulfill(ndjson(state.reading)) })
  await page.route(/\/workflow\/sources$/, (route) => json(route, { sha256: 'a'.repeat(64), name: 'qt-cap-ban-sao.docx' }))
  await page.route(/\/workflow\/sketch$/, async (route) => {
    calls.sketch += 1
    if (sketchDelay) await new Promise((resolve) => setTimeout(resolve, sketchDelay))
    return route.fulfill(ndjson([{ t: 'start', provider: 'mock' }, ...LUONG.steps.map((step) => ({ t: 'step', step })), { t: 'done', luong: LUONG, errors: [], provider: 'mock' }]))
  })
  await page.route(/\/rules\/[^/]+\/suggest$/, (route) => {
    calls.suggest += 1
    return state.suggest === 200 ? json(route, { rules: [SUGGESTION] }) : json(route, { error: 'Mô hình chưa dùng được.' }, state.suggest)
  })
  return { calls, state }
}

async function startNew(page, code) {
  await page.goto('/thiet-ke')
  await page.getByRole('button', { name: 'Thêm thủ tục', exact: true }).click()
  await page.getByRole('textbox', { name: /^Mã thủ tục/ }).fill(code)
}
const dropFiles = (page, files) => page.locator('.xs-start input[type=file]').setInputFiles(files)
const jobLine = (page, label) => page.getByRole('list', { name: 'Các việc của phác thủ tục' }).getByRole('listitem').filter({ hasText: label })
const sketchButton = (page) => page.getByRole('button', { name: 'Phác thủ tục', exact: true })
// A press of «Phác thủ tục» goes to the board once the draft is saved; «Thêm tài liệu và phác tiếp» opens the start screen again,
// with its job lines and the files it holds.
async function toStart(page) {
  await toBoard(page)
  await page.getByRole('button', { name: 'Thêm tài liệu và phác tiếp' }).click()
  await expect(page.getByRole('heading', { name: 'Bắt đầu', level: 2, exact: true })).toBeVisible()
}

test('one press sketches a new procedure from its code and two labelled files', async ({ page }) => {
  const code = `e2e-${Date.now()}`
  const { calls } = await mockAi(page, { code })
  await startNew(page, code)
  await dropFiles(page, [FORM, PROCESS])
  await expect(page.getByRole('combobox', { name: 'Loại tài liệu, to-khai-mau.docx' })).toHaveValue('to-khai')
  await expect(page.getByRole('combobox', { name: 'Loại tài liệu, to-khai-mau.docx' }).locator('option:checked')).toHaveText('Mẫu tờ khai')
  await expect(page.getByRole('combobox', { name: 'Loại tài liệu, qt-cap-ban-sao.docx' }).locator('option:checked')).toHaveText('Quy trình nội bộ')
  await sketchButton(page).click()
  await expect(page.getByRole('list', { name: 'Các phần của thủ tục' })).toBeVisible()
  await toStart(page)
  for (const label of ['Thông tin chung và giấy tờ', 'Tờ khai', 'Quy trình', 'Quy tắc']) await expect(jobLine(page, label)).toContainText(/xong/i)
  // Each card tells what the sketch left to review, from the data: the open reader, the waiting suggestion, the steps to keep.
  await toBoard(page)
  await expect(cardState(page, 'Giấy tờ và tờ khai')).toHaveText('AI đã điền, cần rà')
  await expect(cardState(page, 'Quy tắc')).toHaveText('Còn 1 đề xuất cần rà')
  await expect(card(page, 'Quy trình')).toContainText(/Còn 3 bước/)
  // Nothing is applied for the officer: the form cards wait in the open reader, the rule suggestion waits in its box.
  const row = (await staffApi('cv', '/designer/services')).find((r) => r.code === code)
  expect(row.draft['x:fields'] ?? []).toEqual([])
  expect(row.draft['x:steps'] ?? [], 'the workflow steps wait for «Giữ», none is applied by itself').toEqual([])
  await openPart(page, 'Giấy tờ và tờ khai')
  await expect(page.getByRole('button', { name: /^Áp dụng/ })).toBeVisible()
  await toBoard(page)
  await openPart(page, 'Quy tắc')
  const rules = page.getByRole('region', { name: 'Quy tắc', exact: true })
  await expect(rules.getByRole('button', { name: 'Dùng đề xuất' })).toBeVisible()
  await expect(rules.getByRole('navigation', { name: 'Các quy tắc' }).getByRole('button', { name: /^Quy tắc \d+/ })).toHaveCount(0)
  expect(calls).toEqual({ readings: 1, sketch: 1, suggest: 1 })
})

test('a failed rule suggestion leaves the other jobs done and offers Thử lại', async ({ page }) => {
  const code = `e2e-${Date.now()}`
  const { state, calls } = await mockAi(page, { code, suggest: 503 })
  await startNew(page, code)
  await dropFiles(page, [FORM, PROCESS])
  await sketchButton(page).click()
  await toStart(page)
  for (const label of ['Thông tin chung và giấy tờ', 'Tờ khai', 'Quy trình']) await expect(jobLine(page, label)).toContainText(/xong/i)
  await expect(jobLine(page, 'Quy tắc').getByRole('button', { name: 'Thử lại' })).toBeVisible()
  await expect(jobLine(page, 'Quy tắc')).not.toContainText(/xong/i)
  state.suggest = 200
  await jobLine(page, 'Quy tắc').getByRole('button', { name: 'Thử lại' }).click()
  await expect(jobLine(page, 'Quy tắc')).toContainText(/xong/i)
  expect(calls.suggest).toBe(2)
})

test('a second form file moves the first one back to its guess', async ({ page }) => {
  await mockAi(page, { code: 'x' })
  await startNew(page, `e2e-${Date.now()}`)
  await dropFiles(page, FORM)
  const first = page.getByRole('combobox', { name: 'Loại tài liệu, to-khai-mau.docx' })
  await expect(first).toHaveValue('to-khai')
  await dropFiles(page, { name: 'mau-don.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: readFileSync(FORM) })
  await expect(page.getByRole('combobox', { name: 'Loại tài liệu, mau-don.docx' })).toHaveValue('to-khai')
  await expect(first).toHaveValue('quyet-dinh')
  await expect(page.getByText('«to-khai-mau.docx» không còn là «Mẫu tờ khai»', { exact: false })).toBeVisible()
})

test('a finished sketch is never run again by the button', async ({ page }) => {
  const code = `e2e-${Date.now()}`
  const { calls } = await mockAi(page, { code })
  await startNew(page, code)
  await dropFiles(page, [FORM, PROCESS])
  // Two presses at once: the button stays (aria-disabled) while the jobs run, so the second press really lands on it.
  await sketchButton(page).dblclick()
  await toStart(page)
  for (const label of ['Tờ khai', 'Quy trình', 'Quy tắc']) await expect(jobLine(page, label)).toContainText(/xong/i)
  // No job is left to run, so the button is gone; nothing asks the model a second time.
  await expect(page.locator('#d-sketch')).toHaveCount(0)
  await page.waitForTimeout(500)
  expect(calls).toEqual({ readings: 1, sketch: 1, suggest: 1 })
})

test('Thử lại on a failed form job reads again in the sketch\'s own reader', async ({ page }) => {
  const code = `e2e-${Date.now()}`
  const { calls, state } = await mockAi(page, { code, reading: [{ t: 'error', code: 'busy', message: 'Mô hình đang bận.' }] })
  await startNew(page, code)
  await dropFiles(page, [FORM, PROCESS])
  await sketchButton(page).click()
  await toStart(page)
  await expect(jobLine(page, 'Tờ khai').getByRole('button', { name: 'Thử lại' })).toBeVisible()
  expect(calls.readings).toBe(1)
  state.reading = READING
  await jobLine(page, 'Tờ khai').getByRole('button', { name: 'Thử lại' }).click()
  await expect(jobLine(page, 'Tờ khai')).toContainText(/xong/i)
  expect(calls.readings).toBe(2)
})

// A code outside the catalogue stops the sketch before the save, to ask the name and place; another code drops that question.
test('changing the code after a sketch that stopped before the save sets the four lines back to Chưa chạy', async ({ page }) => {
  const code = `e2e-${Date.now()}`
  await mockAi(page, { code, lookup: 404 })
  await startNew(page, code)
  await dropFiles(page, [FORM, PROCESS])
  await sketchButton(page).click()
  await expect(jobLine(page, 'Thông tin chung và giấy tờ')).toContainText('Mã chưa có trong danh mục: nhập tên thủ tục và nơi nộp hồ sơ ở trên')
  await expect(page.getByRole('textbox', { name: /^Tên thủ tục/ })).toBeFocused()
  for (const label of ['Tờ khai', 'Quy trình', 'Quy tắc']) await expect(jobLine(page, label)).toContainText('Chưa chạy')
  await page.getByRole('textbox', { name: /^Mã thủ tục/ }).fill(`${code}-b`)
  for (const label of ['Thông tin chung và giấy tờ', 'Tờ khai', 'Quy trình', 'Quy tắc']) await expect(jobLine(page, label)).toContainText('Chưa chạy')
  await expect(page.getByRole('textbox', { name: /^Tên thủ tục/ })).toHaveCount(0)
  await expect(sketchButton(page)).toBeVisible()
})

test('a name typed at step 2 is never overwritten without asking', async ({ page }) => {
  const code = `e2e-${Date.now()}`
  const { calls } = await mockAi(page, { code })
  await page.clock.install()
  await startNew(page, code)
  await dropFiles(page, [FORM, PROCESS])
  // Typed on the board before the draft is saved. The page's clock is stopped, so the autosave (1.5 s) cannot fire before the press.
  await openInfo(page)
  await page.clock.pauseAt(new Date(Date.now() + 60_000))
  await page.getByRole('textbox', { name: /^Tên thủ tục/ }).fill('Tên tôi tự gõ')
  await page.getByRole('radio', { name: /./ }).first().check()
  await page.getByRole('button', { name: 'Thêm tài liệu và phác tiếp' }).click()
  await sketchButton(page).click()
  await expect(jobLine(page, 'Thông tin chung và giấy tờ')).toContainText('Chờ bạn trả lời câu hỏi về mã thủ tục')
  expect(calls.readings).toBe(0)
  const ask = page.getByRole('alertdialog')
  await expect(ask).toContainText('Thay các ô đã nhập')
  await page.clock.resume()
  await ask.getByRole('button', { name: 'Hủy' }).click()
  await toStart(page)
  for (const label of ['Tờ khai', 'Quy trình']) await expect(jobLine(page, label)).toContainText(/xong/i)
  // The typed draft holds no legislation (nothing was filled from the code), so the rules have no article to ask about.
  await expect(jobLine(page, 'Quy tắc')).toContainText('Căn cứ pháp lý chưa có Điều nào đang có hiệu lực')
  await expect(jobLine(page, 'Thông tin chung và giấy tờ')).toContainText('Giữ các ô bạn đã nhập')
  await openInfo(page)
  await expect(page.getByRole('textbox', { name: /^Tên thủ tục/ })).toHaveValue('Tên tôi tự gõ')
  expect(calls.readings).toBe(1)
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
  // Opened by its address, not by a code typed on the start screen: no notice says it was opened instead of created.
  await expect(page.getByRole('status').filter({ hasText: 'đã mở thủ tục đó thay vì tạo mới' })).toHaveCount(0)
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

test('the sketch keeps running while the officer opens a part', async ({ page }) => {
  const code = `e2e-${Date.now()}`
  await mockAi(page, { code, sketchDelay: 1500 })
  await startNew(page, code)
  await dropFiles(page, [FORM, PROCESS])
  await sketchButton(page).click()
  await toBoard(page)
  await expect(cardState(page, 'Quy trình')).toHaveText('Đang phác…')
  await openPart(page, 'Giấy tờ và tờ khai')
  await expect(page.getByRole('heading', { name: 'Giấy tờ và tờ khai', level: 2, exact: true })).toBeVisible()
  await toBoard(page)
  // The sketched steps wait for «Giữ»: the card counts them, as a review or, once the server has checked the saved draft, a blocker.
  await expect(card(page, 'Quy trình')).toContainText(/Còn 3 bước/)
})


// The lookup of SERVICE is the server's own, which knows the code; the AI routes are mocked, and so is the save of the sketched
// workflow (the one thing the sketch writes by itself), so SERVICE keeps no draft and the other specs read it as it was.
test('an existing code keeps the dropped files and sketches into that procedure', async ({ page }) => {
  const { calls } = await mockAi(page, { code: 'x' })
  const saved = []
  await page.route('**/api/drafts', (r) => {
    if (r.request().method() !== 'POST') return r.continue()
    saved.push(r.request().postDataJSON())
    return r.fulfill({ json: { id: 'mock-wf', status: 'nhap', ...r.request().postDataJSON() } })
  })
  await page.route('**/api/drafts/mock-wf', (r) => r.fulfill({ json: { id: 'mock-wf', status: 'nhap', ...r.request().postDataJSON() } }))
  await startNew(page, SERVICE)
  await dropFiles(page, [FORM, PROCESS])
  await sketchButton(page).click()
  const ask = page.getByRole('alertdialog', { name: `Mã ${SERVICE} đã có. Mở thủ tục đó và phác thêm từ các tệp này?` })
  await expect(ask).toContainText('Các tệp đã thả vẫn giữ.')
  await ask.getByRole('button', { name: 'Mở và phác thêm' }).click()
  await expect(page.getByRole('heading', { name: 'Cấp Giấy xác nhận tình trạng hôn nhân', level: 2 })).toBeVisible()
  await expect(cardState(page, 'Quy trình')).toHaveText(/^Đang phác…$|^Còn \d+ bước cần rà$/)
  await expect(cardState(page, 'Quy trình')).toHaveText(/^Còn \d+ bước cần rà$/)
  await expect.poll(() => saved.map((d) => `${d.kind} ${d.ref}`)).toContain(`quy-trinh ${SERVICE}`)
  await toStart(page)
  await expect(page.getByRole('list', { name: 'Tệp đã chọn' }).getByRole('listitem')).toHaveCount(2)
  expect(calls.sketch).toBe(1)
})

test('a code outside the catalog asks its name on the start screen and runs all four jobs', async ({ page }) => {
  const code = `e2e-ngoai-${Date.now()}`
  await mockAi(page, { code, lookup: 404 })
  await startNew(page, code)
  await dropFiles(page, [FORM, PROCESS])
  await sketchButton(page).click()
  const name = page.getByRole('textbox', { name: /^Tên thủ tục/ })
  await expect(name).toBeVisible()
  await name.fill('Thủ tục ngoài danh mục kiểm thử')
  await page.getByRole('group', { name: 'Nơi nộp hồ sơ' }).getByRole('radio').first().check()
  await page.getByRole('button', { name: 'Phác với thông tin này' }).click()
  const cards = page.getByRole('list', { name: 'Các phần của thủ tục' })
  await expect(cards).toBeVisible()
  // The draft typed here names no paper, so the server's line comes before the reading left to review.
  await expect(card(page, 'Giấy tờ và tờ khai')).toContainText('Cần ít nhất một giấy tờ bắt buộc')
  await expect(card(page, 'Quy trình')).toContainText(/Còn 3 bước/)
  await expect(cards).not.toContainText(/chặn|Cần tên thủ tục/)
  await toStart(page)
  for (const label of ['Tờ khai', 'Quy trình', 'Quy tắc']) await expect(jobLine(page, label)).not.toContainText('Cần tên thủ tục')
  // Saved once, the procedure is in the address: a reload opens it again, on the board.
  await expect(page).toHaveURL(new RegExp(`[?&]ma=${code}`))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Thủ tục ngoài danh mục kiểm thử', level: 2 })).toBeVisible()
})

// The sample uses the fixed code 2.000635, so its draft is thrown away after the run and no later run (nor main) keeps it.
test.describe('the sample', () => {
  const SAMPLE = '2.000635'
  test.afterEach(async ({ page }) => {
    await page.close()
    await staffApi('cv', `/designer/services/${SAMPLE}/reset`, { method: 'POST' }).catch((e) => { if (!/HTTP 404/.test(e.message)) throw e })
  })

  test('the sample asks before it starts over', async ({ page }) => {
    await mockAi(page, { code: SAMPLE, sketchDelay: 1500 })
    await page.goto('/thiet-ke')
    await page.getByRole('button', { name: 'Thử với tài liệu mẫu' }).click()
    await expect(cardState(page, 'Quy trình')).toHaveText('Đang phác…')
    await expect(card(page, 'Quy trình')).toContainText(/Còn 3 bước/)
    await page.goto('/thiet-ke')
    await page.getByRole('button', { name: 'Thử với tài liệu mẫu' }).click()
    const ask = page.getByRole('alertdialog', { name: `Đã có bản nháp mẫu ${SAMPLE}.` })
    await expect(ask.getByRole('button', { name: 'Mở bản đang làm' })).toBeFocused()
    // Escape opens nothing and throws nothing away: back to the list, the draft still there.
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Thử với tài liệu mẫu' })).toBeVisible()
    await page.getByRole('button', { name: 'Thử với tài liệu mẫu' }).click()
    await expect(ask.getByRole('button', { name: 'Làm lại từ đầu' })).toHaveClass(/btn-danger/)
    await ask.getByRole('button', { name: 'Làm lại từ đầu' }).click()
    await expect(page.getByRole('list', { name: 'Các phần của thủ tục' })).toBeVisible()
    await expect(cardState(page, 'Quy trình')).toHaveText('Đang phác…')
    await expect(card(page, 'Quy trình')).toContainText(/Còn 3 bước/)
  })
})

// The suggest route is mocked, so the server has no stored rows of its own: the three routes share one list that stands for them.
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
  await page.route(/\/rules\/[^/]+\/suggest$/, (route) => route.fulfill({ json: { rules: stored } }))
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
  const stream = READING.map((e) => (e.t === 'text' ? { ...e, id, name: 'mau-don.docx' } : e))
  const items = stream.filter((e) => e.t === 'item')
  const lines = stream.find((e) => e.t === 'text').lines
  const row = { id, kind: 'form', file_name: 'mau-don.docx', applied_at: null, dismissed_at: null }
  const result = page.getByRole('region', { name: 'Kết quả AI đọc' })
  let read = false
  await page.route(/\/designer\/services\/[^/]+\/readings\?kind=form/, (route) => { read = true; return route.fulfill(ndjson(stream)) })
  await page.route(/\/designer\/services\/[^/]+\/readings$/, (route) => route.fulfill({ json: read ? [row] : [] }))
  await page.route(/\/designer\/services\/[^/]+\/readings\/[^/]+$/, (route) => route.fulfill({ json: { id, name: 'mau-don.docx', pages: 1, lines, items } }))
  await page.goto(`/thiet-ke?ma=${OTHER}`)
  await openPart(page, 'Giấy tờ và tờ khai')
  await page.getByRole('button', { name: 'Đọc từ tài liệu' }).click()
  await page.getByRole('group', { name: 'Kéo tệp tờ khai vào đây' }).locator('input[type=file]').setInputFiles({ name: 'mau-don.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: readFileSync(FORM) })
  await page.getByRole('button', { name: 'Đọc tờ khai' }).click()
  await expect(result.getByText('Đã đọc xong 2 trường')).toBeVisible()
  await page.goto(`/thiet-ke?ma=${OTHER}`) // the page opens again from its address, as after a reload
  await openPart(page, 'Giấy tờ và tờ khai')
  await expect(page.getByText('Còn kết quả AI đọc từ «mau-don.docx» chưa rà.')).toBeVisible()
  await page.getByRole('button', { name: 'Rà tiếp' }).click()
  await expect(result.getByText('Đã đọc xong 2 trường')).toBeVisible()
  await expect(result.getByRole('listitem')).toHaveCount(2)
})
