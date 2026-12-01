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
# Xưởng thủ tục PR 3: «Phác thủ tục» ở bước ①, kế hoạch

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ở bước ① cán bộ nhập mã, thả tối đa 5 tệp có nhãn, bấm «Phác thủ tục»; Tra mã, đọc tờ khai, phác quy trình và đề xuất quy tắc chạy bằng các đường máy chủ đã có, mỗi việc một dòng tiến độ, và các bước được AI điền chuyển sang `review`.

**Architecture:** Bước ① (`StartStep.js`, mới) giữ tệp và nhãn; `page.js` điều phối: tra mã, lưu ngay, rồi đưa một «lệnh» `start = { id, … }` cho `DocReader`, `WorkflowTab`, `RulesTab`. Mỗi phần chạy luồng sẵn có của nó đúng một lần cho mỗi `id` và báo `onJob(job)` về. Logic thuần (nhãn, chọn Điều, dòng tiến độ, trạng thái `review`) ở `web/lib/sketchStart.js`. Không đổi máy chủ.

**Tech Stack:** Next.js (React `'use client'`), `@phosphor-icons/react` (đã có), `node:test`, Playwright.

**Spec:** `docs/design/2026-11-22-xuong-pr3-design.md` (thiết kế PR 3), thiết kế cha `docs/design/2026-11-20-xuong-thu-tuc-design.md` mục 5.3.

**Nhánh:** `feat/xuong-phac-thu-tuc`, tạo từ `feat/xuong-bieu-do` (PR #129 và #130 chưa merge). Khi #130 merge, rebase lên `main` rồi mới đổi đích PR.

## Global Constraints

- Mọi tệp mới có header Apache-2.0 đầy đủ theo CLAUDE.md mục 2, không có dòng mô tả tệp sau header; không viết chuỗi SPDX ngoài header.
- `web/` và `server/` không import nhau (`npm run lint`). Không thêm thư viện, không thêm đường máy chủ.
- **Task có giao diện (1, 6) gọi skill `taste-skill` trước khi viết code giao diện** (yêu cầu của người dùng). `DESIGN.md` thắng khi hai bên khác nhau: chỉ dùng token, kiểu chữ và thành phần của DESIGN.md, không thêm phông, gradient hay thư viện chuyển động. Sửa DESIGN.md trước code (Task 1).
- Nhãn tệp, nguyên văn: `to-khai` «Mẫu tờ khai», `quy-trinh` «Quy trình nội bộ», `quyet-dinh` «Quyết định công bố». Tối đa 5 tệp, mỗi tệp ≤ 10 MB, PDF hoặc `.docx`, kiểm bằng `docType` và `fileLooksLike` của `web/lib/reader.js`. Tối đa một tệp `to-khai`.
- Bốn việc, theo thứ tự hiển thị: `thong-tin` «Thông tin chung và giấy tờ», `to-khai` «Tờ khai», `quy-trinh` «Quy trình», `quy-tac` «Quy tắc». Trạng thái việc: `idle | wait | busy | done | empty | error | blocked`.
- Câu chữ cố định: «Mã chưa có trong ảnh chụp đi kèm: điền tay ở bước Thông tin»; «Cần tên thủ tục và nơi nộp hồ sơ ở bước Thông tin để AI phác phần này»; «Không có tệp mẫu tờ khai»; «Không có tài liệu quy trình»; «Căn cứ pháp lý chưa có Điều nào đang có hiệu lực trong kho điều luật»; «Chờ bạn chọn ở thanh dưới»; câu yêu cầu phác mặc định `Tạo quy trình giải quyết thủ tục ${tên thủ tục}`; nút «Phác thủ tục», «Phác tiếp phần còn thiếu», «Thử lại»; câu thêm ở hộp hỏi khi rời Xưởng «Còn việc AI đang chạy».
- Đề xuất quy tắc: chỉ Điều có `status === 'ok'` trong `citations` của lần tra mã, nằm trong `legislation` của bản nháp, tối đa 3, giữ thứ tự `legislation`; gọi lần lượt.
- Phác không bao giờ tự áp dụng thẻ tờ khai, đề xuất quy tắc hay bước quy trình; cán bộ vẫn phải bấm như hiện nay.
- Commit `<type>: <description>` tiếng Anh, mỗi commit một thay đổi; tác giả `toilact <dochithanh268@gmail.com>`; không `Co-authored-by`, không dấu vết công cụ AI. Thay đổi người dùng thấy ghi CHANGELOG `[Unreleased]` ở Task 8.
- Mỗi task chạy test của phần mình (`cd app && node --test <file>`, Playwright: `./scripts/e2e-browser.sh xuong.spec.mjs`). Task 8 chạy đủ: `cd app && npm test && npm run lint`, `uvx --from 'reuse[charset-normalizer]==5.1.1' reuse lint`, `./scripts/smoke.sh`, `./scripts/e2e.sh`, `./scripts/e2e-browser.sh`. Môi trường local: xem memory `local-e2e-env` (Keycloak realm, Ollama trên máy).

## Review Focus

1. **Bấm «Phác thủ tục» hai lần, hoặc «Thử lại» khi việc đang chạy**: không có hai lần đọc/phác song song cho cùng việc. Nút bị khoá khi việc đó `busy`; phần con chạy đúng một lần cho mỗi `id`. Test ở Task 2 (`canStart`) và Task 3/4/5 (cùng `id` dựng lại không chạy lại).
2. **Phần con chưa tải xong dữ liệu khi lệnh tới** (`RulesTab`, `WorkflowTab` vừa được dựng sau lần lưu đầu, còn `loading`): lệnh chờ tới khi `ready`, không bị mất. Test ở Task 4 và 5.
3. **Đổi mã thủ tục sau khi đã phác** (các phần con dựng lại theo `key={identifier}`): lệnh cũ không chạy cho mã mới; các dòng tiến độ về `idle`. Test ở Task 7 (thêm một bước vào test đầu: sau khi phác, đổi mã thì bốn dòng về «chưa chạy»).
4. **Một việc lỗi giữa chừng** (stream bị ngắt, 503 hệ thống bận): dòng đó `error` kèm «Thử lại», các dòng khác không đổi. Test ở Task 7 (e2e lỗi `…/suggest`) và Task 2 (`jobLines`).
5. **Thả 6 tệp, tệp đổi đuôi, hai tệp cùng tên «tờ khai»**: chỉ giữ 5, tệp giả bị từ chối với câu của `NOT_REAL`, tệp thứ hai về nhãn gợi ý kèm câu báo. Test ở Task 2 (`relabel`) và Task 6.

---

### Task 1: DESIGN.md và trạng thái `review` của thanh bước

**Files:**
- Modify: `DESIGN.md` (mục «Xưởng steps», đoạn «Bắt đầu»)
- Modify: `app/web/app/(so)/thiet-ke/StepBar.js`, `app/web/app/screens/xuong.css` (nếu `.n[data-state=review]` chưa có kiểu)

**Interfaces:**
- Produces: `StepBar` nhận `states[id] ∈ todo | review | done | warn`.

- [ ] **Step 1:** Gọi `taste-skill`; đọc DESIGN.md mục «Xưởng step bar» và «Xưởng steps».
- [ ] **Step 2:** Sửa DESIGN.md, đoạn «Bắt đầu»: mỗi tệp đã thả là một dòng (tên tệp, `<select>` «Loại tài liệu» 44px, 64px ở Chữ lớn, nút bỏ tệp «Bỏ tệp <tên>»); ở 375px dòng xuống hai hàng (tên trên; nhãn và nút bỏ dưới); câu báo khi đổi tệp «Mẫu tờ khai» là `role="status"`; bốn dòng tiến độ theo thứ tự ở Global Constraints, mỗi dòng có biểu tượng + chữ cho từng trạng thái (`busy` dùng chữ «Đang chạy…», không chỉ vòng quay), `error` có nút phụ «Thử lại», `blocked` có nút phụ «Sang bước Thông tin»; nút «Phác tiếp phần còn thiếu» là nút phụ, chỉ hiện khi còn việc `blocked` và bản nháp đã lưu.
- [ ] **Step 3:** `StepBar`: thêm `review` vào `WORDS` («AI đã điền, cần bạn rà») và `Mark` vẽ `Sparkle` cho `review`; màu theo bảng DESIGN.md (`--info-soft` nền, `--info` chữ).
- [ ] **Step 4:** Chạy `cd app && npm run lint` → sạch. Mở `/thiet-ke` kiểm mắt không cần: trạng thái `review` chưa được dùng tới Task 6.
- [ ] **Step 5:** Commit `docs: describe the file labels and job lines of step 1` (DESIGN.md) và `feat: draw the review state on the workshop step bar` (StepBar, CSS).

### Task 2: Logic thuần của bước ①

**Files:**
- Create: `app/web/lib/sketchStart.js`, `app/web/lib/sketchStart.test.js`

**Interfaces:**
- Produces:
  - `LABELS: { id: 'to-khai'|'quy-trinh'|'quyet-dinh', text: string }[]` (thứ tự như Global Constraints)
  - `guessLabel(name: string) -> label id`
  - `relabel(files: { name: string, label: string }[], i: number, label: string) -> { files, moved: string | null }` (`moved` là tên tệp bị chuyển khỏi `to-khai`)
  - `sketchArticles(citations: { id: string, status: string }[], legislation: string[], max = 3) -> string[]`
  - `JOBS: { id: 'thong-tin'|'to-khai'|'quy-trinh'|'quy-tac', label: string }[]`
  - `JOB_STEPS = { 'thong-tin': ['thong-tin', 'giay-to'], 'to-khai': ['giay-to'], 'quy-trinh': ['quy-trinh'], 'quy-tac': ['quy-tac'] }`
  - `jobLines(jobs: Record<jobId, { status: string, text?: string }>) -> { id, label, status, text }[]` (việc thiếu là `idle`)
  - `canStart(jobs, id) -> boolean` (sai khi `busy` hoặc `wait`)
  - `withReview(states: Record<stepId, string>, filled: Set<stepId>, seen: Set<stepId>) -> Record<stepId, string>`

- [ ] **Step 1: Viết test hỏng**

```js
test('guessLabel reads the file name without accents or case', () => {
  assert.equal(guessLabel('To-khai mau.docx'), 'to-khai')
  assert.equal(guessLabel('Mẫu đơn.pdf'), 'to-khai')
  assert.equal(guessLabel('QT-cap-ban-sao.docx'), 'quy-trinh')
  assert.equal(guessLabel('Quy trình nội bộ.pdf'), 'quy-trinh')
  assert.equal(guessLabel('QD-1234-UBND.pdf'), 'quyet-dinh')
})
test('relabel keeps one form and moves the older one back to its guess', () => {
  const files = [{ name: 'to-khai-a.docx', label: 'to-khai' }, { name: 'b.pdf', label: 'quyet-dinh' }]
  const r = relabel(files, 1, 'to-khai')
  assert.deepEqual(r.files.map((f) => f.label), ['quyet-dinh', 'to-khai']) // 'to-khai-a' guesses to-khai, so it falls to quyet-dinh, never stays a second form
  assert.equal(r.moved, 'to-khai-a.docx')
  assert.equal(relabel(files, 1, 'quy-trinh').moved, null)
})
test('sketchArticles keeps articles in force, in the legislation order, at most three', () => {
  const c = [{ id: 'a', status: 'ok' }, { id: 'b', status: 'pending' }, { id: 'c', status: 'ok' }, { id: 'd', status: 'missing' }, { id: 'e', status: 'ok' }, { id: 'f', status: 'ok' }, { id: 'g', status: 'replaced' }, { id: 'h', status: 'expired' }]
  assert.deepEqual(sketchArticles(c, ['f', 'a', 'b', 'c', 'd', 'e', 'g', 'h']), ['f', 'a', 'c'])
  assert.deepEqual(sketchArticles(c, ['a'], 3), ['a'])
  assert.deepEqual(sketchArticles(c, ['x'], 3), []) // a citation the draft dropped is not used
})
test('jobLines lists the four jobs in order and treats a missing one as idle', () => {
  assert.deepEqual(jobLines({ 'quy-tac': { status: 'error', text: 'Hệ thống đang bận' } }).map((l) => [l.id, l.status]),
    [['thong-tin', 'idle'], ['to-khai', 'idle'], ['quy-trinh', 'idle'], ['quy-tac', 'error']])
})
test('canStart refuses a job that is running or waiting', () => {
  assert.equal(canStart({ 'to-khai': { status: 'busy' } }, 'to-khai'), false)
  assert.equal(canStart({ 'thong-tin': { status: 'wait' } }, 'thong-tin'), false)
  assert.equal(canStart({ 'to-khai': { status: 'error' } }, 'to-khai'), true)
})
test('withReview marks a filled step not seen yet, and warn wins', () => {
  const s = withReview({ 'thong-tin': 'done', 'giay-to': 'todo', 'quy-tac': 'warn' }, new Set(['thong-tin', 'giay-to', 'quy-tac']), new Set(['giay-to']))
  assert.deepEqual(s, { 'thong-tin': 'review', 'giay-to': 'todo', 'quy-tac': 'warn' })
})
```

Ghi chú cho người làm: câu khẳng định `relabel` đầu tiên phải khớp quy tắc «tệp trước chuyển về nhãn gợi ý của nó; nếu nhãn gợi ý lại là `to-khai` thì dùng `quyet-dinh`».

- [ ] **Step 2:** `cd app && node --test web/lib/sketchStart.test.js` → FAIL (module chưa có).
- [ ] **Step 3:** Viết `sketchStart.js`. `guessLabel`: bỏ dấu bằng `normalize('NFD')` + bỏ dấu kết hợp, đổi `đ`→`d`, chữ thường; `to-khai|to khai|mau` → `to-khai`; `\bqt\b|quy-trinh|quy trinh` → `quy-trinh`; còn lại `quyet-dinh`.
- [ ] **Step 4:** Chạy lại → PASS.
- [ ] **Step 5:** Commit `feat: add the pure rules of the procedure sketch at step 1`.

### Task 3: `DocReader` nhận lệnh đọc

**Files:**
- Modify: `app/web/app/(so)/thiet-ke/DocReader.js`, `app/web/app/(so)/thiet-ke/Reading.js` (`readerFor`)

**Interfaces:**
- Consumes: không.
- Produces: `DocReader({ …, start?: { id: number, file: File } | null, onJob?: (job: { status, text? }) => void })`; `readerFor(kind, s, onClose, onApply, { start, onJob } = {})`.
  - `busy` khi bắt đầu; `done` với `text` «N trường chờ bạn xác nhận» khi đọc xong và có ≥ 1 thẻ; `empty` với câu `emptySentence` sẵn có khi 0 thẻ; `error` với thông điệp lỗi của bộ đọc (lỗi chọn tệp cũng là `error`).

- [ ] **Step 1:** Đổi `read()` thành `read(target = file)` để đọc được tệp vừa chọn trong cùng lượt; `choose(next)` trả `true` khi tệp hợp lệ.
- [ ] **Step 2:** Thêm `useEffect` theo `start?.id`: nhớ `id` đã chạy trong một `useRef`; `id` mới thì `if (await choose(start.file)) read(start.file)`. Gọi `onJob` từ các sự kiện của reducer (đừng tính lại số thẻ: dùng đúng giá trị màn hình đang hiện).
- [ ] **Step 3:** Không có test đơn vị cho component (dự án không test component); e2e ở Task 7. Chạy `cd app && npm run lint` và `node --test web/lib/reader.test.js` → PASS, không đổi hành vi thả tay.
- [ ] **Step 4:** Commit `feat: let the form reader start from a file handed to it`.

### Task 4: `WorkflowTab` nhận lệnh phác

**Files:**
- Modify: `app/web/app/(so)/thiet-ke/WorkflowTab.js`

**Interfaces:**
- Produces: `WorkflowTab({ …, start?: { id: number, files: File[], prompt: string } | null, onJob?: (job) => void })`.
  - Chờ `load.status === 'ready'`; `conflict` hoặc `locked` (đang chờ duyệt) → `error` với câu màn ⑤ đang hiện cho trường hợp đó; tải từng tệp bằng `upload`, rồi `sketch` với đúng các tệp vừa tải và `start.prompt`; `done` với `text` «N bước chờ bạn giữ» (N = số bước của lần phác); stream lỗi → `error` với thông điệp của reducer; `upload` không còn tệp nào hợp lệ → `error` với `problem`.

- [ ] **Step 1:** Cho `sketch` nhận tham số: `sketch({ prompt, hashes } = { prompt, hashes: files.map((f) => f.sha256) })`; `upload(list)` trả danh sách `{ sha256, name }` đã tải. Nút «Phác quy trình» hiện có vẫn gọi `sketch()` không tham số.
- [ ] **Step 2:** Đặt `prompt` của ô yêu cầu bằng `start.prompt`, để cán bộ thấy câu đã dùng.
- [ ] **Step 3:** `useEffect` theo `start?.id` và `load.status`: chạy một lần cho mỗi `id`, chỉ khi `ready`.
- [ ] **Step 4:** `cd app && npm run lint` và `node --test web/lib/luongView.test.js web/lib/luongLayout.test.js` → PASS.
- [ ] **Step 5:** Commit `feat: let the workflow step sketch from files handed to it`.

### Task 5: `RulesTab` nhận lệnh đề xuất cho nhiều Điều

**Files:**
- Modify: `app/web/app/(so)/thiet-ke/RulesTab.js`

**Interfaces:**
- Produces: `RulesTab({ …, start?: { id: number, articles: string[] } | null, onJob?: (job) => void })`.
  - Chờ `loaded.status === 'ready'`; gọi `POST /rules/:code/suggest` lần lượt cho từng Điều với `ruleSet: work` lúc gọi; đề xuất của mỗi Điều giữ riêng (nhãn Điều lấy từ `labels`, gọi `remember` nếu chưa có); `done` với `text` «N đề xuất chờ bạn xem» khi tổng ≥ 1; `empty` «AI chưa đề xuất được quy tắc nào từ các Điều này» khi 0; một Điều lỗi thì ghi lỗi cạnh Điều đó và vẫn đi tiếp; mọi Điều đều lỗi → `error` với thông điệp của Điều cuối.

- [ ] **Step 1:** Đổi `Suggest` thành giữ danh sách nhóm `{ article, status, rules, message }[]`; ô chọn Điều tay vẫn thêm một nhóm như hiện nay. «Dùng đề xuất» bỏ đề xuất đó khỏi nhóm của nó. Nhóm rỗng sau khi dùng hết thì biến mất.
- [ ] **Step 2:** `useEffect` theo `start?.id` và `loaded.status`, chạy một lần cho mỗi `id`.
- [ ] **Step 3:** Cảnh báo «Còn đề xuất AI chưa xử lý ở bước Quy tắc» ở ⑦ (nếu đã có) đếm đủ mọi nhóm; nếu chưa có thì bỏ qua (không thuộc PR này).
- [ ] **Step 4:** `cd app && npm run lint` và `node --test web/lib/ruleEdit.test.js` → PASS.
- [ ] **Step 5:** Commit `feat: keep rule suggestions for several articles and start them from a command`.

### Task 6: Bước ① và điều phối

**Files:**
- Create: `app/web/app/(so)/thiet-ke/StartStep.js`
- Modify: `app/web/app/(so)/thiet-ke/page.js`, `app/web/app/screens/xuong.css`

**Interfaces:**
- Consumes: Task 2 (mọi hàm), Task 3 (`readerFor(…, { start, onJob })`), Task 4 và 5 (`start`, `onJob`), `lookUp`, `save`, `openReader`.
- Produces: `StartStep({ files, setFiles, jobs, onSketch, onRetry, onMore, canMore, disabled })`, trong đó `files: { file: File, name: string, label: string }[]`.

- [ ] **Step 1:** Gọi `taste-skill`; giao diện theo đoạn DESIGN.md đã sửa ở Task 1.
- [ ] **Step 2:** `StartStep`: ô thả (bàn phím mở được, như `Drop` của `DocReader`), tối đa 5 tệp, kiểm loại/cỡ/chữ ký như `WorkflowTab.upload`; mỗi tệp một dòng với `<select>` nhãn (`guessLabel` khi thả, `relabel` khi đổi, câu báo khi `moved`); bốn dòng `jobLines(jobs)` với nút «Thử lại» (`error`), «Sang bước Thông tin» (`blocked`); nút «Phác tiếp phần còn thiếu» khi `canMore`. Ô mã và «Tra mã» hiện có ở ① giữ nguyên, đặt trên ô thả.
- [ ] **Step 3:** `page.js`, nút chính ở ① là «Phác thủ tục» (thay nút bước sau của `ActionBar` khi đang ở ① và thủ tục mới), bật khi `codeNow`. Luồng `sketchAll()` theo thiết kế PR 3 mục 6:
  1. `thong-tin` `busy` → `lookUp(code)`; khi `lookUp` đặt câu hỏi (`asking`), `thong-tin` `wait` «Chờ bạn chọn ở thanh dưới» và luồng chờ câu trả lời (`lookupGo` hoặc huỷ); mã đã có → dừng (`lookUp` đã mở hàng đó); 404 → `empty` với câu cố định; điền được → `done`, `filled` thêm `thong-tin`, `giay-to`.
  2. Đặt `leftStart`, nếu `autosaveReady(s)` thì `await save()`; không thì ba việc còn lại `blocked`, dừng.
  3. Ba lệnh cùng lúc, mỗi lệnh một `id` mới (`useRef` đếm): không có tệp `to-khai` → `to-khai` `empty` «Không có tệp mẫu tờ khai», có thì `openReader('form')` và truyền `start`; không có tệp `quy-trinh`/`quyet-dinh` → `empty` «Không có tài liệu quy trình», có thì truyền `start` cho `WorkflowTab` với câu yêu cầu mặc định; `sketchArticles(looked.citations, s.legislation)` rỗng → `empty` với câu cố định, có thì truyền `start` cho `RulesTab`.
  4. `onJob` của từng phần ghi vào `jobs[id]`; `done` thêm các bước của `JOB_STEPS[id]` vào `filled`.
  - Lưu ý: `RulesTab`/`WorkflowTab` chỉ được dựng khi `!isNew`, tức sau `save` ở bước 2; truyền lệnh qua state để chúng nhận khi được dựng.
- [ ] **Step 4:** `seen`: thêm bước vào `seen` khi cán bộ mở bước đó (`setStep`); `states = withReview(states, filled, seen)`. «Thử lại» chạy lại riêng việc đó với `id` mới (`canStart`). «Phác tiếp phần còn thiếu» (`canMore` = còn việc `blocked` và `!isNew`) chạy lại bước 3 cho các việc `blocked`.
- [ ] **Step 5:** Đổi mã (`typeCode` với mã khác) → `jobs = {}`, `filled`/`seen` rỗng, tệp giữ nguyên. Hộp hỏi khi «Quay lại danh sách» thêm câu «Còn việc AI đang chạy» khi có việc `busy`.
- [ ] **Step 6:** `cd app && npm run lint && node --test web/lib/sketchStart.test.js web/lib/wizard.test.js` → PASS. Chạy app (`docker compose up -d --build app`), kiểm mắt ① ở 1440px, 1280px và 375px (chụp ảnh, xem như Task 5 của PR 2).
- [ ] **Step 7:** Commit `feat: sketch a new procedure from its code and labelled files at step 1`.

### Task 7: E2E và tệp mẫu tờ khai

**Files:**
- Create: `app/test-fixtures/to-khai-mau.docx` (nhóm tự soạn: tiêu đề «TỜ KHAI MẪU (dùng để kiểm thử)», các dòng «Họ, chữ đệm, tên: ……», «Ngày, tháng, năm sinh: ……», «Số định danh cá nhân: ……», «Nơi cư trú: ……», «Loại giấy yêu cầu cấp bản sao: ……»; dựng bằng `zip` từ XML tối thiểu của Word, đã có khai báo `app/test-fixtures/*.docx` trong `REUSE.toml`)
- Modify: `e2e/xuong.spec.mjs`

**Interfaces:**
- Consumes: giao diện Task 6 (nhãn `<select>` «Loại tài liệu», nút «Phác thủ tục», các dòng việc).

- [ ] **Step 1: Viết test**
  - `test('one press sketches a new procedure from its code and two labelled files')`: mã duy nhất `e2e-${Date.now()}`; `page.route` giả lập `**/designer/lookup/*` (trả ảnh chụp `app/data/snapshots/services/2.000635.jsonld` với `code` thay bằng mã thử, `existing: false`, `citations` có ít nhất một Điều `ok` có trong kho), `**/readings?kind=form` (stream NDJSON có 2 thẻ), `**/workflow/sources` và `**/workflow/sketch` (stream 3 bước, như test PR 2), `**/rules/*/suggest` (1 đề xuất). Lưu bản nháp gọi máy chủ thật. Thả `to-khai-mau.docx` và `qt-cap-ban-sao.docx`; khẳng định nhãn gợi ý «Mẫu tờ khai» và «Quy trình nội bộ»; bấm «Phác thủ tục»; khẳng định bốn dòng ra «xong»; thanh bước có «AI đã điền, cần bạn rà» ở Thông tin, Giấy tờ và tờ khai, Quy tắc, Quy trình; mở Giấy tờ và tờ khai: bước đó không còn `review`; danh sách trường tờ khai chưa có trường từ bộ đọc (chưa bấm «Áp dụng»); mở Quy tắc: «Dùng đề xuất» có, bộ quy tắc chưa có quy tắc.
  - `test('a failed rule suggestion leaves the other jobs done and offers Thử lại')`: như trên nhưng `…/suggest` trả 503; dòng Quy tắc có «Thử lại», ba dòng kia «xong»; đổi giả lập sang 200 rồi bấm «Thử lại» → dòng Quy tắc «xong».
  - `test('a second form file moves the first one back to its guess')`.
  - Nếu e2e không dọn các hàng nháp `e2e-…` thì ghi một dòng chú thích nêu lý do (stack thử được dựng lại cho mỗi lần chạy CI); kiểm `scripts/e2e-browser.sh` trước khi viết.
- [ ] **Step 2:** Chạy `./scripts/e2e-browser.sh` (hoặc riêng `e2e/xuong.spec.mjs`) → 3 test mới PASS, các test Xưởng cũ PASS.
- [ ] **Step 3:** Commit `test: sketch a procedure from step 1 in the browser`.

### Task 8: Tài liệu, chạy đủ, mở PR

**Files:**
- Modify: `CHANGELOG.md` (`[Unreleased]`), `docs/guides/chuyen-vien-so.md` (mục 3: bước Bắt đầu và «Phác thủ tục»), `docs/architecture.md` (Xưởng: điều phối ở trình duyệt, lệnh `start`/`onJob`), `README.md` nếu mục Xưởng nêu các nút AI, `docs/demo/kich-ban-luong-moi.md` (thêm đoạn demo Xưởng: mã `2.000635`, `qt-cap-ban-sao.docx`, `to-khai-mau.docx`)

- [ ] **Step 1:** Viết tài liệu bằng tiếng Việt, đúng với code; mọi lệnh trong tài liệu chạy được nguyên văn.
- [ ] **Step 2:** Chạy đủ theo Global Constraints; ghi rõ test nào đỏ và vì sao (các test Hỏi đáp phụ thuộc mô hình nhỏ đã biết là chập chờn).
- [ ] **Step 3:** Commit `docs: describe the one-button procedure sketch`. Push `feat/xuong-phac-thu-tuc`, mở PR vào `feat/xuong-bieu-do` (đổi đích về `main` khi #130 merge) bằng `gh pr create`; mô tả PR tiếng Việt, không dấu vết công cụ AI.
