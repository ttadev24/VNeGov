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
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

// Playwright's globalTeardown: removes the procedures and questions the browser flows made (e2e/lib/clean.sql), in the database of
// the stack under test. E2E_KEEP=1 keeps them to look at while debugging. A failed clean only warns: it must not turn a green run red.
export default async function teardown() {
  if (process.env.E2E_KEEP === '1') return
  const root = new URL('..', import.meta.url)
  const done = spawnSync(
    'docker',
    ['compose', '--env-file', process.env.ENV_FILE ?? '.env', 'exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q'],
    { cwd: root, input: readFileSync(new URL('lib/clean.sql', import.meta.url)), encoding: 'utf8' },
  )
  if (done.status !== 0) console.warn(`e2e teardown: the clean-up failed (${done.status ?? done.error?.message}): ${(done.stderr ?? '').trim()}`)
}
