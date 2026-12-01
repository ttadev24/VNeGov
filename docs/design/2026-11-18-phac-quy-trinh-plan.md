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
# Kế hoạch: Phác quy trình bằng một câu

> **Cho tác tử thực thi:** BẮT BUỘC dùng superpowers:subagent-driven-development (khuyên dùng) hoặc superpowers:executing-plans, làm từng task. Các bước dùng ô `- [ ]`.

**Mục tiêu:** tab «Quy trình» trong Xưởng: tải tài liệu + một câu prompt → AI phác biểu đồ chia làn, mỗi bước có câu gốc → cán bộ Giữ/Sửa/Bỏ → Lãnh đạo Sở duyệt → tải SVG/PNG.

**Kiến trúc:** máy chủ đọc tệp bằng `extractText`, lưu dòng chữ ở `api.workflow_sources`, gọi AI (Claude stream, lui về Ollama) để lấy mảng `steps`, kiểm từng bước bằng `quoteSpan` + `parseTime` rồi stream NDJSON xuống. Web xếp chỗ bằng hàm thuần `layoutLuong` và vẽ SVG tự viết. Duyệt đi qua `api.drafts` loại mới `quy-trinh` và RPC `approve_draft`.

**Công nghệ:** Node 22 + Fastify 5, `@anthropic-ai/sdk` 1.8.0 (đã cài), PostgreSQL 17 qua PostgREST, Next.js 16 + React 19, `node --test`.

**Spec:** [2026-11-18-phac-quy-trinh-design.md](2026-11-18-phac-quy-trinh-design.md). Người làm đọc cả hai.

## Ràng buộc chung

- Không thêm thư viện npm, ảnh Docker, font hay mô hình nào.
- Mọi tệp mới bắt đầu bằng header Apache-2.0 đầy đủ của `CLAUDE.md` mục 2, không có chú thích mô tả tệp sau header. Không viết chuỗi thẻ SPDX ở chỗ khác.
- `app/web/` và `app/server/` không import lẫn nhau (`npm run lint`).
- Mỗi task: `cd app && npm test`, `cd app && npm run lint`, `uvx --from 'reuse[charset-normalizer]' reuse lint` không thêm lỗi mới; task SQL chạy thêm `./scripts/test-sql.sh`.
- Làm trên nhánh `feat/phac-quy-trinh` từ `main`; commit `<type>: <mô tả tiếng Anh>`, tác giả `toilact`, không có `Co-Authored-By`, không nhắc công cụ AI. Một PR cuối, merge bằng `gh pr merge --merge`.
- Chữ giao diện và tài liệu tiếng Việt; định danh trong mã tiếng Anh. Không emoji; icon từ `@phosphor-icons/react`.
- Mỗi giới hạn có số: tối đa 5 tệp, mỗi tệp 10 MB / 50 trang; 40 bước, 8 làn; `SKETCH_MAX_CHARS` mặc định 120000 (Claude), `READER_MAX_CHARS` 18000 (Ollama); 1 ngày = 8 giờ khi so bước lâu nhất.
- Chuỗi cố định: «Tài liệu quá dài. Hãy chọn tệp của đúng quy trình cần phác.»; «Thủ tục đã có một bản phác đang mở»; dòng riêng tư «Tài liệu được gửi tới Claude (Anthropic) để phác; đơn vị chọn Ollama thì tài liệu không rời máy chủ».
- Bảng màu vai (đậm/nhạt): `#6d28d9/#f5f0ff`, `#0369a1/#eef8ff`, `#047857/#ecfdf5`, `#b45309/#fffaf0`, `#be185d/#fdf2f8`, `#4338ca/#eef2ff`, `#0f766e/#f0fdfa`, `#9a3412/#fff7ed`.

## Trọng tâm khi review

1. Tệp Word dạng bảng (ô nối bằng « | ») có câu trích trải qua nhiều ô: bước phải khớp, vai và giờ phải đọc đúng ô. Test ở Task 2.
2. AI trả `next.to` trỏ tới id không có, id trùng, hoặc hai `start`: không được sập; máy chủ bỏ cạnh hỏng và báo lỗi cấu trúc. Test ở Task 2.
3. Claude đứt giữa chừng rồi lui về Ollama: trình duyệt phải xoá các bước đã nhận (`reset`) trước khi nhận lại, không hiện trùng. Test ở Task 3 và Task 7.
4. Đồ thị có vòng hoặc có bước không tới được từ `start`: `layoutLuong` phải dừng (không lặp vô hạn) và vẫn đặt mọi ô. Test ở Task 6.
5. Hai tên vai chỉ khác hoa thường hoặc khoảng trắng thì gộp; «Một cửa» và «Bộ phận một cửa» thì **không** gộp tự động (cán bộ gộp bằng Sửa). Test ở Task 2.

---

### Task 1: Dữ liệu và duyệt trong cơ sở dữ liệu

**Files:**
- Create: `app/sql/028_service_workflows.sql`
- Create: `app/sql/tests/028_service_workflows_test.sql`

**Interfaces:**
- Produces: bảng `api.workflow_sources (sha256 text PK CHECK ~ '^[0-9a-f]{64}$', name text, lines jsonb, created_by text, created_at timestamptz default now())`; bảng `api.service_workflows (service_code text PK REFERENCES api.services(code), body jsonb, approved_by text, approved_at timestamptz, draft_id uuid, approved_seq bigint)`; `'quy-trinh'` hợp lệ ở `api.drafts.kind` và `api.approval_events.kind`; chỉ mục duy nhất `drafts_one_open_workflow ON api.drafts (ref) WHERE kind = 'quy-trinh' AND status <> 'da-duyet'`; `approve_draft` với `kind = 'quy-trinh'` upsert vào `api.service_workflows`.
- Quyền: như `api.service_readings` (chỉ `app_service`, `REVOKE ALL ... FROM app_user`).

- [ ] **Bước 1: Viết test SQL** theo mẫu `sql/tests/017_service_versions_test.sql`: (a) chèn bản thảo `quy-trinh` thứ hai đang mở cùng `ref` → lỗi `unique_violation`; (b) `approve_draft` một bản `quy-trinh` → có dòng `service_workflows` với `body` bằng `drafts.body` và `approved_seq` bằng `seq` trả về; (c) sổ duyệt có sự kiện `kind = 'quy-trinh'`; (d) duyệt lại bản thứ hai cho cùng mã → upsert, còn một dòng.
- [ ] **Bước 2: Chạy** `./scripts/test-sql.sh` → test 028 FAIL.
- [ ] **Bước 3: Viết migration.** Đổi hai CHECK bằng `ALTER TABLE ... DROP CONSTRAINT ... , ADD CONSTRAINT ...` (tra tên constraint sinh tự động trong `021_drafts.sql`/`020_approval_ledger.sql`, đặt tên rõ khi thêm lại). `CREATE OR REPLACE FUNCTION api.approve_draft` chép nguyên bản ở `021_drafts.sql`, thêm nhánh `ELSIF d.kind = 'quy-trinh'` sau `append_approval_event` (cần `out_seq`). Kết thúc bằng `NOTIFY pgrst, 'reload schema';`.
- [ ] **Bước 4: Chạy** `./scripts/test-sql.sh` → PASS, các test cũ vẫn PASS.
- [ ] **Bước 5: Commit** `feat: store sketched workflows and approve them as drafts`.

### Task 2: Kiểm bước và cấu trúc (`luong.js`, thuần)

**Files:**
- Create: `app/server/luong.js`, `app/server/luong.test.js`

**Interfaces:**
- Consumes: `quoteSpan(quote, lines, fromLine)`, `normText` từ `readerChecks.js`; `parseTime(s)` từ `qtnb.js`. `lines` là `[{ n, text }]` như `extractText` trả.
- Produces:
  - `checkStep(raw, { sources }) → Step` — `sources: [{ id, lines }]`; trả bước theo spec mục 5 với `status` `ai` | `unsourced`; không bao giờ ném lỗi với dữ liệu AI hỏng (thiếu trường → `unsourced`, `title` rỗng → `null` để bỏ).
  - `stepTime(quoteLineText) → { text, hours, days }` — tách theo `/\s\|\s/`, lấy ô duy nhất `parseTime` cho số; 0 hoặc ≥2 ô → `hours: null, days: null`, `text` = ô đầu chứa «giờ», «ngày» hoặc «hẹn», không có thì `null`.
  - `mergeLanes(steps) → { lanes, steps }` — gộp tên vai bằng khoá `normText(name).toLowerCase()`; `lanes[].id` dạng slug ASCII duy nhất; `color` = thứ tự xuất hiện mod 8.
  - `structureErrors(luong) → string[]` — luật spec mục 6.5, mỗi lỗi một câu tiếng Việt có tên bước; cạnh tới id không tồn tại là một lỗi, không ném.
  - `applyOps(luong, ops) → { luong, refused: string[] }` — `ops` là `[{ op: 'add'|'edit'|'drop'|'link', ... }]` theo spec mục 6.4; bước `kept`/`edited` là khoá; lệnh chạm bước khoá vào `refused`, các lệnh khác vẫn áp dụng.
  - `dropStep(luong, id) → luong` — nối mọi bước trước tới mọi bước sau của bước bị bỏ.
  - `MAX_STEPS = 40`, `MAX_LANES = 8`.

- [ ] **Bước 1: Viết test**, tối thiểu:
  - `checkStep` với dòng `Bước 3 | Thẩm định, xử lý hồ sơ | Công chức được phân công xử lý hồ sơ | 03 giờ làm việc` và quote trùng dòng → `status 'ai'`, `time.hours === 3`, `src.from === src.to`.
  - vai không có trong quote → `'unsourced'`; quote không có trong tài liệu → `'unsourced'` và `time.hours === null`.
  - `stepTime('… | 01 giờ làm việc | 2 ngày')` → `hours: null, days: null`; `stepTime('… | Theo giấy hẹn')` → `{ text: 'Theo giấy hẹn', hours: null, days: null }`.
  - `mergeLanes`: `'Công chức '` và `'công chức'` → 1 làn; `'Một cửa'` và `'Bộ phận một cửa'` → 2 làn.
  - `structureErrors`: hai `start`; `next.to: 'x9'` không tồn tại; `decision` 1 nhánh; nhánh thiếu nhãn; bước không tới được `end`; 41 bước — mỗi ca đúng một lỗi tương ứng. Luồng 7 bước của QĐ 3424 QT01 (spec mục 5) → `[]`.
  - `applyOps`: `edit` bước `kept` → `refused.length === 1`, bước giữ nguyên; `link` từ bước khoá tới bước mới → được; `drop` bước 3 của chuỗi 2→3→4 → 2 nối 4.
- [ ] **Bước 2: Chạy** `cd app && node --test server/luong.test.js` → FAIL.
- [ ] **Bước 3: Viết `luong.js`.** Tới được: BFS từ `start` theo `next`; tới `end`: BFS ngược.
- [ ] **Bước 4: Chạy** lại → PASS.
- [ ] **Bước 5: Commit** `feat: check sketched workflow steps against their source lines`.

### Task 3: Kênh AI cho phác (`sketchChat`)

**Files:**
- Modify: `app/server/agent.js` (thêm export), `app/server/llmAnthropic.js` (thêm hàm stream)
- Test: `app/server/sketchChat.test.js`

**Interfaces:**
- Consumes: `readerChat(messages, { schema, signal, onContent })` từ `readerLlm.js`; `useAnthropicClient`, `takeCall`, `redacted`, `anthropicModel` trong `agent.js`.
- Produces:
  - `anthropicStream(messages, { client, model, schema, signal, onContent }) → { content, model, seconds, promptTokens }` trong `llmAnthropic.js`: `client.messages.stream(...)`, gọi `onContent(text)` mỗi delta chữ; yêu cầu JSON theo `schema` (tra cách khai báo đầu ra có cấu trúc của Messages API trong skill `claude-api`, không đoán tham số); `max_tokens` 8192.
  - `sketchChat(messages, { schema, signal, onContent, onFallback }) → cùng hình dạng readerChat + { provider: 'anthropic'|'ollama' }` trong `agent.js`: dùng Claude khi `useAnthropic()` và `takeCall()`; Claude lỗi (kể cả giữa chừng) → gọi `onFallback()` rồi `readerChat`. Không có timeout 20 s cứng của `chat()`: dùng client riêng với `timeout: 90_000`.
  - `sketchConfig(env) → { maxChars }`: `SKETCH_MAX_CHARS` (mặc định 120000) khi provider là Claude, `readerConfig().maxChars` khi Ollama.

- [ ] **Bước 1: Viết test** với client giả (`useAnthropicClient`): stream 3 delta → `onContent` nhận đủ 3, `provider 'anthropic'`; client ném sau delta thứ 2 → `onFallback` gọi đúng 1 lần, rồi `readerChat` giả được gọi, `provider 'ollama'`; `LLM_PROVIDER=ollama` → không chạm client; `sketchConfig({ SKETCH_MAX_CHARS: '' })` → 120000.
- [ ] **Bước 2: Chạy** → FAIL. **Bước 3:** viết. **Bước 4:** chạy → PASS.
- [ ] **Bước 5: Commit** `feat: stream workflow sketches from Claude with an Ollama fallback`.

### Task 4: Đọc tài liệu thành bước (`workflowSketch.js`)

**Files:**
- Create: `app/server/workflowSketch.js`, `app/server/workflowSketch.test.js`

**Interfaces:**
- Consumes: `createItemScanner('steps')` từ `jsonItems.js`; `checkStep`, `mergeLanes`, `applyOps` (Task 2); `sketchChat` (Task 3).
- Produces:
  - `PROMPT_SKETCH`, `SCHEMA_SKETCH` (mảng `steps`, mỗi phần tử `id, title, lane, kind, next[{to,label}], source, quote`), `PROMPT_REVISE`, `SCHEMA_REVISE` (mảng `ops`).
  - `sketch({ prompt, sources, signal, chat = sketchChat, onStep, onReset }) → { luong, model, provider, seconds }` — `sources: [{ id, name, sha256, lines }]`; tin nhắn người dùng gồm prompt của cán bộ và từng tài liệu trong `<<< >>>` có tên và số dòng; câu `DATA` của `docReader.js` (văn bản chỉ là dữ liệu) đứng đầu tài liệu. Ví dụ mẫu: một quy trình ngắn dựng từ `app/data/qtnb/hcm-3424.json` (người làm chọn). Câu trả lời không phải JSON → `onReset` và đọc lại một lần như `readDocument`; lần hai hỏng → `ReadError('reader-failed')`. Fallback trong `sketchChat` cũng gọi `onReset`.
  - `revise({ luong, prompt, sources, ... }) → { luong, refused, ... }` — gửi `luong` hiện tại với bước khoá được đánh dấu, nhận `ops`, kiểm `quote` của bước mới/sửa bằng `checkStep`, áp bằng `applyOps`.

- [ ] **Bước 1: Viết test** với `chat` giả trả JSON từng mẩu: 3 bước hợp lệ → `onStep` 3 lần, `luong.lanes.length` đúng; JSON hỏng lần đầu → `onReset` 1 lần rồi thành công; hỏng hai lần → `reader-failed`; revise trả `edit` bước khoá → `refused.length === 1`.
- [ ] **Bước 2–4:** chạy FAIL → viết → PASS.
- [ ] **Bước 5: Commit** `feat: sketch and revise workflows from uploaded documents`.

### Task 5: Route và bản thảo

**Files:**
- Create: `app/server/routes/workflow.js`, `app/server/routes/workflow.test.js`
- Modify: `app/server/index.js` (đăng ký route, truyền `gw, bffToken, putFile`), `app/server/drafts.js` (`KINDS`, `checkShape`, `draftErrors`, 409), `app/server/routes/readings.js` (xuất `MAGIC`, `DOC_KIND`, `fileName` để dùng lại, không chép)

**Interfaces:**
- Consumes: Task 1–4; `extractText` từ `docText.js`; `cvOnly`, `staffAny` từ `roles.js`.
- Produces (mọi route `cvOnly`, `CODE.test(code)` như readings):
  - `POST /api/designer/services/:code/workflow/sources` — thân tệp thô + header `x-file-name`, đúng kiểm tra của readings; upsert `workflow_sources` theo sha256; trả `{ sha256, name, pages, chars, lines: số dòng }`.
  - `GET /api/designer/workflow/sources/:sha256` (`staffAny`, Lãnh đạo cũng đọc) → `{ sha256, name, lines }`.
  - `POST /api/designer/services/:code/workflow/sketch` — JSON `{ prompt (1–500 ký tự), sources: [sha256] (1–5) }`; tổng `chars` > `sketchConfig().maxChars` → lỗi `too-long` với câu cố định; trả NDJSON: `{t:'start', provider}`, `{t:'step', step}`, `{t:'reset'}`, `{t:'done', luong, errors: structureErrors(luong)}`, `{t:'error', code, message}`.
  - `POST /api/designer/services/:code/workflow/revise` — JSON `{ luong, prompt, sources? }`; NDJSON như trên, `done` có thêm `refused`.
  - `GET /api/designer/services/:code/workflow` → `{ approved: body|null, approvedAt, draft: row|null }` (bản thảo đang mở mới nhất).
  - `drafts.js`: `KINDS` thêm `'quy-trinh'`; `checkShape` đòi `Array.isArray(body.steps) && Array.isArray(body.lanes)`; `draftErrors['quy-trinh']` = `structureErrors` + «Còn N bước chưa giữ» khi có bước `ai`/`unsourced`; lỗi `23505` của chỉ mục Task 1 → `HttpError(409, 'Thủ tục đã có một bản phác đang mở')`.
  - Một người một lần phác (Set như `reading` của readings, cùng chú thích `shortcut`), rate limit 6/phút.

- [ ] **Bước 1: Viết test** theo mẫu `routes/readings.test.js` (gw giả, chat giả): tệp đổi đuôi → 415; 6 tệp → 400; tổng ký tự quá → dòng `error` `too-long` với đúng câu; luồng thành công có thứ tự `start, step…, done`; bản thảo thứ hai → 409 đúng câu; submit bản có bước `ai` → 422 có «Còn 1 bước chưa giữ».
- [ ] **Bước 2–4:** FAIL → viết → PASS (cả `npm test` toàn bộ).
- [ ] **Bước 5: Commit** `feat: add workflow sketch routes and the quy-trinh draft kind`.

### Task 6: Xếp chỗ (`luongLayout.js`, thuần)

**Files:**
- Create: `app/web/lib/luongLayout.js`, `app/web/lib/luongLayout.test.js`

**Interfaces:**
- Produces: `layoutLuong(luong, { laneLabel = 112, cellW = 132, cellH = 74, gap = 16 } = {}) → { width, height, lanes: [{ id, y, h }], nodes: [{ id, x, y, w, h, col, row }], edges: [{ from, to, points: [[x,y]…], back: boolean, label? }] }`. Thuật toán theo spec mục 8; bước không tới được từ `start` đặt sau cột cuối theo thứ tự trong `steps`.

- [ ] **Bước 1: Viết test**: chuỗi thẳng 3 bước → `col` 0,1,2; rẽ nhánh hai nhánh gặp lại → điểm gặp có `col` lớn hơn cả hai nhánh; cạnh 4→3 → `back: true`, điểm giữa có `y` ở đáy làn nguồn; hai bước cùng làn cùng hạng → khác `col`; vòng 1→2→1 không có `start` hợp lệ → hàm trả về (test có timeout 1 s), đủ số `nodes`; 40 bước → không có hai node chồng hình chữ nhật.
- [ ] **Bước 2–4:** FAIL → viết → PASS.
- [ ] **Bước 5: Commit** `feat: lay out workflow swimlanes`.

### Task 7: Trạng thái tab (`luongView.js`, thuần)

**Files:**
- Create: `app/web/lib/luongView.js`, `app/web/lib/luongView.test.js`

**Interfaces:**
- Consumes: hình dạng NDJSON của Task 5.
- Produces:
  - `luongReducer(state, event)` với `LUONG_IDLE`; sự kiện: `start`, `step`, `reset`, `done`, `error` (từ luồng) và `select {id}`, `keep {id}`, `edit {id, patch}`, `drop {id}`, `undo` (từ người dùng). `keep` đổi `ai`/`unsourced` → `kept`; `edit` → `edited`; `drop` dùng cùng quy tắc nối của Task 2 (viết lại phía web, không import server).
  - `cardKey` của `web/lib/reader.js` được dùng lại cho phím (Enter, E/F2, Delete, mũi tên) — không viết bộ phím mới.
  - `pathSummary(luong) → { hours, missing, slowest: id|null }`: đường chính theo nhánh đầu của mỗi `decision`, ngày × 8.
  - `stepsText(luong) → string[]`: mỗi bước «Bước 3, Công chức được phân công, 3 giờ, đã giữ, tiếp theo Bước 4».
  - `canSubmit(state) → boolean`.
  - `citizenSteps(luong) → [{ title, note? }]`: bước của làn có `normText(name).toLowerCase()` chứa «một cửa».

- [ ] **Bước 1: Viết test**: `reset` sau 2 `step` → `steps.length === 0`; `keep` hết → `canSubmit` true; `pathSummary` của QT01 → `hours 8` (1+1+3+1+1+1, bỏ «theo hẹn»), `missing 1`, `slowest` là bước 3; `stepsText` đúng câu mẫu; `citizenSteps` trả bước 1 và 7.
- [ ] **Bước 2–4:** FAIL → viết → PASS.
- [ ] **Bước 5: Commit** `feat: track the review state of a sketched workflow`.

### Task 8: Giao diện tab «Quy trình»

**Files:**
- Create: `app/web/app/(so)/thiet-ke/WorkflowTab.js`, `WorkflowChart.js`, `WorkflowPanel.js`
- Modify: `app/web/app/(so)/thiet-ke/page.js` (tab thứ ba `quy-trinh`, cùng khoá «lưu nháp trước» như tab Quy tắc), `app/web/app/tokens.css` + `DESIGN.md` mục 3 (8 cặp `--lane-N` / `--lane-N-soft`, N = 0..7), `app/web/app/components.css`, `DESIGN.md` mục 5 (thành phần «Biểu đồ quy trình», bảng màu vai và luật «chỉ dùng trong biểu đồ quy trình»)
- Test: `app/web/lib/styles.test.js` phải vẫn PASS (so tên token DESIGN.md ↔ tokens.css)

**Interfaces:**
- Consumes: Task 5 (route), 6 (`layoutLuong`), 7 (reducer và hàm phụ); `apiStream`, `api` từ `web/lib/api.js`; ô kéo tệp theo mẫu `Drop` trong `DocReader.js` (chép bố cục, sửa cho nhiều tệp — hoặc tách `Drop` ra dùng chung nếu gọn hơn).
- Produces: `<WorkflowTab code={code} />`; `<WorkflowChart luong selected onSelect readOnly />` (dùng lại ở Task 9); hàm `downloadSvg(svgEl, name)`, `downloadPng(svgEl, name)` trong `WorkflowChart.js`.

- [ ] **Bước 1:** token + DESIGN.md trước, chạy `node --test web/lib/styles.test.js` → PASS.
- [ ] **Bước 2:** dựng theo mockup B-v2 và spec mục 7 (dải prompt + chip tệp với icon `Paperclip`, dòng riêng tư dưới ô kéo tệp khi `provider === 'anthropic'`, ghi «phác bằng mô hình trên máy» khi `provider === 'ollama'`; biểu đồ; bảng bên; danh sách lỗi; `<ol className="sr-only">` từ `stepsText`; nút Gửi duyệt mở theo `canSubmit`; sau duyệt: Tải SVG / Tải PNG và bảng gợi ý `citizenSteps` với nút «Đưa vào các bước của thủ tục» gọi setter `x:steps` của tab Thông tin).
- [ ] **Bước 3:** chạy app (`docker compose up -d`, đăng nhập `chuyen-vien-so`), phác bằng `app/test-fixtures/` tệp QT mẫu (tạo `qt-cap-ban-sao.docx` từ QT01 nếu chưa có, khai báo REUSE.toml như fixture khác), kiểm bằng mắt ở 1440px và 375px; chạy checklist `DESIGN.md` mục 8.
- [ ] **Bước 4:** `npm test && npm run lint` → PASS.
- [ ] **Bước 5: Commit** `feat: add the workflow tab to the workshop`.

### Task 9: Hàng duyệt của Lãnh đạo Sở

**Files:**
- Modify: `app/web/lib/approvals.js` (`DRAFT_KIND['quy-trinh'] = 'workflow'`, `draftTitle`, `GROUPS`/`KIND_LABEL` «Quy trình»), `app/web/lib/approvals.test.js`, `app/web/app/(so)/so/duyet/page.js` (nhánh `item.kind === 'workflow'`: `WorkflowChart readOnly` + bảng bên chỉ đọc lấy câu gốc qua `GET /api/designer/workflow/sources/:sha256`)

- [ ] **Bước 1: Test** `approvalItems` với một bản thảo `quy-trinh` → `kind 'workflow'`, tiêu đề «Quy trình của thủ tục 2.000908».
- [ ] **Bước 2–4:** FAIL → viết → PASS; kiểm bằng mắt: duyệt bằng tài khoản `lanh-dao-so` khác người soạn, trả về có lý do hiện lại ở tab của cán bộ.
- [ ] **Bước 5: Commit** `feat: review sketched workflows in the approval queue`.

### Task 10: E2E, đánh giá AI và tài liệu

**Files:**
- Modify: kịch bản e2e hiện có theo `scripts/e2e.sh` (một ca: tải fixture → phác với AI giả lập như e2e bộ đọc → giữ hết → gửi → duyệt → tải SVG)
- Create: `app/eval/workflow-sketch.mjs` (5 quy trình từ `hcm-3424.json` dựng thành văn bản dòng như `extractText` trả; đo % bước đúng tên, % vai đúng, % bước có câu gốc; chạy được với `LLM_PROVIDER=ollama` và với Claude; không chạy trong CI)
- Create: `docs/adr/0035-phac-quy-trinh.md`
- Modify: `docs/adr/0034-claude-mac-dinh.md` (một dòng ghi chú trỏ 0035), `README.md` (tính năng Xưởng, `SKETCH_MAX_CHARS` ở mục cấu hình, riêng tư, hạn chế đã biết), `CHANGELOG.md` `[Unreleased]`, `docs/architecture.md` (hai bảng mới), `docs/danh-gia-tro-ly.md` (kết quả đo)

- [ ] **Bước 1:** viết ca e2e, chạy `./scripts/e2e.sh` → PASS.
- [ ] **Bước 2:** chạy đánh giá ở cả hai nhà cung cấp, ghi số vào `docs/danh-gia-tro-ly.md`.
- [ ] **Bước 3:** viết tài liệu; ADR 0035 theo khuôn ADR 0034 (Bối cảnh, Quyết định, Phương án đã cân nhắc: React Flow + dagre, Mermaid; Hệ quả).
- [ ] **Bước 4:** `npm test && npm run lint`, `reuse lint`, `./scripts/smoke.sh` → PASS.
- [ ] **Bước 5: Commit** (mỗi loại một commit: `test: …`, `docs: …`), push nhánh, `gh pr create`, chờ CI xanh.
