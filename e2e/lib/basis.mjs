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
import { expect } from '@playwright/test'
import { SERVICE } from './stack.mjs'

// The basis path (DESIGN.md section 5, Basis path) with a fixed path: the check and the question are answered here, so the
// screens are seen with an entry approved today whatever the stack has taught.
const vnDay = (at = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(at)
export const TODAY = vnDay()
export const YESTERDAY = vnDay(new Date(Date.now() - 86_400_000))
export const dmy = (day) => day.split('-').reverse().join('/')
export const FRESH = 'Sở vừa duyệt hôm nay'
export const ENTRY = 'KT-0042'
export const QUOTE = 'Hồ sơ đăng ký gồm tờ khai theo mẫu và giấy tờ chứng minh tình trạng hôn nhân (đoạn trích kiểm thử).'
export const SPOKEN = 'duong.can-cu'

const CHOICE = { kind: 'answer', label: 'Chưa từng' }
const PROCEDURE = { kind: 'service', code: SERVICE, name: 'Cấp Giấy xác nhận tình trạng hôn nhân' }
const RULE = { kind: 'rule', text: 'Khi Chưa từng thì mang theo Căn cước của người yêu cầu.' }
const ARTICLE = { kind: 'article', id: 'nd-123-2015/dieu-22', quote: QUOTE }
// A seeded rule has no approval day and no entry.
export const SEEDED = [CHOICE, PROCEDURE, RULE, ARTICLE]
/** The path of a case taught by an entry approved on `day`; `today` is what the server said when it made the path. */
export const taught = (day = TODAY) => [CHOICE, PROCEDURE, { ...RULE, approvedOn: day }, ARTICLE,
  { kind: 'knowledge', id: ENTRY, title: 'Chưa từng kết hôn thì chuẩn bị giấy tờ tùy thân nào (kiểm thử)', approvedOn: day, today: true }]

export const speakOn = (page) => page.route('**/public/voice', (route) => route.fulfill({ json: { speak: true, hear: false } }))

/** The tokens the page asks the speech service to read, in order; each is answered as an expired one. */
export async function heard(page) {
  const tokens = []
  await page.route('**/public/speech/**', (route) => {
    tokens.push(new URL(route.request().url()).pathname.split('/').pop())
    return route.fulfill({ status: 404, json: {} })
  })
  return tokens
}

/**
 * Every sentence asked of the speech service stays on its way, so a reading lasts until the page stops it. Returns a function
 * that lists each request in order: 'reading', or 'stopped' once the page gave it up. Call it before the page is opened.
 */
export async function holdSpeech(page) {
  await page.addInitScript(() => {
    const real = window.fetch.bind(window)
    window.asked = []
    window.fetch = (url, options) => {
      if (!String(url).startsWith('/public/speech/')) return real(url, options)
      const at = window.asked.push('reading') - 1
      return new Promise((resolve, reject) => options.signal.addEventListener('abort', () => { window.asked[at] = 'stopped'; reject(options.signal.reason) }))
    }
  })
  return () => page.evaluate(() => window.asked)
}

/** Lets each check reach the stack and gives the identity paper `steps` as its path, with signed words to read it. */
export async function fakeCheck(page, steps) {
  let key
  await page.route('**/public/precheck/*/check', async (route) => {
    // The check allows 30 a minute from one address: like a citizen told to wait, ask again.
    let response = await route.fetch()
    for (let i = 0; i < 12 && response.status() === 429; i++) {
      await page.waitForTimeout(5000)
      response = await route.fetch()
    }
    if (!response.ok()) return route.fulfill({ response })
    const body = await response.json()
    key ??= body.precheck.result.missing.find((m) => m.kind === 'paper' && m.text.includes('Căn cước'))?.key
    const paths = key ? [{ key, steps }] : []
    const speech = { ...body.speech, result: body.speech?.result ?? [], paths: key ? { [key]: [{ start: 0, end: 1, token: SPOKEN }] } : {} }
    return route.fulfill({ response, json: { ...body, precheck: { ...body.precheck, paths }, speech } })
  })
}

/** The path of an answer that rests on an entry approved on `day`: the server gives it no choice and no rule. */
export const answerPath = (day = TODAY) => taught(day).filter((s) => ['service', 'article', 'knowledge'].includes(s.kind))

/** Answers the next question with a fixed answer that carries `path`; the question never reaches the stack. */
export const fakeAsk = (page, path) => page.route('**/public/ask', (route) => {
  if (route.request().method() !== 'POST') return route.fallback()
  return route.fulfill({ json: {
    kind: 'answer', text: 'Bạn mang tờ khai và giấy tờ tùy thân [1] (kiểm thử).', serviceCode: SERVICE, asOf: TODAY,
    citations: [{ id: 'article:nd-123-2015/dieu-22', label: 'Nghị định 123/2015/NĐ-CP, Điều 22' }],
    blocks: [{ type: 'basis', items: [{ n: 1, id: 'article:nd-123-2015/dieu-22', label: 'Nghị định 123/2015/NĐ-CP, Điều 22', uri: 'http://localhost/id/law/nd-123-2015/dieu-22', quote: QUOTE }] }],
    path, viaOffice: true, pathSpeech: [{ start: 0, end: 1, token: SPOKEN }],
  } })
}, { times: 1 })

/** Every control of the paths inside `scope` is at least `target` px high, and the page does not scroll sideways. */
export async function fits(scope, target) {
  const controls = scope.locator('summary, .basis-path a, .basis-path button, .read-bar button').filter({ visible: true })
  expect(await controls.count(), 'there are controls to measure').toBeGreaterThan(0)
  for (const control of await controls.all()) {
    // In the page's own px: from 1024px the page is drawn at 85% (DESIGN.md section 4, Scale).
    const height = await control.evaluate((el) => el.getBoundingClientRect().height / (el.currentCSSZoom || 1))
    expect(height, `"${(await control.textContent()).trim()}" is ${height}px high`).toBeGreaterThanOrEqual(target - 0.5)
  }
  expect(await scope.page().evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal scroll').toBe(true)
}
