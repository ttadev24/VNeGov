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
import { approvedItem, authFile, staffApi } from './lib/stack.mjs'

// Design 2026-11-13-luong-moi, section 7.4 and screen 11: every approved answer is an item with its address and JSON-LD; a revision
// goes through the same four eyes and replaces the old item, which stays readable as "Đã thay".
// The item is made through the API first (no LLM), so this file does not depend on so-vong-tra-loi.spec.mjs having run.
const stamp = Date.now().toString(36)
const ITEM = {
  // In no case of app/eval/assistant-cases.json, scripts/e2e.sh or scripts/seed-demo.py, and stamped per run.
  question: `Xin phép bắn pháo hoa trong tiệc cưới cần làm gì? (đợt thử ${stamp})`,
  title: `Xin phép bắn pháo hoa trong tiệc cưới (kiểm thử ${stamp})`,
  text: 'Việc xin phép bắn pháo hoa không thuộc các thủ tục do phường, xã giải quyết trong hệ thống này. Xin liên hệ cơ quan công an nơi tổ chức.',
  citations: [{ id: 'service:1.001193' }],
}
const ADDED = ' Khi đi, mang theo giấy tờ tùy thân.'

test('an approved item shows its JSON-LD, and its revision replaces it after the Lãnh đạo approves', async ({ browser }) => {
  const { knowledgeId } = await approvedItem(ITEM)
  const cv = await (await browser.newContext({ storageState: authFile('cv') })).newPage()
  const ld = await (await browser.newContext({ storageState: authFile('ld') })).newPage()
  const open = async (page, id) => {
    await page.goto('/so/tri-thuc')
    // A wide window opens the map; the table, its text equivalent, is behind the switch.
    await page.getByRole('button', { name: 'Danh sách', exact: true }).click()
    await page.getByRole('searchbox', { name: 'Tìm mục tri thức' }).fill(id)
    // The list is a table: the item's code sits under its title, and the title is the row's one button.
    await page.getByRole('table', { name: 'Danh sách mục tri thức' }).getByRole('row').filter({ hasText: id }).getByRole('button').click()
    const detail = page.getByRole('region', { name: ITEM.title })
    await expect(detail.getByText(id, { exact: true })).toBeVisible()
    return detail
  }

  await test.step('the item is listed with its address and JSON-LD', async () => {
    const detail = await open(cv, knowledgeId)
    await expect(detail.getByText('Đang dùng', { exact: true })).toBeVisible()
    await expect(detail.getByRole('link', { name: `/id/hoi-dap/${knowledgeId}` })).toHaveAttribute('href', `/id/hoi-dap/${knowledgeId}`)
    await detail.getByText('JSON-LD của mục này').click()
    const ld = JSON.parse(await detail.locator('pre').textContent()) // the JSON-LD is printed in a <pre> without a role
    expect(ld['@type']).toBe('Question')
    expect(ld.acceptedAnswer['@type']).toBe('Answer')
    expect(ld.acceptedAnswer.text).toBe(ITEM.text)
    const served = await cv.request.get(`/id/hoi-dap/${knowledgeId}`, { headers: { Accept: 'application/ld+json' } })
    expect(served.status()).toBe(200)
    expect((await served.json())['@type']).toBe('Question')
  })

  await test.step('the Chuyên viên drafts an update and submits it', async () => {
    const detail = await open(cv, knowledgeId)
    await detail.getByRole('button', { name: 'Soạn bản cập nhật' }).click()
    await expect(cv).toHaveURL(/\/so\/tri-thuc\?soan=/)
    await expect(cv.getByRole('heading', { name: 'Soạn bản cập nhật', level: 1 })).toBeVisible()
    await expect(cv.getByText(`Thay mục ${knowledgeId}.`, { exact: false })).toBeVisible()
    const text = cv.getByRole('textbox', { name: 'Câu trả lời cho người dân' })
    await expect(text).toHaveValue(ITEM.text)
    await text.fill(`${ITEM.text}${ADDED}`)
    await cv.getByRole('button', { name: 'Lưu nháp' }).click()
    await expect(cv.getByRole('button', { name: 'Lưu nháp' })).toBeDisabled()
    await cv.getByRole('button', { name: 'Trình Lãnh đạo Sở' }).click()
    await expect(cv).toHaveURL(/\/so\/tri-thuc$/)
  })

  let replacement
  await test.step('the Lãnh đạo sees what approving does and approves it', async () => {
    await ld.goto('/so/duyet')
    await ld.getByRole('button').filter({ hasText: ITEM.title }).filter({ hasText: 'Bản sửa tri thức' }).click()
    const detail = ld.getByRole('region', { name: ITEM.title })
    await expect(detail.getByText(ADDED.trim(), { exact: false })).toBeVisible()
    await expect(detail.getByRole('region', { name: 'Ba việc sẽ xảy ra khi bấm Duyệt' })).toContainText(`Thay mục ${knowledgeId}`)
    await detail.getByRole('button', { name: 'Duyệt và phát hành' }).click()
    const notice = ld.getByText(/^Đã duyệt và phát hành ".*"(, mã tri thức KT-\d+)?\.$/)
    await expect(notice).toBeVisible()
    replacement = /KT-\d+/.exec(await notice.textContent())?.[0]
  })

  await test.step('the old item shows as replaced and can no longer be revised; the new one is in use', async () => {
    const old = await open(cv, knowledgeId)
    await expect(old.getByText(/^Đã thay bằng KT-\d+$/)).toBeVisible()
    await expect(old.getByRole('button', { name: 'Soạn bản cập nhật' })).toBeDisabled()
    const by = /KT-\d+$/.exec(await old.getByText(/^Đã thay bằng KT-\d+$/).textContent())[0]
    if (replacement) expect(by).toBe(replacement)
    const current = await open(cv, by)
    await expect(current.getByText('Đang dùng', { exact: true })).toBeVisible()
    await expect(current).toContainText(ADDED.trim())
  })
})

// Design 2026-11-30-v6-ban-do-can-cu: the basis map is the same store on a day. Two tests read the real stack, with one entry on an
// article the 2014 → 2026 table covers and one on an article it does not; the others hand the page a drawn store of their own.
test.describe('the basis map', () => {
  const OLD_LAW = 'luat-ho-tich-2014'
  const ASKED_DAY = '2027-03-01'
  const onOldLaw = (n, about) => ({
    question: `${about} cần làm gì? (kiểm thử bản đồ ${n} ${stamp})`,
    title: `${about} (kiểm thử bản đồ ${n} ${stamp})`,
    text: 'Xin liên hệ Ủy ban nhân dân phường, xã nơi cư trú để được hướng dẫn theo quy định về hộ tịch.',
    citations: [{ id: `article:${OLD_LAW}/dieu-${n}` }],
  })
  let mapped
  let unmapped

  test.beforeAll(async () => {
    mapped = (await approvedItem(onOldLaw(18, 'Đăng ký kết hôn'))).knowledgeId
    unmapped = (await approvedItem(onOldLaw(32, 'Đăng ký khai tử'))).knowledgeId
  })

  const officer = async (browser, options = {}) => (await browser.newContext({ storageState: authFile('cv'), ...options })).newPage()
  const mapOf = (page) => page.getByRole('region', { name: 'Bản đồ căn cứ' })
  const daysOf = (page) => page.getByRole('group', { name: 'Ngày xem trên bản đồ' })
  const entry = (page, id) => mapOf(page).getByRole('button', { name: new RegExp(`^${id}, `) })
  const article = (page, label) => mapOf(page).getByRole('button', { name: new RegExp(`^${label}, `) })
  const toTheLawDay = (page) => daysOf(page).getByRole('button', { name: 'Tới 01/03/2027' }).click()
  const backToToday = (page) => daysOf(page).getByRole('button', { name: 'Về hôm nay' }).click()
  const vnToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })
  const shown = (iso) => iso.split('-').reverse().join('/')

  // A store of `n` entries of one procedure on one article, or the given entries, as GET /api/knowledge/graph sends it.
  const drawn = (asOf, items) => ({
    asOf: asOf ?? vnToday(),
    today: vnToday(),
    services: [...new Set(items.map((i) => i.serviceCode))].map((code) => ({ code, name: `Thủ tục thử ${code}` })),
    items: items.map(({ law, ...i }) => ({ status: 'dang-dung', until: null, replacedBy: null, ...i })),
    articles: [...new Set(items.map((i) => i.law))].map((n) => ({ id: `luat-thu/dieu-${n}`, label: `Luật thử, Điều ${n}`, law: 'luat-thu', status: 'dang-dung', until: null, from: null, uses: items.filter((i) => i.law === n).length })),
    links: items.map((i) => [i.id, `luat-thu/dieu-${i.law}`]),
    crosswalk: [],
    crosswalkFailed: false,
    counts: { review: 0, soon: 0 },
  })
  const made = (n, serviceCode = '1.000001', law = 1) => ({ id: `KT-${9000 + n}`, title: `Mục thử số ${n}`, serviceCode, law })
  async function handStore(page, itemsFor, { delayMs = 0 } = {}) {
    await page.route((url) => url.pathname === '/api/knowledge' || url.pathname.startsWith('/api/knowledge/'), async (route) => {
      const url = new URL(route.request().url())
      const asOf = url.searchParams.get('asOf')
      const row = (i) => ({ id: i.id, title: i.title, status: 'dang-dung', serviceCode: i.serviceCode, approvedAt: '2026-11-01T00:00:00Z' })
      if (url.pathname === '/api/knowledge') return route.fulfill({ json: itemsFor(null).map(row) })
      if (url.pathname === '/api/knowledge/graph') {
        if (asOf && delayMs) await new Promise((r) => setTimeout(r, delayMs))
        return route.fulfill({ json: drawn(asOf, itemsFor(asOf)) }).catch(() => {}) // the page may have dropped this read
      }
      const one = itemsFor(null).find((i) => url.pathname.endsWith(i.id))
      return route.fulfill({ json: { ...row(one), answer: 'Câu trả lời thử.', citations: [], jsonld: {} } })
    })
  }

  test('moving past 01/03/2027 marks the entries to review and shows what the article became', async ({ browser }) => {
    const page = await officer(browser)
    await page.goto('/so/tri-thuc')
    await expect(page.getByRole('button', { name: 'Bản đồ', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(entry(page, mapped)).toBeVisible()
    await expect(entry(page, mapped)).not.toHaveAccessibleName(/Cần rà lại/)
    const place = () => entry(page, mapped).evaluate((el) => [el.closest('li').style.left, el.closest('li').style.top])
    const stood = await place()

    await toTheLawDay(page)
    await expect(entry(page, mapped)).toHaveAccessibleName(/Cần rà lại/)
    await expect(entry(page, mapped).getByText('Cần rà lại', { exact: true })).toBeVisible()
    await expect(page.getByText('Đang xem như ngày 01/03/2027, việc soạn vẫn theo hôm nay', { exact: true })).toBeVisible()
    await expect(page.getByText(/^\d+ mục cần rà lại · \d+ mục sắp hết$/)).toBeVisible()
    await expect(mapOf(page).getByText('Nay là', { exact: true })).toBeVisible()
    for (const n of [3, 10, 16]) await expect(mapOf(page).getByRole('button', { name: new RegExp(`^Nay là Luật [^,]*, Điều ${n}, `) })).toBeVisible()
    await expect(article(page, 'Luật Hộ tịch 2014, Điều 18')).not.toHaveAccessibleName(/Chưa có đối chiếu/)
    expect(await place(), 'the day never moves a node').toEqual(stood)

    await entry(page, mapped).click()
    const detail = page.getByRole('region', { name: new RegExp(`kiểm thử bản đồ 18 ${stamp}`) })
    await expect(detail.getByRole('button', { name: 'Soạn bản cập nhật' })).toBeVisible()
    await detail.getByRole('button', { name: 'Đóng' }).click()
    await expect(entry(page, mapped)).toBeFocused()

    await backToToday(page)
    await expect(entry(page, mapped)).not.toHaveAccessibleName(/Cần rà lại/)
    await expect(mapOf(page).getByText('Nay là', { exact: true })).toHaveCount(0)
  })

  test('an article outside the table says "Chưa có đối chiếu"', async ({ browser }) => {
    const page = await officer(browser)
    await page.goto('/so/tri-thuc')
    await toTheLawDay(page)
    await expect(entry(page, unmapped)).toHaveAccessibleName(/Cần rà lại/)
    const outside = article(page, 'Luật Hộ tịch 2014, Điều 32')
    await expect(outside).toHaveAccessibleName(/Chưa có đối chiếu/)
    await expect(outside.getByText('Chưa có đối chiếu', { exact: true })).toBeVisible()
  })

  test('a slow answer of an old day never replaces the new one', async ({ browser }) => {
    const page = await officer(browser)
    await page.route((url) => url.pathname === '/api/knowledge/graph' && url.searchParams.get('asOf') === ASKED_DAY, async (route) => {
      const response = await route.fetch()
      await new Promise((r) => setTimeout(r, 3000))
      await route.fulfill({ response }).catch(() => {}) // the page has dropped this read by now
    })
    await page.goto('/so/tri-thuc')
    await expect(entry(page, mapped)).toBeVisible()
    const asked = page.waitForRequest((r) => r.url().includes(`asOf=${ASKED_DAY}`))
    await toTheLawDay(page)
    // The old drawing stays, marked busy, while the new day is read.
    await expect(page.locator('.bm-wrap')).toHaveAttribute('aria-busy', 'true')
    await expect(entry(page, mapped)).toBeVisible()
    await asked
    await backToToday(page)
    await expect(page.locator('.bm-wrap')).not.toHaveAttribute('aria-busy', 'true')
    await page.waitForTimeout(4000) // past the held answer
    await expect(entry(page, mapped)).not.toHaveAccessibleName(/Cần rà lại/)
    await expect(mapOf(page).getByText('Nay là', { exact: true })).toHaveCount(0)
  })

  test('the scrubber and "Xem như ngày" agree', async ({ browser }) => {
    const page = await officer(browser)
    await page.goto('/so/tri-thuc')
    await expect(entry(page, mapped)).toBeVisible()
    const [year, month] = vnToday().split('-').map(Number)
    const nextMonth = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10)
    const slider = daysOf(page).getByRole('slider')
    await slider.focus()
    await page.keyboard.press('ArrowRight')
    await expect(slider).toHaveAttribute('aria-valuetext', shown(nextMonth))
    await expect(page.getByText(`Đang xem như ngày ${shown(nextMonth)}`, { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Xem như ngày' }).click()
    const box = page.getByLabel('Ngày xem', { exact: true })
    await expect(box).toHaveValue(nextMonth)

    await box.fill('2027-03-15') // a day between two stops
    await expect(slider).toHaveAttribute('aria-valuetext', '15/03/2027')
    await expect(entry(page, mapped)).toHaveAccessibleName(/Cần rà lại/)
    await expect(daysOf(page).getByText('Ngày luật đổi: 01/03/2027', { exact: false })).toBeVisible()
    await slider.focus()
    await page.keyboard.press('ArrowLeft') // one step back is the stop just passed, not the one before it
    await expect(slider).toHaveAttribute('aria-valuetext', '01/03/2027')
    await backToToday(page)
    await expect(slider).toHaveValue('0')
    await expect(box).toHaveValue(vnToday())
    await expect(page.getByText('Đang xem như ngày 15/03/2027', { exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Về hôm nay' })).toHaveCount(1) // the banner and its button are gone
  })

  test('the map is walked with arrows, Enter and Escape', async ({ browser }) => {
    const page = await officer(browser)
    await handStore(page, () => [made(1, '1.000001', 1), made(2, '1.000002', 2)])
    await page.goto('/so/tri-thuc')
    const [one, two] = [entry(page, 'KT-9001'), entry(page, 'KT-9002')]
    const press = async (key, lands) => {
      await page.keyboard.press(key)
      await expect(lands).toBeFocused()
    }
    await one.focus()
    await press('ArrowRight', article(page, 'Luật thử, Điều 1'))
    await press('ArrowDown', article(page, 'Luật thử, Điều 2'))
    await press('ArrowLeft', two)
    await press('ArrowUp', one)
    await press('ArrowUp', one)
    await press('ArrowLeft', mapOf(page).getByRole('button', { name: /^Thủ tục 1\.000001, / }))
    await press('ArrowRight', one)

    const detail = page.getByRole('region', { name: 'Mục thử số 1' })
    await page.keyboard.press('Enter')
    await expect(detail).toBeVisible()
    await expect(one).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Escape')
    await expect(detail).toHaveCount(0)
    await expect(one).toBeFocused()
    // Escape inside the detail closes it too and gives the focus back to the node.
    await page.keyboard.press('Enter')
    await detail.getByRole('button', { name: 'Đóng' }).focus()
    await page.keyboard.press('Escape')
    await expect(detail).toHaveCount(0)
    await expect(one).toBeFocused()
  })

  test('a folded node gives its focus to the group', async ({ browser }) => {
    const page = await officer(browser)
    // Sixty entries today, sixty-one on the day asked for: the answer folds the store while the focus is on an entry.
    const items = (asOf) => Array.from({ length: asOf ? 61 : 60 }, (_, i) => made(i + 1))
    await handStore(page, items, { delayMs: 1500 })
    await page.goto('/so/tri-thuc')
    await expect(entry(page, 'KT-9002')).toBeVisible()
    await toTheLawDay(page)
    await entry(page, 'KT-9002').focus()
    const group = mapOf(page).getByRole('button', { name: /^Nhóm thủ tục 1\.000001, / })
    await expect(group).toBeFocused()
    await expect(entry(page, 'KT-9002')).toHaveCount(0)

    // The entry whose detail is open, folded away: closing the detail lands on the group.
    await page.keyboard.press('Enter')
    await expect(group).toHaveAttribute('aria-expanded', 'true')
    await entry(page, 'KT-9002').click()
    const detail = page.getByRole('region', { name: 'Mục thử số 2' })
    await expect(detail).toBeVisible()
    await group.click()
    await expect(entry(page, 'KT-9002')).toHaveCount(0)
    await detail.getByRole('button', { name: 'Đóng' }).click()
    await expect(group).toBeFocused()
  })

  test('a narrow window opens the list', async ({ browser }) => {
    const page = await officer(browser, { viewport: { width: 800, height: 900 } })
    await handStore(page, () => [made(1)])
    await page.goto('/so/tri-thuc')
    await expect(page.getByRole('table', { name: 'Danh sách mục tri thức' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Danh sách', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(mapOf(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Bản đồ', exact: true }).click()
    await expect(entry(page, 'KT-9001')).toBeVisible()
    // The map scrolls inside its own box, never the page.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.reload()
    await expect(entry(page, 'KT-9001')).toBeVisible()
  })

  const NEW_LAW = 'luat-ho-tich-2026'
  // What the table says Điều 18 of the 2014 law became.
  const BECAME = [3, 10, 16].map((n) => `${NEW_LAW}/dieu-${n}`)
  const detailOf = (page) => page.getByRole('region', { name: new RegExp(`kiểm thử bản đồ 18 ${stamp}`) })
  const draftOf = (page) => new URL(page.url()).searchParams.get('soan')
  const offeredOn = (page) => page.getByRole('region', { name: 'Điều đối chiếu' }).getByRole('listitem')
  const citedOn = (page) => page.getByRole('list', { name: 'Căn cứ đã trích' }).getByRole('listitem')
  // From the map on the day the old law has ended to the draft the button of the mapped entry opens.
  async function reviseOnTheLawDay(page) {
    await page.goto('/so/tri-thuc')
    await toTheLawDay(page)
    await expect(entry(page, mapped)).toHaveAccessibleName(/Cần rà lại/)
    await entry(page, mapped).click()
    await detailOf(page).getByRole('button', { name: 'Soạn bản cập nhật' }).click()
    await expect(page).toHaveURL(/\/so\/tri-thuc\?soan=[0-9a-f-]{36}&dieu=/)
  }

  // Nothing is saved here: the draft stays as "Soạn bản cập nhật" made it for the tests below.
  test('the mapped article is offered and never added by itself', async ({ browser }) => {
    const page = await officer(browser)
    await reviseOnTheLawDay(page)
    expect(new URL(page.url()).searchParams.get('dieu')).toBe(BECAME.join(','))
    const offered = offeredOn(page)
    await expect(offered).toHaveCount(BECAME.length)
    await expect(offered.first()).toContainText('Điều 3')
    await expect(offered.first()).toContainText('Hiệu lực từ 01/03/2027')
    // Drafting follows the real day, whatever day the map showed.
    await expect(page.getByText('Chưa trình được trước 01/03/2027', { exact: true })).toHaveCount(vnToday() < ASKED_DAY ? BECAME.length : 0)
    await expect(citedOn(page)).toHaveCount(1)
    // A draft nobody saved yet names its basis by id; the first save writes the reader's name.
    await expect(citedOn(page)).toContainText(/dieu-18|Điều 18/)
    await expect(page.getByRole('button', { name: 'Lưu nháp' })).toBeDisabled()

    await offered.first().getByRole('button', { name: 'Thêm vào căn cứ', exact: true }).click()
    await expect(citedOn(page)).toHaveCount(2)
    const added = offered.first().getByRole('button', { name: 'Đã thêm vào căn cứ' })
    await expect(added).toBeFocused()
    await expect(added).toHaveAttribute('aria-disabled', 'true')
    await expect(page.getByRole('button', { name: 'Lưu nháp' })).toBeEnabled()
    await page.keyboard.press('Enter')
    await expect(citedOn(page)).toHaveCount(2)
  })

  test('a forged "dieu" is ignored', async ({ browser }) => {
    const page = await officer(browser)
    const { id } = await staffApi('cv', `/knowledge/${mapped}/revise`, { method: 'POST' })
    const asked = new Set()
    page.on('request', (r) => {
      const { pathname } = new URL(r.url())
      if (pathname.startsWith('/id/') && !pathname.startsWith(`/id/law/${OLD_LAW}/`)) asked.add(pathname)
    })
    const forged = ['<img src=x>', '../../api/drafts', 'article:luat-thu/dieu-1', `${NEW_LAW}/dieu-3?format=x`]
    const absent = `${NEW_LAW}/dieu-9999`
    await page.goto(`/so/tri-thuc?soan=${id}&dieu=${encodeURIComponent([...forged, absent, BECAME[0]].join(','))}`)
    await expect(offeredOn(page)).toHaveCount(1)
    await expect(offeredOn(page)).toContainText('Điều 3')
    // Only the well-formed ids were asked for; the one the store does not hold is not listed.
    expect([...asked].sort()).toEqual([`/id/law/${BECAME[0]}`, `/id/law/${absent}`])

    await page.goto(`/so/tri-thuc?soan=${id}&dieu=${encodeURIComponent(forged.join(','))}`)
    await expect(citedOn(page)).toHaveCount(1)
    await expect(page.getByRole('region', { name: 'Điều đối chiếu' })).toHaveCount(0)
  })

  test('a second press opens the same draft', async ({ browser }) => {
    const page = await officer(browser)
    await reviseOnTheLawDay(page)
    const first = draftOf(page)
    await reviseOnTheLawDay(page)
    expect(draftOf(page)).toBe(first)
    const mine = (await staffApi('cv', '/drafts')).filter((d) => d.kind === 'tri-thuc' && d.ref === mapped)
    expect(mine.map((d) => d.id)).toEqual([first])
  })

  test('the mapped articles keep their place while they are read', async ({ browser }) => {
    const page = await officer(browser)
    const { id } = await staffApi('cv', `/knowledge/${mapped}/revise`, { method: 'POST' })
    let release
    const held = new Promise((resolve) => { release = resolve })
    await page.route((url) => url.pathname === `/id/law/${BECAME[0]}`, async (route) => {
      await held
      await route.continue()
    })
    await page.goto(`/so/tri-thuc?soan=${id}&dieu=${BECAME[0]}`)
    const region = page.getByRole('region', { name: 'Điều đối chiếu' })
    await expect(region).toHaveAttribute('aria-busy', 'true')
    await expect(region.locator('.skeleton')).toHaveCount(1)
    release()
    await expect(offeredOn(page)).toHaveCount(1)
    await expect(region.locator('.skeleton')).toHaveCount(0)
  })

  test('a refused revision offers no "Thử lại"', async ({ browser }) => {
    const page = await officer(browser)
    const taken = 'Mục này đang có bản cập nhật của người khác'
    await page.route((url) => url.pathname === `/api/knowledge/${mapped}/revise`, (route) => route.fulfill({ status: 409, json: { message: taken } }))
    await page.goto('/so/tri-thuc')
    await entry(page, mapped).click()
    await detailOf(page).getByRole('button', { name: 'Soạn bản cập nhật' }).click()
    await expect(detailOf(page).getByRole('alert')).toContainText(taken)
    await expect(detailOf(page).getByRole('button', { name: 'Thử lại' })).toHaveCount(0)
  })

  test('the leader has no "Soạn bản cập nhật"', async ({ browser }) => {
    const page = await (await browser.newContext({ storageState: authFile('ld') })).newPage()
    await page.goto('/so/tri-thuc')
    await toTheLawDay(page)
    await expect(entry(page, mapped)).toHaveAccessibleName(/Cần rà lại/)
    await entry(page, mapped).click()
    await expect(detailOf(page).getByRole('button', { name: 'Đóng' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Soạn bản cập nhật' })).toHaveCount(0)
  })

  test('the dashboard link still opens the flagged list', async ({ browser }) => {
    const page = await officer(browser)
    await page.addInitScript(() => localStorage.setItem('vnegov.knowledgeView', 'map'))
    await page.goto('/so/dieu-hanh')
    // The link is the count of knowledge entries on the card of the law change.
    await page.locator('a[href*="tri-thuc"][href*="status=gan-co"]').first().click()
    await expect(page).toHaveURL(/\/so\/tri-thuc\?status=gan-co$/)
    await expect(page.getByRole('table', { name: 'Danh sách mục tri thức' }).getByRole('row').filter({ hasText: mapped })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Gắn cờ \d+$/ })).toHaveAttribute('aria-pressed', 'true')
    // Opening the list from a link does not change what the device remembers.
    expect(await page.evaluate(() => localStorage.getItem('vnegov.knowledgeView'))).toBe('map')
  })
})
