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
# Phiếu việc cần làm và gửi phiếu qua email: kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang `/phieu` cho người dân biết việc tiếp theo, tự đánh dấu giấy đã có, thấy cảnh báo từ giấy đã xác nhận, giữ một mã suốt đời phiếu, và nhận phiếu qua email.

**Architecture:** Máy chủ vẫn tính phiếu từ thủ tục, quy tắc và những gì đã lưu; thêm ba thứ vào dòng phiếu (dấu tích tay, cảnh báo không có giá trị, thời điểm cập nhật) và một mục `next` trong kết quả. `PATCH /public/checklists/:code` gộp thay đổi vào cùng một mã. Một mô-đun thuần `sheetState.js` giữ luật cảnh báo và việc tiếp theo; `mail.js` dựng và gửi thư bằng `nodemailer`. Trang chỉ hiển thị những gì máy chủ trả.

**Tech Stack:** Node 22, Fastify, PostgreSQL qua cổng dữ liệu (`gw`), Next.js (`app/web`), `node:test`, `nodemailer` 10.6.0 (mới).

**Spec:** `docs/design/2026-11-16-phieu-viec-can-lam-design.md`

## Global Constraints

- Làm trên nhánh `feat/phieu-viec-can-lam` tạo từ `main`. Không đẩy, không mở PR khi người dùng chưa cho phép.
- Thư viện mới duy nhất là `nodemailer` 10.6.0 (MIT-0). Cần thêm thư viện nào khác thì dừng lại và hỏi.
- Giá trị đọc từ giấy (họ tên, số giấy tờ, ngày sinh) và địa chỉ email không được ghi vào cơ sở dữ liệu, nhật ký hay `usage_events`, và không xuất hiện trong thư.
- Migration không sửa hay xoá dữ liệu và chạy lại được nhiều lần (mọi tệp `app/sql/*.sql` chạy mỗi lần khởi động).
- Biến môi trường mới: `SMTP_HOST` (trống là tắt email), `SMTP_PORT` (mặc định `587`), `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` (mặc định bằng `SMTP_USER`), `MAIL_DAILY_MAX` (mặc định `200`). Thêm vào `.env.example`, `scripts/init-env.sh` và bảng cấu hình của README. `SMTP_PASS` không được in hay log.
- Bản cài sạch không có SMTP vẫn chạy đủ; chỉ ẩn phần email.
- Giao diện theo `DESIGN.md`; Task 1 sửa `DESIGN.md` trước mọi thay đổi giao diện. Một màn chỉ có một nút chính.
- Mọi tệp mới mang header Apache-2.0 của `CLAUDE.md`. Không viết chuỗi thẻ SPDX ở ngoài header.
- Commit: `<type>: <description>` bằng tiếng Anh, một thay đổi một commit, tác giả `ttadev24`, không có dấu vết công cụ AI, không `Co-authored-by`.
- Thay đổi người dùng thấy được ghi vào `[Unreleased]` của `CHANGELOG.md` trong cùng commit.
- **Nhịp kiểm thử:** trong mỗi task chỉ chạy `node --test <tệp test của task>` từ thư mục `app`. Bộ đầy đủ (`npm test`, `npm run lint`, `uvx reuse lint`, `test-sql.sh`, `e2e.sh`, `e2e-browser.sh`) chạy một lần ở Task 10; lỗi gom lại sửa ở đó.

## Review Focus

1. **Lần cập nhật rỗng từ máy khác** (`PATCH` với `{}` hoặc chỉ `tick`): giấy đã xác nhận, dấu tích và cảnh báo đã lưu giữ nguyên. Test ở Task 5.
2. **Phiếu cũ và khoá lạ:** dòng phiếu có từ trước migration, hoặc `ticked` trỏ tới một giấy thủ tục không còn đòi, vẫn mở được; khoá lạ bị bỏ qua. Đánh dấu một khoá không thuộc phiếu trả 400. Test ở Task 5.
3. **Thủ tục thiếu một phần:** không có tờ khai (`2.000815`), không có giấy bắt buộc, không có liên kết Cổng, hoặc chỉ còn thiếu giấy không chụp được. `next` vẫn ra đúng bước, không sập. Test ở Task 4.
4. **Địa chỉ email xấu:** rỗng, dài quá 254 ký tự, có xuống dòng, có dấu phẩy hay hai địa chỉ. Trả 400 và không gọi SMTP. Test ở Task 6.
5. **SMTP lỗi hoặc treo:** người dân nhận câu lỗi tiếng Việt, phiếu không đổi, nhật ký không có địa chỉ. Test ở Task 6.

---

### Task 1: Sửa `DESIGN.md` và design luồng mới

**Files:**
- Modify: `DESIGN.md` (mục C hành trình 1 dòng "Take the checklist"; mục 5 Components: Button, Sheet fact, thêm các thành phần phiếu mới; đoạn Chữ lớn của phiếu)
- Modify: `docs/design/2026-11-13-luong-moi-design.md` (mục 2 và 6.3)

- [ ] **Step 1: Sửa `DESIGN.md`.** Viết bằng tiếng Anh như phần còn lại của tệp, đủ các ý sau:
  - Dòng "Take the checklist": người dân làm việc tiếp theo mà phiếu nêu, đánh dấu giấy đã có, giữ mã hoặc gửi phiếu vào email. Nút chính là nút của bước hiện tại (bảng ở spec 6.4); "Nộp trên Cổng Dịch vụ công" là nút phụ cho tới bước cuối.
  - Thành phần mới **Next step** (`.check-next`): nhãn "Việc tiếp theo", một câu, một nút chính, tối đa một nút phụ và liên kết Cổng.
  - Thành phần mới **Sheet note** (`.check-notes`): các lưu ý của thủ tục, ngay dưới tiêu đề, nhãn "Lưu ý".
  - Thành phần mới **Sheet warning** (`.check-issues`): cảnh báo từ giấy đã xác nhận, tông `--warn`, có chữ và biểu tượng, không chỉ dùng màu; cảnh báo đã xem chuyển sang tông trung tính.
  - **Paper row**: tên ngắn 15px/600, trạng thái "Đã có", "Chưa có", "Có thể cần"; nguyên văn quy định trong nhóm gập "Xem quy định"; mỗi dòng tối đa hai nút phụ ("Chụp" hoặc "Tải tờ khai", và "Tôi có sẵn" hoặc "Bỏ đánh dấu").
  - Thành phần mới **Keep the sheet** (`.check-keep`): QR, mã, dòng "giữ đến dd/mm/yyyy", câu "Quét mã hoặc nhập mã ở trang Phiếu để mở lại trên máy khác.", nút "Gửi vào email" và "In phiếu"; ô nhập email mở tại chỗ kèm câu "Địa chỉ chỉ dùng để gửi thư này, VNeGov không lưu lại."; ẩn toàn bộ phần email khi máy chủ chưa bật.
  - Chữ lớn: màn đầu là việc tiếp theo và lưu ý; mỗi giấy một màn có "Tôi có sẵn"; màn cuối có "Gửi phiếu vào email".
  - Bản in: bỏ nút, mở sẵn nguyên văn quy định, giữ lưu ý, cảnh báo, QR, mã và ngày hết hạn.
- [ ] **Step 2: Thêm ghi chú "*Sửa đổi 2026-11-16:*" vào design luồng mới**, theo cách ghi của mục 6.1 tệp đó: ở mục 2 (dòng không gửi email vẫn đúng cho việc báo có câu trả lời; phiếu được gửi email khi người dân yêu cầu) và ở mục 6.3 (một mã, dấu tích tay, việc tiếp theo, cảnh báo), cả hai trỏ tới spec của kế hoạch này.
- [ ] **Step 3: Kiểm header.** Run: `bash scripts/check-header.sh DESIGN.md && bash scripts/check-header.sh docs/design/2026-11-13-luong-moi-design.md`. Expected: không in gì, mã thoát 0.
- [ ] **Step 4: Commit** `docs: describe the checklist as a to-do sheet with a next step and e-mail`.

### Task 2: Migration cho phiếu và loại sự kiện mới

**Files:**
- Create: `app/sql/026_checklist_tasks.sql`
- Test: `app/sql/tests/026_checklist_tasks_test.sql`

**Interfaces:**
- Produces: cột `api.checklists.ticked jsonb NOT NULL DEFAULT '[]'` (mảng khoá dòng), `issues jsonb NOT NULL DEFAULT '[]'` (mảng), `updated_at timestamptz NOT NULL DEFAULT now()`; `api.usage_events.kind` nhận thêm `'gui-phieu-email'`.

- [ ] **Step 1: Viết test hỏng** theo mẫu `app/sql/tests/015_checklists_test.sql` (`BEGIN … ROLLBACK`, `SET LOCAL ROLE app_service`): một dòng mới có `ticked = '[]'`, `issues = '[]'`, `updated_at IS NOT NULL`; `ticked = '{"a":1}'` và `issues = '{"a":1}'` bị `check_violation`; `UPDATE api.checklists SET ticked = '["can-cuoc"]', updated_at = now()` chạy được; `INSERT INTO api.usage_events (kind) VALUES ('gui-phieu-email')` chạy được; `kind = 'khac'` vẫn bị `check_violation`.
- [ ] **Step 2: Viết migration.** `ALTER TABLE … ADD COLUMN IF NOT EXISTS` cho ba cột. Với `usage_events`: xem tên ràng buộc hiện có bằng `\d api.usage_events` trên stack đang chạy (mặc định `usage_events_kind_check`), rồi `DROP CONSTRAINT IF EXISTS` và `ADD CONSTRAINT` cùng tên với danh sách cũ của `app/sql/016_usage_events.sql` cộng `'gui-phieu-email'`. Kết thúc bằng `NOTIFY pgrst, 'reload schema';`. Không sửa `016_usage_events.sql`.
- [ ] **Step 3: Commit** `feat: store manual ticks, warnings and the last update of a checklist`. (`test-sql.sh` chạy ở Task 10.)

### Task 3: Tên ngắn của giấy

**Files:**
- Modify: `app/data/services/1.000894.jsonld`, `1.001193.jsonld`, `1.004873.jsonld`, `2.000815.jsonld`
- Modify: `app/server/rules.js` (`evaluateChecklist`), `app/server/checklists.js` (truyền tên loại giấy)
- Modify: `app/web/lib/workshop.js`, `app/web/app/(so)/thiet-ke/FormParts.js` (ô tên giấy của `DocumentList`)
- Modify: `docs/architecture.md` (đoạn nói về `documentsRequired`, thêm `x:shortName`)
- Test: `app/server/rules.test.js`, `app/web/lib/workshop.test.js`

**Interfaces:**
- Produces: `evaluateChecklist({ service, ruleSet, facts, confirmed, ticked = [], ward, typeNames = new Map() })`. Mỗi dòng có thêm `title: string` và `canPhoto: boolean`.
  - `title` = `x:shortName` của mục, không có thì `typeNames.get(docType)`, không có thì `name`. Giấy do quy tắc thêm (`add-doc`) dùng cùng luật trên `op.doc`.
  - `canPhoto` đúng khi `docType` có trong `typeNames` và khác `'to-khai'`.
  - Dòng có `key` nằm trong `ticked` và chưa có ảnh xác nhận thì `status: 'have'`, `source: 'tu-danh-dau'`. Ảnh xác nhận thắng dấu tích tay.
- Produces: `renameDocument(doc, name)` trong `app/web/lib/workshop.js`: trả bản sao của `doc` với `name` mới; bỏ `x:shortName` khi `name` khác tên cũ, giữ nguyên khi bằng.

Tên ngắn viết vào dữ liệu (`x:shortName` của từng mục, theo `key`):

| Thủ tục | `key` | `x:shortName` |
|---|---|---|
| 1.000894 | `to-khai` | Tờ khai đăng ký kết hôn |
| 1.000894 | `can-cuoc` | Căn cước của hai bên nam, nữ (bản chính) |
| 1.001193 | `to-khai` | Tờ khai đăng ký khai sinh |
| 1.001193 | `giay-chung-sinh` | Giấy chứng sinh, hoặc giấy tờ thay thế về việc sinh |
| 1.001193 | `can-cuoc` | Căn cước của người đi đăng ký (bản chính) |
| 1.004873 | `to-khai` | Tờ khai cấp Giấy xác nhận tình trạng hôn nhân |
| 1.004873 | `can-cuoc` | Căn cước của người yêu cầu (bản chính) |
| 1.004873 | `xac-nhan-hon-nhan-cu` | Giấy xác nhận tình trạng hôn nhân đã cấp trước đó |
| 2.000815 | `ban-chinh` | Bản chính giấy tờ cần chứng thực |
| 2.000815 | `ban-sao` | Bản sao cần chứng thực |

Các mục `xac-nhan-cu-tru` và `van-ban-uy-quyen` không cần `x:shortName`: tên loại giấy trong `doc-types.json` đã đủ ngắn. Mục `x:kind: note` không có tên ngắn.

- [ ] **Step 1: Viết test hỏng** trong `rules.test.js`:
  - `a row takes its short name from x:shortName`: với `1.000894`, dòng `can-cuoc` có `title === 'Căn cước của hai bên nam, nữ (bản chính)'` và `name` vẫn là nguyên văn.
  - `a row without a short name falls back to the type name, then to the full name`: dòng `xac-nhan-cu-tru` có `title === 'Giấy xác nhận thông tin về cư trú'` khi truyền `typeNames`; một mục không `docType`, không `x:shortName` có `title === name`.
  - `only a typed paper other than the form can be photographed`: `can-cuoc` `canPhoto === true`; `to-khai` và `ban-chinh` (`2.000815`) `false`.
  - `a manual tick counts as have with its own source`: `ticked: ['ban-chinh']` cho `status 'have'`, `source 'tu-danh-dau'`, `requiredDone` tăng 1.
  - `a confirmed photo wins over a manual tick`: `ticked: ['can-cuoc']` cùng `confirmed: [{ docType: 'can-cuoc', source: 'anh-1' }]` cho `source 'anh-1'`.
  - `a tick for a paper the procedure does not ask for is ignored`.
- [ ] **Step 2: Viết test hỏng** trong `workshop.test.js`: `renaming a paper drops its short name` và `saving the same name keeps the short name`. Đọc đường lưu thủ tục của Xưởng ở máy chủ (`app/server/designer.js` và tuyến `PUT /api/designer/services/:code`); nếu có bước nào lọc khoá của một mục `documentsRequired` thì thêm test `saving a procedure keeps the short names of its papers` vào tệp test của bước đó và cho `x:shortName` đi qua (chuỗi tối đa 200 ký tự).
- [ ] **Step 3: Chạy.** Run: `cd app && node --test server/rules.test.js web/lib/workshop.test.js`. Expected: các test mới FAIL.
- [ ] **Step 4: Sửa `evaluateChecklist`, thêm `renameDocument`, cho ô tên giấy của `DocumentList` gọi `renameDocument`, thêm `x:shortName` vào bốn tệp dữ liệu, cho `checklists.js` truyền `typeNames: DOC_TYPE_NAMES`.** Đối chiếu từng tên ngắn với nguyên văn của mục; tên nào nói khác nguyên văn thì dừng lại và báo.
- [ ] **Step 5: Chạy lại.** Expected: PASS, kể cả các test cũ của hai tệp.
- [ ] **Step 6: Commit** `feat: give each paper of a procedure a short name`.

### Task 4: Trạng thái của phiếu (`sheetState.js`)

**Files:**
- Create: `app/server/sheetState.js`
- Modify: `app/server/paperChecks.js` (thêm `validReading`, chuyển từ `routes/papers.js`), `app/server/routes/papers.js` (dùng bản đã chuyển)
- Test: `app/server/sheetState.test.js`

**Interfaces:**
- Consumes: `crossCheck(readings)`, `fieldIssues(reading, catalog)` của `paperChecks.js`; dòng phiếu của Task 3 (`title`, `canPhoto`, `status`, `required`, `docType`, `key`).
- Produces: `validReading(r): boolean` xuất từ `paperChecks.js`, cùng luật như hàm hiện có trong `routes/papers.js`.
- Produces: `sheetIssues(readings, catalog): Issue[]`, `Issue = { kind: 'mismatch' | 'missing' | 'format', fieldId: string, papers: string[] }`. `papers` là các `docType` liên quan, xếp tăng dần. Không có trường nào chứa giá trị. Hai cảnh báo cùng khoá chỉ giữ một.
- Produces: `issueKey(issue): string` = `` `${kind}|${fieldId}|${papers.join('+')}` ``.
- Produces: `mergeIssues(stored, computed, present): StoredIssue[]`, `StoredIssue = Issue & { seen: boolean }`. `present` là các `docType` có trong lần gọi. Giữ cảnh báo đã lưu có ít nhất một giấy không nằm trong `present`; thay phần còn lại bằng `computed`; `seen` của cảnh báo trùng khoá được giữ, cảnh báo mới có `seen: false`.
- Produces: `issueText(issue, catalog): string`. `A`, `B` là tên loại giấy trong `catalog`, `label` là nhãn trường (không tìm thấy thì dùng `fieldId`):
  - `mismatch` + `holderName`: `Họ tên ghi khác nhau giữa ${A} và ${B}.`
  - `mismatch` + `holderBirthDate`: `Ngày sinh ghi khác nhau giữa ${A} và ${B}.`
  - `missing`: `Tờ khai còn trống ô: ${label}.`
  - `format`: `${A} sai dạng ở ô: ${label}.`
- Produces: `nextStep({ items, issues, portalUrl, place, catalog }): Next`, `Next = { step, action, key?, text, detail?, hint? }`, chọn theo thứ tự:

| `step` | Khi | `action` | `text` |
|---|---|---|---|
| `review` | có cảnh báo `seen: false` | `retake` | `Giấy tờ của bạn có chỗ cần xem lại` |
| `paper` | còn dòng `required: 'yes'`, `docType !== 'to-khai'`, `status !== 'have'` | `photo` hoặc `tick` | `` `Chuẩn bị: ${title}` `` |
| `form` | dòng `to-khai` bắt buộc chưa `have` | `form` | `Tải tờ khai` |
| `submit` | còn lại | `portal`, hoặc `null` khi không có `portalUrl` | xem dưới |

  - `review`: `detail` là `issueText(cảnh báo chưa xem đầu tiên, catalog)`, `hint` là `Hãy so lại trên giấy thật. Máy đọc sai thì chụp lại; giấy ghi khác nhau thật thì hỏi cán bộ.`
  - `paper`: chọn dòng còn thiếu đầu tiên có `canPhoto` (`action: 'photo'`); không có dòng nào như vậy thì chọn dòng còn thiếu đầu tiên (`action: 'tick'`). `key` là khoá của dòng được chọn.
  - `submit`: có `place` thì `` `Bạn đã đủ giấy. Nộp trên Cổng Dịch vụ công hoặc mang giấy tới ${place}.` ``; không có `place` thì `Bạn đã đủ giấy. Nộp trên Cổng Dịch vụ công.`

- [ ] **Step 1: Viết test hỏng** trong `sheetState.test.js`:
  - `a name mismatch between two papers is stored without the names`: hai bản đọc `can-cuoc` và `giay-khai-sinh` có họ tên gần giống; kết quả `[{ kind: 'mismatch', fieldId: 'holderName', papers: ['can-cuoc', 'giay-khai-sinh'] }]`, và `JSON.stringify(kết quả)` không chứa họ tên nào.
  - `a missing required field of a form is stored with its field id only`.
  - `a warning naming a paper absent from the request is kept`: `stored` có cảnh báo giữa `can-cuoc` và `giay-khai-sinh`, `present = ['can-cuoc']`, `computed = []` thì cảnh báo còn nguyên.
  - `a warning whose papers are all present is replaced by the new result`: cùng `stored`, `present` đủ hai giấy, `computed = []` thì kết quả rỗng.
  - `a seen warning that is found again stays seen, a new one is unseen`.
  - `issueText` cho bốn dạng, so nguyên văn với các mẫu ở trên.
  - `nextStep`: mỗi dòng của bảng một test, cộng các trường hợp của Review Focus 3: `2.000815` (không tờ khai, chỉ thiếu `ban-chinh`) cho `step 'paper'`, `action 'tick'`, `key 'ban-chinh'`; `1.001193` thiếu cả `giay-chung-sinh` và `can-cuoc` cho `action 'photo'`, `key 'can-cuoc'`; thủ tục không có giấy bắt buộc cho `step 'submit'`; không có `portalUrl` cho `action null`; không có `place` cho câu ngắn.
  - `unseen warnings come before missing papers`.
- [ ] **Step 2: Chạy.** Run: `cd app && node --test server/sheetState.test.js`. Expected: FAIL, `Cannot find module`.
- [ ] **Step 3: Viết `sheetState.js`, chuyển `validReading` sang `paperChecks.js`.**
- [ ] **Step 4: Chạy lại** cùng `server/paperChecks.test.js` và test của `routes/papers.js`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: work out a checklist's warnings and its next step`.

### Task 5: Một phiếu, một mã

**Files:**
- Modify: `app/server/checklists.js`, `app/server/routes/checklists.js`, `app/server/index.js` (truyền `ttlDays` nếu cần)
- Test: `app/server/checklists.test.js`, test tuyến của `routes/checklists.js` (tệp đang phủ nó; chưa có thì tạo `app/server/routes/checklists.test.js`)

**Interfaces:**
- Consumes: Task 2 (cột), Task 3 (`evaluateChecklist` với `ticked`, `typeNames`), Task 4 (`sheetIssues`, `mergeIssues`, `issueText`, `nextStep`, `validReading`).
- Produces: `createChecklist({ gw, svc, serviceCode, wardCode, facts, confirmed, papers = [], catalog, ttlDays, layoutOf, log })` trả `{ code, checklist, expiresAt }`.
- Produces: `updateChecklist({ gw, svc, code, wardCode, facts, confirmed = [], papers = [], tick = [], untick = [], seen = false, catalog, ttlDays, now = () => new Date(), layoutOf, log })` trả `{ code, checklist, expiresAt }`, hoặc `null` khi không có phiếu. Luật gộp:
  - `confirmed`: hợp theo `docType`; mục gửi lên thay mục đã lưu cùng `docType`.
  - `facts`: `{ ...đã lưu, ...cleanFacts(gửi lên) }`. `wardCode`: ghi khi có gửi.
  - `tick`, `untick`: mỗi khoá phải là `key` của một dòng trong phiếu đã tính, nếu không thì `HttpError(400, 'Giấy tờ không thuộc phiếu này')`.
  - `papers` (bản đọc có giá trị): chỉ dùng trong lần gọi để tính `sheetIssues`, rồi `mergeIssues(đã lưu, mới, các docType của papers)`. Không có `papers` thì cảnh báo giữ nguyên.
  - `seen: true`: mọi cảnh báo sau khi gộp có `seen: true`.
  - Ghi `updated_at = now()` trong cùng lệnh `PATCH` tới `/data/checklists?code=eq.<mã>`.
- Produces: `loadChecklist(...)` trả thêm `expiresAt`. `expiresAt` = `updated_at` + `ttlDays` ngày, dạng ISO.
- Produces: `checklist` có thêm `issues: [{ text, seen }]` (không có giá trị, không có `docType` thô) và `next` (Task 4). `checklist.summary` = câu tiến độ như hiện nay nhưng dùng `title`, rồi `` ` Việc tiếp theo: ${next.text}.` ``, rồi `` ` Nộp tại ${place}.` `` khi `next.step !== 'submit'` và có `place`.
- Produces: `purgeChecklists` xoá theo `updated_at`.
- Produces: tuyến `PATCH /public/checklists/:code`, `bodyLimit: 65536`, 30 lần mỗi phút. Thân: `{ wardCode?, facts?, confirmed?, papers?, tick?, untick?, seen? }`; `papers` tối đa 10 mục, mỗi mục qua `validReading` và có `docType` trong `catalog`. Không tìm thấy thì 404.
- Produces: `POST /public/checklists` nhận thêm `papers` (cùng luật), `bodyLimit` 65536. `usage_events` kiểu `lap-phieu` chỉ ghi ở `POST`.
- Produces: câu 404 đổi thành `Không tìm thấy phiếu, có thể phiếu đã hết hạn`.
- `catalog` dựng như `routes/papers.js` (`paperCatalog(docTypes, services, formCodes)`); tách phần dựng dùng chung nếu hai tuyến cần cùng một hàm.

- [ ] **Step 1: Viết test hỏng** trong `checklists.test.js` (mở rộng `fakeGw` để nhận `PATCH` và lọc xoá theo `updated_at`):
  - `updating a sheet keeps its code`: tạo, cập nhật thêm một giấy, mã không đổi và chỉ có một dòng trong `db.checklists`.
  - `an empty update loses nothing`: phiếu có một giấy xác nhận, một dấu tích, một cảnh báo; `updateChecklist` với mọi tham số mặc định; ba thứ còn nguyên.
  - `a confirmed paper sent again replaces the stored one of the same type`.
  - `ticking a paper the sheet does not have is refused`: `tick: ['khong-co']` ném `HttpError` 400.
  - `a stored tick for a paper the procedure no longer asks for is ignored`: ghi thẳng `ticked: ['cu']` vào dòng rồi `loadChecklist`; không lỗi, không dòng nào `have`.
  - `a row written before the new columns still opens`: dòng không có `ticked`, `issues`, `updated_at`.
  - `values sent for the checks are never stored`: `papers` có họ tên và số căn cước; sau khi tạo và cập nhật, `JSON.stringify(db.checklists)` và `JSON.stringify(db.calls)` (chỉ các lệnh ghi) không chứa hai chuỗi đó.
  - `marking the warnings seen moves the next step on`: trước là `step 'review'`, sau `seen: true` là bước khác.
  - `the sheet tells when it expires`: `expiresAt` bằng `updated_at` cộng `ttlDays`.
  - `purge removes sheets by their last update`: phiếu tạo 40 ngày trước, cập nhật hôm qua, không bị xoá với `ttlDays: 30`.
  - `the spoken summary names the next step`.
- [ ] **Step 2: Viết test hỏng cho tuyến:** `PATCH` phiếu không có trả 404; `papers` sai dạng trả 400; `POST` ghi một `usage_events`, `PATCH` không ghi.
- [ ] **Step 3: Chạy.** Run: `cd app && node --test server/checklists.test.js server/routes/checklists.test.js`. Expected: FAIL.
- [ ] **Step 4: Viết phần máy chủ.**
- [ ] **Step 5: Chạy lại.** Expected: PASS.
- [ ] **Step 6: Commit** `feat: update a checklist in place and return its next step`.

### Task 6: Gửi phiếu qua email (máy chủ)

**Files:**
- Modify: `app/package.json`, `app/package-lock.json` (thêm `nodemailer` 10.6.0)
- Create: `app/server/mail.js`
- Modify: `app/server/routes/checklists.js`
- Modify: `.env.example`, `scripts/init-env.sh`, `README.md` (bảng cấu hình, "Hạn chế đã biết", "Giấy phép"), `COPYRIGHT.md`, `CHANGELOG.md`
- Create: `docs/adr/0032-gui-phieu-qua-email.md`
- Test: `app/server/mail.test.js`, test tuyến của `routes/checklists.js`

**Interfaces:**
- Consumes: Task 5 (`loadChecklist` trả `{ code, checklist, expiresAt }`).
- Produces: `mailOn(env = process.env): boolean`, đúng khi `SMTP_HOST` khác rỗng.
- Produces: `validAddress(value): boolean`: chuỗi dài 3 đến 254 ký tự, đúng một `@`, phần trước tối đa 64 ký tự, không có khoảng trắng, xuống dòng, dấu phẩy, chấm phẩy, `<` hay `>`.
- Produces: `sheetMail({ code, name, checklist, expiresAt, publicUrl }): { subject, text }`. `subject` = `` `Phiếu chuẩn bị ${code}: ${name}` ``. `text` là chữ thuần, theo thứ tự: tên thủ tục; câu tiến độ; `Việc tiếp theo: …`; từng dòng giấy `` `- [${Đã có|Chưa có|Có thể cần}] ${title}` ``; mục "Lưu ý"; mục "Cần xem lại" (các `issues[].text`); lệ phí, thời hạn, nơi nộp; `` `Mở lại phiếu: ${publicUrl}/phieu?ma=${code}` ``; `` `Phiếu được giữ đến ${dd/mm/yyyy}.` `` (theo giờ `Asia/Ho_Chi_Minh`); `Phiếu chỉ để chuẩn bị, không thay hồ sơ nộp.`; `Ai đó đã nhập địa chỉ này trên VNeGov. Nếu không phải bạn, hãy bỏ qua thư; chúng tôi không lưu địa chỉ của bạn và không gửi thêm thư nào.`
- Produces: `createMailer({ env = process.env, transport } = {})` trả `{ send({ to, subject, text }): Promise<void> }`. Không truyền `transport` thì dựng `nodemailer.createTransport` từ `SMTP_HOST`, `SMTP_PORT` (mặc định 587, `secure` khi cổng là 465), `SMTP_USER`, `SMTP_PASS`, với `connectionTimeout: 10000` và `socketTimeout: 15000`. `from` là `MAIL_FROM`, không có thì `SMTP_USER`.
- Produces: `mailBudget({ dailyMax, perCode = 3, now = () => new Date() })` trả `{ take(code): boolean }`: đếm trong bộ nhớ theo ngày; sai khi quá `dailyMax` thư trong ngày hoặc quá `perCode` thư cho một mã trong ngày.
- Produces: `POST /public/checklists/:code/email`, thân `{ email }`, 3 lần mỗi phút mỗi IP, trả `{ sent: true }`. Lỗi:
  - email đang tắt: 503 `Máy chủ chưa bật gửi email`
  - địa chỉ sai: 400 `Địa chỉ email không hợp lệ`
  - không có phiếu: 404 (câu của Task 5)
  - hết lượt: 429 `Hôm nay chưa gửi thư được, hãy in phiếu hoặc lưu mã`
  - SMTP lỗi: 502 `Chưa gửi được thư lúc này, hãy thử lại hoặc in phiếu`
- Produces: mọi kết quả phiếu (`POST`, `GET`, `PATCH`) có thêm `canEmail: boolean` = `mailOn()`.
- Nhật ký của tuyến chỉ ghi `{ sent: boolean, errClass? }`. Gửi được thì ghi `usage_events` kiểu `gui-phieu-email` với `service_code`; ghi lỗi thì chỉ cảnh báo, không làm hỏng lần gửi.

- [ ] **Step 1: Kiểm giấy phép và cài.** Run: `cd app && npm view nodemailer@10.6.0 license dependencies`. Expected: `license = 'MIT-0'`, không có `dependencies`. Rồi `npm install --save-exact nodemailer@10.6.0`. Kết quả khác thì dừng lại và báo.
- [ ] **Step 2: Viết test hỏng** trong `mail.test.js`, dùng `nodemailer.createTransport({ jsonTransport: true })` làm `transport`:
  - `mail is off without SMTP_HOST`.
  - `validAddress`: nhận `lan@example.com`; từ chối `''`, `lan`, `a@b.c, d@e.f`, `a@b.c\nBcc: x@y.z`, `<a@b.c>`, một chuỗi 255 ký tự.
  - `the mail carries the sheet and its link`: `text` chứa tên thủ tục, mã, `/phieu?ma=<mã>`, một dòng `- [Chưa có] Căn cước của hai bên nam, nữ (bản chính)`, ngày hết hạn dạng `dd/mm/yyyy`, câu "Phiếu chỉ để chuẩn bị".
  - `the mail has no free text and no address in its body`: `text` không chứa địa chỉ người nhận.
  - `the mailer sends to one address with the configured sender`.
  - `the budget stops the fourth mail of a sheet in one day and starts again the next day`; `the budget stops at the daily maximum`.
- [ ] **Step 3: Viết test hỏng cho tuyến** (mailer giả): 503 khi tắt; 400 với địa chỉ xấu và mailer không được gọi; 404; 429 khi hết lượt; mailer ném lỗi thì 502, và các dòng nhật ký thu được không chứa địa chỉ; gửi được thì `{ sent: true }` và có một `usage_events` kiểu `gui-phieu-email`; kết quả `GET` có `canEmail`.
- [ ] **Step 4: Chạy.** Run: `cd app && node --test server/mail.test.js server/routes/checklists.test.js`. Expected: FAIL.
- [ ] **Step 5: Viết `mail.js` và tuyến.**
- [ ] **Step 6: Chạy lại.** Expected: PASS.
- [ ] **Step 7: Tài liệu và cấu hình.** Thêm sáu biến vào `.env.example` (kèm chú thích tiếng Anh: để trống `SMTP_HOST` là tắt; địa chỉ người nhận không được lưu) và `scripts/init-env.sh` (theo cách dòng `ANTHROPIC_API_KEY` đang làm). README: bảng cấu hình, một dòng ở "Hạn chế đã biết" (email cần SMTP của đơn vị triển khai; máy chủ SMTP đó có giữ thư), dòng `nodemailer` ở "Giấy phép". `COPYRIGHT.md`: tên, phiên bản 10.6.0, MIT-0, mô tả, URL lấy từ `npm view nodemailer@10.6.0 homepage repository.url`. ADR 0032 theo mẫu ADR 0031: bối cảnh, quyết định (`nodemailer`, SMTP qua biến môi trường, không lưu địa chỉ, mẫu thư cố định, ba giới hạn gửi), hệ quả (bên thứ ba giữ thư; đơn vị triển khai chịu trách nhiệm về máy chủ SMTP), phương án đã bỏ (`mailto:`, container nhận thư thử).
- [ ] **Step 8: Commit** `feat: send a checklist to an e-mail address without keeping the address`.

### Task 7: Trang phiếu dùng một mã

**Files:**
- Modify: `app/web/lib/paperSession.js`, `app/web/app/(main)/phieu/page.js`
- Test: `app/web/lib/paperSession.test.js`

**Interfaces:**
- Consumes: Task 5 (`PATCH /public/checklists/:code`, `POST` nhận `papers`), `earlierPapers`, `checklistBody` hiện có.
- Produces: `sheetBody(serviceCode, storage)` = `{ ...checklistBody(serviceCode, storage), papers: earlierPapers(storage) }`.
- Produces: `rememberSheet({ serviceCode, code }, storage)`: lưu một bảng `{ [serviceCode]: code }` dưới `PHIEU_KEY`, giữ tối đa 5 thủ tục gần nhất.
- Produces: `rememberedSheet(serviceCode, storage): string | null`: mã của phiếu tab này đã lập cho thủ tục, không còn so giấy hay câu trả lời.
- Produces: `rememberedProcedure(code, storage): string | null`.
- Bản ghi `PHIEU_KEY` dạng cũ (một đối tượng có `serviceCode`, `code`, `confirmed`) được đọc như chưa có gì.

Luồng của `page.js`:
- `?ma=C` và `rememberedProcedure(C)` có giá trị: `PATCH /checklists/C` với `sheetBody` (bỏ `serviceCode`). Như vậy quay lại bằng nút Back sau khi xác nhận thêm giấy trong chat vẫn thấy giấy mới.
- `?ma=C` còn lại: `GET`.
- `?thu-tuc=X`: có `rememberedSheet(X)` thì `PATCH` mã đó (404 thì `POST` mới); chưa có thì `POST` với `sheetBody(X)`. Sau đó `rememberSheet` và `router.replace('/phieu?ma=…')`.
- Tải tờ khai: sau khi tải, `addPaper({ docType: 'to-khai', source: 'tai-xuong' })` rồi `PATCH` cùng mã. Không tạo phiếu mới.
- Trang giữ bốn hàm cho Task 8 và 9: `tick(key)`, `untick(key)`, `markSeen()` (mỗi hàm một `PATCH` rồi `setSheet`), và `sendMail(email)` (`POST /checklists/<mã>/email`, trả lời hứa của lần gọi để thành phần tự hiện kết quả hay lỗi).

- [ ] **Step 1: Viết test hỏng** trong `paperSession.test.js`: `the sheet body carries the confirmed papers with their values for the checks`; `a tab remembers one sheet per procedure whatever papers it holds`; `the procedure of a remembered code is found`; `an old memo is read as no sheet`; `only the last five procedures are kept`. Sửa các test cũ của `rememberedSheet` theo hành vi mới.
- [ ] **Step 2: Chạy.** Run: `cd app && node --test web/lib/paperSession.test.js`. Expected: FAIL.
- [ ] **Step 3: Sửa `paperSession.js` và luồng của `page.js`.** Kiểm `publicApi` trong `app/web/lib/api.js` gửi được `PATCH`; không thì thêm theo cách nó đang xử lý `POST`.
- [ ] **Step 4: Chạy lại.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: keep one code for a checklist across its changes`.

### Task 8: Giao diện phiếu

**Files:**
- Create: `app/web/components/checklist/NextStep.js`, `app/web/components/checklist/KeepSheet.js`
- Modify: `app/web/components/checklist/ChecklistItems.js`, `app/web/components/checklist/ChecklistAside.js`, `app/web/lib/checklistView.js`, `app/web/app/(main)/phieu/page.js`, `app/web/app/screens/checklist.css`
- Test: `app/web/lib/checklistView.test.js`

**Interfaces:**
- Consumes: `checklist.next`, `checklist.issues`, `items[].title`, `items[].canPhoto`, `expiresAt`, `canEmail` (Task 5, 6); `tick`, `untick`, `markSeen`, `prefill` (Task 7).
- Produces trong `checklistView.js`:
  - `sourceText('tu-danh-dau')` trả `Bạn tự đánh dấu`.
  - `nextAction(next, { serviceCode, prefilled, prefilling })` trả `{ label, kind: 'link' | 'button', href? }` cho nút chính: `retake` là `Chụp lại giấy tờ`, `photo` là `Chụp giấy tờ` (cả hai `href` `` `/hoi-dap?dinh-kem=1&thu-tuc=${serviceCode}` ``); `tick` là `Tôi có sẵn`; `form` là `formButtonText(...)`; `portal` là `Nộp trên Cổng Dịch vụ công`; `action` rỗng trả `null`.
  - `expiryText(iso)` trả `giữ đến dd/mm/yyyy` theo giờ `Asia/Ho_Chi_Minh`; `iso` hỏng trả `''`.
  - `itemDetail`: dòng chưa có và không phải tờ khai không còn trả `Chưa có trong phiếu` (trả `''`).
- Nhãn trạng thái `missing` trong `STATUS` của `ChecklistItems.js` đổi thành `Chưa có`.
- `NextStep({ next, serviceCode, portalUrl, onPrefill, onTick, onSeen, prefilling, prefilled })`: nhãn "Việc tiếp theo", `next.text`, `next.detail` và `next.hint` khi có, nút chính theo `nextAction` (nằm trong `ActionBar`), nút phụ "Tôi đã xem lại" khi `step === 'review'`, và liên kết phụ "Nộp trên Cổng Dịch vụ công" khi có `portalUrl` và `action !== 'portal'`.
- `KeepSheet({ code, expiresAt, canEmail, onSend })`: QR và mã (chuyển từ `ChecklistAside`), `expiryText`, câu "Quét mã hoặc nhập mã ở trang Phiếu để mở lại trên máy khác.", nút "In phiếu", và khi `canEmail`: nút "Gửi vào email" mở ô nhập tại chỗ (`type="email"`, có nhãn "Email của bạn", `autocomplete="email"`), câu "Địa chỉ chỉ dùng để gửi thư này, VNeGov không lưu lại.", nút "Gửi". Gửi xong hiện `` `Đã gửi tới ${email}. Chưa thấy thư thì xem hộp thư rác.` `` trong vùng `role="status"`; lỗi hiện câu của máy chủ trong `role="alert"`.
- `ChecklistItems`: hiện `title`; nhóm gập "Xem quy định" chứa `name` và `CiteLink`; nút mỗi dòng: "Chụp" (liên kết) khi `canPhoto` và chưa có, "Tải tờ khai" cho dòng tờ khai, "Tôi có sẵn" khi chưa có, "Bỏ đánh dấu" khi `source === 'tu-danh-dau'`. Dòng "có thể cần" chỉ hiện điều kiện một lần.
- Thứ tự của trang: tiêu đề và vòng tiến độ; lưu ý (`view.notes`, chuyển từ cuối danh sách lên, nhãn "Lưu ý"); cảnh báo (`view.issues`); `NextStep`; danh sách giấy; "Giấy bạn đã thêm" và dòng hoàn cảnh như hiện nay; lệ phí và nơi nộp (`ChecklistAside`); `KeepSheet`. Hàng nút cũ `.check-actions` bỏ đi.
- CSS: lớp mới `.check-next`, `.check-issues`, `.check-keep` theo `DESIGN.md` (Task 1), chỉ dùng token có sẵn. `@media print`: ẩn mọi nút và ô email, mở sẵn nhóm "Xem quy định", giữ lưu ý, cảnh báo, QR, mã và ngày hết hạn.

- [ ] **Step 1: Viết test hỏng** trong `checklistView.test.js`: một test cho mỗi `action` của `nextAction` (kể cả `null`); `sourceText('tu-danh-dau')`; `expiryText('2026-12-16T03:00:00Z') === 'giữ đến 16/12/2026'` và `expiryText('x') === ''`; `itemDetail` của dòng chưa có trả `''`.
- [ ] **Step 2: Chạy.** Run: `cd app && node --test web/lib/checklistView.test.js`. Expected: FAIL.
- [ ] **Step 3: Viết thư viện, hai thành phần mới, sửa các thành phần cũ, trang và CSS.**
- [ ] **Step 4: Chạy lại.** Expected: PASS.
- [ ] **Step 5: Chạy checklist mục 8 của `DESIGN.md`** trên trang ở 360px và 1280px (dev server: `cd app && npm run dev`, cần stack đang chạy). Ghi lại mục nào chưa kiểm được.
- [ ] **Step 6: Commit** `feat: lead the checklist with its next step and let people tick and keep it`.

### Task 9: Phiếu ở chế độ Chữ lớn

**Files:**
- Modify: `app/web/components/large/LargeChecklist.js`, `app/web/app/(main)/phieu/page.js` (truyền props mới)

**Interfaces:**
- Consumes: `nextAction`, `expiryText`, `sourceText` (Task 8); `tick`, `untick`, `markSeen`, gửi email (Task 7, 8).
- Produces: `LargeChecklist` nhận thêm `expiresAt`, `canEmail`, `onTick`, `onUntick`, `onSeen`, `onSend`.

Các màn, theo thứ tự:
1. **Việc tiếp theo:** tiêu đề là `next.text`; `detail`, `hint`; các lưu ý (`view.notes`); nút chính theo `nextAction`; "Tôi đã xem lại" khi `step === 'review'`.
2. **Mỗi giấy một màn** như hiện nay, tiêu đề là `title`; thêm "Tôi có sẵn" hoặc "Bỏ đánh dấu"; nguyên văn quy định ở chữ phụ dưới tiêu đề.
3. **Màn cuối** như hiện nay, thêm `expiryText` cạnh mã và, khi `canEmail`, "Gửi phiếu vào email" với cùng ô nhập và các câu của `KeepSheet`.

Mỗi màn vẫn chỉ có một nút chính; nút cao tối thiểu 64px như các màn Chữ lớn khác.

- [ ] **Step 1: Sửa `LargeChecklist.js` và truyền props từ `page.js`.**
- [ ] **Step 2: Kiểm bằng tay** ở 360px với Chữ lớn bật: đi hết các màn bằng "Tiếp", đánh dấu một giấy, bỏ đánh dấu. Test tự động của màn này nằm ở Task 10 (`e2e/khung.spec.mjs`, `e2e/chu-lon.spec.mjs`).
- [ ] **Step 3: Commit** `feat: show the next step and manual ticks on the large-text checklist`.

### Task 10: e2e, tài liệu còn lại, kiểm toàn bộ

**Files:**
- Modify: `scripts/e2e.sh` (các bước phiếu, dòng 116 đến 122), `e2e/phieu.spec.mjs`, `e2e/khung.spec.mjs`, `e2e/chu-lon.spec.mjs`, `e2e/doc-giay.spec.mjs` (các chỗ dựa vào hành vi cũ)
- Modify: `docs/architecture.md` (đoạn phiếu chuẩn bị), `README.md` (đoạn `/phieu` ở dòng 111), `CONTRIBUTING.md` nếu bảng script cần đổi lời, `CHANGELOG.md`

- [ ] **Step 1: Sửa `e2e/phieu.spec.mjs`.**
  - Test đầu: nhãn `Còn thiếu` thành `Chưa có`; thêm kiểm khối "Việc tiếp theo" hiện và có đúng một nút chính trên trang.
  - Test tải tờ khai: mã **không đổi** sau khi tải (thay `expect.poll(...).not.toBe(before)`), và dòng tờ khai thành "Đã có".
  - Test mới `ticking a paper by hand counts it and survives opening the code elsewhere`: bấm "Tôi có sẵn" ở dòng căn cước, vòng tiến độ tăng, mở `?ma=` trong context khác vẫn thấy "Đã có" và "Bạn tự đánh dấu"; "Bỏ đánh dấu" đưa về "Chưa có".
  - Test mới `the e-mail part is hidden when the server has no SMTP`: không có nút "Gửi vào email".
  - Test mới `the note of the procedure sits above the papers`: với `1.000894`, câu "Hai bên cùng có mặt" đứng trước danh sách giấy trong DOM.
- [ ] **Step 2: Sửa `scripts/e2e.sh`:** sau khi tạo phiếu, `PATCH` cùng mã với tờ khai và kiểm mã giữ nguyên, `.checklist.next.step` có giá trị, `.expiresAt` có giá trị; `PATCH` với `{"tick":["khong-co"]}` trả 400.
- [ ] **Step 3: Sửa các spec còn lại** theo nhãn và luồng mới (tìm `Còn thiếu`, `Nộp trên Cổng`, `Thêm ảnh giấy tờ`, và các chỗ chờ mã đổi).
- [ ] **Step 4: Tài liệu.** `docs/architecture.md` và đoạn `/phieu` của README: một mã, cập nhật tại chỗ, dấu tích tay, cảnh báo không có giá trị, việc tiếp theo, thời hạn tính từ lần cập nhật cuối, email. `CHANGELOG.md`: kiểm mục `[Unreleased]` đã đủ các thay đổi người dùng thấy.
- [ ] **Step 5: Chạy bộ đầy đủ.** Từng lệnh, ghi kết quả:
  - `cd app && npm test` (Expected: 0 fail)
  - `cd app && npm run lint` (Expected: không lỗi)
  - `uvx reuse lint` (Expected: compliant)
  - `docker compose up -d --build` rồi `./scripts/test-sql.sh` (Expected: mọi tệp ok)
  - `./scripts/smoke.sh`
  - `./scripts/e2e.sh`, chờ 60 giây, rồi `./scripts/e2e-browser.sh`
- [ ] **Step 6: Sửa mọi lỗi của Step 5** tại chỗ gây ra nó, chạy lại lệnh đã hỏng cho tới khi đạt. Cùng một cách sửa hỏng hai lần thì dừng và tìm nguyên nhân gốc trước khi sửa tiếp.
- [ ] **Step 7: Commit** `test: cover the to-do checklist in the end-to-end runs` và `docs: describe the to-do checklist and its e-mail` (hai commit).
- [ ] **Step 8: Báo người dùng** kết quả từng lệnh của Step 5, và hai việc còn chờ họ: cho phép đẩy nhánh và mở PR; cấp tài khoản SMTP để thử gửi thật một lần trên máy demo (spec 6.8).
