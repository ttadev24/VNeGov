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
# Xưởng làm lại, đợt R1: đề xuất AI không mất khi tải lại, kế hoạch

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đề xuất AI chưa rà (trường tờ khai, đề xuất quy tắc) còn nguyên khi tải lại trang. Chuyên viên không trình được khi còn đề xuất của chính mình chưa xử lý. e2e dọn dữ liệu sau khi chạy.

**Architecture:** Mỗi loại đề xuất dùng chỗ lưu của riêng nó; không có đề xuất nào nằm trong `services.draft`, nên đề xuất không thể lọt vào gói.
- **Tờ khai:** máy chủ đã lưu đủ lần đọc ở `api.service_readings` (`lines`, `items`). R1 thêm cột `dismissed_at`, một route mở lại lần đọc chưa áp dụng và một route bỏ lần đọc. Trang mở lại được trình đọc với đúng các thẻ cũ.
- **Quy tắc:** bảng mới `api.rule_suggestions`, mỗi dòng là một chuyên viên × một điều luật. «Dùng đề xuất» và «Bỏ» ghi lại phần còn lại.
- **Quy trình:** giữ nguyên. Bước `status: 'ai' | 'unsourced'` đã nằm trong bản nháp, và `workflowErrors` đã chặn bằng «Còn N bước chưa giữ».
- **Gói:** `checkBundle` thêm việc chặn từ `pendingSuggestions`, chỉ tính đề xuất của người đang xem hoặc đang trình.
- **e2e:** `globalTeardown` của Playwright chạy một tệp SQL xoá theo hai dấu: mã `e2e-%` và câu hỏi chứa `(kiểm thử`.

**Tech Stack:** Node (Fastify), `node:test`, PostgREST qua `gw`, PostgreSQL migration, Next.js (React), Playwright.

**Spec:** [2026-11-24-xuong-bang-ra-design.md](2026-11-24-xuong-bang-ra-design.md), mục 2 (phản mục tiêu 1, 2), mục 3 (B8 vế đầu, C14), mục 6 («Đề xuất AI lưu trong bản nháp»), mục 7 (R1), mục 9.2 (R1).

## Quyết định đã chốt (24/11, trả lời câu hỏi mục 9.2)

| Câu hỏi | Chốt |
|---|---|
| Lưu ở đâu | Dùng chỗ sẵn có: tờ khai ở `service_readings`, quy tắc ở bảng mới `rule_suggestions`, quy trình trong bản nháp. Không đưa vào `services.draft`. Ghi ADR 0039. |
| Gì là «đề xuất chưa rà» | Lần đọc tờ khai chưa áp dụng và chưa bỏ; đề xuất quy tắc chưa dùng và chưa bỏ; bước quy trình `ai` hay `unsourced` (đã có). |
| Khi nào mất | Khi dùng, bỏ, hoặc phác lại: lần đọc tờ khai mới thay các lần cũ chưa áp dụng; đề xuất mới cho cùng điều luật thay đề xuất cũ. Không tự hết hạn. |
| Hai chuyên viên | Ai đọc người đó thấy và rà. Việc trình chỉ bị chặn bởi đề xuất của chính người trình. |
| Dọn e2e | `globalTeardown` chạy SQL xoá theo dấu `e2e-%` và `(kiểm thử`; `seed-demo.py` không dùng hai dấu này. |

Không làm trong R1: dựng lại bước «Bắt đầu» sau khi tải lại (B8 vế sau, thuộc R2), giao diện bảng rà.

## Global Constraints

- **Header license:** mọi tệp mới bắt đầu bằng header Apache-2.0 đầy đủ của `CLAUDE.md` mục 2, theo cú pháp chú thích của tệp (`--` cho SQL, `//` cho mjs/js, `<!-- -->` cho md). Không viết chuỗi SPDX nguyên văn ở chỗ khác.
- **Nhánh và PR:** nhánh `feat/xuong-de-xuat-luu` tạo từ `main` → PR → CI → `gh pr merge --merge`. Commit dạng `feat: …`, `test: …`, `docs: …`, tác giả `toilact`, không có `Co-authored-by` hay dấu vết công cụ AI.
- **Migration:** chạy lại được nhiều lần (`IF NOT EXISTS`) và kết thúc bằng `NOTIFY pgrst, 'reload schema';`. Bảng chỉ dành cho BFF: `REVOKE ALL … FROM app_user`.
- **`service_readings` không bao giờ bị xoá** trong app (bảng lưu vết). «Bỏ» là đặt `dismissed_at`, không phải `DELETE`. Chỉ tệp dọn e2e được xoá, và chỉ xoá dòng mã `e2e-%`.
- **CHANGELOG:** thay đổi người dùng thấy được ghi vào `CHANGELOG.md` mục `[Unreleased]` → `### Đã thêm`, trong cùng commit với code.
- **Giao diện:** theo `DESIGN.md` (token, nút `btn btn-sm`, chữ trên nút không xuống dòng, lỗi đặt cạnh chỗ sai). Không đổi bố cục, nên không phải sửa `DESIGN.md`.
- **Trước mỗi commit:** `cd app && npm test` và `cd app && npm run lint` phải qua. Có đổi `app/sql/` thì chạy thêm `./scripts/test-sql.sh`.

## Review Focus

1. **Lần đọc của người khác:** chuyên viên B gọi GET hay dismiss trên lần đọc của A thì nhận 404, như route apply hiện nay. Task 2, test `a reading of another designer answers as missing`.
2. **Lần đọc đã bỏ rồi áp dụng:** người dùng mở hai tab; tab 1 bỏ, tab 2 bấm Áp dụng. Route apply trả 409 và không ghi `applied`. Task 2, test `apply refuses a dismissed reading`.
3. **Trang gửi lại danh sách đề xuất quy tắc đã bị sửa:** PUT với một quy tắc không có trong bản lưu, hoặc nhiều quy tắc hơn bản lưu, bị từ chối 400. Như vậy trang không dùng được route này để cấy «đề xuất AI» giả. Task 3, test `put refuses rules that were not suggested`.
4. **Lãnh đạo Sở xem phép kiểm gói:** `pendingSuggestions` tính theo `user.username`. Lãnh đạo không có lần đọc nào nên không bị chặn bởi đề xuất của chuyên viên. Task 4, test `another officer's suggestions do not block`.
5. **Phác lại tờ khai:** lần đọc mới thay lần cũ chưa áp dụng. Lần cũ thành «đã bỏ» và không còn chặn gói. Task 2, test `a new reading dismisses the older open ones`.

---

### Task 1: Migration, ADR và ghi quyết định

**Files:**
- Create: `app/sql/032_ai_suggestions.sql`
- Create: `app/sql/tests/032_ai_suggestions_test.sql`
- Create: `docs/adr/0039-luu-de-xuat-ai-chua-ra.md`
- Modify: `docs/design/2026-11-24-xuong-bang-ra-design.md` (mục 4 thêm năm dòng của bảng «Quyết định đã chốt» ở trên; dòng trạng thái đầu tệp ghi «R1 có kế hoạch»; mục 6, đoạn «Đề xuất AI lưu trong bản nháp», thay câu «Cách lưu … để người làm chọn» bằng liên kết ADR 0039)

**Interfaces:**
- Produces:
  - Cột `api.service_readings.dismissed_at timestamptz` (null khi chưa bỏ).
  - Bảng `api.rule_suggestions (service_code text NOT NULL, article text NOT NULL, created_by text NOT NULL, rules jsonb NOT NULL CHECK (jsonb_typeof(rules) = 'array' AND jsonb_array_length(rules) > 0), created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (service_code, created_by, article))`. Không có khoá ngoại tới `api.services`, vì thủ tục mới chưa có dòng, giống `service_readings`. `GRANT SELECT, INSERT, UPDATE, DELETE … TO app_service`.

- [ ] **Step 1: Viết test SQL trước**, theo mẫu `app/sql/tests/031_trial_runs_test.sql` (`BEGIN; SET LOCAL ROLE app_service; DO $$ … $$; … ROLLBACK;`). Các assert:
  - `UPDATE api.service_readings SET dismissed_at = now()` trên một dòng vừa chèn → được, `dismissed_at IS NOT NULL`.
  - Chèn `rule_suggestions` với `rules = '[]'` → `check_violation`.
  - Chèn hai lần cùng `(service_code, created_by, article)` → `unique_violation`; `INSERT … ON CONFLICT (service_code, created_by, article) DO UPDATE SET rules = EXCLUDED.rules` → được.
  - `DELETE` một dòng `rule_suggestions` với vai `app_service` → được.
  - Vai `app_user`: `PERFORM 1 FROM api.rule_suggestions` → `insufficient_privilege`.

- [ ] **Step 2: Chạy thấy đỏ**

Run: `./scripts/test-sql.sh`
Expected: FAIL ở `032_ai_suggestions_test.sql` (cột hoặc bảng chưa có).

- [ ] **Step 3: Viết `app/sql/032_ai_suggestions.sql`**: `ALTER TABLE api.service_readings ADD COLUMN IF NOT EXISTS dismissed_at timestamptz;`, `CREATE TABLE IF NOT EXISTS api.rule_suggestions …` như mục Produces, `COMMENT ON` bằng tiếng Việt cho bảng và cột mới, quyền, `NOTIFY pgrst, 'reload schema';`.

- [ ] **Step 4: Chạy thấy xanh**

Run: `docker compose up app-migrate` rồi `./scripts/test-sql.sh`.
Expected: `SQL tests passed`.

- [ ] **Step 5: Viết ADR 0039** theo mẫu `docs/adr/0038-chay-thu-tren-flowable.md`.
  - Bối cảnh: B8 và phản mục tiêu 1, 2.
  - Quyết định: bảng «Quyết định đã chốt».
  - Các cách đã cân nhắc: một trường trong `services.draft` (bị loại vì gói phải tự lọc ra, dễ lọt); một bảng chung `ai_suggestions` (bị loại vì phải chuyển dữ liệu của `service_readings` và sửa route đọc).
  - Hệ quả: đề xuất là riêng từng người; lần đọc không bao giờ bị xoá.

- [ ] **Step 6: Sửa design doc** như mục Files, rồi commit.

```bash
git add app/sql/032_ai_suggestions.sql app/sql/tests/032_ai_suggestions_test.sql docs/adr/0039-luu-de-xuat-ai-chua-ra.md docs/design/2026-11-24-xuong-bang-ra-design.md
git commit -m "feat: store dismissed readings and unused rule suggestions"
```

---

### Task 2: Mở lại và bỏ một lần đọc tờ khai

**Files:**
- Modify: `app/server/routes/readings.js`
- Test: `app/server/routes/readings.test.js` (dùng lại `fakeChat`, `project` và gw giả có sẵn trong tệp)

**Interfaces:**
- Consumes: cột `dismissed_at` (Task 1).
- Produces:
  - `GET /api/designer/services/:code/readings/:id` (`staffAny`, chỉ lần đọc `created_by = req.user.username`) → `{ id, name, pages, lines, items }`, trong đó `name` là `file_name`. Trả 404 `Không tìm thấy lần đọc này` khi không phải của mình, sai mã hay sai UUID. Trả 409 `Lần đọc này đã được áp dụng hoặc đã bỏ` khi `applied_at` hoặc `dismissed_at` khác null.
  - `POST /api/designer/services/:code/readings/:id/dismiss` (`cvOnly`) → `{ dismissedAt }`. Trả 404 như trên; 409 `Lần đọc này đã được áp dụng` khi `applied_at` khác null. Gọi lại trên lần đọc đã bỏ thì trả lại `dismissedAt` cũ.
  - Danh sách `GET …/readings` có thêm `dismissed_at` (thêm vào `LIST_COLUMNS`).
  - `POST …/readings/:id/apply` trả 409 `Lần đọc này đã bỏ, hãy đọc lại tài liệu` khi `dismissed_at` khác null.
  - `POST …/readings?kind=form`, ngay trước khi chèn dòng mới: PATCH `dismissed_at = now` cho mọi dòng cùng `service_code`, `created_by`, `kind=eq.form`, `applied_at=is.null`, `dismissed_at=is.null`.

- [ ] **Step 1: Viết test lỗi trước** trong `readings.test.js`:
  - `get returns the lines and items of an open reading`: chèn một dòng của `chuyenvien.an` → 200, `body.items.length === FIELDS.length`, `body.name === file_name`.
  - `a reading of another designer answers as missing`: dòng của `chuyenvien.binh`, gọi bằng `chuyenvien.an` cho cả GET và dismiss → 404.
  - `get refuses an applied or dismissed reading`: → 409.
  - `dismiss sets dismissed_at once`: hai lần gọi trả cùng `dismissedAt`.
  - `apply refuses a dismissed reading`: → 409, và gw giả không nhận PATCH nào có `applied`.
  - `a new reading dismisses the older open ones`: hai lần POST đọc liên tiếp → dòng thứ nhất có `dismissed_at`, dòng thứ hai không; một dòng đã áp dụng từ trước giữ `dismissed_at` null.

- [ ] **Step 2: Chạy thấy đỏ**

Run: `cd app && node --test server/routes/readings.test.js`
Expected: FAIL ở 6 test mới (404 vì chưa có route, hoặc thiếu `dismissed_at`).

- [ ] **Step 3: Viết hai route và hai thay đổi** trong `readingRoutes`, đặt ngay sau route GET danh sách. Điều kiện `where` dùng chung như route apply (`id`, `service_code`, `created_by`). Rate limit: GET 60/phút, dismiss 20/phút, theo người.

- [ ] **Step 4: Chạy thấy xanh**

Run: `cd app && node --test server/routes/readings.test.js`
Expected: PASS toàn tệp.

- [ ] **Step 5: Commit**, kèm một dòng CHANGELOG `### Đã thêm`: «Xưởng: kết quả AI đọc tờ khai chưa rà không còn mất khi tải lại trang; chuyên viên rà tiếp hoặc bỏ lần đọc đó. Lần đọc mới thay lần cũ chưa áp dụng.»

```bash
git add app/server/routes/readings.js app/server/routes/readings.test.js CHANGELOG.md
git commit -m "feat: reopen or dismiss a form reading not yet applied"
```

---

### Task 3: Lưu đề xuất quy tắc

**Files:**
- Modify: `app/server/routes/rules.js`
- Test: `app/server/routes/rules.test.js` (dùng lại gw giả và `localChat` giả của tệp)

**Interfaces:**
- Consumes: bảng `api.rule_suggestions` (Task 1).
- Produces:
  - `POST /api/rules/:code/suggest`: giữ nguyên câu trả lời `{ rules }`. Thêm bước ghi theo `(code, req.user.username, article)`: có quy tắc thì POST `/data/rule_suggestions?on_conflict=service_code,created_by,article` với `prefer: 'resolution=merge-duplicates,return=minimal'`; không có quy tắc nào thì DELETE dòng đó.
  - `GET /api/rules/:code/suggestions` (`staffAny`) → `[{ article, rules }]` của chính người gọi, `order=created_at.asc`.
  - `PUT /api/rules/:code/suggestions/:article` (`cvOnly`, `ARTICLE_ID` cho `:article`, ngoài mẫu thì 404) với thân `{ rules }` là phần còn lại sau khi dùng hoặc bỏ → `{ rules }`.
    - Không có dòng lưu: 404 `Không tìm thấy đề xuất`.
    - `rules` không phải mảng, dài hơn bản lưu, hoặc có quy tắc không `isDeepStrictEqual` với một quy tắc lưu chưa bị ghép: 400 `Đề xuất không khớp với đề xuất đã lưu`. Mỗi quy tắc lưu chỉ ghép được một lần.
    - `rules` rỗng: DELETE dòng. Không rỗng: PATCH `rules`.

- [ ] **Step 1: Viết test lỗi trước** trong `rules.test.js`:
  - `suggest stores the answer per officer and article`: gw giả nhận POST tới `rule_suggestions` có `created_by: 'chuyenvien.an'` và `rules` bằng câu trả lời.
  - `a suggestion with no rule clears the stored one`: `localChat` giả trả rỗng → gw nhận DELETE.
  - `get lists only the caller's suggestions`: URL gw có `created_by=eq.chuyenvien.an`.
  - `put keeps the rules left and deletes an empty set`: lưu `[A, B]`, PUT `[B]` → PATCH `[B]`; PUT `[]` → DELETE.
  - `put refuses rules that were not suggested`: PUT `[C]`, PUT `[A, A]` khi lưu `[A]`, PUT `[A, B, C]` khi lưu `[A, B]` → cả ba trả 400.

- [ ] **Step 2: Chạy thấy đỏ**

Run: `cd app && node --test server/routes/rules.test.js`
Expected: FAIL ở 5 test mới.

- [ ] **Step 3: Viết code** trong `ruleRoutes`. Phép ghép tập con là một hàm thuần `isSubsetOf(stored, sent): boolean` đặt trong `rules.js`, dùng `isDeepStrictEqual` của `node:util`.

- [ ] **Step 4: Chạy thấy xanh**

Run: `cd app && node --test server/routes/rules.test.js`
Expected: PASS toàn tệp.

- [ ] **Step 5: Commit**

```bash
git add app/server/routes/rules.js app/server/routes/rules.test.js
git commit -m "feat: keep the rule suggestions an officer has not used"
```

---

### Task 4: Gói chặn khi còn đề xuất của người trình

**Files:**
- Create: `app/server/suggestions.js`
- Create: `app/server/suggestions.test.js`
- Modify: `app/server/bundles.js` (`checkBundle`, `submitBundle`)
- Modify: `app/server/routes/drafts.js:84-94` (truyền `user: req.user` vào `checkBundle` và `submitBundle`; `submitBundle` đã nhận `user`)
- Test: `app/server/bundles.test.js`

**Interfaces:**
- Consumes: `dismissed_at` (Task 1), `rule_suggestions` (Task 1), `PART_LABEL` từ `bundles.js`. Để khỏi import vòng, `suggestions.js` tự viết nhãn trong chuỗi.
- Produces:
  - `pendingSuggestions({ gw, token, code, user }): Promise<Array<{ kind: 'thu-tuc' | 'quy-tac', message: string }>>`. Không có `user` thì trả `[]`.
    - Mỗi lần đọc `form` chưa áp dụng, chưa bỏ, của `user.username` → `{ kind: 'thu-tuc', message: '«Tờ khai»: Còn ${items.length} trường AI đọc từ «${file_name}» chưa rà. Hãy rà xong hoặc bỏ lần đọc đó.' }`.
    - Tổng số quy tắc trong `rule_suggestions` của `user.username`, nếu lớn hơn 0 → một `{ kind: 'quy-tac', message: '«Quy tắc»: Còn ${n} đề xuất của AI chưa dùng hoặc bỏ.' }`.
  - `checkBundle({ gw, token, code, now, effectiveFrom, user })`: `blockers` = `[...await pendingSuggestions(...), ...blockersOf(...)]`. `parts` giữ nguyên.
  - `submitBundle` truyền `user` vào `checkBundle`. Đường thử lại (đã có phần chờ duyệt) giữ nguyên.

- [ ] **Step 1: Viết test lỗi trước**
  - `suggestions.test.js`, `open readings and rule suggestions become blockers`: gw giả trả một lần đọc (3 items, `file_name: 'to-khai.docx'`) và hai dòng đề xuất (1 và 2 quy tắc) → đúng hai mục với hai câu ở trên (`Còn 3 trường…`, `Còn 3 đề xuất…`). URL gw có `applied_at=is.null`, `dismissed_at=is.null`, `created_by=eq.chuyenvien.an`.
  - `suggestions.test.js`, `another officer's suggestions do not block`: gọi với `user: { username: 'lanhdao.so' }`, gw giả lọc theo `created_by` → `[]`.
  - `suggestions.test.js`, `no user, no blocker`: → `[]`, gw không bị gọi.
  - `bundles.test.js`, `submit refuses while the submitter has open suggestions`: `submitBundle` ném 422 với `errors` chứa câu «Tờ khai» ở trên, và không có draft nào được tạo.

- [ ] **Step 2: Chạy thấy đỏ**

Run: `cd app && node --test server/suggestions.test.js server/bundles.test.js`
Expected: FAIL (thiếu module `suggestions.js`; test submit không thấy 422).

- [ ] **Step 3: Viết `pendingSuggestions`**, rồi nối vào `checkBundle` và route. Hai truy vấn chạy bằng `Promise.all`.

- [ ] **Step 4: Chạy thấy xanh**

Run: `cd app && npm test`
Expected: PASS. Test `bundles.test.js` cũ không truyền `user` nên không bị ảnh hưởng.

- [ ] **Step 5: Commit**, kèm dòng CHANGELOG `### Đã thêm`: «Xưởng: không trình được khi còn trường tờ khai hay đề xuất quy tắc của AI mà chính bạn chưa rà; phép kiểm gói nói rõ còn gì.»

```bash
git add app/server/suggestions.js app/server/suggestions.test.js app/server/bundles.js app/server/bundles.test.js app/server/routes/drafts.js CHANGELOG.md
git commit -m "feat: block a bundle while its submitter has unreviewed AI suggestions"
```

---

### Task 5: Trang mở lại lần đọc tờ khai

**Files:**
- Modify: `app/web/lib/reader.js` (sự kiện `restore` của `readerReducer`, hàm `openReading`)
- Test: `app/web/lib/reader.test.js`
- Modify: `app/web/app/(so)/thiet-ke/DocReader.js` (prop `resume`)
- Modify: `app/web/app/(so)/thiet-ke/Reading.js` (`readerFor` nhận `resume`; thành phần `ResumeReading`; `Provenance` ghi «đã bỏ»)
- Modify: `app/web/app/(so)/thiet-ke/page.js` (dòng 1022–1026: hiện `ResumeReading` và truyền `resume`)

**Interfaces:**
- Consumes: GET một lần đọc, dismiss, `dismissed_at` trong danh sách (Task 2).
- Produces:
  - `readerReducer(state, { t: 'restore', id, name, pages, lines, items })` → `{ ...READER_IDLE, id, name, pages, lines, items, status: 'done', done: { count: items.length } }`.
  - `openReading(rows): row | null`: dòng đầu tiên (danh sách đã xếp mới nhất trước) có `kind === 'form'`, `applied_at == null` và `dismissed_at == null`.
  - `DocReader({ …, resume })`: `resume` là id lần đọc hoặc null. Khi có `resume`, lúc mở trình đọc thì gọi `api(\`/designer/services/${code}/readings/${resume}\`)` rồi dispatch `restore`. Lỗi thì dispatch `{ t: 'error', code: 'reading-failed', message: readerHttpMessage(e) }`. `start` thắng `resume` khi có cả hai.
  - `ResumeReading({ row, onResume, onDismiss })`: một dòng `Còn kết quả AI đọc từ «${row.file_name}» chưa rà.` kèm hai nút `btn btn-sm` «Rà tiếp» và «Bỏ lần đọc này». Lỗi khi bỏ hiện ngay dưới dòng, trong `role="alert"`.
  - `page.js`:
    - Hiện `ResumeReading` khi `openReading(readings.rows)` khác null và `reading === null`.
    - «Rà tiếp» mở trình đọc `form` với `resume = row.id`.
    - «Bỏ lần đọc này» POST dismiss rồi `loadReadings(s.identifier)`.
    - Đóng trình đọc hay áp dụng xong cũng `loadReadings`, để dòng nhắc hiện lại hoặc biến mất cho đúng.

- [ ] **Step 1: Viết test lỗi trước** trong `reader.test.js`:
  - `restore shows a stored reading as done`: assert `status === 'done'`, `items` bằng đầu vào, `done.count === items.length`, `error === null`.
  - `openReading picks the newest open form reading`: các dòng `[applied, dismissed, open-old]` → `open-old`; danh sách rỗng hoặc chỉ có dòng `kind: 'flow'` → `null`.

- [ ] **Step 2: Chạy thấy đỏ**

Run: `cd app && node --test web/lib/reader.test.js`
Expected: FAIL (`openReading` không có; `restore` trả nguyên state).

- [ ] **Step 3: Viết hai hàm trong `reader.js`**, rồi `resume` trong `DocReader`, `ResumeReading` và sửa `Provenance` (`row.applied_at ? … : row.dismissed_at ? 'đã bỏ' : 'chưa áp dụng'`), rồi nối vào `page.js`.

- [ ] **Step 4: Chạy thấy xanh**

Run: `cd app && npm test && npm run lint`
Expected: PASS, lint sạch.

- [ ] **Step 5: Commit**

```bash
git add app/web/lib/reader.js app/web/lib/reader.test.js "app/web/app/(so)/thiet-ke/DocReader.js" "app/web/app/(so)/thiet-ke/Reading.js" "app/web/app/(so)/thiet-ke/page.js"
git commit -m "feat: resume or drop a form reading after a reload"
```

---

### Task 6: Thẻ Quy tắc giữ đề xuất qua lần tải lại

**Files:**
- Modify: `app/web/app/(so)/thiet-ke/RulesTab.js`

**Interfaces:**
- Consumes: GET và PUT `/rules/:code/suggestions…` (Task 3).
- Produces:
  - Lúc tải thẻ (cùng `Promise.all` ở dòng ~176), gọi thêm `api(\`/rules/${code}/suggestions\`)` → `setGroups(list.map((g) => ({ article: g.article, status: 'ready', rules: g.rules, message: '' })))`. Lỗi ở lời gọi này không làm hỏng thẻ: groups để rỗng, và hiện `<p className="rule-error" role="alert">Chưa tải được đề xuất AI đã lưu. {message}</p>` trong hộp đề xuất.
  - `useProposal(article, proposal)` và hàm mới `dropProposal(article, proposal)`: cả hai bỏ `proposal` khỏi nhóm trên màn rồi gọi `api(\`/rules/${code}/suggestions/${article}\`, { method: 'PUT', body: { rules: còn lại } })`. PUT lỗi thì trả nhóm về như trước và hiện `message` của nhóm.
  - Mỗi đề xuất có thêm nút `btn btn-sm` «Bỏ» bên cạnh «Dùng đề xuất».

- [ ] **Step 1: Viết test e2e lỗi trước** trong `e2e/xuong.spec.mjs`, `rule suggestions survive a reload`:
  - Mock cả ba route, vì khi `suggest` bị mock thì máy chủ thật không có dòng nào: POST `**/api/rules/*/suggest` trả hai quy tắc; GET `**/api/rules/*/suggestions` trả đúng hai quy tắc đó; PUT `**/api/rules/*/suggestions/*` trả `{ rules }` đã gửi. Lưu và kiểm tập con phía máy chủ đã có test ở Task 3.
  - Tải lại trang → thấy hai mục «Dùng đề xuất». Bấm «Bỏ» một mục → còn một mục, và PUT được gọi với `rules.length === 1`.

- [ ] **Step 2: Chạy thấy đỏ**

Run: `./scripts/e2e-browser.sh xuong.spec.mjs -g "rule suggestions survive a reload"`
Expected: FAIL (không có nút «Bỏ», và nhóm rỗng sau khi tải lại).

- [ ] **Step 3: Viết code** như mục Produces.

- [ ] **Step 4: Chạy thấy xanh**

Run: `./scripts/e2e-browser.sh xuong.spec.mjs` và `cd app && npm run lint`
Expected: PASS cả tệp spec, lint sạch.

- [ ] **Step 5: Commit**, kèm dòng CHANGELOG `### Đã thêm`: «Xưởng: đề xuất quy tắc của AI còn sau khi tải lại trang; mỗi đề xuất có thêm nút Bỏ.»

```bash
git add "app/web/app/(so)/thiet-ke/RulesTab.js" e2e/xuong.spec.mjs CHANGELOG.md
git commit -m "feat: keep rule suggestions on screen across a reload"
```

---

### Task 7: e2e cho tờ khai tải lại, và dọn dữ liệu sau khi chạy

**Files:**
- Create: `e2e/lib/clean.sql`
- Create: `e2e/teardown.mjs`
- Modify: `e2e/playwright.config.mjs` (`globalTeardown: './teardown.mjs'`)
- Modify: `e2e/xuong.spec.mjs` (test `an unreviewed form reading survives a reload`)
- Modify: `CONTRIBUTING.md` (bảng lệnh: `e2e-browser.sh` dọn mã `e2e-%` và câu hỏi «(kiểm thử» sau khi chạy)

**Interfaces:**
- Consumes: route GET lần đọc (Task 2), `ResumeReading` (Task 5).
- Produces:
  - `e2e/lib/clean.sql`, một giao dịch `BEGIN … COMMIT`, xoá theo thứ tự khoá ngoại với `ref` hoặc `service_code` hoặc `code` `LIKE 'e2e-%'`, lần lượt: `api.trial_runs`, `api.drafts`, `api.service_rule_versions`, `api.service_workflow_versions`, `api.service_versions`, `api.service_rules`, `api.service_workflows`, `api.rule_suggestions`, `api.service_readings`, `api.knowledge_items` (`service_code`), `api.services`.
    - Câu hỏi: `UPDATE api.questions SET merged_into = NULL WHERE merged_into IN (SELECT id FROM api.questions WHERE question LIKE '%(kiểm thử%')`, rồi `DELETE FROM api.questions WHERE question LIKE '%(kiểm thử%'` (`question_messages` tự xoá theo `ON DELETE CASCADE`).
    - Không đụng `api.approval_events`: bảng chỉ được ghi thêm, và trigger `append_only` sẽ chặn.
    - Ghi chú `-- ponytail: Flowable instances of the deleted drafts stay; nothing lists them once the rows are gone, clean Flowable too if they ever show.`
  - `e2e/teardown.mjs`, `export default async function teardown()`:
    - Chạy `docker compose --env-file ${process.env.ENV_FILE ?? '.env'} exec -T postgres psql -U postgres -v ON_ERROR_STOP=1 -q` từ thư mục gốc repo (`new URL('..', import.meta.url)`), stdin là `clean.sql`. Dùng `spawnSync` của `node:child_process`.
    - Mã thoát khác 0 thì `console.warn` một dòng kèm stderr, không ném lỗi: dọn hỏng không làm đỏ một lượt chạy đã xanh.
    - `E2E_KEEP=1` thì bỏ qua bước dọn, để còn xem dữ liệu khi gỡ lỗi.

- [ ] **Step 1: Viết test e2e lỗi trước**, `an unreviewed form reading survives a reload`:
  - Mock POST `**/readings?kind=form` (stream như các test đọc tờ khai sẵn có trong `xuong.spec.mjs`, có `id` cố định), GET `**/readings` (danh sách một dòng `kind: 'form'`, `applied_at: null`, `dismissed_at: null`, đúng `id` đó), và GET `**/readings/<id>` (trả `lines` cùng `items` của stream).
  - Đọc tờ khai, không áp dụng, tải lại trang, sang bước Tờ khai → thấy dòng `Còn kết quả AI đọc từ «mau-don.docx» chưa rà.`
  - Bấm «Rà tiếp» → trình đọc hiện đủ số thẻ như trước khi tải lại.

- [ ] **Step 2: Kiểm test bắt được lỗi.** Task 5 đã xong nên test xanh ngay; tạm bỏ `<ResumeReading>` khỏi `page.js` để thấy test đỏ, rồi trả lại.

Run: `./scripts/e2e-browser.sh xuong.spec.mjs -g "survives a reload"`
Expected: FAIL khi bỏ `ResumeReading`, PASS khi trả lại.

- [ ] **Step 3: Viết `clean.sql`, `teardown.mjs`, sửa config và `CONTRIBUTING.md`.**

- [ ] **Step 4: Kiểm dọn thật**

Run: `./scripts/e2e-browser.sh xuong.spec.mjs`, rồi `docker compose exec -T postgres psql -U postgres -tAc "SELECT count(*) FROM api.services WHERE code LIKE 'e2e-%'"`
Expected: spec PASS; câu đếm in `0`. Chạy `./scripts/smoke.sh` vẫn xanh, chứng tỏ dữ liệu `seed-demo.py` còn nguyên.

- [ ] **Step 5: Commit**, kèm dòng CHANGELOG `### Đã thêm`: «e2e trình duyệt dọn các thủ tục `e2e-…` và câu hỏi «(kiểm thử)» sau khi chạy; đặt `E2E_KEEP=1` để giữ lại.»

```bash
git add e2e/lib/clean.sql e2e/teardown.mjs e2e/playwright.config.mjs e2e/xuong.spec.mjs CONTRIBUTING.md CHANGELOG.md
git commit -m "test: clean the e2e procedures and questions after a browser run"
```

---

## Kiểm chứng cả đợt

- `cd app && npm test`, `cd app && npm run lint`, `uvx reuse lint`, `./scripts/test-sql.sh`, `./scripts/smoke.sh`, `./scripts/e2e.sh`, `./scripts/e2e-browser.sh xuong.spec.mjs`.
- Kiểm tay, vai `chuyenvien.an`, host Ollama bật:
  1. Phác thủ tục `2.000635` với `to-khai-mau.docx`. Không rà mà tải lại trang, sang Tờ khai, bấm «Rà tiếp» → đủ trường.
  2. Ở thẻ Quy tắc, nhờ AI đề xuất cho một Điều rồi tải lại → đề xuất còn. Bấm «Bỏ» một mục rồi tải lại → mục đó không quay lại.
  3. Vào Rà và trình: thấy hai câu chặn «Tờ khai» và «Quy tắc». Rà xong hoặc bỏ hết thì câu chặn mất.
  4. Đăng nhập `lanhdao.so`, mở cùng thủ tục: không thấy đề xuất của `chuyenvien.an`, phép kiểm không có hai câu chặn đó.
- Rà cả nhánh bằng `superpowers:requesting-code-review` trước khi mở PR.
