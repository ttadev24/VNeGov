<!--
============================================================================
VNeGov — Trợ Lý Thủ Tục Số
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
# Claude mặc định (ADR 0034): kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `LLM_PROVIDER` và `PAPER_PROVIDER` mặc định là `anthropic`; chỉ `ollama` / `local` mới chọn đường chạy nội bộ.

**Architecture:** Hai hàm phân giải thuần trong `app/server/agent.js` thay các phép so sánh `=== 'anthropic'`; khoá API vẫn bắt buộc. `init-env.sh` và `.env.example` ghi giá trị mặc định mới; README và hai ADR cũ trỏ sang ADR 0034.

**Tech Stack:** Node 22 ESM, `node --test`, bash.

**Spec:** `docs/adr/0034-claude-mac-dinh.md`

Nhánh: `chore/claude-mac-dinh` tạo từ `main` (bản checkout hiện tại `fix/bong-bong-anh` còn thay đổi chưa commit không liên quan: dùng `git worktree add ../VNeGov-claude -b chore/claude-mac-dinh main`, rồi `cd ../VNeGov-claude/app && npm ci`).

## Global Constraints

- `LLM_PROVIDER`: không đặt hoặc `''` → `anthropic`; `ollama` → `ollama`; `anthropic` → `anthropic`; giá trị khác → cảnh báo một lần lúc khởi động, dùng `anthropic`.
- `PAPER_PROVIDER`: không đặt hoặc `''` → `anthropic`; `local` → `local`; `anthropic` → `anthropic`; giá trị khác → cảnh báo một lần, dùng `anthropic`.
- Chỉ dùng Claude khi `ANTHROPIC_API_KEY` không rỗng; không có khoá thì `ollama` / `local` như trước.
- Cảnh báo một lần lúc khởi động khi nhà cung cấp đã phân giải là `anthropic` mà khoá rỗng (dù mặc định hay đặt rõ).
- `init-env.sh` ghi `LLM_PROVIDER anthropic` và `PAPER_PROVIDER anthropic` chỉ khi chưa có (`add` không bao giờ ghi đè).
- Không đổi: `localChat()` cho ánh xạ luật và gợi ý quy tắc, `redact()`, phương án dự phòng khi lỗi / hết `ANTHROPIC_DAILY_CALLS`, không ghi nội dung vào nhật ký.
- Mọi tệp nguồn mới hoặc đã sửa giữ tiêu đề Apache-2.0 (CLAUDE.md §2). Tài liệu viết bằng tiếng Việt.

## Review Focus

- `npm test` chạy trong shell đã `export ANTHROPIC_API_KEY` vẫn không được chạm mạng: một bài kiểm thử trước đây dựa vào mặc định cũ để ở lại Ollama thì nay sẽ gọi Claude. Task 1 Step 6 chạy bộ kiểm thử với khoá giả.
- `LLM_PROVIDER=" ollama "` / `Ollama` (có dấu cách, chữ hoa do người vận hành gõ): được hiểu là Ollama. Hàm phân giải cắt khoảng trắng và hạ chữ thường; các bài kiểm thử của Task 1 chốt điều này.
- Cài sạch không có khoá: `./scripts/init-env.sh && docker compose up -d` vẫn phải chạy được và `GET /public/assistant` phải trả `ollama`. Task 2 Step 3 kiểm `providerInfo()` với khoá rỗng.

---

### Task 1: Hàm phân giải nhà cung cấp trong `agent.js`

**Files:**
- Modify: `app/server/agent.js:30-49`
- Test: `app/server/agent.test.js` (các bài kiểm thử ở `:204-214`, `:250-256`, `:327-334`)

**Interfaces:**
- Produces: `export function llmProvider(env = process.env): 'anthropic' | 'ollama'` và `export function paperChoice(env = process.env): 'anthropic' | 'local'` (lựa chọn đã cấu hình, trước khi kiểm khoá). `useAnthropic()` = `llmProvider() === 'anthropic' && Boolean(key)`; `paperProvider()` = `paperChoice() === 'anthropic' && key ? 'anthropic' : 'local'`. Dạng của `providerInfo()` không đổi.

- [ ] **Step 1: Viết các bài kiểm thử sẽ lỗi** trong `agent.test.js`:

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

Sửa các bài kiểm thử có sẵn:
- `:204` `'without a key, or with another provider, chat uses Ollama…'`: danh sách env thành `[{}, { LLM_PROVIDER: 'anthropic' }, { LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: '' }, { LLM_PROVIDER: 'ollama', ANTHROPIC_API_KEY: 'test-key' }]`. Thêm bài `'with a key and no LLM_PROVIDER, chat asks Claude'`: `useProvider(t, { ANTHROPIC_API_KEY: 'test-key' })`, `await agent.chat(...)`, `assert.equal(sent.length, 1)`, `assert.deepEqual(agent.providerInfo(), { provider: 'anthropic', model: 'claude-haiku-5-5' })`.
- `:250` bảng `paperProvider`: `[{ ANTHROPIC_API_KEY: 'k' }, 'anthropic']`, `[{ PAPER_PROVIDER: 'local', ANTHROPIC_API_KEY: 'k' }, 'local']`, `[{}, 'local']`, `[{ PAPER_PROVIDER: 'anthropic' }, 'local']`; đổi tên bài thành `'paperProvider is anthropic by default with a key, local without one or with PAPER_PROVIDER=local'`.
- `:327` cảnh báo lúc khởi động: env không đặt nhà cung cấp nào và `ANTHROPIC_API_KEY: ''` → stderr khớp `/ANTHROPIC_API_KEY/`; env `{ LLM_PROVIDER: 'ollama', PAPER_PROVIDER: 'local', ANTHROPIC_API_KEY: '' }` → stderr là `''`; env `{ LLM_PROVIDER: 'gpt', ANTHROPIC_API_KEY: 'k' }` → stderr khớp `/LLM_PROVIDER/`.

- [ ] **Step 2: Chạy** `cd app && node --test server/agent.test.js` — Mong đợi: FAIL (`agent.llmProvider is not a function`).

- [ ] **Step 3: Cài đặt** `llmProvider`, `paperChoice` (cắt khoảng trắng + `toLowerCase()`; giá trị lạ không rỗng → `'anthropic'`) và viết lại `useAnthropic`, `paperProvider` trên hai hàm đó. Thay khối khởi động ở `:30-32` bằng một cảnh báo cho mỗi điều kiện: giá trị `LLM_PROVIDER` lạ; giá trị `PAPER_PROVIDER` lạ; `(llmProvider() === 'anthropic' || paperChoice() === 'anthropic') && !ANTHROPIC_API_KEY` → `'Claude is the default provider but ANTHROPIC_API_KEY is empty: the assistant and paper reading run on this machine (Ollama, Tesseract)'`. Sửa chú thích tài liệu của `chat`, `paperProvider` và `visionChat` thành "mặc định" (default).

- [ ] **Step 4: Chạy** `cd app && node --test server/agent.test.js` — Mong đợi: PASS.

- [ ] **Step 5: Chạy** `cd app && grep -rn "LLM_PROVIDER\|PAPER_PROVIDER" server web --include=*.js | grep -v agent` và sửa mọi đoạn mã khác so sánh trực tiếp với `'anthropic'` (mong đợi: không có; `status.js` đọc `providerInfo()`).

- [ ] **Step 6: Chạy** `cd app && ANTHROPIC_API_KEY=dummy-not-real npm test`, coi như đã rút dây mạng: Mong đợi: số bài đạt bằng `npm test`; bài nào lỗi nghĩa là nó dựa vào mặc định cũ, hãy đặt env rõ ràng cho nó qua `useProvider`.

- [ ] **Step 7: Commit**

```bash
git add app/server/agent.js app/server/agent.test.js
git commit -m "feat: make Claude the default provider, Ollama and local only when chosen"
```

### Task 2: Giá trị mặc định trong cài đặt, tài liệu và ADR

**Files:**
- Modify: `scripts/init-env.sh:51-57`, `.env.example:63-73`, `README.md:271-272,356,358,378`, `docs/adr/0030-claude-tuy-chon.md:24`, `docs/adr/0031-doc-giay-bang-mo-hinh-thi-giac.md` (dòng trạng thái), `docs/adr/0034-claude-mac-dinh.md` (trạng thái → `chấp nhận`), `docs/architecture.md:231` nếu có chữ "mặc định nội bộ", `CHANGELOG.md` `[Unreleased]`.

- [ ] **Step 1:** `init-env.sh`: `add LLM_PROVIDER anthropic`, `add PAPER_PROVIDER anthropic`; chú thích: "Claude by default (ADR 0034): needs ANTHROPIC_API_KEY, else Ollama / local. Set ollama / local to keep everything on this machine."
- [ ] **Step 2:** `.env.example`: `LLM_PROVIDER=anthropic`, `PAPER_PROVIDER=anthropic`; viết lại hai khối chú thích theo cách tương tự (ảnh và câu hỏi rời máy khi có khoá).
- [ ] **Step 3: Kiểm đường không có khoá:** `cd app && ANTHROPIC_API_KEY= LLM_PROVIDER= PAPER_PROVIDER= node --input-type=module -e "const a=await import('./server/agent.js');console.log(a.providerInfo().provider, a.paperProvider())"` — Mong đợi stdout `ollama local`, stderr là một cảnh báo lúc khởi động.
- [ ] **Step 4:** README dòng 271–272: "Mặc định `anthropic` ([ADR 0034](docs/adr/0034-claude-mac-dinh.md)); cần `ANTHROPIC_API_KEY`, thiếu khoá thì chạy Ollama / `local`. Đặt `LLM_PROVIDER=ollama` / `PAPER_PROVIDER=local` để giữ mọi thứ trên máy của đơn vị." Các dòng 356, 358, 378 ("Hạn chế đã biết"): nói rằng khi có khoá thì câu hỏi và ảnh được gửi tới Anthropic **theo mặc định**. Mọi lệnh viết trong README vẫn chạy đúng như đã viết.
- [ ] **Step 5:** Dòng trạng thái của ADR 0030 và 0031: thêm "Phần «tuỳ chọn, mặc định tắt» được thay bởi [ADR 0034](0034-claude-mac-dinh.md)." Trạng thái ADR 0034 → `chấp nhận`.
- [ ] **Step 6:** `CHANGELOG.md` `[Unreleased]` → `### Đã đổi`: "Claude (Anthropic) là nhà cung cấp mặc định cho trợ lý và đọc giấy tờ khi có `ANTHROPIC_API_KEY`; đặt `LLM_PROVIDER=ollama`, `PAPER_PROVIDER=local` để chạy nội bộ (ADR 0034)."
- [ ] **Step 7: Chạy** `uvx reuse lint` và `bash -n scripts/init-env.sh` — Mong đợi: đạt chuẩn; không lỗi cú pháp.
- [ ] **Step 8: Commit**

```bash
git add scripts/init-env.sh .env.example README.md CHANGELOG.md docs/adr/0030-claude-tuy-chon.md docs/adr/0031-doc-giay-bang-mo-hinh-thi-giac.md docs/adr/0034-claude-mac-dinh.md docs/design/2026-11-17-claude-mac-dinh-plan.md docs/architecture.md
git commit -m "docs: record Claude as the default provider in setup, README and ADRs"
```

### Task 3: Cổng kiểm tra

- [ ] **Step 1: Chạy** `cd app && npm test && npm run lint`, `uvx reuse lint`, `./scripts/smoke.sh` (trên stack đã khởi động bằng `docker compose up -d`) — Mong đợi: tất cả đạt.
- [ ] **Step 2:** Đẩy nhánh, `gh pr create` vào `main`, chờ CI, `gh pr merge --merge`, `git pull --ff-only` trên `main` (chỉ khi người dùng cho phép đẩy / mở PR; xem CLAUDE.md §Git).
