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
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

// Two suites share this config. `mcp` is one scenario on its own stack without LLM (scripts/e2e-mcp.sh); the others are the
// browser flows against a running stack with the LLM (scripts/e2e-browser.sh). Both scripts set the stack's ports in the environment.
const BROWSER = ['**/*.spec.mjs']
const NOT_BROWSER = ['**/mcp.spec.mjs']

export default defineConfig({
  testDir: '.',
  workers: 1, // one stack, per-IP rate limits and one LLM queue: the flows run one after another
  retries: 0,
  globalTeardown: './teardown.mjs', // removes the e2e-… procedures and the «(kiểm thử» questions, unless E2E_KEEP=1
  timeout: 10 * 60_000,
  expect: { timeout: 15_000 }, // the screen reads its lists again every 10 seconds
  reporter: [['list']],
  // Traces of a failed run go outside the checkout, so nothing is left to commit by mistake.
  outputDir: process.env.PW_OUTPUT_DIR ?? join(tmpdir(), 'vnegov-e2e-results'),
  use: {
    // E2E_BASE_URL points the flows at another address of the same stack (the demo machine's public link); by default the local port.
    baseURL: process.env.E2E_BASE_URL ?? `http://localhost:${process.env.APP_PORT ?? 8100}`,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
    trace: 'retain-on-failure',
    // PW_VIDEO=1 films every test, at the size of the demo screen: the backup clips of demo.spec.mjs.
    video: process.env.PW_VIDEO === '1' ? { mode: 'on', size: { width: 1440, height: 900 } } : 'off',
  },
  projects: [
    { name: 'mcp', testMatch: NOT_BROWSER },
    { name: 'setup', testMatch: '**/auth.setup.mjs' },
    {
      name: 'desktop',
      testMatch: BROWSER,
      testIgnore: NOT_BROWSER,
      dependencies: ['setup'],
      timeout: 6 * 60_000,
      use: { viewport: process.env.PW_VIDEO === '1' ? { width: 1440, height: 900 } : { width: 1280, height: 900 } },
    },
    // A phone runs only the screens whose layout changes with the width; the rest would only spend the question limit twice.
    {
      name: 'phone',
      testMatch: ['**/hoi-dap.spec.mjs', '**/chu-lon.spec.mjs', '**/khung.spec.mjs'],
      dependencies: ['setup'],
      timeout: 6 * 60_000,
      use: { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true },
    },
  ],
})
