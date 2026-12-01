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
# V5 Hàng việc: kế hoạch thực hiện

**Goal:** Hàng việc mở ra là bàn thư theo hạn, câu giống nhau thành thẻ cụm, và một câu đã duyệt gắn được cho những người cùng hoàn cảnh bằng một lần rà.

**Architecture:** Gom cụm và so hoàn cảnh là hàm thuần ở máy chủ (`questionClusters.js`); ba route mới dùng lại vòng trả lời có sẵn qua `attachOne`. Web thêm một kiểu hiển thị «Bàn thư» cạnh «Bảng» và «Cột»; ngăn phải nhúng lại `ClassifyPane` và `Compose`, không có bộ soạn thứ hai.

**Tech Stack:** Node 22 ESM, Fastify, PostgREST (`gw`), Next.js 16 static export, React 19, `node:test`, Playwright.

**Spec:** [2026-11-30-v5-hang-viec-design.md](2026-11-30-v5-hang-viec-design.md). Task 14: [2026-11-26-tien-kiem-plan.md](2026-11-26-tien-kiem-plan.md).

**Nhánh:** `feat/v5-hang-viec` từ `main` đã có V4b. Hai PR: Task 1–5, rồi Task 6–8 (nhánh `feat/v5-phan-phat`).

## Global Constraints

- Không thêm thư viện, không thêm lời gọi mô hình sinh chữ, không đổi Flowable. Không migration.
- Tệp mới có header Apache-2.0 đủ của `CLAUDE.md` mục 2, kể cả dòng đóng; không chú thích mô tả tệp ngay sau header; không chuỗi thẻ SPDX ngoài header; không thẻ `ponytail:`.
- Commit `<type>: <mô tả tiếng Anh>`, tác giả `ttadev24` hoặc `toilact`, không `Co-authored-by`, không dấu vết công cụ AI. Stage từng đường dẫn; không stage `presentation/`, `tien-kiem*`, `app/web/AGENTS.md`.
- `web/` và `server/` không import nhau. Logic thuần của web ở `app/web/lib/`, có test cạnh tệp.
- Sửa `DESIGN.md` trước code. Icon chỉ `@phosphor-icons/react`; màu, bo, bóng từ token; chuyển động chỉ `transform`, `opacity`, `clip-path`, tắt dưới `prefers-reduced-motion: reduce`. Nút 44px, 64px ở Chữ lớn. Mọi việc làm được bằng bàn phím.
- Mỗi commit tự xanh: `cd app && npm test && npm run lint`. Trước PR thêm `npm run build`, `docker run --rm -v "$PWD":/data fsfe/reuse:5 lint`, `./scripts/smoke.sh`, `./scripts/e2e.sh` và spec Playwright nêu ở task cuối. `CHANGELOG.md` `[Unreleased]` viết ở task cuối.
- Ngưỡng: cosine `0.8` (`SIMILAR_MIN`), tối đa `100` câu (`MAX_SIMILAR_ROWS`), 1–20 id mỗi lần gắn, `24` chấm một nhóm, cụm từ `4` người rộng hai cột.
- Chữ nguyên văn: «Bàn thư», «Bảng», «Cột», «Quá hạn», «Hôm nay», «Mai», «Sau», «Chờ dân», «Xem cụm», «Phân phát KT-…», «Cùng thủ tục, cùng hoàn cảnh», «Chưa rõ hoàn cảnh», «Chưa gom được câu giống nhau», «Chỉ gom 100 câu có hạn sớm nhất», «N câu để lại hàng việc», «Gắn cho N câu».
- Chỉ dòng `same` được tích sẵn. Chỉ chuyên viên (`cvOnly`) gắn được.

## Review Focus

- Hai chuyên viên cùng phân phát một cụm: câu đã bị người kia xử lý trả lỗi riêng từng dòng, không gắn hai lần (Task 3).
- Hàng việc tự tải lại sau 15 giây khi phiếu phân phát đang mở: các ô đã tích tay không bị xoá (Task 7).
- Mục KT bị thay hoặc luật hết hiệu lực giữa lúc mở phiếu và lúc bấm: dòng báo lỗi, không gắn (Task 3).
- Câu Tiền kiểm chỉ có giấy chưa biết loại, `others` rỗng: vẫn gom và so được, không lỗi (Task 1).
- Cụm mất câu đại diện khi nó đang mở ở ngăn phải: ngăn đóng, tiêu đề màn nhận tiêu điểm (Task 5).

---

### Task 1: Gom cụm và so hoàn cảnh

**Files:** Create `app/server/questionClusters.js`, `app/server/questionClusters.test.js`.

**Interfaces (Produces):**
- `clusterText(row) -> string`: câu Tiền kiểm nối `Object.values(others)` và `papers` bằng `'; '`; rỗng hoặc câu khác thì `row.question`.
- `clusterQuestions(rows, vectors, { min = 0.8 } = {}) -> [{ id, rows: [row…] }]`: `vectors` là `Map<id, number[]> | null`; `null` hay thiếu vectơ thì câu đứng một mình. Câu đại diện ở `rows[0]`.
- `sameCase(a, b, ruleSet) -> { same, differs: [{ question, a, b }], unknown: [question] }`, nhận `context`. Nhãn lấy từ lựa chọn của bộ quy tắc, câu nằm trong `others` ghi «Trường hợp khác».
- `cosine` chuyển từ `questions.js` sang đây và export; `questions.js` import lại.

- [ ] **Step 1: Test thất bại.**

```js
const v = new Map([['a', [1, 0]], ['b', [0.8, 0.6]], ['c', [0.28, 0.96]]]) // a~b 0.8, b~c 0.8, a~c 0.28
test('a chain of close questions does not become one cluster', () => {
  assert.deepEqual(clusterQuestions([q('a', 1), q('b', 2), q('c', 3)], v).map((c) => c.rows.map((r) => r.id)), [['a', 'b'], ['c']])
})
```
  Các test khác, tên và điều phải đúng:
  - `a newer question never becomes the representative`: đảo thứ tự đầu vào, `id` cụm không đổi.
  - `questions of two procedures are never clustered`; `questions without a procedure cluster only among themselves`.
  - `no vectors leaves every question alone`: `vectors = null` → mỗi cụm một câu.
  - `a pre-check question is compared without its procedure name`: `clusterText` không chứa phần trước dấu «: ».
  - `a pre-check question with only unknown papers still has a text`.
  - `sameCase tells a different answer from a missing one`: `ly-hon` với `chua` → `differs` một dòng; thiếu `uy-quyen` → `unknown` một dòng; cả hai `same === false`.
  - `the same other question on both sides is the same case`: `others` cùng khoá, khác chữ → `same === true`.
  - `a case with no procedure is never the same`: `ruleSet` null → `same === false`.
- [ ] **Step 2:** `cd app && node --test server/questionClusters.test.js` → FAIL (module chưa có).
- [ ] **Step 3:** Viết. Sắp theo `created_at`, `id`; chọn đại diện điểm cao nhất, bằng điểm lấy cụm đầu.
- [ ] **Step 4:** Chạy lại và `npm test` → PASS. Commit `feat: cluster open questions around their oldest one and compare their cases`.

### Task 2: Route đọc cụm

**Files:** Modify `app/server/routes/questions.js`, `app/server/questions.js` (`createSimilar`), `app/server/routes/staffQuestions.test.js` (`start` nhận `embed`).

**Interfaces:**
- Consumes: Task 1.
- Produces: `GET /api/questions/clusters` (`staffAny`) → `{ clusters: [{ id, representative: { id, code, question }, serviceCode, people, dueAt, rows: [id], knowledge: { id, title } | null }], grouped: boolean, capped: boolean }`. `grouped` false khi nhúng chết; `capped` true khi quá 100 câu. `people` = số câu cộng câu có `merged_into` trong cụm. `dueAt` là hạn sớm nhất trừ câu `cho-dan`, không có thì `null`.
- `similar.vectors` giữ nguyên; `suggestedKnowledge(svc, row)` dùng `clusterText(row)`. Kết quả cho cụm nhớ theo khoá `text|max(approved_at)`, tối đa 200 khoá rồi xoá sạch.

- [ ] **Step 1: Test thất bại:** `clusters group two close questions and count the merged one` (2 câu cùng vectơ, 1 câu gộp → `people === 3`); `clusters answer 200 when embeddings are down` (`embed` ném lỗi → `grouped === false`, mỗi câu một cụm); `a cluster names the knowledge entry closest to it`; `a hundred and one questions are capped and none is lost` (tổng `rows` = 101, `capped === true`); `a citizen cannot read clusters` (không đăng nhập → 401); `GET /api/questions/:id still reads one question`.
- [ ] **Step 2:** `node --test server/routes/staffQuestions.test.js` → FAIL.
- [ ] **Step 3:** Viết. Đăng ký route tĩnh trước `/:id`.
- [ ] **Step 4:** PASS. Commit `feat: serve the open questions as clusters`.

### Task 3: Phân phát và kiểm lại (máy chủ)

**Files:** Modify `app/server/routes/questions.js`, `app/server/recheck.js`, `app/server/routes/staffQuestions.test.js`, `app/server/recheck.test.js`.

**Interfaces (Produces):**
- `attachOne({ svc, row, knowledgeId, log })` trong `questionRoutes`: đoạn `attach` hiện có, `classify` gọi lại nó. Thành công và `row.context?.precheck` có thì gọi `recheck?.(row.context.serviceCode, row.code)`, lỗi chỉ ghi log.
- `GET /api/questions/clusters/:id/attach?knowledge=KT-…` (`cvOnly`) → `{ knowledge: { id, title, answer }, rows: [{ id, code, question, same, differs, unknown, attachable, reason }] }`. `:id` là id câu đại diện còn mở, không thấy thì 404. Câu chuẩn: `/data/questions?knowledge_id=eq.<KT>&drafted_by=not.is.null&draft=not.is.null&order=answered_at.asc&limit=1` (câu được gắn không có `drafted_by`).
- `POST /api/questions/attach` (`cvOnly`, `bodyLimit: 8192`), thân `{ knowledgeId, ids }` → `{ results: [{ id, ok, error? }] }`. `ids` phải là 1–20 uuid khác nhau, sai thì 400 và không ghi gì.
- `linkedIds` đọc `id,code,merged_into,knowledge_id` và trả thêm id của mọi câu cùng `knowledge_id`.

- [ ] **Step 1: Test thất bại.**
  - `attach answers several questions and keeps going after one that has moved on`: ba id, câu giữa đã `dang-soan` → `[true, false, true]`, lỗi giữa là câu chữ 409 hiện có.
  - `attach refuses no ids, twenty-one ids, a repeated id and a malformed one` (400, không có PATCH nào).
  - `attach refuses an entry whose law has ended`: mọi dòng `ok: false`, không PATCH.
  - `attaching a pre-check question checks its files again`: `recheck` nhận đúng `(serviceCode, code)`; câu thường thì không gọi.
  - `the leader cannot attach` (403).
  - `the attach sheet ticks only the same case and locks a question being drafted`: `reason === 'Đang soạn'`.
  - `recheck.test.js`: `a file of a question attached to the same entry takes the new option` (hồ sơ `HD-0002`, `knowledge_id: 'KT-0042'`, lựa chọn `from` là id của câu gốc cùng KT → `thieu`); `a file whose question has another entry is left alone`.
- [ ] **Step 2:** `node --test server/routes/staffQuestions.test.js server/recheck.test.js` → FAIL.
- [ ] **Step 3:** Viết. Cập nhật `fakeGw` của `recheck.test.js` để lọc theo `knowledge_id`.
- [ ] **Step 4:** PASS. Commit `feat: attach one approved entry to several questions and check their files again`.

### Task 4: `DESIGN.md` và logic web

**Files:** Modify `DESIGN.md` (mục Deadline desk), `app/web/lib/queue.js`, `queue.test.js`. Create `app/web/lib/deadlineDesk.js`, `deadlineDesk.test.js`, `app/web/lib/figures.js`, `figures.test.js`.

**Interfaces (Produces):**
- `VIEWS = ['ban', 'bang', 'cot']`, mặc định `'ban'`; giá trị đã lưu giữ nguyên. `SOURCE_LABEL['tien-kiem'] = 'Từ tiền kiểm'`.
- `dueGroups(rows, now) -> [{ key, label, rows }]`, khoá theo thứ tự `qua-han`, `hom-nay`, `mai`, `sau`, `cho-dan`; ngày theo `Asia/Ho_Chi_Minh`. Không có `dueAt` thì vào `sau`.
- `deskCards(clusters, rows, { group, query }) -> [card]`: xếp theo hạn gần nhất, `null` sau cùng; `wide` khi `people >= 4`; có một câu khớp bộ lọc thì giữ cả thẻ.
- `startTicks(rows) -> Set<id>` (chỉ `same && attachable`); `keepTicks(ticks, rows) -> Set<id>` bỏ id không còn gắn được, giữ lựa chọn tay.
- `figuresOf(text) -> string[]`, không trùng, khớp `/\d[\d.,]*(?:\s?(?:đồng|ngày|giờ|tháng|năm|%))?/gu`, bỏ dấu câu cuối.

- [ ] **Step 1: Test thất bại:** `a deadline at 23:59 Vietnam time is today and 00:01 is tomorrow`; `a question waiting for the citizen is never overdue`; `a saved view survives and a new browser starts on the desk`; `a cluster of four is wide and one of three is not`; `a refreshed sheet keeps the ticks made by hand`; `figuresOf("Phí 4.000 đồng, trong 3 ngày.")` → `['4.000 đồng', '3 ngày']`.
- [ ] **Step 2:** `node --test web/lib/queue.test.js web/lib/deadlineDesk.test.js web/lib/figures.test.js` → FAIL.
- [ ] **Step 3:** Viết `DESIGN.md` rồi các hàm.
- [ ] **Step 4:** PASS. Commit `feat: work out the deadline groups and the desk cards`, kèm `docs: describe the deadline desk`.

### Task 5: Bàn thư, thẻ cụm, ngăn phải

**Files:** Create `app/web/components/so/DeadlineStrip.js`, `ClusterCard.js`, `app/web/app/(so)/so/hang-viec/Desk.js`, `ClusterPane.js`. Modify `Board.js`, `Compose.js`, `ClassifyPane.js`, `app/server/routes/questions.js` (trả `aiDraft: row.ai_draft ?? null`), `app/web/app/screens/so.css`, `e2e/so-vong-tra-loi.spec.mjs`.

**Interfaces:**
- `DeadlineStrip({ groups, active, onPick })`, `ClusterCard({ card, now, canAttach, onOpen, onAttach })`, `Desk({ rows, query, now, me, onOpen, onAttached })`, `ClusterPane({ card, rows, me, onClose, onDone, onAttach })`.
- `Compose({ id, embedded = false, onDone })`: `embedded` bỏ đầu trang và liên kết quay lại, gọi `onDone` thay `router.push`. Dùng nguyên mọi luồng lưu, trình, trả về.
- Dưới ô soạn của bản nhúng: «Con số trong bản nháp» liệt kê `figuresOf(text)`; con số có trong `aiDraft` và còn nguyên thì `MarkAi`, còn lại chữ thường.
- Lọc `?status=` trên liên kết mở «Bảng» như hiện nay. Tải cụm lỗi: hiện «Bảng» kèm một dòng báo.

- [ ] **Step 1: e2e thất bại** trong `so-vong-tra-loi.spec.mjs`: `the desk shows the five deadline groups and filters by one`; `a cluster opens its questions with no address`; `when clusters cannot be read the table is shown with a line saying so` (`page.route` 500); `the desk works with the keyboard alone`; `the pane closes when its cluster is gone and the heading takes the focus`.
- [ ] **Step 2:** `./scripts/e2e-browser.sh so-vong-tra-loi.spec.mjs` → FAIL.
- [ ] **Step 3:** Viết. Các test cũ dựa vào bảng đặt `localStorage['vnegov.queueView'] = 'bang'` trước khi mở trang.
- [ ] **Step 4:** Dựng lại `app`, PASS; xem ảnh 1440, 900, 360 px và Chữ lớn. Commit `feat: show the work queue as a desk sorted by deadline`. CHANGELOG, PR thứ nhất.

### Task 6: Task 14 của Tiền kiểm

- [ ] Làm nguyên Task 14 của plan Tiền kiểm trên các tệp của Task 5. Khối «Hoàn cảnh» hiện ở `ClassifyPane`, `ClarifyPane` và `Compose`, kể cả bản nhúng. Commit như Task 14 ghi.

### Task 7: Phiếu phân phát

**Files:** Create `app/web/app/(so)/so/hang-viec/AttachSheet.js`. Modify `Desk.js`, `ClusterCard.js`, `so.css`, `e2e/so-vong-tra-loi.spec.mjs`.

**Interfaces:** `AttachSheet({ clusterId, knowledgeId, onClose, onDone })`, dùng `<dialog>` như hộp thoại hiện có. Gửi `POST /questions/attach`. Dòng lỗi ở lại với lý do và «Thử lại» (chỉ gửi các dòng lỗi còn tích); dòng xong rời danh sách. Không tự tải lại danh sách khi hộp thoại đang mở.

- [ ] **Step 1: e2e thất bại:** `one approved answer is handed to the same case in one confirmation and the different case stays` (dữ liệu thật: hai câu cùng hoàn cảnh, một câu khác); `a row that fails stays with its reason and can be retried` (`page.route`); `a tick made by hand survives the 15 second refresh`; `the leader sees no "Phân phát"`.
- [ ] **Step 2:** Chạy → FAIL. **Step 3:** Viết. **Step 4:** PASS. Commit `feat: hand an approved answer to the people with the same case`.

### Task 8: Tài liệu, kiểm đầu cuối, PR

- [ ] `CHANGELOG.md`, `docs/architecture.md` (ba route, `linkedIds`), `docs/guides/chuyen-vien-so.md`.
- [ ] Bộ kiểm đầy đủ; Playwright: `so-vong-tra-loi`, `tien-kiem`, `theo-doi`, `dieu-hanh`. Rà cả nhánh theo Review Focus, sửa một đợt, PR thứ hai.

## Quyết định của người lập plan

- `clusters` trả một đối tượng có `grouped`, `capped` thay vì mảng trần như spec, vì màn cần hai cờ đó để nói hai câu báo.
- Con số trong bản nháp nằm thành hàng dưới ô soạn, vì không tô được chữ trong `textarea`.
- Điều kiện câu chuẩn dùng `drafted_by` vì câu được gắn cũng chép `draft`.
