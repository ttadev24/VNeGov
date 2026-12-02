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
import { isDeepStrictEqual } from 'node:util'
import { expect, test } from '@playwright/test'
import { FRESH } from './lib/basis.mjs'
import { LLM_MS } from './lib/citizen.mjs'
import { ANSWERS, FIRST, FORM, answer, cells, fillForm, heading, next, open } from './lib/precheck.mjs'
import { SERVICE, authFile, publicApi, staffApi } from './lib/stack.mjs'

// Design 2026-11-30-duong-can-cu-design, on a real stack with nothing answered by the test: a citizen's case without grounds goes
// to the Sở, the approved answer teaches the rules one more situation, and the next citizen with that case reads why. The run
// changes the rules in use of 1.004873 and puts them back; what it writes carries a tag of its own, so it can run again.
const OTHER_LABEL = 'Mô tả trường hợp của bạn trong một câu'
const PAPER = 'Căn cước của người yêu cầu'
const ARTICLE = 'nd-123-2015/dieu-22'
// A rule this spec wrote into the rules in use; what an interrupted run left behind is found by it and taken out.
const MINE = 'e2e-vong-'
const AWAY = 'Dọn bản của lần kiểm thử trước.'
const ACCOUNTS = ['chuyenvien.an', 'lanhdao.so']
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
const HD = /HD-[A-Z0-9]{4}-[A-Z0-9]{4}/

const stamp = (page, text) => page.getByRole('img', { name: new RegExp(`^Kết quả kiểm trước: ${text}$`) })
const todo = (page, paper) => page.getByRole('region', { name: 'Còn thiếu' }).locator('.precheck-todo > li').filter({ hasText: paper })
const rulesNow = () => staffApi('cv', `/rules/${SERVICE}`)
const conditions = (rule) => [...(rule.when?.any ?? []), ...(rule.when?.all ?? [])]

/** Sends back whatever of the procedure waits for approval, then drops its open drafts and the AI's suggestions. */
async function clearDrafts() {
  const waiting = (await staffApi('cv', '/drafts')).filter((d) => d.ref === SERVICE && d.status === 'cho-duyet')
  const returned = new Set()
  for (const d of waiting) {
    if (returned.has(d.bundle ?? d.id)) continue
    returned.add(d.bundle ?? d.id)
    await staffApi('ld', d.bundle ? `/bundles/${d.bundle}/return` : `/drafts/${d.id}/return`, { method: 'POST', body: { reason: AWAY } })
  }
  await staffApi('cv', `/designer/services/${SERVICE}/reset`, { method: 'POST' })
}

/** Makes `ruleSet` the rules in use, through a draft the Lãnh đạo approves, when they are not it already. */
async function useRules(ruleSet) {
  await clearDrafts()
  if (isDeepStrictEqual((await rulesNow()).ruleSet, ruleSet)) return
  const draft = await staffApi('cv', '/drafts', { method: 'POST', body: { kind: 'quy-tac', ref: SERVICE, body: ruleSet } })
  await staffApi('cv', `/drafts/${draft.id}/submit`, { method: 'POST' })
  await staffApi('ld', `/drafts/${draft.id}/approve`, { method: 'POST', body: {} })
}

/** The rule set without the rules an earlier run added, nor the learned options they asked about. */
function withoutMine(ruleSet) {
  const mine = ruleSet.rules.filter((r) => r.id.startsWith(MINE))
  const taught = mine.flatMap(conditions)
  const learned = (fact, option) => option.from && taught.some((c) => c.fact === fact.id && c.in.includes(option.value))
  return {
    ...ruleSet,
    facts: ruleSet.facts.map((f) => ({ ...f, options: f.options.filter((o) => !learned(f, o)) })),
    rules: ruleSet.rules.filter((r) => !mine.includes(r)),
  }
}

// A proposal of the model is taken as the new rule only when it surely asks the next citizen for one more paper and no more.
const asksOneMore = (rule, option, keys) => conditions(rule).length > 0
  && conditions(rule).every((c) => c.fact === option.fact && c.in.includes(option.value))
  && rule.then.length === 1 && rule.then[0].op === 'add-doc' && rule.then[0].doc.required === true && !keys.includes(rule.then[0].doc.key)

/** «Giữ lựa chọn» in the Quy tắc tab, as the officer does it; returns once the draft holds the option. */
async function keepOnScreen(browser, option) {
  const context = await browser.newContext({ storageState: authFile('cv'), viewport: { width: 1600, height: 900 } })
  const page = await context.newPage()
  await page.goto(`/thiet-ke?ma=${SERVICE}`)
  await page.getByRole('tab').filter({ has: page.locator('.cv-tab-name', { hasText: /^Quy tắc$/ }) }).click()
  await page.locator('#xs-panel-quy-tac').getByRole('group', { name: 'Lựa chọn mới' }).filter({ hasText: option.label }).first()
    .getByRole('button', { name: 'Giữ lựa chọn' }).click()
  await expect.poll(async () => optionIn((await rulesNow()).draft?.body, option.value), { message: 'the draft holds the kept option' }).toBeTruthy()
  await context.close()
}

const optionIn = (ruleSet, value) => ruleSet?.facts.find((f) => f.id === 'tinh-trang-truoc')?.options.find((o) => o.value === value)

/**
 * The draft the Sở sends: the rules in use, one more option on the first question whose `from` is the answered question, and a rule
 * that asks for one more paper. Both come from the model's proposal when it made a usable one, else they are written by hand.
 */
async function teachRules(browser, { question, base, tag }) {
  const proposals = (await staffApi('cv', `/rules/${SERVICE}/suggestions`)).filter((s) => s.source === question.code)
  const proposed = proposals.find((s) => s.option?.fact === 'tinh-trang-truoc')?.option
  if (proposed) {
    expect(proposed.from, 'the server names the question by its id').toBe(question.id)
    await keepOnScreen(browser, proposed)
    // Design section 3: what «Giữ lựa chọn» saves still names the question by id, never by its HD code.
    expect(optionIn((await rulesNow()).draft.body, proposed.value).from).toBe(question.id)
  }
  const option = proposed ?? { fact: 'tinh-trang-truoc', value: `vong-${tag}`, label: `Ly hôn ở nước ngoài, chưa ghi chú (mẫu ${tag})`, from: question.id }
  const keys = base.rules.flatMap((r) => r.then).map((o) => o.doc?.key ?? o.key)
  const offered = proposals.flatMap((s) => s.rules).find((r) => asksOneMore(r, option, keys))
  const rule = {
    ...(offered ?? {
      when: { any: [{ fact: option.fact, in: [option.value] }] },
      then: [{ op: 'add-doc', doc: { key: `giay-vong-${tag}`, name: `Trích lục ghi chú ly hôn (mẫu ${tag})`, required: true } }],
      basis: base.rules.find((r) => r.basis.article === ARTICLE).basis,
    }),
    id: `${MINE}${tag}`,
  }
  // Every proposal still waiting is dropped: a bundle with one left cannot be sent.
  for (const s of await staffApi('cv', `/rules/${SERVICE}/suggestions`)) {
    await staffApi('cv', `/rules/${SERVICE}/suggestions/${encodeURIComponent(s.article)}?nguon=${encodeURIComponent(s.source)}`, { method: 'PUT', body: { rules: [], option: null } })
  }
  const { draft } = await rulesNow()
  const from = draft?.body ?? base
  const facts = from.facts.map((f) => (f.id !== option.fact || f.options.some((o) => o.value === option.value) ? f
    : { ...f, options: [...f.options, { value: option.value, label: option.label, from: option.from }] }))
  const body = { ...from, service: SERVICE, facts, rules: [...from.rules, rule] }
  await staffApi('cv', draft ? `/drafts/${draft.id}` : '/drafts', draft ? { method: 'PUT', body: { body } } : { method: 'POST', body: { kind: 'quy-tac', ref: SERVICE, body } })
  expect(optionIn((await rulesNow()).draft.body, option.value).from).toBe(question.id)
  return { option, paper: rule.then[0].doc.name }
}

/** Every answer of a public route the page receives, with the words inside the signed speech tokens spelled out. */
function received(page) {
  const bodies = []
  page.on('response', (r) => {
    if (!new URL(r.url()).pathname.startsWith('/public/') || !/json/.test(r.headers()['content-type'] ?? '')) return
    bodies.push(r.text().then((text) => text.replace(/"token":"([\w-]+)\.[\w-]+"/g, (_, words) => `"said":${Buffer.from(words, 'base64url')}`)))
  })
  return async () => (await Promise.all(bodies)).join('\n')
}

// The markup of what the reader sees. A frame is left out: the sign-in check of the page adds one whose address holds a random id.
const shown = (page) => page.evaluate(() => {
  const body = document.body.cloneNode(true)
  for (const el of body.querySelectorAll('iframe, script')) el.remove()
  return body.outerHTML
})

/** Nothing that names the first citizen, their question or the staff may be in `text`. */
function expectNothingOf(text, secrets, where) {
  for (const secret of secrets) expect(text.includes(secret), `${where} holds "${secret}"`).toBe(false)
  expect(text.match(HD)?.[0], `${where} holds a question code`).toBeUndefined()
  expect(text.match(UUID)?.[0], `${where} holds an id`).toBeUndefined()
}

test('the loop closes: a second citizen with the same case is told what is missing without any officer', async ({ page, browser }) => {
  test.setTimeout(15 * 60_000)
  const tag = Date.now().toString(36)
  // Words only the first citizen wrote: the mark also lets the teardown find the question and the entry made from it.
  const mark = `rieng-${tag}`
  const worry = 'tuần sau phải bay gấp nên rất lo'
  const said = `Tôi đã ly hôn ở nước ngoài, ${worry} (kiểm thử ${mark})`
  const name = 'Trần Thị Vòng Một'
  const title = `Ly hôn ở nước ngoài thì chuẩn bị thêm giấy nào (mẫu ${tag})`

  const base = withoutMine((await rulesNow()).ruleSet)
  await useRules(base)
  try {
    let code
    let file
    await test.step('the first citizen has a case without grounds and sends it to the Sở', async () => {
      await open(page)
      await page.getByRole('radio', { name: 'Trường hợp khác', exact: true }).check()
      await page.getByRole('textbox', { name: OTHER_LABEL }).fill(said)
      await next(page).click()
      await answer(page, ANSWERS.slice(1))
      await page.locator('.precheck-papers li').filter({ hasText: PAPER }).getByRole('button', { name: /^Tôi có sẵn/ }).click()
      await next(page).click()
      await fillForm(page, [[FORM[0][0], name], ...FORM.slice(1)])
      await next(page).click()
      await expect(stamp(page, 'Chưa đủ căn cứ')).toBeVisible({ timeout: 90_000 })
      await page.getByRole('button', { name: 'Hỏi cán bộ Sở' }).click()
      const office = page.getByRole('dialog', { name: 'Cán bộ Sở sẽ thấy' })
      const box = office.getByRole('textbox', { name: `${FIRST} Trường hợp khác` })
      await expect(box).toBeVisible({ timeout: LLM_MS })
      // The citizen has the last word on what is sent, whatever the model hid.
      await box.fill(said)
      await office.getByRole('button', { name: 'Gửi Sở' }).click()
      await expect(office.locator('code')).toHaveText(HD, { timeout: 30_000 })
      code = (await office.locator('code').textContent()).trim()
      file = (await office.getByRole('link', { name: 'Theo dõi hồ sơ' }).getAttribute('href')).split('ma=')[1]
    })

    let question
    let entry
    await test.step('the chuyên viên answers and the Lãnh đạo approves', async () => {
      question = (await staffApi('cv', '/questions')).find((q) => q.code === code)
      expect(question, `question ${code} is in the queue`).toBeTruthy()
      await staffApi('cv', `/questions/${question.id}/classify`, { method: 'POST', body: { action: 'draft' } })
      const text = 'Người đã ly hôn ở nước ngoài chuẩn bị thêm trích lục ghi chú việc ly hôn khi xin giấy xác nhận tình trạng hôn nhân.'
      const saved = await staffApi('cv', `/questions/${question.id}/draft`, { method: 'PUT', body: { title, text, citations: [{ id: `article:${ARTICLE}` }, { id: `service:${SERVICE}` }] } })
      expect(saved.checks, 'the draft passes its checks').toEqual(Object.fromEntries(Object.keys(saved.checks).map((k) => [k, true])))
      await staffApi('cv', `/questions/${question.id}/submit`, { method: 'POST', body: {} })
      entry = (await staffApi('ld', `/questions/${question.id}/approve`, { method: 'POST', body: {} })).knowledgeId
      // The model proposes rules after the approval, without being waited for.
      await expect.poll(async () => (await staffApi('cv', `/questions/${question.id}`)).ruleSuggested, { timeout: 2 * LLM_MS, intervals: [3_000] }).not.toBeNull()
    })

    let taught
    await test.step('the option and a rule are kept and the bundle is approved', async () => {
      // The answer alone changes no rule, so the file still waits.
      expect((await publicApi(`/checklists/${file}`)).precheck.result.outcome).toBe('chua-du-can-cu')
      taught = await teachRules(browser, { question, base, tag })
      const sent = await staffApi('cv', `/designer/services/${SERVICE}/submit`, { method: 'POST', body: {} })
      expect(sent.submitted).toEqual(['quy-tac'])
      await staffApi('ld', `/bundles/${sent.bundle}/approve`, { method: 'POST', body: {} })
    })

    await test.step('the first citizen\'s saved file turns «Còn thiếu»', async () => {
      await expect.poll(async () => (await publicApi(`/checklists/${file}`)).precheck.result.outcome, { timeout: 60_000, intervals: [3_000] }).toBe('thieu')
      await page.goto(`/phieu?ma=${file}`)
      await expect(heading(page, 'Kết quả')).toBeVisible({ timeout: 90_000 })
      await expect(stamp(page, 'Còn thiếu 1 việc')).toBeVisible({ timeout: 90_000 })
      await expect(todo(page, taught.paper)).toHaveCount(1)
    })

    await test.step('the next citizen with the same choice reads why, and nothing about the first', async () => {
      const context = await browser.newContext()
      const there = await context.newPage()
      const answers = received(there)
      const sent = []
      there.on('request', (r) => { if (r.method() !== 'GET' && /\/public\/(checklists|questions)/.test(r.url())) sent.push(r.url()) })
      await open(there)
      await answer(there, [taught.option.label, ...ANSWERS.slice(1)])
      await next(there).click()
      await expect(cells(there)).toBeVisible()
      await fillForm(there)
      await next(there).click()
      await expect(stamp(there, 'Còn thiếu \\d+ việc')).toBeVisible({ timeout: 90_000 })

      const missing = todo(there, taught.paper)
      await expect(missing.locator('details'), 'the path of the paper taught today stands open').toHaveAttribute('open', '')
      const path = missing.locator('.basis-path')
      await expect(path).toContainText(`Bạn chọn «${taught.option.label}»`)
      await expect(path).toContainText('Quy tắc: ')
      // The rules the Sở has just approved carry their approval day.
      await expect(path.getByRole('listitem').filter({ hasText: 'Quy tắc: ' })).toContainText('Sở duyệt ')
      await expect(path.getByText(FRESH, { exact: true })).toBeVisible()
      await expect(path.getByRole('link', { name: `${entry} ${title}` })).toHaveAttribute('href', `/id/hoi-dap/${entry}`)
      // No officer had a part in this answer.
      expect(sent).toEqual([])

      const secrets = [code, question.id, file, mark, worry, name, ...ACCOUNTS]
      const bodies = await answers()
      expect(bodies, 'the check carried the path').toContain(entry)
      expectNothingOf(bodies, secrets, 'an answer of a public route')
      expectNothingOf(await shown(there), secrets, 'the page')
      // The page of the entry, which the path links to.
      await path.getByRole('link', { name: `${entry} ${title}` }).click()
      await expect(there).toHaveURL(new RegExp(`/id/hoi-dap/${entry}$`))
      await expect(there.locator('body')).toContainText(title)
      expectNothingOf(await shown(there), secrets, 'the page of the entry')
      const linked = await there.request.get(`/id/hoi-dap/${entry}`, { headers: { Accept: 'application/ld+json' } })
      expectNothingOf(await linked.text(), secrets, 'the linked data of the entry')
      await context.close()
    })
  } finally {
    await useRules(base)
  }
  expect((await rulesNow()).ruleSet, 'the rules in use are put back').toEqual(base)
})
