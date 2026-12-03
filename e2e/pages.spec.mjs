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
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { authFile, lowContrast, watch } from './lib/stack.mjs'
import { LARGE_OFFERED } from '../app/web/lib/largeText.js'

// Every page the server serves (app/server/index.js, the static list), plus the portal, a linked-data page and the sources.
// /doc-giay only sends the old link on to Hỏi đáp; doc-giay.spec.mjs checks where it lands.
const PAGES = ['/', '/hoi-dap', '/thu-tuc', '/phieu', '/thiet-ke', '/do-thi', '/truy-cap-mcp', '/nguon', '/nguon?id=van-ban&tab=bang-chung', '/theo-doi',
  '/so/dieu-hanh', '/so/hang-viec', '/so/duyet', '/so/tri-thuc', '/id/area/26740']
const STAFF_PAGES = PAGES.filter((p) => p.startsWith('/so/') || p === '/thiet-ke' || p === '/truy-cap-mcp')

async function sweep(page, path) {
  const seen = watch(page)
  const res = await page.goto(path)
  expect(res.status(), path).toBe(200)
  await expect(page.getByRole('main').first()).toBeVisible() // the frame drew: sign-in settled and the page rendered
  await page.waitForLoadState('networkidle') // the page's own first calls have answered
  await expect(page.getByRole('main'), `one main landmark on ${path}`).toHaveCount(1)
  expect(seen.console, `console errors on ${path}`).toEqual([])
  expect(seen.errors, `uncaught errors on ${path}`).toEqual([])
  expect(seen.requests, `failed same-origin requests on ${path}`).toEqual([])
}

test.describe('signed out', () => {
  for (const path of PAGES) test(`${path} opens cleanly`, async ({ page }) => sweep(page, path))
})

test.describe('signed in as the Lãnh đạo, who may open every page of the Sở', () => {
  test.use({ storageState: authFile('ld') })
  for (const path of STAFF_PAGES) test(`${path} opens cleanly`, async ({ page }) => sweep(page, path))
})

// One light theme (DESIGN.md section 3): a device set to dark still gets the light canvas, and the text keeps WCAG AA contrast
// against what is behind it. Screenshots go to SHOTS when it is set.
const lightPages = [
  { path: '/hoi-dap', role: null, ready: (page) => page.getByRole('heading', { name: 'Trợ lý VNeGov', level: 1 }) },
  { path: '/so/hang-viec', role: 'cv', ready: (page) => page.getByRole('heading', { name: 'Hàng việc', level: 1 }) },
]
for (const { path, role, ready } of lightPages) {
  test.describe(`light theme ${path}`, () => {
    test.use({ colorScheme: 'dark', ...(role && { storageState: authFile(role) }) })
    test(`${path} stays light and readable on a device set to dark`, async ({ page }) => {
      await page.goto(path)
      await expect(ready(page)).toBeVisible()
      await page.waitForLoadState('networkidle')
      expect(await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)).toBe(true)
      expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(244, 245, 247)')
      if (process.env.SHOTS) {
        mkdirSync(process.env.SHOTS, { recursive: true })
        await page.screenshot({ path: join(process.env.SHOTS, `light${path.replaceAll('/', '-')}.png`), fullPage: true })
      }
      expect(await page.evaluate(lowContrast), 'text under AA contrast').toEqual([])
    })
  })
}

// DESIGN.md section 4: every page has exactly one h1, the citizen pages in Chữ lớn as well.
const ONE_H1 = ['/', '/hoi-dap', '/thu-tuc', '/theo-doi', '/nguon', '/do-thi', '/id/law/luat-ho-tich-2014/dieu-16']
const ONE_H1_LARGE = ['/hoi-dap', '/theo-doi']
const ONE_H1_STAFF = ['/so/hang-viec', '/so/dieu-hanh', '/thiet-ke', '/truy-cap-mcp']

async function oneH1(page, path) {
  await page.goto(path)
  await expect(page.getByRole('main').first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  await expect(page.locator('h1'), `one h1 on ${path}`).toHaveCount(1)
}

test.describe('one h1 on each page', () => {
  for (const path of ONE_H1) test(`${path} has one h1`, async ({ page }) => oneH1(page, path))
})

test.describe('one h1 on each page in Chữ lớn', () => {
  test.skip(!LARGE_OFFERED, 'Chữ lớn is turned off (LARGE_OFFERED in app/web/lib/largeText.js)')
  test.beforeEach(async ({ page }) => page.addInitScript(() => localStorage.setItem('vnegov.chu-lon', '1')))
  for (const path of ONE_H1_LARGE) test(`${path} has one h1 in Chữ lớn`, async ({ page }) => oneH1(page, path))
})

test.describe('one h1 on each page of the Sở', () => {
  test.use({ storageState: authFile('ld') })
  for (const path of ONE_H1_STAFF) test(`${path} has one h1`, async ({ page }) => oneH1(page, path))
})
