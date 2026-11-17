<!--
============================================================================
VNeGov — Chính Quyền Số
Copyright (C) 2026  HUTECH-FOSS 2026

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.

SPDX-License-Identifier: Apache-2.0
For more information, visit: https://github.com/ttadev24/VNeGov
============================================================================
-->
# Claude mặc định (ADR 0034) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `LLM_PROVIDER` and `PAPER_PROVIDER` default to `anthropic`; only `ollama` / `local` choose the local path.

**Architecture:** Two pure resolver functions in `app/server/agent.js` replace the `=== 'anthropic'` checks; the key is still required. `init-env.sh` and `.env.example` write the new defaults; README and the two older ADRs point at ADR 0034.

**Tech Stack:** Node 22 ESM, `node --test`, bash.

**Spec:** `docs/adr/0034-claude-mac-dinh.md`

Branch: `chore/claude-mac-dinh` from `main` (the current checkout `fix/bong-bong-anh` has unrelated uncommitted work: use `git worktree add ../VNeGov-claude -b chore/claude-mac-dinh main`, then `cd ../VNeGov-claude/app && npm ci`).

## Global Constraints

- `LLM_PROVIDER`: unset or `''` → `anthropic`; `ollama` → `ollama`; `anthropic` → `anthropic`; any other value → warn once at start-up, use `anthropic`.
- `PAPER_PROVIDER`: unset or `''` → `anthropic`; `local` → `local`; `anthropic` → `anthropic`; any other value → warn once, use `anthropic`.
- Claude is used only with a non-empty `ANTHROPIC_API_KEY`; without it, `ollama` / `local` as before.
- Start-up warns once when a resolved provider is `anthropic` and the key is empty (default or explicit).
- `init-env.sh` writes `LLM_PROVIDER anthropic` and `PAPER_PROVIDER anthropic` only when missing (`add` never overwrites).
- Unchanged: `localChat()` for law mapping and rule suggestions, `redact()`, fallback on error / `ANTHROPIC_DAILY_CALLS`, no content in logs.
- Every new or edited source file keeps the Apache-2.0 header (CLAUDE.md §2). Docs in Vietnamese.

## Review Focus

- `npm test` run in a shell that exports `ANTHROPIC_API_KEY` must still never reach the network: a test that relied on the old default to stay on Ollama would now call Claude. Task 1 Step 6 runs the suite with a dummy key.
- `LLM_PROVIDER=" ollama "` / `Ollama` (spaces, capitals typed by an operator): expected to mean Ollama. Resolvers trim and lower-case; Task 1 tests pin it.
- Clean install with no key: `./scripts/init-env.sh && docker compose up -d` must still work and `GET /public/assistant` must say `ollama`. Task 2 Step 3 checks `providerInfo()` with an empty key.

---

### Task 1: Provider resolvers in `agent.js`

**Files:**
- Modify: `app/server/agent.js:30-49`
- Test: `app/server/agent.test.js` (tests at `:204-214`, `:250-256`, `:327-334`)

**Interfaces:**
- Produces: `export function llmProvider(env = process.env): 'anthropic' | 'ollama'` and `export function paperChoice(env = process.env): 'anthropic' | 'local'` (the configured choice, before the key check). `useAnthropic()` = `llmProvider() === 'anthropic' && Boolean(key)`; `paperProvider()` = `paperChoice() === 'anthropic' && key ? 'anthropic' : 'local'`. `providerInfo()` unchanged in shape.

- [ ] **Step 1: Write the failing tests** in `agent.test.js`:

```js
test('the provider defaults to anthropic; only ollama or local choose this machine', () => {
  for (const [v, want] of [[undefined, 'anthropic'], ['', 'anthropic'], ['anthropic', 'anthropic'], ['ollama', 'ollama'], [' Ollama ', 'ollama'], ['openai', 'anthropic']]) {
    assert.equal(agent.llmProvider(v === undefined ? {} : { LLM_PROVIDER: v }), want, String(v))
  }
  for (const [v, want] of [[undefined, 'anthropic'], ['', 'anthropic'], ['local', 'local'], [' LOCAL ', 'local'], ['anthropic', 'anthropic'], ['cloud', 'anthropic']]) {
    assert.equal(agent.paperChoice(v === undefined ? {} : { PAPER_PROVIDER: v }), want, String(v))
  }
})
```

Change the existing tests:
- `:204` `'without a key, or with another provider, chat uses Ollama…'`: env list becomes `[{}, { LLM_PROVIDER: 'anthropic' }, { LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: '' }, { LLM_PROVIDER: 'ollama', ANTHROPIC_API_KEY: 'test-key' }]`. Add a test `'with a key and no LLM_PROVIDER, chat asks Claude'`: `useProvider(t, { ANTHROPIC_API_KEY: 'test-key' })`, `await agent.chat(...)`, `assert.equal(sent.length, 1)`, `assert.deepEqual(agent.providerInfo(), { provider: 'anthropic', model: 'claude-haiku-5-5' })`.
- `:250` paperProvider table: `[{ ANTHROPIC_API_KEY: 'k' }, 'anthropic']`, `[{ PAPER_PROVIDER: 'local', ANTHROPIC_API_KEY: 'k' }, 'local']`, `[{}, 'local']`, `[{ PAPER_PROVIDER: 'anthropic' }, 'local']`; rename the test `'paperProvider is anthropic by default with a key, local without one or with PAPER_PROVIDER=local'`.
- `:327` start-up warning: env with neither provider set and `ANTHROPIC_API_KEY: ''` → stderr matches `/ANTHROPIC_API_KEY/`; env `{ LLM_PROVIDER: 'ollama', PAPER_PROVIDER: 'local', ANTHROPIC_API_KEY: '' }` → stderr `''`; env `{ LLM_PROVIDER: 'gpt', ANTHROPIC_API_KEY: 'k' }` → stderr matches `/LLM_PROVIDER/`.

- [ ] **Step 2: Run** `cd app && node --test server/agent.test.js` — Expected: FAIL (`agent.llmProvider is not a function`).

- [ ] **Step 3: Implement** `llmProvider`, `paperChoice` (trim + `toLowerCase()`; unknown non-empty value → `'anthropic'`) and rewrite `useAnthropic`, `paperProvider` on them. Replace the start-up block at `:30-32` with one warning per condition: unknown `LLM_PROVIDER` value; unknown `PAPER_PROVIDER` value; `(llmProvider() === 'anthropic' || paperChoice() === 'anthropic') && !ANTHROPIC_API_KEY` → `'Claude is the default provider but ANTHROPIC_API_KEY is empty: the assistant and paper reading run on this machine (Ollama, Tesseract)'`. Update the doc comments of `chat`, `paperProvider` and `visionChat` to say "default".

- [ ] **Step 4: Run** `cd app && node --test server/agent.test.js` — Expected: PASS.

- [ ] **Step 5: Run** `cd app && grep -rn "LLM_PROVIDER\|PAPER_PROVIDER" server web --include=*.js | grep -v agent` and fix any other code that compares to `'anthropic'` directly (expected: none; `status.js` reads `providerInfo()`).

- [ ] **Step 6: Run** `cd app && ANTHROPIC_API_KEY=dummy-not-real npm test` with the network unplugged in spirit: Expected: same pass count as `npm test`; any failure means a test leaned on the old default — set its env explicitly via `useProvider`.

- [ ] **Step 7: Commit**

```bash
git add app/server/agent.js app/server/agent.test.js
git commit -m "feat: make Claude the default provider, Ollama and local only when chosen"
```

### Task 2: Defaults in setup, docs and ADRs

**Files:**
- Modify: `scripts/init-env.sh:51-57`, `.env.example:63-73`, `README.md:271-272,356,358,378`, `docs/adr/0030-claude-tuy-chon.md:24`, `docs/adr/0031-doc-giay-bang-mo-hinh-thi-giac.md` (status line), `docs/adr/0034-claude-mac-dinh.md` (status → `chấp nhận`), `docs/architecture.md:231` if it says "mặc định nội bộ", `CHANGELOG.md` `[Unreleased]`.

- [ ] **Step 1:** `init-env.sh`: `add LLM_PROVIDER anthropic`, `add PAPER_PROVIDER anthropic`; comments: "Claude by default (ADR 0034): needs ANTHROPIC_API_KEY, else Ollama / local. Set ollama / local to keep everything on this machine."
- [ ] **Step 2:** `.env.example`: `LLM_PROVIDER=anthropic`, `PAPER_PROVIDER=anthropic`; rewrite the two comment blocks the same way (photos and questions leave the machine once a key is set).
- [ ] **Step 3: Verify the no-key path:** `cd app && ANTHROPIC_API_KEY= LLM_PROVIDER= PAPER_PROVIDER= node --input-type=module -e "const a=await import('./server/agent.js');console.log(a.providerInfo().provider, a.paperProvider())"` — Expected stdout `ollama local`, stderr the one start-up warning.
- [ ] **Step 4:** README rows 271–272: "Mặc định `anthropic` ([ADR 0034](docs/adr/0034-claude-mac-dinh.md)); cần `ANTHROPIC_API_KEY`, thiếu khoá thì chạy Ollama / `local`. Đặt `LLM_PROVIDER=ollama` / `PAPER_PROVIDER=local` để giữ mọi thứ trên máy của đơn vị." Lines 356, 358, 378 ("Hạn chế đã biết"): say that with a key the questions and the photos go to Anthropic **by default**. Every command written in the README still runs as written.
- [ ] **Step 5:** ADR 0030 and 0031 status lines: append "Phần «tuỳ chọn, mặc định tắt» được thay bởi [ADR 0034](0034-claude-mac-dinh.md)." ADR 0034 status → `chấp nhận`.
- [ ] **Step 6:** `CHANGELOG.md` `[Unreleased]` → `### Changed`: "Claude (Anthropic) là nhà cung cấp mặc định cho trợ lý và đọc giấy tờ khi có `ANTHROPIC_API_KEY`; đặt `LLM_PROVIDER=ollama`, `PAPER_PROVIDER=local` để chạy nội bộ (ADR 0034)."
- [ ] **Step 7: Run** `uvx reuse lint` and `bash -n scripts/init-env.sh` — Expected: compliant; no syntax error.
- [ ] **Step 8: Commit**

```bash
git add scripts/init-env.sh .env.example README.md CHANGELOG.md docs/adr/0030-claude-tuy-chon.md docs/adr/0031-doc-giay-bang-mo-hinh-thi-giac.md docs/adr/0034-claude-mac-dinh.md docs/design/2026-11-17-claude-mac-dinh-plan.md docs/architecture.md
git commit -m "docs: record Claude as the default provider in setup, README and ADRs"
```

### Task 3: Gate

- [ ] **Step 1: Run** `cd app && npm test && npm run lint`, `uvx reuse lint`, `./scripts/smoke.sh` (on a stack started with `docker compose up -d`) — Expected: all pass.
- [ ] **Step 2:** Push the branch, `gh pr create` to `main`, wait for CI, `gh pr merge --merge`, `git pull --ff-only` on `main` (only with the user's go-ahead for push/PR; see CLAUDE.md §Git).
