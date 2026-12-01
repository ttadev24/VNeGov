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
# Hộp "Gửi câu hỏi cho cán bộ Sở": kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "Hỏi cán bộ" mở một hộp thoại duy nhất, trong đó có ô email và câu hỏi do AI tóm tắt để người dân sửa được; Sở nhận câu hỏi đó cùng nguyên văn các câu người dân đã hỏi trước.

**Architecture:** Một hàm thuần phía web chọn các lượt hỏi trước cho thẻ được bấm; `POST /public/questions/draft` nhờ `chat()` (mặc định là Claude, ADR 0034) viết một câu hỏi, trần 7 s, và luôn trả 200; một component `<dialog>` dùng chung gửi `POST /public/questions` kèm `context.history`; các màn của cán bộ hiện lịch sử đó.

**Tech Stack:** Next.js (app router, client component), Fastify, PostgREST qua `gw`, `node --test`, Playwright.

**Spec:** `docs/design/2026-11-17-hoi-can-bo-popup-design.md`

Nhánh: `feat/hoi-can-bo-popup` tách từ `main` **sau khi** nhánh ADR 0034 đã merge (`git worktree add ../VNeGov-hcb -b feat/hoi-can-bo-popup main`, rồi `cd ../VNeGov-hcb/app && npm ci`). Theo bộ nhớ dự án, mỗi task chỉ chạy `node --test <file>` của mình; bộ test đầy đủ, lint, docker và e2e chạy một lần ở task cuối.

## Global Constraints

- Không bao giờ gửi cho mô hình hay cho Sở: câu trả lời của trợ lý, ảnh, giá trị đọc được từ giấy, `reading.name`. Giấy tờ chỉ đi dưới dạng mã `reading.docType`; tên luôn lấy từ `paperCatalog` của máy chủ (`giay-to-khac` → "Giấy tờ khác", tờ khai → "Tờ khai …").
- Cửa sổ: tối đa 6 lượt hỏi trước của người dân, mỗi lượt cắt còn 500 ký tự; tối đa 10 mã giấy; câu hỏi trong hộp thoại từ 5 đến 1000 ký tự (CHECK của cơ sở dữ liệu, `app/sql/018_questions.sql:23`).
- Trần soạn phía máy chủ `DRAFT_TIMEOUT_MS = 7000`; trình duyệt chờ `DRAFT_WAIT_MS = 9000`.
- Tuyến soạn: `POST /public/questions/draft`, `rateLimit { max: 10, timeWindow: '1 minute' }`, `bodyLimit: 16384`. `bodyLimit` của `POST /public/questions` → `16384`.
- `context.history = { turns: string[], papers: string[], summarized?: true }`; bỏ hẳn khi cả `turns` và `papers` đều rỗng.
- Chữ trên giao diện (giữ nguyên văn): tiêu đề hộp thoại "Gửi câu hỏi cho cán bộ Sở"; nhãn ô "Câu hỏi gửi Sở"; đang chờ "Đang tóm tắt câu hỏi…"; đã tóm tắt "Tóm tắt từ N câu bạn đã hỏi. Hãy đọc và sửa nếu chưa đúng."; không tóm tắt được "Chưa tóm tắt được. Ô đang là câu cuối của bạn; các câu trước vẫn gửi kèm bên dưới."; nhóm gập "Gửi kèm nguyên văn N câu bạn đã hỏi", nút cho từng dòng "Bỏ"; dòng ảnh "Ảnh giấy tờ không gửi cho Sở. Sở chỉ biết bạn có: <tên, tên>." (không biết tên nào → "Ảnh giấy tờ không gửi cho Sở."); các nút "Huỷ", "Gửi cho Sở"; tiêu đề khối của cán bộ "Nguyên văn người dân hỏi", dòng của cán bộ "Câu hỏi do AI tóm tắt, người dân đã đọc lại trước khi gửi.", giấy của cán bộ "Người dân có ảnh: <tên, tên>". `NO_ID_NUMBERS`, `MAIL_NOTE`, "Email (không bắt buộc)" hiện có giữ nguyên.
- Sửa `DESIGN.md` trước mọi code giao diện (Task 4). Mọi tệp mới mang header Apache (CLAUDE.md §2). Nhật ký chỉ ghi lớp lỗi, không bao giờ ghi chữ.

## Review Focus

- Thẻ được bấm **không** phải thẻ mới nhất: cửa sổ dừng ở thẻ đó; câu hỏi sau nó không được lọt vào. Test của Task 4 `officerWindow stops at the card pressed`.
- Hội thoại dài đã đổi thủ tục, hoặc đã có một câu gửi Sở (kể cả sau khi tải lại trang): các lượt trước đó nằm ngoài. Test của Task 4 về đổi thủ tục và dấu đã gửi; Task 4 cũng kiểm dấu còn sau `readOfficerMarks()`.
- AI chậm hoặc ngừng (`LLM_PROVIDER=ollama` không có mô hình, Claude lỗi 5xx): hộp thoại vẫn phải gửi được trong khoảng 9 s; việc của Ollama phải rời `llmQueue`. Test của Task 2 `an aborted signal takes a waiting job out and cuts the fetch`; test của Task 3 `a model slower than the cap gives the last question, unsummarised`.
- Cán bộ đổi thủ tục không được làm mất lịch sử. Test của Task 1 `setService keeps context.history`.
- Người dân gõ số giấy tờ vào các lượt trước: mô hình chỉ thấy bản đã che, và câu nó trả cũng được che lại. Test của Task 3 `numbers are hidden on the way in and out`.

---

### Task 1: `context.history` ở máy chủ

**Files:**
- Create: `app/server/officerHistory.js`
- Modify: `app/server/questions.js:62-73` (`cleanContext`), `app/server/clarifySuggest.js:134` (`setService`), `app/server/routes/questions.js:90` (`bodyLimit`)
- Test: `app/server/officerHistory.test.js`, `app/server/questions.test.js`, `app/server/clarifySuggest.test.js`

**Interfaces:**
- Produces: `cleanHistory(raw: unknown): { turns: string[], papers: string[], summarized?: true } | null`: cắt khoảng trắng từng lượt, bỏ lượt rỗng hay không phải chuỗi, lượt quá 500 ký tự thì cắt chứ không bỏ (`slice(0, 500)` sau khi trim), giữ 6 lượt **cuối**, giữ các mã giấy mà `knownPaperCode(code)` đúng, bỏ trùng, lấy 10 mã đầu; chỉ giữ `summarized` khi `=== true`; trả `null` khi cả lượt lẫn giấy đều rỗng.
- Produces: `knownPaperCode(code: string): boolean`: đúng với mã trong `DOC_TYPES`, `GENERIC.code`, hoặc `${FORM_PREFIX}${c}` với `c` thuộc `FORM_CODES` (`app/server/paperCatalog.js`).
- Produces: `paperNames(codes: string[], catalog: {code,name}[]): string[]`: tên theo đúng thứ tự, mã lạ bị bỏ.
- Kết quả của `cleanContext(context, ruleSet)` có thêm `history` khi `cleanHistory(context.history)` khác null.

- [ ] **Step 1: Viết test hỏng** (`officerHistory.test.js`):
  - `cleanHistory keeps the last six turns, cut to 500, and known paper codes`: đầu vào 8 lượt `'c1'…'c8'` cùng `'  '` và `42` → `turns` là `['c3',…,'c8']`; một lượt 600 ký tự → dài 500; giấy `['can-cuoc','can-cuoc','giay-to-khac','x-unknown', `to-khai-${FORM_CODES[0]}`]` → `['can-cuoc','giay-to-khac', `to-khai-${FORM_CODES[0]}`]`; `summarized: 'yes'` → không có khoá; `summarized: true` → `true`.
  - `cleanHistory gives null for nothing usable`: `undefined`, `[]`, `{ turns: [], papers: ['nope'] }` → `null`.
  - `paperNames names from the catalogue only`: `paperNames(['giay-to-khac','zz','can-cuoc'], catalogOf([]))` → `['Giấy tờ khác', <tên trong DOC_TYPES của can-cuoc>]`.
  Trong `questions.test.js`: `cleanContext keeps a clean history`: `cleanContext({ history: { turns: ['Con tôi sinh 2025'], papers: ['can-cuoc'] } })` sâu bằng `{ history: { turns: ['Con tôi sinh 2025'], papers: ['can-cuoc'] } }`.
  Trong `clarifySuggest.test.js`: `setService keeps context.history`: một dòng có `context: { serviceCode: 'a', history: { turns: ['x y z'], papers: [] } }`; sau `setService`, `context.history` trong thân PATCH sâu bằng `{ turns: ['x y z'], papers: [] }`.
- [ ] **Step 2: Chạy** `cd app && node --test server/officerHistory.test.js server/questions.test.js server/clarifySuggest.test.js`. Mong đợi: FAIL (không thấy module / thiếu history).
- [ ] **Step 3: Cài đặt** `officerHistory.js`; gọi `cleanHistory` trong `cleanContext`. `setService` vốn đưa `row.context` qua `cleanContext`, nên sẽ qua khi `cleanContext` giữ `history`: xác nhận điều đó, không đổi gì khác ở đó. Đặt `bodyLimit: 16384` cho `POST /public/questions`.
- [ ] **Step 4: Chạy** lại lệnh trên. Mong đợi: PASS.
- [ ] **Step 5: Commit** `git add app/server/officerHistory.js app/server/officerHistory.test.js app/server/questions.js app/server/questions.test.js app/server/clarifySuggest.test.js app/server/routes/questions.js && git commit -m "feat: keep the citizen's earlier questions in a question's context"`

### Task 2: `chat()` / `localChat()` huỷ được

**Files:**
- Modify: `app/server/agent.js` (`localChat`, `post`, `chat`)
- Test: `app/server/agent.test.js`

**Interfaces:**
- Produces: `chat(messages, tools, options)` và `localChat(messages, tools, options)` nhận `options.signal: AbortSignal`. `localChat` đưa `{ signal }` cho `enqueue` (`createQueue` trong `llmQueue.js` đã hỗ trợ) và `post` dùng `AbortSignal.any([AbortSignal.timeout(60_000), signal])` khi có signal. Đường Claude của `chat` bỏ qua signal (đã có giới hạn 20 s riêng); đường dự phòng Ollama của nó nhận signal.

- [ ] **Step 1: Viết test hỏng** `an aborted signal takes a waiting job out and cuts the fetch`: giả `fetch` chờ trên `opts.signal` và từ chối với `AbortError` khi bị huỷ; `const c = new AbortController(); const p = agent.localChat([{ role: 'user', content: 'x' }], undefined, { signal: c.signal }); c.abort();` → `await assert.rejects(p, { name: 'AbortError' })`, và hàm giả thấy `opts.signal.aborted === true`. Trường hợp thứ hai: một signal đã huỷ sẵn thì từ chối ngay mà không gọi `fetch`.
- [ ] **Step 2: Chạy** `cd app && node --test server/agent.test.js`. Mong đợi: FAIL.
- [ ] **Step 3: Cài đặt** như mục Interfaces; giữ nguyên cách xử lý `temperature`/`seed`.
- [ ] **Step 4: Chạy** lại. Mong đợi: PASS.
- [ ] **Step 5: Commit** `git commit -am "feat: let a caller cancel a local model call and its place in the queue"`

### Task 3: Tuyến soạn câu hỏi và `askedBefore` cho cán bộ

**Files:**
- Create: `app/server/officerDraft.js`
- Modify: `app/server/routes/questions.js` (tuyến mới; chi tiết của cán bộ `GET /api/questions/:id` ở `:180-195`)
- Test: `app/server/officerDraft.test.js`, `app/server/routes/questions.test.js`, `app/server/routes/staffQuestions.test.js`

**Interfaces:**
- Consumes: `cleanHistory`, `paperNames` (Task 1); `chat(…, { signal })` (Task 2); `redact` (`redact.js`); `toolArgs` (`agent.js`); `catalogOf` (`paperCatalog.js`).
- Produces: `export const DRAFT_TIMEOUT_MS = 7000`; `export function draftBody(body): { question: string, turns: string[], papers: string[] }`: ném `HttpError(400, 'Câu hỏi chưa đúng dạng')` trừ khi `question` là chuỗi dài 1–500 ký tự sau trim, `turns` là mảng tối đa 6 chuỗi, mỗi chuỗi tối đa 500, `papers` là mảng tối đa 10 chuỗi khớp `/^[\w-]{1,60}$/` (thiếu mảng thì coi là `[]`); `export async function draftQuestion({ question, turns, papers, catalog, chat, log, timeoutMs = DRAFT_TIMEOUT_MS }): Promise<{ question: string, summarized: boolean, paperNames: string[] }>`: không bao giờ ném.
- Produces (cán bộ): `GET /api/questions/:id` có thêm `askedBefore: { turns: string[], papers: string[], summarized: boolean } | null`, trong đó `papers` đã là tên (qua `paperNames(row.context.history.papers, catalogOf(services))`, đọc services như `routes/papers.js:68`; không đọc được services → `catalogOf([])`).
- Route: `POST /public/questions/draft` với các giới hạn ở Global Constraints; `questionRoutes` lấy `chat = agentChat` và `catalog` từ options (như `paperRoutes`).

Cách `draftQuestion` làm việc: names = `paperNames(papers, catalog)`; khi `turns` rỗng và names rỗng → `{ question, summarized: false, paperNames: [] }`, không gọi mô hình. Ngược lại gọi `chat` một lần với `signal: AbortSignal.timeout(timeoutMs)`, chạy đua với chính signal đó để Claude không giữ quá trần; công cụ `tom_tat_cau_hoi` với `{ question: { type: 'string', maxLength: 1000 } }` bắt buộc; system prompt bằng tiếng Việt theo các quy tắc của spec §5.2 (một câu hỏi bằng giọng người dân, xưng "tôi"; chỉ giữ những gì liên quan tới câu cuối; không thêm điều người dân chưa nói; không trả lời; không ghi số giấy tờ / điện thoại / email; nêu các giấy được đưa nếu liên quan; dòng chống chèn lệnh của `clarifySuggest.js:76`; "Luôn trả lời bằng cách gọi công cụ tom_tat_cau_hoi đúng một lần."). Nội dung user: `redact` của `Các câu trước:\n- …\n\nCâu cuối: …\n\nGiấy người dân có: …`. Kết quả: `redact(args.question).trim()`, dài 5–1000 ký tự, không thì dùng đường dự phòng. Mọi lỗi → `log.warn({ errName }, 'officer draft not summarised')` và `{ question, summarized: false, paperNames: names }`.

- [ ] **Step 1: Viết test hỏng** (`officerDraft.test.js`, `chat` giả):
  - `one question and no paper needs no model`: không gọi chat; kết quả `{ question: 'Đăng ký khai sinh cần gì?', summarized: false, paperNames: [] }`.
  - `earlier turns and papers give the model's question`: hàm giả trả lời gọi công cụ `tom_tat_cau_hoi` `{ question: 'Con tôi sinh 2025, cần giấy gì?' }` → `summarized: true`; `paperNames` là `['Giấy tờ khác']` cho `['giay-to-khac']`; tin user có `'Giấy tờ khác'` và không bao giờ có thứ giống `reading.name` (đầu vào không nhận thứ đó).
  - `numbers are hidden on the way in and out`: lượt `'CCCD 079123456789'` → tin user gửi đi không có `079123456789`; hàm giả trả `'Số 0901234567 của tôi'` → câu trả về không có `0901234567`.
  - `a model slower than the cap gives the last question, unsummarised`: chat giả trả sau 200 ms, `timeoutMs: 50` → `summarized: false`, `question` bằng đầu vào, xong trong < 150 ms; và hàm giả nhận một `options.signal` đã bị huỷ.
  - `a wrong tool call or a too-short output falls back`: hàm giả chỉ trả chữ / `{ question: 'abc' }` → `summarized: false`.
  - `draftBody refuses a bad body`: `{ question: '' }`, `{ question: 'x', turns: Array(7).fill('a') }`, `{ question: 'x', papers: ['../x'] }` → ném 400.
  Trong `routes/questions.test.js`: `the draft route answers 200 with the fallback when the model fails` (chat được đưa vào thì ném lỗi); `the draft route is limited to 10 a minute` (lần thứ 11 → 429). Trong `staffQuestions.test.js`: `the detail shows the citizen's earlier words with paper names` → `askedBefore` là `{ turns: ['…'], papers: ['Giấy tờ khác'], summarized: true }`; một dòng không có lịch sử → `askedBefore: null`.
- [ ] **Step 2: Chạy** `cd app && node --test server/officerDraft.test.js server/routes/questions.test.js server/routes/staffQuestions.test.js`. Mong đợi: FAIL.
- [ ] **Step 3: Cài đặt** `officerDraft.js` và hai thay đổi ở route; kiểm `app/server/index.js` có đưa `chat` và `catalog` cho `questionRoutes` (chưa có thì thêm vào options).
- [ ] **Step 4: Chạy** lại. Mong đợi: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: draft one question for the Sở from the citizen's recent turns"` (thêm các tệp mới một cách tường minh).

### Task 4: DESIGN.md, rồi hàm phía web

**Files:**
- Modify: `DESIGN.md:85-86,277,280,294` và mục 5 (component mới "Hộp gửi câu hỏi cho cán bộ" `.officer-dialog`, gạch đầu dòng Chữ lớn), `app/web/lib/intent.js` (dấu đã gửi), `app/web/lib/askParam.js` (hằng chữ)
- Create: `app/web/lib/officerDraft.js`
- Test: `app/web/lib/officerDraft.test.js`

**Interfaces:**
- Produces (`officerDraft.js`): `export const DRAFT_WAIT_MS = 9000`; `export function officerWindow(messages, { at, question, marks }): { turns: string[], papers: string[] }`; `export function draftNote({ summarized, failed, count }): string` (câu đã tóm tắt / không tóm tắt được, `''` khi không thuộc trường hợp nào); `export function historyOf({ turns, papers, summarized }): object | undefined` (`undefined` khi cả hai danh sách rỗng; `summarized: true` chỉ khi đúng); `export function papersLine(names: string[] | null): string`.
- Produces (`intent.js`): `export const readOfficerMarks = () => number[]`, `export const saveOfficerMarks = (ids: number[]) => void` (khoá sessionStorage `officer-marks`, bỏ giá trị không phải số nguyên); `clearChat()` cũng xoá `officer-marks`.
- Produces (`askParam.js`): `OFFICER_DIALOG_TITLE`, `OFFICER_SUMMARY_BUSY` giữ chữ ở Global Constraints.

Quy tắc của `officerWindow` (spec §5.1): xét các tin có `id <= at` (`at` không có → tất cả); thủ tục hiện tại = `result.serviceCode ?? reply.serviceCode` của tin bot cuối cùng trong khoảng đó có giá trị này; đi ngược từ cuối và dừng ở (a) một tin bot có thủ tục khác thủ tục hiện tại, (b) một tin có id nằm trong `marks`, (c) khi đã đủ 6 lượt. Lấy các tin `role === 'user' && !m.choice && m.text.trim()` (cắt 500) và, từ các tin `kind === 'papers'`, `items.filter(i => i.state === 'paper').map(i => i.reading.docType)` (bỏ trùng, lấy 10 mã đầu). Bỏ lượt mới nhất đã lấy khi chữ đã trim của nó bằng `question.trim()`. Trả các lượt theo thứ tự cũ trước.

- [ ] **Step 1:** Sửa `DESIGN.md` theo spec §5.3/§5.6: các dòng hành trình 85–86 (hộp thoại, tóm tắt, ô email nằm trong đó), 277/280/294 (thẻ không còn ô email; "Hỏi cán bộ" mở hộp thoại), mục component mới kèm sơ đồ ASCII, kích thước (điện thoại: hết chiều ngang trừ lề 16px; từ 640px: tối đa 560px, ở giữa; `--surface`, `--line`, `--r`, `--shadow`), quy tắc focus, Chữ lớn (toàn màn hình, chữ 20px, nút 64px, nút Back đóng hộp thoại).
- [ ] **Step 2: Viết test hỏng** (`officerDraft.test.js`):
  - `officerWindow takes the citizen's words since the procedure changed`: các tin user'kết hôn?' / bot{result.serviceCode:'A'} / user'Khai sinh cần gì?' / bot{result.serviceCode:'B'} / user'Con tôi sinh 2025' / bot{result.kind:'no-basis'} / user'Vậy cha là ai?'; `officerWindow(m, { question: 'Vậy cha là ai?', marks: [] })` → `turns: ['Khai sinh cần gì?', 'Con tôi sinh 2025']`.
  - `officerWindow stops at the card pressed`: cùng danh sách, `at` = id của tin bot sau 'Con tôi sinh 2025', `question: 'Con tôi sinh 2025'` → `turns: ['Khai sinh cần gì?']`.
  - `officerWindow stops at a question already sent`: `marks` có id của tin bot sau 'Khai sinh cần gì?' → chỉ còn `['Con tôi sinh 2025']`.
  - `officerWindow keeps six turns, skips choices and photo-only turns, takes paper codes`: 8 lượt user + một `{choice:true}` + `{text:'', files:[…]}` + một lượt giấy với items `[{state:'paper', reading:{docType:'can-cuoc', name:'Nguyễn Văn A'}}, {state:'failed'}]` → 6 lượt, `papers: ['can-cuoc']`, và `JSON.stringify(result)` không chứa `'Nguyễn Văn A'`.
  - `historyOf leaves out empty history`; `draftNote` trả đúng hai câu chữ ở trên với N đã điền; `papersLine([])`/`papersLine(null)` → `'Ảnh giấy tờ không gửi cho Sở.'`; `papersLine(['Căn cước'])` → `'Ảnh giấy tờ không gửi cho Sở. Sở chỉ biết bạn có: Căn cước.'`.
  - `officer marks survive a reload`: với một `globalThis.sessionStorage` giả, `saveOfficerMarks([3, 'x', 7])` rồi `readOfficerMarks()` → `[3, 7]`; `clearChat()` → `[]`.
- [ ] **Step 3: Chạy** `cd app && node --test web/lib/officerDraft.test.js`. Mong đợi: FAIL.
- [ ] **Step 4: Cài đặt** `officerDraft.js`, phần thêm vào `intent.js` và `askParam.js`.
- [ ] **Step 5: Chạy** lại. Mong đợi: PASS.
- [ ] **Step 6: Commit** `git commit -m "feat: pick the citizen's recent words for a question to the Sở"` (thêm DESIGN.md và các tệp mới).

### Task 5: Hộp thoại trong Hỏi đáp

**Files:**
- Create: `app/web/components/answer/OfficerDialog.js`, `app/web/components/answer/officerScope.js`
- Modify: `app/web/components/answer/OfficerAsk.js`, `app/web/components/ask/Composer.js`, `app/web/lib/officerBox.js` (chỉ khi sự kiện `send`/`failed` không còn ai dùng: bỏ chúng và test của chúng), `app/web/app/(main)/hoi-dap/page.js` (provider, lớp bọc `reply(m)`, dấu đã gửi), `app/web/app/screens/ask.css`

**Interfaces:**
- Consumes: các hàm của Task 4; `POST /public/questions/draft` → `{ question, summarized, paperNames }`; `questionBody` (mở rộng: `questionBody(question, context, email)` giữ nguyên, nơi gọi đặt `history` vào `context`).
- Produces (`officerScope.js`): `OfficerPage = createContext(null)` với giá trị `{ messages, marks, markSent(atId: number) }`; `OfficerTurn = createContext(null)` với giá trị `{ at: number }`; `useOfficerScope(): { messages: [], marks: [], markSent: () => {}, at: undefined }` gộp cả hai, có giá trị mặc định an toàn (trang không có provider vẫn chạy, lịch sử rỗng).
- Produces (`OfficerDialog.js`): `export default function OfficerDialog({ open, lastQuestion, context, at, onClose, onSent })`: `onSent(code: string)`; mở bằng `showModal()` khi `open` thành true; tự giữ trạng thái soạn (`loading | ready | fallback`), ô chữ, chỉ số các lượt đã bỏ, email, trạng thái gửi.
- `OfficerAsk` giữ nguyên props và kết quả `OfficerSent`; nút nay mở `OfficerDialog`; `OfficerEmail` vẫn export (dùng bên trong hộp thoại). `Composer` thay ô email và việc gửi thẳng bằng chính hộp thoại đó (`lastQuestion` = chữ đang gõ, `at` = id của tin cuối, `context: {}`), và khi `onSent(code)` thì phát `officerStep(s, { type: 'sent', question: typed, code })`.
- `page.js`: giữ `marks` (`useState(readOfficerMarks)`, lưu bằng `saveOfficerMarks` khi đổi), `markSent(at)` thêm `at` vào; bọc hội thoại và phần vẽ `LargeAsk` trong `<OfficerPage.Provider>`; kết quả của `reply(m)` được bọc trong `<OfficerTurn.Provider value={{ at: m.id }}>`.

Cách hộp thoại làm việc (spec §5.3, mọi chữ lấy từ Global Constraints): khi mở, tính `officerWindow`, rồi gọi `POST /public/questions/draft` với một `AbortController` bị huỷ ở `DRAFT_WAIT_MS` hoặc khi đóng; ô chữ (`maxLength` 1000, hiện số ký tự từ 900) bị khoá kèm `aria-busy` khi đang chờ; kết quả hoặc đường dự phòng điền vào ô; nhóm gập liệt kê các lượt với nút "Bỏ"; dòng ảnh chỉ có khi `papers.length`; khối email chỉ có khi `useMailOn()`; "Gửi cho Sở" bị khoá khi đang chờ, đang gửi, hoặc khi `officerAskProblem(text)`; gửi → `POST /public/questions` với `context: { ...context, ...(h && { history: h }) }`, trong đó `h = historyOf({ turns: kept, papers, summarized })`; thành công → `rememberCode`, `markSent(at ?? lastId)`, đóng, `onSent(code)`, focus chuyển tới dòng `OfficerSent` (cho nó `tabIndex={-1}` và focus trong một effect); thất bại → hộp vẫn mở kèm lỗi (`role="alert"`) và câu mời thử lại khi mã trạng thái khác 400. Esc / "Huỷ" / ✕ đóng hộp trừ khi đang gửi; focus về lại nút đã mở hộp.

- [ ] **Step 1:** Cài đặt `officerScope.js`, `OfficerDialog.js`, các thay đổi ở `OfficerAsk`, `Composer`, `page.js` và CSS `.officer-dialog` trong `ask.css` (chỉ dùng token; `::backdrop` tối đi; điện thoại hết chiều ngang trừ 16px; `@media (min-width: 640px)` `max-width: 560px`). Bỏ các luật `.officer-mail` không còn áp cho thẻ.
- [ ] **Step 2: Chạy** `cd app && npm run lint`. Mong đợi: không lỗi (web không được import server).
- [ ] **Step 3: Kiểm bằng tay** trên stack dev (`docker compose up -d`, mở `http://localhost:8000/hoi-dap`): hỏi 3 câu liên quan, bấm "Hỏi cán bộ" ở thẻ cuối → hộp thoại hiện dòng đang chờ, rồi câu tóm tắt hoặc đường dự phòng; không thẻ nào còn ô email; Esc đóng hộp và focus quay về; gửi xong thì thẻ hiện mã. Ghi lại điều đã thấy vào báo cáo của task.
- [ ] **Step 4: Commit** `git commit -m "feat: open one dialog for Hỏi cán bộ with a summarised question and the e-mail box"`

### Task 6: Chữ lớn

**Files:**
- Modify: `app/web/components/large/LargeAsk.js:38-80`, `app/web/app/screens/large.css`

**Interfaces:**
- Consumes: `OfficerDialog`, `OfficerPage` (Task 5). Thêm vào giá trị của `OfficerPage` `dialog: { closeFn: (() => void) | null, setCloseFn(fn) }`; `OfficerDialog` đăng ký hàm đóng của mình khi đang mở.

- [ ] **Step 1:** Trong `LargeAsk`, cộng `dialog.closeFn ? 1 : 0` vào độ sâu đưa cho `useStepHistory` và, trong hàm xử lý Back của nó, gọi `dialog.closeFn()` trước khi có. `CallScreen` giữ ô chữ của mình; `OfficerAsk` của nó dùng chữ đó làm `lastQuestion`.
- [ ] **Step 2:** `large.css`: `.large-text .officer-dialog` toàn màn hình (`width: 100%; height: 100%; max-width: none`), chữ 20px, nút `min-height: 64px`; bỏ các luật `.officer-mail` của thẻ không còn áp dụng.
- [ ] **Step 3: Kiểm bằng tay** ở 360px trong Chữ lớn: mở hộp thoại từ màn chưa có căn cứ, bấm Back của trình duyệt → hộp thoại đóng và vẫn ở bước đó.
- [ ] **Step 4: Commit** `git commit -m "feat: show the Hỏi cán bộ dialog full screen in Chữ lớn"`

### Task 7: Các màn của cán bộ

**Files:**
- Create: `app/web/components/so/AskedBefore.js`
- Modify: `app/web/app/(so)/so/hang-viec/ClassifyPane.js:70`, `Compose.js:228`, `ClarifyPane.js:239`

**Interfaces:**
- Consumes: `askedBefore` từ `GET /api/questions/:id` (Task 3). Xác nhận `row`/`detail` của từng màn chính là kết quả đó; màn nào vẽ một dòng của danh sách thì đọc từ chi tiết màn đó đã tải.
- Produces: `export default function AskedBefore({ askedBefore })`: `null` khi không có; ngược lại là một `section` có tiêu đề "Nguyên văn người dân hỏi" (`h3`), dòng đã tóm tắt khi `summarized`, danh sách có thứ tự các lượt, rồi "Người dân có ảnh: …" khi `papers.length`. Dùng kiểu `so-note` / token của khu cán bộ hiện có.

- [ ] **Step 1:** Cài đặt và đặt ngay sau mỗi dòng "Lý do chuyển lên".
- [ ] **Step 2: Chạy** `cd app && npm run lint`. Mong đợi: pass.
- [ ] **Step 3: Commit** `git commit -m "feat: show officers the citizen's own earlier words"`

### Task 8: E2E, CHANGELOG, gate

**Files:**
- Modify: `e2e/hoi-dap.spec.mjs:49,88,155,178-221`, `CHANGELOG.md`, `docs/design/2026-11-17-hoi-can-bo-popup-design.md` (trạng thái → đã duyệt / đã làm), `README.md` chỉ khi nó tả ô email của Hỏi cán bộ (grep "Email (không bắt buộc)").

- [ ] **Step 1:** Sửa các cú bấm trong e2e: sau khi bấm "Hỏi cán bộ", `const dialog = page.getByRole('dialog', { name: 'Gửi câu hỏi cho cán bộ Sở' })`, chờ `dialog.getByRole('textbox', { name: 'Câu hỏi gửi Sở' })` mở khoá, bấm `dialog.getByRole('button', { name: 'Gửi cho Sở' })`, rồi các kiểm tra `'Đã gửi cho Sở'` hiện có. Kiểm tra `publicApi(...).question === question` vẫn đúng khi câu không được tóm tắt (một câu hỏi, như trong các test này).
- [ ] **Step 2:** Thêm `test('Hỏi cán bộ after three questions sends a summary or the last question, with the earlier words attached')`: hỏi ba câu liên quan (giả mô hình như các mock sẵn có của spec), bấm "Hỏi cán bộ" ở thẻ cuối, chờ câu đã tóm tắt hoặc câu dự phòng, gửi, rồi `publicApi` mã đó và kiểm `question.length >= 5`; thêm `test('the dialog closes on Escape and gives focus back to Hỏi cán bộ')`; và kiểm không có `label` "Email (không bắt buộc)" nào ngoài hộp thoại.
- [ ] **Step 3:** `CHANGELOG.md` `[Unreleased]` → `### Đã đổi`: "«Hỏi cán bộ» mở một hộp thoại: một ô email duy nhất, câu hỏi do AI tóm tắt từ các câu vừa hỏi để người dân đọc và sửa, kèm nguyên văn cho cán bộ; ảnh giấy tờ không gửi cho Sở."
- [ ] **Step 4: Chạy gate:** `cd app && npm test && npm run lint`; `uvx reuse lint`; `./scripts/smoke.sh`; `./scripts/e2e.sh`; `./scripts/e2e-browser.sh` (Playwright). Mong đợi: tất cả qua; lỗi nào cũng ghi lại nguyên văn.
- [ ] **Step 5: Commit** `git commit -m "test: drive Hỏi cán bộ through the dialog"` (tài liệu trong cùng commit hoặc một commit `docs:`). Chỉ push / mở PR khi người dùng đồng ý.
