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
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { authFile, lowContrast, watch } from './lib/stack.mjs'

// Every page the server serves (app/server/index.js, the static list), plus the portal, a linked-data page and the sources.
const PAGES = ['/', '/hoi-dap', '/thu-tuc', '/doc-giay', '/phieu', '/thiet-ke', '/do-thi', '/truy-cap-mcp', '/nguon', '/theo-doi',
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

// Dark mode: the text keeps WCAG AA contrast against what is behind it. Screenshots go to SHOTS when it is set.
const darkPages = [
  { path: '/hoi-dap', role: null, ready: (page) => page.getByRole('heading', { name: 'Hỏi về thủ tục', level: 1 }) },
  { path: '/so/hang-viec', role: 'cv', ready: (page) => page.getByRole('heading', { name: 'Hàng việc', level: 1 }) },
]
for (const { path, role, ready } of darkPages) {
  test.describe(`dark mode ${path}`, () => {
    test.use({ colorScheme: 'dark', ...(role && { storageState: authFile(role) }) })
    test(`${path} is readable in dark mode`, async ({ page }) => {
      await page.goto(path)
      await expect(ready(page)).toBeVisible()
      await page.waitForLoadState('networkidle')
      expect(await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)).toBe(true)
      if (process.env.SHOTS) {
        mkdirSync(process.env.SHOTS, { recursive: true })
        await page.screenshot({ path: join(process.env.SHOTS, `dark${path.replaceAll('/', '-')}.png`), fullPage: true })
      }
      expect(await page.evaluate(lowContrast), 'text under AA contrast').toEqual([])
    })
  })
}
