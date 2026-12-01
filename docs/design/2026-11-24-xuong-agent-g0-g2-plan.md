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
# Xưởng thành màn agent, đợt G0–G2: gộp R1, R2 và lõi agent phía máy chủ, kế hoạch

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đưa R1 (#137) và R2 (#138) lên `main` không gãy, rồi dựng lõi agent phía máy chủ: «Trợ lý dựng thủ tục» chạy kịch bản 7 bước, ghi kết quả, ghi đầy đủ dấu vết vào DB và phát sự kiện qua SSE. Chưa có giao diện mới (G3).

**Architecture:** Thư mục mới `app/server/agent/` gồm: registry (công cụ, kỹ năng `SKILL.md`, agent), bộ điều phối kịch bản, kho lượt chạy (ghi DB trước rồi mới phát cho người nghe), và các công cụ bọc hàm sẵn có. Các route mới nằm trong `app/server/routes/agentRuns.js`. Logic đang nằm trong thân route (tra mã, đọc tờ khai, lưu đề xuất quy tắc) được tách ra hàm để route cũ và công cụ cùng gọi.

**Tech Stack:** Node (Fastify), `node:test`, PostgREST qua `gw`, PostgreSQL migration, SSE (`text/event-stream`, không thêm thư viện).

**Spec:** [2026-11-24-xuong-agent-design.md](2026-11-24-xuong-agent-design.md), mục 5, 6.1–6.4, 6.6 (phần máy chủ), 6.10, 7 (G0–G2), 9 (T1, T5–T7, T11, T12).

## Global Constraints

- **Header license:** mọi tệp mới bắt đầu bằng header Apache-2.0 đầy đủ của `CLAUDE.md` mục 2 theo cú pháp chú thích của tệp (`//` js, `--` sql, `<!-- -->` md, kể cả `SKILL.md`). Không viết chuỗi SPDX nguyên văn ở chỗ khác. Tệp `.json` đã được `REUSE.toml` khai báo.
- **Nhánh và PR:** G1 làm trên nhánh của đồng đội `feat/xuong-bang-ra`; G2 trên `feat/xuong-agent-loi` tạo từ `main` sau G1. Commit `<type>: <mô tả>` tiếng Anh, tác giả `toilact`, không `Co-authored-by`, không dấu vết công cụ AI. **Người dùng tự merge PR** (`gh pr merge --merge`); agent chỉ đẩy nhánh và mở PR.
- **CI GitHub đang không chạy (billing):** trước khi báo xong mỗi PR, chạy trên máy: `cd app && npm test`, `cd app && npm run lint`, `docker run --rm -v "$PWD":/data fsfe/reuse:latest lint` (trên macOS `uvx reuse lint` báo nhầm vì thiếu libmagic), `./scripts/test-sql.sh` khi đổi `app/sql/` (chạy trên DB sạch; DB đã dùng thử làm hỏng test 016, 018, 022, 025 vì chúng đếm dòng).
- **`npm test` chỉ chạy** `server/*.test.js server/routes/*.test.js web/lib/*.test.js`: Task 5 thêm `server/agent/*.test.js` vào script `test` trong `app/package.json`.
- **Migration:** chạy lại được (`IF NOT EXISTS`, `CREATE OR REPLACE`), kết thúc bằng `NOTIFY pgrst, 'reload schema';`; bảng chỉ BFF: `REVOKE ALL … FROM app_user`, `GRANT … TO app_service`. Số kế tiếp: `034`.
- **Cấu hình:** biến mới đọc từ môi trường, có mặc định: `AGENT_RUN_RETENTION_DAYS` (mặc định `90`), `AGENT_FILE_TTL_MINUTES` (mặc định `120`). Ghi vào bảng biến của README; `init-env.sh` không cần ghi.
- **Agent không bao giờ** gọi route hay hàm duyệt (`approveBundle`, `submitBundle`, `/api/drafts/:id/submit|approve|return`), không ghi `service_workflows`, `service_rules` hay `services.jsonld`. Công cụ chỉ ghi qua `createDraft`/`updateDraft`, `services.draft`, `service_readings`, `rule_suggestions`.
- **Dấu vết thật:** chữ `say` ghép từ mẫu câu trong kỹ năng `noi-cho-nguoi-lon-tuoi` với dữ liệu kết quả công cụ; không gọi mô hình để viết chữ chat. `sources[]` chỉ chứa tham chiếu `{ sha256, line }` hoặc `{ article }`.
- **CHANGELOG:** mỗi commit có thay đổi người dùng hay người vận hành thấy được ghi `CHANGELOG.md` mục `[Unreleased]` trong cùng commit.

## Review Focus

- **Tải lại trang hoặc rớt mạng giữa lượt chạy:** trình duyệt nối lại với `Last-Event-ID: 7` thì nhận đúng sự kiện từ `seq` 8, không trùng, không sót, kể cả khi sự kiện 8 được ghi đúng lúc đang nối. Test ở Task 8.
- **BFF khởi động lại giữa lượt chạy:** lượt còn `chay`/`cho` sẽ nằm đó mãi. Lúc khởi động, mọi lượt `chay`/`cho` chuyển thành `loi` kèm sự kiện `run.error` mã `bff-restart`. Test ở Task 8.
- **Hai tab cùng người bấm chạy cùng thủ tục:** tab thứ hai nhận 409 «Đang có một lượt chạy cho thủ tục này», không tạo lượt thứ hai. Test ở Task 10.
- **«Thử lại» sau khi tệp hết hạn giữ:** thẻ lỗi nhận mã `file-expired` và câu «Tệp đã hết hạn giữ, hãy thả lại tệp», không ném lỗi 500. Test ở Task 9.
- **Chạy trên thủ tục có phần đang chờ duyệt:** tạo lượt trả 409 «Thủ tục có phần đang chờ duyệt», không ghi gì. Test ở Task 10.

---

## G0. Merge R1 (#137)

### Task 0: Kiểm và để người dùng merge #137

**Files:** không đổi.

- [ ] **Step 1:** `git fetch && git checkout feat/xuong-de-xuat-luu && git pull --ff-only`. Chạy bộ kiểm của Global Constraints (cả `test-sql.sh` trên DB sạch). Kỳ vọng: test qua (ngày 24/11: 2354 qua, 0 lỗi), lint sạch, reuse sạch.
- [ ] **Step 2:** Báo người dùng kết quả và đề nghị merge `gh pr merge 137 --merge`. Chờ người dùng merge xong rồi `git checkout main && git pull --ff-only`.

## G1. Sửa và merge R2 (#138)

### Task 1: Gộp `main` (đã có R1) vào `feat/xuong-bang-ra`

**Files:**
- Modify: `CHANGELOG.md`, `app/server/bundles.js` (`checkBundle`), `app/server/routes/drafts.test.js`, `app/web/app/(so)/thiet-ke/page.js` (import)

**Interfaces:**
- Produces: `checkBundle({ gw, token, code, now, effectiveFrom, user })` trả `{ parts, blockers, returnReason }`, trong đó `blockers` = `[...pendingSuggestions(user), ...blockersOf(...)]`.

- [ ] **Step 1:** `git checkout feat/xuong-bang-ra && git merge --no-ff main`. Giải xung đột theo bản thử ngày 24/11 (nhánh local `test/r1-r2`, commit `a5d81c2`): CHANGELOG giữ cả hai khối; `checkBundle` chạy song song `bundleParts`, `pendingSuggestions`, `openDrafts(…, 'tra-ve')`; `drafts.test.js` giữ `suggestionPaths` của R1 và `serviceStatus`, `resets` của R2, assert `{ parts: [], blockers: [], returnReason: null }` cùng assert `asked.length === 2`; `page.js` gộp import của hai bên, bỏ `fmtDate` không dùng.
- [ ] **Step 2:** Chạy `npm test` và `npm run lint`. Kỳ vọng: qua (bản thử: 2377 qua, 0 lỗi).
- [ ] **Step 3:** Commit merge (thông điệp mặc định của git merge).

### Task 2: «Làm lại từ đầu» dọn đề xuất của R1 (T11)

**Files:**
- Modify: `app/sql/033_xuong_reset.sql` (hàm `api.reset_service_draft`)
- Test: `app/sql/tests/033_xuong_reset_test.sql`

- [ ] **Step 1: Test SQL thất bại.** Thêm vào `033_xuong_reset_test.sql` một khối: tạo thủ tục `e2e-reset-r1` trạng thái `nhap`, một dòng `rule_suggestions` và hai dòng `service_readings` (`kind = 'form'`, một dòng `applied_at` có giá trị, một dòng `applied_at` null), gọi `api.reset_service_draft('e2e-reset-r1')` với vai `app_service`, rồi assert:
  - `(SELECT count(*) FROM api.rule_suggestions WHERE service_code = 'e2e-reset-r1') = 0`, 'reset drops the AI rule suggestions';
  - lần đọc chưa áp dụng có `dismissed_at IS NOT NULL`, 'reset dismisses unapplied readings';
  - lần đọc đã áp dụng có `dismissed_at IS NULL`, 'reset keeps applied readings untouched';
  - `(SELECT count(*) FROM api.service_readings WHERE service_code = 'e2e-reset-r1') = 2`, 'readings are never deleted'.
- [ ] **Step 2:** `./scripts/test-sql.sh` trên DB sạch. Kỳ vọng: FAIL ở 'reset drops the AI rule suggestions'.
- [ ] **Step 3:** Trong `api.reset_service_draft`, sau bước xoá `api.drafts` và trước nhánh `s.status <> 'nhap'`: `DELETE FROM api.rule_suggestions WHERE service_code = p_code;` và `UPDATE api.service_readings SET dismissed_at = now() WHERE service_code = p_code AND applied_at IS NULL AND dismissed_at IS NULL;`. Hàm là `SECURITY DEFINER`; chủ hàm (`postgres`) có quyền trên hai bảng.
- [ ] **Step 4:** `./scripts/test-sql.sh`. Kỳ vọng: `SQL tests passed`.
- [ ] **Step 5:** Thêm vào dòng CHANGELOG «Làm lại từ đầu» của R2: «, kể cả đề xuất AI chưa rà». Commit `fix: drop unreviewed AI suggestions when a procedure draft is reset`.

### Task 3: Sửa e2e của R1 sau khi thanh bước bị bỏ (T12)

**Files:**
- Modify: `e2e/xuong.spec.mjs` (test «an unreviewed form reading survives a reload»)

- [ ] **Step 1:** Thay các lệnh `openStep(page, 'Giấy tờ và tờ khai')` trong test đó bằng `openPart(page, 'Giấy tờ và tờ khai')` (hàm R2 khai báo ở đầu tệp); sau `page.reload()` mở lại phần bằng `openPart` như trên.
- [ ] **Step 2:** Dựng stack từ nhánh (`docker compose up -d --build app`), chạy `./scripts/e2e-browser.sh xuong.spec.mjs`. Kỳ vọng: test đó qua. Các test khác đỏ vì giới hạn tốc độ của cổng thì chạy lại riêng sau ~70 giây; đỏ vì dữ liệu cũ (quy trình 1.004873 đã duyệt) thì chạy trên DB sạch.
- [ ] **Step 3:** Commit `test: open the form part through the review board after a reload`. Đẩy nhánh, ghi kết quả kiểm vào PR #138, đề nghị người dùng merge. Sau khi merge: `git checkout main && git pull --ff-only`.

## G2. Lõi agent phía máy chủ (`feat/xuong-agent-loi`)

Bố cục tệp:

```
app/server/agent/
  registry.js          nạp kỹ năng, khai báo công cụ, agent; getAgent(name), listAgents()
  skills/<ten>/SKILL.md
  tools/structure.js   kiem_cau_truc, tu_sua_cau_truc
  tools/legal.js       tra_dieu_luat, trich_can_cu
  tools/lookup.js      tra_ma_thu_tuc
  tools/form.js        doc_to_khai
  tools/workflow.js    phac_quy_trinh, sua_quy_trinh
  tools/rules.js       de_xuat_quy_tac
  tools/bundle.js      kiem_goi
  runStore.js          lượt chạy và sự kiện: DB trước, phát sau
  files.js             tệp của lượt chạy trong bộ nhớ, hết hạn theo AGENT_FILE_TTL_MINUTES
  say.js               ghép chữ `say` từ mẫu câu
  script.js            bộ điều phối kịch bản
  agents/dung-thu-tuc.js
app/server/routes/agentRuns.js
app/sql/034_agent_runs.sql, app/sql/tests/034_agent_runs_test.sql
app/test-fixtures/luong-cases.json
```

Một công cụ có dạng chung (mọi task dưới dùng):

```js
// tools/*.js export các đối tượng như sau
{ name: 'kiem_cau_truc', title: 'Kiểm cấu trúc quy trình', access: 'read' | 'suggest' | 'draft', usesModel: false,
  input: { /* JSON Schema */ }, run: async (input, ctx) => ({ summary, data, sources: [], fix? }) }
// ctx = { gw, bffToken, user, code, signal, files, chat: { reader, sketch, local }, snapshots, now, progress(text) }
```

### Task 4: Migration `034_agent_runs.sql`

**Files:**
- Create: `app/sql/034_agent_runs.sql`, `app/sql/tests/034_agent_runs_test.sql`

**Interfaces:**
- Produces: bảng `api.agent_runs(id uuid pk default gen_random_uuid(), service_code text not null, agent text not null, created_by text not null, status text not null check in ('chay','cho','xong','loi','huy'), model text, provider text, files jsonb not null default '[]', prompt text, bundle uuid, started_at timestamptz not null default now(), ended_at timestamptz)`; chỉ mục `(service_code, started_at desc)`; bảng `api.agent_events(run_id uuid references api.agent_runs on delete cascade, seq int not null, at timestamptz not null default now(), type text not null, data jsonb not null default '{}', primary key (run_id, seq))`; hàm `api.prune_agent_runs(p_days int) returns int` (xoá lượt có `bundle IS NULL AND started_at < now() - make_interval(days => p_days)`, trả số lượt đã xoá).

- [ ] **Step 1: Test SQL thất bại**, theo khuôn `031_trial_runs_test.sql`, assert:
  - `app_service` chèn được một lượt và hai sự kiện; chèn trùng `(run_id, seq)` gây `unique_violation`;
  - `status = 'la'` gây `check_violation`;
  - `app_user` và `anon` không đọc được hai bảng (`insufficient_privilege`);
  - `api.prune_agent_runs(90)` xoá lượt 100 ngày tuổi không có `bundle`, giữ lượt 100 ngày tuổi có `bundle`, giữ lượt 1 ngày tuổi, trả `1`, và sự kiện của lượt bị xoá cũng mất.
- [ ] **Step 2:** `./scripts/test-sql.sh`. Kỳ vọng: FAIL (bảng chưa có).
- [ ] **Step 3:** Viết migration. Hàm prune là `SECURITY DEFINER SET search_path = pg_catalog, pg_temp`, `GRANT EXECUTE … TO app_service`, `REVOKE … FROM PUBLIC`.
- [ ] **Step 4:** Chạy lại. Kỳ vọng: `SQL tests passed`. Kiểm `docker compose up -d app-migrate` chạy hai lần không lỗi.
- [ ] **Step 5:** Commit `feat: store agent runs and their events`.

### Task 5: Registry, kỹ năng và `GET /api/agents`

**Files:**
- Create: `app/server/agent/registry.js`, `app/server/agent/registry.test.js`, `app/server/agent/agents/dung-thu-tuc.js`, `app/server/agent/skills/{doc-mau-to-khai,phac-quy-trinh-qd3424,dat-quy-tac-neu-thi,tu-sua-cau-truc,trich-can-cu,noi-cho-nguoi-lon-tuoi}/SKILL.md`
- Modify: `app/package.json` (script `test` thêm `server/agent/*.test.js`)

**Interfaces:**
- Produces:
  - `loadSkills(dir = SKILLS_DIR): Map<string, { name, description, tools: string[], body: string, sha256: string, templates: Record<string,string> }>`. Phần đầu tệp nằm sau header license, dạng khối `---` với `name`, `description`, `tools` (danh sách tên công cụ). `templates` lấy từ mục `## Câu mẫu` của thân, mỗi dòng `- <khoá>: <câu có {chỗ_trống}>`. `sha256` băm toàn bộ tệp.
  - `defineAgent({ name, title, mission, tools: string[], skills: string[], script })`: ném lỗi lúc khởi động nếu agent dùng công cụ hay kỹ năng không có, hoặc một kỹ năng khai `tools` không được cấp cho agent.
  - `getAgent(name)`, `listAgents()`: trả `{ name, title, mission, tools: [{ name, title, access, usesModel }], skills: [{ name, description, sha256 }], script: [{ step, tool, skills, after: string[] }] }`.
  - Route `GET /api/agents` (staffAny) trả `listAgents()`; `GET /api/agents/skills/:name` (staffAny) trả `{ name, body, sha256 }`. Đặt trong `routes/agentRuns.js` (tạo tệp ở task này, đăng ký trong `index.js`).

- [ ] **Step 1: Test thất bại** `registry.test.js`:
  - `loadSkills()` nạp đủ 6 kỹ năng; `sha256` 64 ký tự hex; `templates['to-khai-xong']` chứa `{so_o}`;
  - một thư mục tạm có `SKILL.md` thiếu `name` làm `loadSkills` ném lỗi nêu tên tệp;
  - `defineAgent` với công cụ `khong_co` ném `Error` có chữ `khong_co`;
  - `getAgent('dung-thu-tuc').script.map((s) => s.tool)` bằng `['tra_ma_thu_tuc','doc_to_khai','trich_can_cu','tra_dieu_luat','phac_quy_trinh','kiem_cau_truc','tu_sua_cau_truc','kiem_cau_truc','de_xuat_quy_tac','kiem_goi']`;
  - route `GET /api/agents` qua `app.inject` với vai chuyên viên trả 200 và danh sách có `dung-thu-tuc`; không đăng nhập trả 401.
- [ ] **Step 2:** `cd app && node --test server/agent/registry.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết registry, sáu `SKILL.md` và agent. Kỹ năng `phac-quy-trinh-qd3424` mang hướng dẫn và ví dụ đang nằm trong `PROMPT_SKETCH` và `EXAMPLE` của `workflowSketch.js` (chép nội dung, chưa đổi `workflowSketch.js`). `noi-cho-nguoi-lon-tuoi` có mục `## Câu mẫu` đủ cho mọi khoá Task 9 dùng: `bat-dau`, `ma-trong-danh-muc`, `ma-ngoai-danh-muc`, `to-khai-xong`, `khong-co-to-khai`, `can-cu-xong`, `khong-tim-thay-can-cu`, `phac-xong`, `tep-qua-dai`, `tu-sua`, `cau-truc-con-loi`, `quy-tac-xong`, `con-viec`, `het-viec`, `hoi-chay-lai`. Câu ngắn, xưng "bạn", không thuật ngữ kỹ thuật. Kịch bản (`script`) khai thứ tự ở Step 1, kèm `after` theo mục 6.1 của spec.
- [ ] **Step 4:** Chạy test. Kỳ vọng: PASS. `npm test` vẫn qua và đếm thêm test của `server/agent/`.
- [ ] **Step 5:** Commit `feat: declare the procedure-builder agent, its tools and skills`.

### Task 6: Công cụ không gọi mô hình: cấu trúc và căn cứ

**Files:**
- Create: `app/server/agent/tools/structure.js`, `app/server/agent/tools/legal.js`, tests cùng tên `.test.js`, `app/test-fixtures/luong-cases.json`

**Interfaces:**
- Consumes: `structureErrors(luong)` từ `server/luong.js`.
- Produces:
  - `autoFix(luong): { luong, fixes: [{ rule, stepId, before, after }] }`, áp bốn luật mục 6.2 của spec theo thứ tự: `mui-ten-hong` (bỏ mũi tên trỏ tới bước không có), `thieu-bat-dau` (bước đầu tiên không có mũi tên vào thành `start`), `thieu-ket-thuc-mot` (đúng một bước không nối đi đâu thành `end`), `thieu-ket-thuc-nhieu` (thêm bước `end` tên «Kết thúc», id `b<max+1>`, cùng làn với bước cuối, nối các bước không nối đi đâu vào). Bước bị đổi giữ `status: 'ai'`. Không làm gì khi `structureErrors` không báo lỗi tương ứng.
  - Công cụ `kiem_cau_truc` (`access: 'read'`): `data: { errors: string[] }`. Công cụ `tu_sua_cau_truc` (`access: 'draft'`): đọc bản nháp quy trình đang mở, chạy `autoFix`, ghi lại bằng `updateDraft` khi có sửa; `fix` của kết quả là phần tử đầu, `data.fixes` đủ cả.
  - `findCitations(lines: {text}[]): { law: string, article: string, line: number }[]`: regex trên các cụm "Điều <số>" kèm "Luật|Nghị định|Thông tư <tên hoặc số hiệu>" trong cùng dòng hoặc dòng kế. Công cụ `trich_can_cu` (`access: 'read'`) đối chiếu kết quả với `law_articles` (qua `gw`), trả `data.articles: string[]` (id), `sources: [{ sha256, line }]`. Công cụ `tra_dieu_luat` (`access: 'read'`) nhận `{ ids }`, trả tiêu đề các Điều có trong `law_articles`, bỏ id không có.
  - `luong-cases.json`: mảng `{ name, luong, errors: string[], fixed?: { kinds: Record<id,kind>, added?: string } }`. Task này dùng cho `autoFix`; G3 dùng lại cho bản luật trên trình duyệt.

- [ ] **Step 1: Test thất bại.** `structure.test.js` chạy mọi ca trong `luong-cases.json`: `structureErrors(c.luong)` bằng `c.errors`; khi có `c.fixed`, `structureErrors(autoFix(c.luong).luong)` rỗng và kiểu từng bước khớp `c.fixed.kinds`. Có ít nhất các ca: quy trình 7 bước của lượt test ngày 24/11 (b1 `start`, b2–b7 `task`, b7 không nối đi đâu) → b7 thành `end`; hai nhánh cụt → thêm `end`; không có `start`; mũi tên tới `b9` không tồn tại; quy trình đã đúng → `fixes` rỗng. `legal.test.js`: `findCitations` tìm được `Điều 16 Luật Hộ tịch` và `Điều 3, Nghị định 123/2015/NĐ-CP`; không bắt nhầm "điều kiện"; `trich_can_cu` với `gw` giả chỉ trả id có trong `law_articles`.
- [ ] **Step 2:** `node --test server/agent/tools/*.test.js`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết `structure.js`, `legal.js` và tệp ca.
- [ ] **Step 4:** Chạy lại. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit `feat: agent tools that check, fix and cite without a model`.

### Task 7: Công cụ gọi mô hình hay ghi dữ liệu: tách logic khỏi route

**Files:**
- Create: `app/server/agent/tools/{lookup,form,workflow,rules,bundle}.js` và các tệp test
- Modify: `app/server/routes/designer.js` (tách `lookupService`), `app/server/routes/readings.js` (tách `readForm`), `app/server/routes/rules.js` (tách `storeSuggestions`), `app/server/designer.js` (câu lỗi mã ngoài danh mục, T1)

**Interfaces:**
- Produces (hàm tách ra; route cũ gọi lại chúng nên test route cũ phải qua nguyên vẹn):
  - `lookupService({ gw, token, snapshots, code, asOf }): Promise<LookupResult | null>` trong `routes/designer.js`, trả đúng thân hiện nay của `GET /api/designer/lookup/:code`, `null` khi không có. Route trả 404 với câu mới: `Mã ${code} chưa có trong danh mục quốc gia. Bạn vẫn dựng được: nhập tên thủ tục và nơi nộp ở dưới.`
  - `readForm({ gw, token, putFile, chat, config, code, user, name, body, docKind, signal, onItem }): Promise<{ id, items, model, seconds, sha256 }>` trong `routes/readings.js`: phần `work()` hiện nay, ghi `service_readings` như cũ; ném `ReadError('too-long', …)` khi quá dài.
  - `storeSuggestions({ gw, token, code, user, article, rules })` trong `routes/rules.js`: upsert hoặc xoá dòng `rule_suggestions` như route `/suggest` của R1.
  - Công cụ: `tra_ma_thu_tuc` (`read`; khi có `snapshot` thì ghi `services.draft` lần đầu như `PUT /api/designer/services/:code`, đánh dấu các khoá quốc gia là không cần rà; khi không có và input có `name`, `jurisdiction` thì ghi bản nháp tối thiểu; trả `data: { source: 'snapshot'|'row'|'none', legislation: string[] }`), `doc_to_khai` (`suggest`; nhận `fileId`, gọi `readForm` với tệp lấy từ `ctx.files`; `data: { readingId, count }`, `sources: [{ sha256 }]`), `phac_quy_trinh` (`draft`; tải tệp lên `workflow_sources` như route `…/workflow/sources`, gọi `sketch`, rồi `createDraft` (chưa có bản `nhap`/`tra-ve`) hoặc `updateDraft`; `data: { draftId, steps }`, `sources: [{ sha256, line }]` từ `quote` của từng bước), `sua_quy_trinh` (`draft`; gọi `revise` với prompt của người, ghi `updateDraft`), `de_xuat_quy_tac` (`suggest`; mỗi Điều gọi `suggestRules` với `ctx.chat.local` rồi `storeSuggestions`; `data: { byArticle: Record<id, rules[]> }`), `kiem_goi` (`read`; `checkBundle` với `user`; `data: { blockers }`).
  - Mọi công cụ `draft`/`suggest` ném `ToolError('in-review')` khi thủ tục có phần `cho-duyet`.

- [ ] **Step 1: Test thất bại**, mỗi công cụ một tệp, dùng `gw` giả kiểu `drafts.test.js` và `chat` giả trả kết quả cố định:
  - `tra_ma_thu_tuc` với mã có snapshot ghi `services.draft` một lần và trả `source: 'snapshot'`; mã ngoài danh mục không có `name` trả `source: 'none'` và không ghi gì;
  - `doc_to_khai` với `fileId` không còn trong `ctx.files` ném `ToolError('file-expired')`;
  - `phac_quy_trinh` khi chưa có bản nháp gọi `POST /data/drafts` đúng một lần với `kind: 'quy-trinh'`; khi đã có bản `nhap` thì `PATCH`; khi có bản `cho-duyet` ném `ToolError('in-review')` và không ghi gì;
  - `de_xuat_quy_tac` ghi một dòng `rule_suggestions` cho mỗi Điều có đề xuất, `created_by` là người chạy;
  - `GET /api/designer/lookup/9.000001` (không snapshot, không dòng) trả 404 với câu mới.
- [ ] **Step 2:** `npm test`. Kỳ vọng: các test mới FAIL, test cũ vẫn qua.
- [ ] **Step 3:** Tách ba hàm, cho route cũ gọi chúng, viết năm tệp công cụ. Khai `ToolError(code, params)` trong `agent/tools/errors.js`, câu tiếng Việt lấy từ `readErrors.js` khi trùng mã, thêm `file-expired`, `in-review`.
- [ ] **Step 4:** `npm test`, `npm run lint`. Kỳ vọng: PASS toàn bộ.
- [ ] **Step 5:** Commit `refactor: share lookup, form reading and suggestion storage with the agent tools`, rồi commit `feat: agent tools that read, sketch and suggest` (hai commit: phần tách logic tách riêng để dễ rà). CHANGELOG ghi câu lỗi mới ở mục `### Đã đổi`.

### Task 8: Kho lượt chạy và tệp của lượt

**Files:**
- Create: `app/server/agent/runStore.js`, `app/server/agent/files.js`, tests

**Interfaces:**
- Produces:
  - `createRunStore({ gw, bffToken })` trả `{ create({ code, agent, user, files, prompt, model, provider }): Promise<run>, append(runId, type, data): Promise<event>, setStatus(runId, status), events(runId, afterSeq = 0): Promise<event[]>, subscribe(runId, onEvent): () => void, latest(code): Promise<run|null>, list(code, limit): Promise<run[]>, recoverOnBoot(): Promise<number> }`. `append` gán `seq` tăng dần theo lượt (bộ đếm trong bộ nhớ, khởi tạo từ `max(seq)` khi lượt chưa có trong bộ nhớ), ghi `agent_events` xong mới gọi người nghe. `recoverOnBoot` chuyển mọi lượt `chay`/`cho` thành `loi` và thêm `run.error` `{ code: 'bff-restart' }`.
  - `createRunFiles({ ttlMinutes = AGENT_FILE_TTL_MINUTES, now })` trả `{ put({ name, label, body, docKind, user }): id, get(id, user): file | null, sweep() }`; `get` trả `null` khi hết hạn hoặc khác người.
  - Cách nối lại không sót, dùng cho route SSE ở Task 10: đăng ký `subscribe` trước, đệm sự kiện tới; đọc `events(runId, lastSeq)`; gửi phần đọc được; rồi xả phần đệm, bỏ sự kiện có `seq` đã gửi.

- [ ] **Step 1: Test thất bại:**
  - `append` ba lần cho `seq` 1, 2, 3, và mỗi lần ghi DB trước khi người nghe nhận;
  - nối lại: đăng ký, `events(runId, 1)` trả `[2, 3]`, một `append` xảy ra giữa lúc đọc và lúc xả, người nghe nhận đủ `2, 3, 4` đúng một lần (hàm `replayAndFollow(store, runId, lastSeq, send)` được export để test);
  - `recoverOnBoot` với `gw` giả có một lượt `chay` thì PATCH `status: 'loi'` và POST một sự kiện `run.error`;
  - `files.get` sau `ttlMinutes` (đồng hồ giả) trả `null`; người khác `get` trả `null`.
- [ ] **Step 2:** Chạy, kỳ vọng FAIL. **Step 3:** Viết. **Step 4:** Chạy, kỳ vọng PASS.
- [ ] **Step 5:** Commit `feat: keep agent runs and replay their events in order`.

### Task 9: Bộ điều phối kịch bản

**Files:**
- Create: `app/server/agent/script.js`, `app/server/agent/say.js`, `app/server/agent/script.test.js`

**Interfaces:**
- Consumes: `getAgent`, các công cụ, `createRunStore`, `createRunFiles`, `loadSkills().templates`.
- Produces:
  - `say(key, vars): string` (trong `say.js`) điền `{chỗ_trống}` từ `templates`; khoá không có thì ném lỗi (test bắt).
  - `startRun({ store, files, ctx, agent, run, input, mode }): Promise<void>`. Input `{ code, name?, jurisdiction?, prompt, files: [{ id, label }] }`, `mode` là `'full' | 'missing'`. Chạy các bước theo `after`, song song khi được. Mỗi bước ghi `step.start { step, tool, skills: [{ name, sha256 }] }`, rồi `step.progress` (qua `ctx.progress`), rồi `step.done { step, summary, data, sources, fix?, ms }` hoặc `step.error { step, code, message, hint }`. Bước lỗi không chặn bước không phụ thuộc nó; bước phụ thuộc bước lỗi ghi `step.skip { step, because }`. Sau mỗi bước ghi `say` theo bảng bên dưới. Cuối cùng ghi `run.done { todo }`, trong đó `todo` là `kiem_goi.data.blockers`, hoặc `run.cancel` khi `signal` bị huỷ.
  - Chạy lại khi đã có quy trình đang soạn: nếu bản nháp quy trình `nhap`/`tra-ve` có bước và `mode` chưa chọn, ghi `ask { id, question: say('hoi-chay-lai', { giu }), choices: [{ id: 'full', label: 'Phác lại từ đầu' }, { id: 'missing', label: 'Làm phần còn thiếu' }] }`, đặt trạng thái `cho` và dừng. `answerRun({ …, choice })` ghi `answer`, đặt `chay` và chạy tiếp với `mode`. `missing` bỏ `phac_quy_trinh`, và bỏ `doc_to_khai`/`de_xuat_quy_tac` khi phần đó đã có.
  - `retryStep({ …, step })`: chạy lại một bước lỗi trong cùng lượt (`seq` chạy tiếp), rồi các bước đã `skip` vì nó.
  - `reviseRun({ …, prompt })`: câu chat sau lượt chạy, luôn chạy `sua_quy_trinh` → `kiem_cau_truc` → `tu_sua_cau_truc` → `kiem_cau_truc` → `kiem_goi` như các sự kiện của cùng lượt.

Bảng `say` (khoá → khi nào): `bat-dau` (đầu lượt); `ma-trong-danh-muc` / `ma-ngoai-danh-muc` (sau `tra_ma_thu_tuc`); `to-khai-xong {so_o, ten_tep}` / `khong-co-to-khai`; `can-cu-xong {so_dieu}` / `khong-tim-thay-can-cu`; `phac-xong {so_buoc}`; `tep-qua-dai {so_ky_tu, gioi_han}` (khi `step.error` mã `too-long`); `tu-sua {cau}` cho mỗi `fix`; `cau-truc-con-loi {so_loi}`; `quy-tac-xong {so_quy_tac, so_dieu}`; `con-viec {so_viec}` / `het-viec` (cuối lượt, `so_viec` = số phần tử `todo`).

- [ ] **Step 1: Test thất bại** `script.test.js`, dùng công cụ giả và kho trong bộ nhớ:
  - lượt trọn vẹn: chuỗi `type` của sự kiện bắt đầu bằng `run.start`, kết thúc bằng `run.done`; mỗi `step.start` có đúng một `step.done` hoặc `step.error`; `step.start` của `de_xuat_quy_tac` đứng sau `step.done` của `tra_dieu_luat`;
  - quy trình 7 bước thiếu kết thúc (ca của 24/11): có `step.done` của `tu_sua_cau_truc` với `fix.rule === 'thieu-ket-thuc-mot'` và `fix.stepId === 'b7'`, tiếp theo là `say` chứa «kết thúc»; lần `kiem_cau_truc` thứ hai có `data.errors` rỗng;
  - `phac_quy_trinh` ném `ReadError('too-long')`: có `step.error` mã `too-long`; `kiem_cau_truc`, `tu_sua_cau_truc` có `step.skip`; `doc_to_khai`, `de_xuat_quy_tac` vẫn `step.done`; lượt kết thúc `run.done`;
  - mã ngoài danh mục, không có tệp «Quyết định công bố»: `say` dùng `ma-ngoai-danh-muc` và `khong-tim-thay-can-cu`, `de_xuat_quy_tac` có `step.skip`;
  - đã có bản nháp quy trình 5 bước giữ: lượt dừng ở `ask`, trạng thái `cho`; `answerRun` với `missing` không gọi `phac_quy_trinh`;
  - `retryStep` sau `file-expired` với tệp vẫn hết hạn ghi lại `step.error` mã `file-expired` và hint «Tệp đã hết hạn giữ, hãy thả lại tệp»;
  - huỷ giữa chừng: kết thúc bằng `run.cancel`, không ghi `run.done`;
  - mọi `say` khớp một khoá trong `templates`; không công cụ nào trong kịch bản có `access` ngoài `read|suggest|draft`.
- [ ] **Step 2:** Chạy, kỳ vọng FAIL. **Step 3:** Viết `say.js`, `script.js`. **Step 4:** Chạy, kỳ vọng PASS.
- [ ] **Step 5:** Commit `feat: run the procedure-builder script and trace every step`.

### Task 10: Route lượt chạy và SSE

**Files:**
- Modify: `app/server/routes/agentRuns.js`, `app/server/index.js` (tạo `runStore`, `runFiles`, gọi `recoverOnBoot` và `prune_agent_runs` lúc khởi động và mỗi 24 giờ, giống `sweepTrials`)
- Test: `app/server/routes/agentRuns.test.js`

**Interfaces:**
- Consumes: `startRun`, `answerRun`, `retryStep`, `reviseRun`, `replayAndFollow`, `createRunFiles`.
- Produces (mọi lỗi theo `HttpError` hiện có):
  - `POST /api/designer/agent/files` (cvOnly, raw body PDF/DOCX như `…/workflow/sources`, header `x-file-name`, `x-file-label` ∈ `to-khai|quy-trinh|quyet-dinh`) → `{ id, name, label }`.
  - `POST /api/designer/services/:code/agent/runs` (cvOnly, JSON `{ prompt, name?, jurisdiction?, files: [{ id }] }`) → `{ runId }`. 409 «Đang có một lượt chạy cho thủ tục này» khi người này có lượt `chay`/`cho` cho mã đó; 409 «Thủ tục có phần đang chờ duyệt»; 400 khi `files` có id hết hạn.
  - `GET /api/designer/agent/runs/:id/events` (staffAny): `text/event-stream`, mỗi sự kiện `id: <seq>\nevent: <type>\ndata: <json>\n\n`; đọc `Last-Event-ID` (header) hoặc `?after=`; gửi dòng chú thích `: ping` mỗi 15 giây; đóng luồng sau `run.done|run.error|run.cancel`, hoặc khi trạng thái `cho` đã gửi hết.
  - `POST /api/designer/agent/runs/:id/answer` `{ choice }`, `…/cancel`, `…/retry` `{ step }`, `…/messages` `{ prompt }`: chỉ người tạo lượt (403 với người khác).
  - `GET /api/designer/services/:code/agent/runs?limit=` (staffAny): mới nhất trước, mặc định 5, tối đa 50; mọi chuyên viên và Lãnh đạo xem được (quyết định 2A).
  - Giới hạn tốc độ: tạo lượt 6/phút/người, như route phác.

- [ ] **Step 1: Test thất bại** qua `app.inject` với `gw` giả và kịch bản giả:
  - tạo lượt rồi đọc `events` trả `content-type` `text/event-stream`, sự kiện đầu `event: run.start` có `id: 1`;
  - `Last-Event-ID: 2` chỉ nhận sự kiện có `id` từ 3;
  - tạo lượt thứ hai cùng người cùng mã khi lượt đầu còn `chay` trả 409 với câu đã nêu; người khác cùng mã vẫn tạo được;
  - thủ tục có `drafts.status = 'cho-duyet'` trả 409 «Thủ tục có phần đang chờ duyệt»;
  - Lãnh đạo gọi `POST …/runs` trả 403, gọi `GET …/events` trả 200;
  - người thứ hai gọi `…/answer` trả 403;
  - `files` có id không còn giữ trả 400.
- [ ] **Step 2:** Chạy, kỳ vọng FAIL. **Step 3:** Viết route và nối vào `index.js`. **Step 4:** `npm test`, `npm run lint`: PASS.
- [ ] **Step 5:** Kiểm tay trên stack: `curl -N` vào `…/events` của một lượt thật với hai tệp `app/web/public/mau/*.docx` và `qwen3:4b-instruct`, thấy quy trình có bước kết thúc sau `tu_sua_cau_truc`; chạy ba lần, chuỗi `step` giống nhau.
- [ ] **Step 6:** Commit `feat: start, follow and steer agent runs over SSE`.

### Task 11: Lỗi của gói mang tên phần (6.6, T6, T7)

**Files:**
- Modify: `app/server/designer.js` (bảng `SERVICE_ERROR_PART`), `app/server/bundles.js` (`blockersOf` gắn `part`), tests tương ứng

**Interfaces:**
- Produces: mỗi phần tử `blockers` có thêm `part` ∈ `'thong-tin' | 'giay-to' | 'quy-tac' | 'quy-trinh'`. `SERVICE_ERROR_PART: [RegExp, part][]` nằm cạnh các câu của `validateService`: «giấy tờ bắt buộc» và lỗi trường tờ khai thuộc `giay-to`; «Các bước giải quyết» thuộc `quy-trinh`; còn lại (tên, mã, căn cứ, lệ phí, thời hạn, nơi nộp) thuộc `thong-tin`. Lỗi kind `quy-trinh` thuộc `quy-trinh`, kind `quy-tac` thuộc `quy-tac`; `pendingSuggestions` (R1) gắn `giay-to` cho tờ khai, `quy-tac` cho quy tắc.

- Produces thêm: `submitBundle` sau khi trình thành công ghi `agent_runs.bundle = <bundle>` cho lượt mới nhất của mã đó do người trình chạy (nếu có), để lượt này không bị xoá sau 90 ngày và G7 tìm được nó.

- [ ] **Step 1: Test thất bại:** `submitBundle` với `gw` giả có một lượt `xong` của người trình gửi đúng một `PATCH /data/agent_runs?id=eq.<id>` với `{ bundle }`; không có lượt thì không PATCH. Với một bản nháp rỗng, mọi câu `validateService` trả về đều khớp đúng một mẫu trong `SERVICE_ERROR_PART` (test lặp qua danh sách câu, bắt câu mới chưa có phần); `checkBundle` cho bản nháp thiếu giấy tờ bắt buộc trả blocker có `part: 'giay-to'`; thiếu «Các bước giải quyết» trả `part: 'quy-trinh'`.
- [ ] **Step 2:** FAIL. **Step 3:** Viết. **Step 4:** PASS, cùng `npm run lint`.
- [ ] **Step 5:** Commit `feat: tell which part of a procedure each blocker belongs to`.

### Task 12: Tài liệu và PR

**Files:**
- Create: `docs/adr/0040-agent-theo-kich-ban.md`
- Modify: `docs/architecture.md`, `README.md` (bảng biến `.env`: `AGENT_RUN_RETENTION_DAYS`, `AGENT_FILE_TTL_MINUTES`; mục giới hạn đã biết: lượt chạy và tệp nằm trong bộ nhớ một tiến trình BFF), `CHANGELOG.md`

- [ ] **Step 1:** Viết ADR 0040: bối cảnh (mục 1 của spec), quyết định (agent theo kịch bản, registry trong repo, sự kiện ghi DB trước, SSE, giữ 90 ngày trừ lượt gắn gói), các cách đã loại (agent tự quyết, Mastra làm framework, quản trị trên web), hệ quả.
- [ ] **Step 2:** `docs/architecture.md` thêm mục «Agent của Xưởng» (thư mục `app/server/agent/`, luồng sự kiện, bảng `agent_runs`/`agent_events`, các route). CHANGELOG `### Đã thêm`: «Xưởng: «Trợ lý dựng thủ tục» chạy phía máy chủ, ghi từng việc và lý do; tự sửa quy trình thiếu bước kết thúc; lưu dấu vết 90 ngày (migration `034_agent_runs.sql`, [ADR 0040](docs/adr/0040-agent-theo-kich-ban.md)). Giao diện mới ở đợt sau.»
- [ ] **Step 3:** Chạy toàn bộ bộ kiểm của Global Constraints, kể cả `smoke.sh` và `test-sql.sh` trên DB sạch. Kỳ vọng: qua hết.
- [ ] **Step 4:** Commit `docs: record the scripted agent decision and its settings`. Đẩy `feat/xuong-agent-loi`, `gh pr create` (mô tả: tóm tắt, đã kiểm, chưa kiểm, giới hạn), báo người dùng merge.
