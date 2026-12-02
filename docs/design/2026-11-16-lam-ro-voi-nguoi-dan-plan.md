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
# Chặng Làm rõ với người dân và trang Theo dõi mới: kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chuyên viên Sở trao đổi nhiều lượt với người dân trong một chặng Làm rõ riêng của quy trình `vong-tra-loi`, có đồng hồ, gợi ý của máy và email báo; trang Theo dõi câu hỏi nói rõ ai đang giữ việc và cho trả lời tại chỗ.

**Architecture:** Flowable có thêm hai bước (`lam-ro` của chuyên viên, `cho-nguoi-dan` có hai đồng hồ biên); BFF vẫn giữ nghiệp vụ trong một mô-đun mới `clarify.js` và hoàn thành các bước qua REST như hiện nay. Một việc đối soát chạy định kỳ biến dấu của đồng hồ thành trạng thái và thư, và mỗi thư được ghi lại trong cơ sở dữ liệu để chỉ gửi một lần. Trang web chỉ hiển thị những gì máy chủ tính.

**Tech Stack:** Node 22, Fastify, PostgreSQL qua cổng dữ liệu (`gw`), Flowable REST 7.1.0, Next.js (`app/web`), `nodemailer` (đã có), `node:test`, Playwright.

**Spec:** `docs/design/2026-11-16-lam-ro-voi-nguoi-dan-design.md`

## Global Constraints

- Làm trên nhánh `feat/lam-ro-voi-nguoi-dan` tạo từ `origin/main`, trong một worktree riêng. Không đẩy, không mở PR khi người dùng chưa cho phép.
- Không thêm thư viện, không thêm image Docker. Cần thêm thì dừng lại và hỏi.
- Giữ nguyên mã các bước `phan-loai`, `soan`, `duyet` trong BPMN.
- Địa chỉ email chỉ nằm ở cột `notify_email` của `api.questions` và bị xoá khi câu hỏi đóng. Nó không được vào nhật ký, `usage_events`, kết quả trả cho cán bộ, mục tri thức, hay kết quả công khai (chỉ trả có hay không).
- Dữ kiện (`context.facts`) chỉ được ghi qua `cleanFacts`, từ một lựa chọn của câu hỏi lấy từ quy tắc. Chữ tự gõ và gợi ý của AI không bao giờ thành dữ kiện.
- Không gợi ý nào của máy tới người dân nếu chuyên viên không bấm gửi.
- Migration không sửa hay xoá dữ liệu và chạy lại được nhiều lần.
- Biến môi trường mới: `CLARIFY_REMIND_AFTER` (thời lượng ISO 8601, mặc định `P2D`), `CLARIFY_WAIT_LIMIT` (mặc định `P7D`), `QUESTION_SWEEP_SECONDS` (mặc định `60`), `QUESTION_MESSAGES_TTL_DAYS` (mặc định `30`). Thêm vào `.env.example`, `scripts/init-env.sh`, `app/compose.yml` và bảng cấu hình của README.
- Bản cài sạch không có SMTP chạy đủ; mọi ô và chữ về email ẩn đi.
- Giao diện theo `DESIGN.md`; Task 2 sửa `DESIGN.md` trước mọi thay đổi giao diện. Một màn một nút chính.
- Từ dùng: "Làm rõ", "Trao đổi với Sở", "Trao đổi với người dân". Chữ "ticket" không xuất hiện trong mã, giao diện, thư hay tài liệu mới.
- Mọi tệp mới mang header Apache-2.0 của `CLAUDE.md`, chép nguyên từng byte từ một tệp cùng loại, gồm cả dòng đóng; trước mỗi commit có tệp mới, chạy `diff <(sed -n 1,19p <tệp mẫu>) <(sed -n 1,19p <tệp mới>)` (21 dòng cho `.md`) và dán kết quả vào báo cáo. Không viết chuỗi thẻ SPDX ở ngoài header.
- Commit: `<type>: <description>` bằng tiếng Anh, một thay đổi một commit, tác giả `ttadev24 <tta24.dev@gmail.com>`, không có dấu vết công cụ AI.
- Thay đổi người dùng thấy được ghi vào `[Unreleased]` của `CHANGELOG.md` trong cùng commit.
- **Nhịp kiểm thử:** mỗi task chỉ chạy `node --test <tệp test của task>` từ thư mục `app`. Bộ đầy đủ (`npm test`, lint, `reuse lint`, build, docker, `test-sql.sh`, `smoke.sh`, e2e) chạy một lần ở Task 12. Ngoại lệ duy nhất là Task 1, cần một stack thật để thử đồng hồ.
- **Stack thử:** trên máy này có stack `vnegov-*` và `edu_ecosystem_*` của phiên khác; không dừng, không sửa, không `prune`. Stack thử dùng tên dự án và tệp môi trường riêng, cổng riêng, dựng theo cách của `scripts/e2e-mcp.sh`, và gỡ sau khi xong.

## Review Focus

1. **Người dân trả lời đúng lúc hết hạn chờ:** việc đối soát và câu trả lời cùng chạm vào một câu hỏi. Tin của người dân được giữ, câu hỏi dừng ở `lam-ro`, người dân không nhận lỗi, dấu "Hết hạn chờ" không còn. Test ở Task 4 và Task 7.
2. **Lựa chọn lạ:** người dân gửi `choice` không thuộc tin mới nhất của Sở, hoặc cho một tin không còn là tin mới nhất. Trả 400, không ghi tin, không ghi dữ kiện. Test ở Task 4.
3. **Đối soát chạy lại hoặc BFF khởi động lại giữa lúc gửi:** không có thư thứ hai cho cùng một việc; một thư lỗi không chặn các thư khác. Test ở Task 7.
4. **Câu hỏi mở từ trước khi triển khai** (kể cả câu đang `cho-dan` có tin của Sở chưa được trả lời): dùng được chặng mới sau khi khởi động; chạy việc chuyển lần hai không đổi gì. Test ở Task 8.
5. **Email khi SMTP tắt hoặc địa chỉ xấu:** SMTP tắt thì trường `email` bị bỏ qua, không lưu; SMTP bật mà địa chỉ sai thì trả 400 trước khi tạo câu hỏi. Câu hỏi không thủ tục, không quy tắc vẫn làm rõ được, chỉ không có gợi ý từ quy tắc. Test ở Task 5 và Task 6.

---

### Task 1: Hai bước mới trong BPMN và thử đồng hồ trên stack thật

**Files:**
- Modify: `app/processes/vong-tra-loi.bpmn20.xml`, `app/server/workflow.js`
- Create: `docs/adr/0033-chang-lam-ro-trong-flowable.md`
- Modify: `docs/adr/0027-vong-tra-loi-flowable.md` (ghi phần "trạng thái chờ nằm trong bảng" đã được ADR 0033 thay)
- Test: `app/server/workflow.test.js`

**Interfaces:**
- Produces trong BPMN, thêm vào quy trình hiện có:
  - Cổng `gw-phan-loai` có thêm nhánh `${action == 'clarify'}` sang `lam-ro`.
  - Sau `soan` có cổng `gw-soan`: `${next == 'clarify'}` sang `lam-ro`, mặc định sang `duyet`. **Mọi lần hoàn thành `soan` phải gửi biến `next`** (`'submit'` hoặc `'clarify'`), vì biểu thức gặp biến chưa có thì Flowable báo lỗi.
  - `userTask id="lam-ro"`, tên "Làm rõ với người dân", nhóm `chuyen-vien-so`. Sau nó là cổng theo biến `outcome`: `'ask'` sang `cho-nguoi-dan`, `'clear'` sang `soan`, `'close'` sang `endEvent id="da-dong"`.
  - `userTask id="cho-nguoi-dan"`, tên "Người dân trả lời", không có nhóm; hoàn thành thì về `lam-ro`.
  - Trên `cho-nguoi-dan`: sự kiện đồng hồ biên **không ngắt** `nhac` với `timeDuration` `${remindAfter}`, đặt biến tiến trình `remindDue = true` rồi kết thúc nhánh; sự kiện đồng hồ biên **có ngắt** `het-han-cho` với `${waitLimit}`, đặt `waitExpired = true` rồi về `lam-ro`.
- Produces trong `workflow.js`:
  - `readVariables({ gw, token, processInstanceId }): Promise<Record<string, unknown>>`
  - `activeTaskKey({ gw, token, processInstanceId }): Promise<string | null>` (mã bước người dùng đang mở của tiến trình, `null` khi tiến trình đã kết thúc)
  - `latestDefinitionId({ gw, token, key }): Promise<string>` và `definitionIdOf({ gw, token, processInstanceId }): Promise<string | null>`
- Produces: ADR 0033 ghi **đường đồng hồ đã chọn**, một trong hai từ: `flowable` (timer nổ được trên image hiện có) hoặc `bff` (không nổ được; hai bước vẫn có trong sơ đồ, không có sự kiện đồng hồ, việc đối soát của BFF tính giờ từ `waiting_since`). Task 7 đọc dòng này.

- [ ] **Step 1: Viết test hỏng** trong `workflow.test.js` với `gw` giả: `readVariables` trả về đối tượng tên-giá trị từ danh sách của Flowable; `activeTaskKey` trả `null` khi không có bước nào mở; `latestDefinitionId` gọi truy vấn có `latest=true`.
- [ ] **Step 2: Chạy.** Run: `cd app && node --test server/workflow.test.js`. Expected: FAIL.
- [ ] **Step 3: Viết ba hàm và sửa BPMN.** Tệp BPMN phải vẫn hợp lệ XML (`xmllint --noout`).
- [ ] **Step 4: Chạy lại test.** Expected: PASS.
- [ ] **Step 5: Thử trên stack riêng.** Dựng stack tối thiểu có Flowable (không AI, không giọng nói, không OCR). Bằng `curl` qua cổng API với token dịch vụ: triển khai tệp BPMN, khởi động một tiến trình, hoàn thành `phan-loai` với `action=clarify`, hoàn thành `lam-ro` với `outcome=ask`, `remindAfter=PT20S`, `waitLimit=PT60S`. Chờ và ghi lại: sau khoảng 20 giây `remindDue` có thành `true` không; sau khoảng 60 giây bước đang mở có là `lam-ro` và `waitExpired` có là `true` không. Thử thêm: hoàn thành `cho-nguoi-dan` trước giờ thì về `lam-ro` và không còn việc đồng hồ nào treo. Gỡ stack.
- [ ] **Step 6: Chốt đường đồng hồ.** Timer nổ đúng: ghi `flowable`. Không nổ: thử bật bộ chạy việc nền bằng biến môi trường của image (đọc tài liệu Flowable 7.1, không đoán tên biến); vẫn không được thì bỏ hai sự kiện đồng hồ khỏi BPMN và ghi `bff`. Viết ADR 0033: bối cảnh, quyết định, kết quả đo ở Step 5, hệ quả, phương án đã bỏ.
- [ ] **Step 7: Commit** `feat: add the clarification steps to the answer loop process`.

### Task 2: Sửa `DESIGN.md` và design luồng mới

**Files:**
- Modify: `DESIGN.md`, `docs/design/2026-11-13-luong-moi-design.md`

- [ ] **Step 1: Sửa `DESIGN.md`** (tiếng Anh như phần còn lại, chữ trên giao diện để nguyên tiếng Việt), đủ các ý:
  - Hành trình 2: người dân có thể để lại email; quay lại thấy khung "ai đang giữ việc"; trả lời Sở bằng nút chọn hoặc gõ. Hành trình 3 (chuyên viên): lựa chọn "Cần làm rõ với người dân", màn Làm rõ, "Đã rõ, soạn trả lời".
  - Thành phần mới của trang Theo dõi: **Holder card** (`.track-holder`, bảy câu theo trạng thái ở spec 6.5; khi Sở chờ thì chứa câu hỏi, các nút chọn và ô gõ, và nút "Gửi" là nút chính của trang), **Progress** (năm bước, "Làm rõ" chỉ có khi đã vào chặng), **Exchange** (`.track-thread`, luôn hiện đủ, mỗi tin có người gửi và giờ, "Viết thêm cho Sở"), **Notify by e-mail** (`.track-mail`, ẩn khi không có SMTP), **Recent codes** (`.track-recent`, tối đa 5 mã kèm ngày, "Xoá khỏi máy này").
  - Thành phần mới của Sở: **Clarify pane** (thứ tự ở spec 6.4; nút chính là "Đã rõ, soạn trả lời" khi tin mới nhất là của người dân, là "Gửi cho người dân" khi ô soạn có chữ), **Suggestion** (nhãn "Từ quy tắc" hoặc "AI gợi ý", nút "Dùng"), làn "Làm rõ" và ba nhãn của hàng việc ("Người dân đã trả lời" `--info`, "Hết hạn chờ" `--warn`, "Chờ người dân trả lời" như cũ).
  - Màn duyệt: cuộc trao đổi và dữ kiện, chỉ đọc, gập sẵn.
  - Chữ lớn: mỗi màn một việc, khung giữ việc kèm nút chọn 64px.
  - Ô email khi gửi câu hỏi: nhãn "Email (không bắt buộc)", câu "Sở chỉ dùng địa chỉ này để báo cho bạn về câu hỏi này và xoá nó khi câu hỏi đóng."
- [ ] **Step 2: Thêm ghi chú "*Sửa đổi 2026-11-16:*"** vào design luồng mới ở mục 2 (email báo về câu hỏi, theo yêu cầu của người dân), 6.4 và 7.2 (chặng Làm rõ), trỏ tới spec này.
- [ ] **Step 3: Kiểm.** Run: `bash scripts/check-header.sh DESIGN.md && grep -ci ticket DESIGN.md`. Expected: mã thoát 0 và số đếm `0`.
- [ ] **Step 4: Commit** `docs: describe the clarification stage and the new tracking page`.

### Task 3: Migration

**Files:**
- Create: `app/sql/027_question_clarify.sql`
- Test: `app/sql/tests/027_question_clarify_test.sql`

**Interfaces:**
- Produces trên `api.questions`: `status` nhận thêm `'lam-ro'` và `'da-dong'`; cột `notify_email text`, `email_changes int NOT NULL DEFAULT 0`, `waiting_since timestamptz`, `wait_no int NOT NULL DEFAULT 0`, `wait_expired boolean NOT NULL DEFAULT false`, `citizen_wrote_at timestamptz`, `closed_reason text`, `closed_at timestamptz`, `mails jsonb NOT NULL DEFAULT '[]'` (mảng `{ kind, wait }` đã gửi).
- Produces trên `api.question_messages`: `options jsonb` (mảng `{ value, label }` hoặc null), `fact_id text`.
- Produces: các hàm bảng điều hành (bản mới nhất ở `app/sql/025_dashboard_unlinked_reading.sql`) được định nghĩa lại bằng `CREATE OR REPLACE` để đang mở gồm `lam-ro`, không gồm `da-dong`; quá hạn vẫn loại `cho-dan`.

- [ ] **Step 1: Viết test hỏng** theo mẫu `app/sql/tests/026_checklist_tasks_test.sql`: chèn được câu hỏi `lam-ro` và `da-dong`; trạng thái lạ bị `check_violation`; các cột mới có mặc định đúng; `mails = '{}'` bị từ chối; tin có `options` là mảng chèn được; một câu `lam-ro` được hàm bảng điều hành tính là đang chờ, một câu `da-dong` thì không.
- [ ] **Step 2: Viết migration.** Ràng buộc trạng thái thay bằng khối `DO` như `026_checklist_tasks.sql` (tìm mọi `CHECK` trên cột `status` của `api.questions`, bỏ, thêm lại với tên cố định). Cột thêm bằng `ADD COLUMN IF NOT EXISTS`. Kết thúc bằng `NOTIFY pgrst, 'reload schema';`.
- [ ] **Step 3: Commit** `feat: store the clarification stage, its clock marks and the notify address of a question`. (`test-sql.sh` chạy ở Task 12.)

### Task 4: Máy trạng thái của chặng Làm rõ

**Files:**
- Create: `app/server/clarify.js`
- Modify: `app/server/questions.js` (`publicView`, `STAGE`, `OPEN`, `staffRow`, bỏ `citizenReply`), `app/server/routes/questions.js` (`classify`, `ask-citizen`, `submit`, `reply`)
- Create: `app/server/routes/clarify.js` (các tuyến mới), đăng ký trong `app/server/index.js`
- Test: `app/server/clarify.test.js`, `app/server/routes/clarify.test.js`; sửa `app/server/questions.test.js`, `routes/questions.test.js`, `routes/staffQuestions.test.js` chỗ hành vi đổi

**Interfaces:**
- Consumes: Task 1 (mã bước và biến BPMN), Task 3 (cột), `moveAndComplete`, `claim`, `findTask`, `completeTask`, `cleanFacts`.
- Produces trong `clarify.js`:
  - `durationMs(iso: string): number | null` cho dạng `P#D`, `PT#H`, `PT#M`, `PT#S` và ghép của chúng; dạng khác trả `null`.
  - `clarifyClock(env = process.env): { remindAfter: string, waitLimit: string }`, giá trị sai thì dùng mặc định `P2D`, `P7D`.
  - `enterClarify({ gw, token, row, username, from, log })`: `from` là `'moi'` (hoàn thành `phan-loai` với `action: 'clarify'`, ghi `drafted_by`) hoặc `'dang-soan'` (hoàn thành `soan` với `next: 'clarify'`). Trạng thái sau: `lam-ro`.
  - `askCitizen({ gw, token, row, text, options, factId, ruleSet, env, now, log })`: chỉ ở `lam-ro` hoặc `cho-dan`. Từ `lam-ro`: hoàn thành `lam-ro` với `outcome: 'ask'` cùng `remindAfter`, `waitLimit`, `remindDue: false`, `waitExpired: false`; đặt `status: 'cho-dan'`, `waiting_since`, `wait_no + 1`, `wait_expired: false`. Từ `cho-dan`: chỉ thêm tin. Có `factId` thì lựa chọn lấy từ dữ kiện đó của `ruleSet` (bỏ qua lựa chọn gửi lên); không có `factId` thì `options` là 0 hoặc 2 đến 4 nhãn, mỗi nhãn 1 đến 80 ký tự, giá trị do máy chủ đặt.
  - `citizenMessage({ gw, token, code, text, choice, now, log })`: theo trạng thái ở spec 6.1. `choice` phải là giá trị của một lựa chọn trong tin mới nhất của Sở; khi đó nội dung tin là nhãn, và nếu tin đó có `fact_id` thì ghi dữ kiện qua `cleanFacts` (ghi đè dữ kiện cùng mã). Ở `cho-dan`: hoàn thành `cho-nguoi-dan`, đặt `lam-ro`, lùi `due_at` bằng `now - waiting_since`, xoá `waiting_since`. Ở `moi`, `lam-ro`, `dang-soan`: lưu tin, đặt `citizen_wrote_at`, xoá `wait_expired`. Trạng thái khác, hoặc câu hỏi `da-gop`: 409 `Câu hỏi này không còn nhận tin`.
  - `markClear({ gw, token, row, now, log })`: từ `lam-ro` hoàn thành `lam-ro` với `outcome: 'clear'`; từ `cho-dan` hoàn thành `cho-nguoi-dan` rồi `lam-ro`, và lùi `due_at`. Trạng thái sau: `dang-soan`.
  - `closeQuestion({ gw, token, row, reason, now, log })`: chỉ khi `status === 'lam-ro'` và `wait_expired`; `reason` 10 đến 500 ký tự; hoàn thành `lam-ro` với `outcome: 'close'`; đặt `da-dong`, `closed_reason`, `closed_at`. Không thì 409 `Chỉ đóng được khi người dân đã hết hạn trả lời`.
  - `expireWait({ gw, token, row, now })`: dùng cho đối soát (Task 7): `cho-dan` sang `lam-ro`, `wait_expired: true`, lùi `due_at`, xoá `waiting_since`; có điều kiện trên `status=eq.cho-dan` để thua cuộc đua với câu trả lời thì không đổi gì.
- Produces trong `questions.js`: `OPEN` thêm `'lam-ro'`; `staffRow` trả thêm `waitExpired`, `citizenWrote` (đúng khi `citizen_wrote_at` mới hơn tin cuối của Sở), `notifies` (có `notify_email` hay không, không trả địa chỉ); quá hạn vẫn loại `cho-dan`.
- Produces `publicView`: `{ code, question, status, holder, dueAt, steps, ask?, messages, canWrite, hasEmail, closedReason?, answer? }`.
  - `holder`: `'so-nhan'` (`moi`), `'cho-ban'` (`cho-dan`), `'so-doc'` (`lam-ro`), `'so-soan'` (`dang-soan`), `'so-duyet'` (`cho-duyet`), `'da-tra-loi'`, `'da-dong'`, `'gop-lam-ro'` (câu gộp có câu chính ở `lam-ro` hoặc `cho-dan`).
  - `steps`: `[{ key, state: 'done' | 'now' | 'todo', at? }]` với khoá `da-gui`, `lam-ro` (chỉ khi câu hỏi có tin của Sở hoặc đang trong chặng), `soan`, `duyet`, `da-tra-loi`; câu đã đóng thì bước cuối là `da-dong`.
  - `ask`: `{ text, options }` của tin mới nhất của Sở, chỉ khi `holder === 'cho-ban'`.
  - `messages`: `[{ from, text, at, options? }]` của chính dòng đó; câu gộp không bao giờ nhận tin của câu chính.
  - `canWrite`: đúng ở `moi`, `lam-ro`, `cho-dan`, `dang-soan` và dòng không phải `da-gop`.
- Produces các tuyến:
  - `POST /api/questions/:id/classify` nhận thêm `action: 'clarify'`.
  - `POST /api/questions/:id/clarify` (chuyên viên, từ `dang-soan`), `POST /api/questions/:id/ask-citizen` thân `{ text, options?, factId? }`, `POST /api/questions/:id/clear`, `POST /api/questions/:id/close` thân `{ reason }`.
  - `POST /api/questions/:id/submit` hoàn thành `soan` với `next: 'submit'`.
  - `POST /public/questions/:code/reply` thân `{ text?, choice? }`, đúng một trong hai; trả `publicView` mới.
  - `GET /api/questions/:id` trả thêm `messages[].options`, `waitExpired`, `remindAt`, `expiresAt` (từ `waiting_since` và `clarifyClock`), `facts: [{ id, question, label }]` (dữ kiện viết cho người đọc).

- [ ] **Step 1: Viết test hỏng** trong `clarify.test.js` (dựng `gw` giả theo mẫu `questions.test.js`, có bảng `questions`, `question_messages` và các lời gọi `/workflow`):
  - `durationMs`: `P2D`, `PT5M`, `PT20S`, `P1DT2H`, và `null` cho `2 days`.
  - Mỗi chuyển tiếp hợp lệ của spec 6.1 một test, kiểm trạng thái sau, bước Flowable đã hoàn thành và biến đã gửi.
  - Chuyển tiếp bị từ chối: `askCitizen` ở `dang-soan` (409), `closeQuestion` khi `wait_expired` sai (409), `closeQuestion` với lý do 5 ký tự (400), `citizenMessage` ở `cho-duyet` và trên dòng `da-gop` (409).
  - `the due time moves by the whole wait however the wait ends`: ba test (trả lời, `markClear` từ `cho-dan`, `expireWait`), mỗi test `due_at` lùi đúng `now - waiting_since`.
  - `a second message from the department during a wait does not restart the wait`: `waiting_since` và `wait_no` không đổi, không gọi Flowable.
  - `a chosen option of a rule question becomes a fact`, `a chosen option overwrites the fact of the same id`, `typed text never becomes a fact`, `an option of an AI question does not become a fact`.
  - Review Focus 2: `choice` không thuộc tin mới nhất (400, không tin, không dữ kiện); `choice` của một tin cũ đã bị tin mới thay (400).
  - Review Focus 1: `expireWait` chạy sau khi câu trả lời đã đưa câu hỏi sang `lam-ro` thì không đổi gì và `wait_expired` vẫn sai; câu trả lời đến sau `expireWait` được lưu, xoá `wait_expired`, không lỗi.
  - `a late reply removes the expired mark, so the question can no longer be closed`.
  - `publicView`: `holder` cho từng trạng thái; `steps` có `lam-ro` chỉ khi đã vào chặng; `ask` chỉ khi `cho-ban`; câu gộp có `holder 'gop-lam-ro'`, `canWrite false` và không có tin nào của câu chính; không có trường nào chứa địa chỉ email.
- [ ] **Step 2: Viết test hỏng cho tuyến** (`routes/clarify.test.js`): vai `lanh-dao-so` gọi `ask-citizen`, `clear`, `close` nhận 403; `reply` gửi cả `text` lẫn `choice` nhận 400; `classify` với `clarify` trả `lam-ro`; `submit` gửi `next: 'submit'` tới Flowable.
- [ ] **Step 3: Chạy.** Run: `cd app && node --test server/clarify.test.js server/routes/clarify.test.js`. Expected: FAIL.
- [ ] **Step 4: Viết `clarify.js`, các tuyến, sửa `publicView`.** Giữ cách chống đua hiện có: đổi trạng thái có điều kiện trên trạng thái cũ, và hoàn tác tin đã chèn khi trạng thái không đổi được.
- [ ] **Step 5: Chạy lại** cùng `server/questions.test.js server/routes/questions.test.js server/routes/staffQuestions.test.js`. Expected: PASS. Test cũ nào phải đổi vì hành vi mới thì ghi rõ trong báo cáo; không làm yếu test.
- [ ] **Step 6: Commit** `feat: run the clarification stage as its own step with a many-turn exchange`.

### Task 5: Gợi ý câu hỏi và bản nháp biết phần đã làm rõ

**Files:**
- Create: `app/server/clarifySuggest.js`
- Modify: `app/server/questions.js` (`draftWithAi`), `app/server/routes/clarify.js`
- Test: `app/server/clarifySuggest.test.js`, `app/server/questions.test.js`

**Interfaces:**
- Consumes: `nextQuestion(ruleSet, facts)` của `rules.js`, `cleanFacts`, `chat`, `retrieve`, `redact` (đường gửi mô hình hiện có trong `agent.js`).
- Produces: `ruleSuggestion({ ruleSet, facts }): { factId, text, options: [{ value, label }] } | null`.
- Produces: `aiSuggestions({ row, messages, chat, retrieve, gw, token, now }): Promise<[{ text, options: string[] }]>`, tối đa 2 câu, mỗi câu 0 hoặc 2 đến 4 lựa chọn; mô hình tắt hoặc lỗi thì ném `HttpError(503, 'AI chưa gợi ý được lúc này, bạn hãy tự viết câu hỏi')`. Nội dung gửi mô hình đi qua `redact`.
- Produces: `setService({ gw, token, row, serviceCode })`: chỉ ở `moi`, `lam-ro`, `cho-dan`, `dang-soan`; thủ tục phải đang công bố; `context.facts` đi qua `cleanFacts` của quy tắc mới, dữ kiện không khai báo bị bỏ.
- Produces các tuyến (chuyên viên): `POST /api/questions/:id/suggest-ai` trả `{ suggestions }`; `PUT /api/questions/:id/service` thân `{ serviceCode }`. `GET /api/questions/:id` trả thêm `suggestion` (kết quả `ruleSuggestion`, hoặc `null`).
- Produces: `draftWithAi` đưa vào truy vấn và lời nhắc các dữ kiện (mỗi dữ kiện một câu "câu hỏi: nhãn") và các tin của người dân, sau câu hỏi gốc.

- [ ] **Step 1: Viết test hỏng** trong `clarifySuggest.test.js`: với quy tắc `app/data/rules/1.004873.json` và không dữ kiện, gợi ý là dữ kiện `tinh-trang-truoc` với ba lựa chọn `chua`, `ly-hon`, `vo-chong-chet`; đủ dữ kiện thì `null`; không quy tắc thì `null`; `aiSuggestions` cắt còn 2 câu và bỏ câu có 1 hoặc 5 lựa chọn; mô hình lỗi thì 503; nội dung gửi mô hình không còn dãy 12 chữ số có trong một tin của người dân; `setService` sang thủ tục không có quy tắc thì `context.facts` rỗng; thủ tục không công bố thì 400.
- [ ] **Step 2: Viết test hỏng** trong `questions.test.js`: `the staff draft is asked with the facts and the citizen's replies`: lời nhắc gửi `chat` giả chứa nhãn của dữ kiện và nội dung một tin của người dân.
- [ ] **Step 3: Chạy.** Run: `cd app && node --test server/clarifySuggest.test.js server/questions.test.js`. Expected: FAIL.
- [ ] **Step 4: Viết mã.**
- [ ] **Step 5: Chạy lại.** Expected: PASS.
- [ ] **Step 6: Commit** `feat: suggest clarifying questions from the rules and from the model, and draft with what was clarified`.

### Task 6: Địa chỉ email của câu hỏi và năm mẫu thư

**Files:**
- Create: `app/server/questionMail.js`
- Modify: `app/server/questions.js` (`submitQuestion`), `app/server/clarify.js` (`askCitizen` gửi thư `hoi-them`), `app/server/routes/questions.js`, `app/server/routes/clarify.js`, `app/server/routes/checklists.js` và `app/server/index.js` (một bộ đếm thư ngày dùng chung)
- Test: `app/server/questionMail.test.js`, `app/server/routes/clarify.test.js`, `app/server/questions.test.js`

**Interfaces:**
- Consumes: `mailOn`, `validAddress`, `createMailer`, `mailBudget` của `mail.js`.
- Produces: `questionMail({ kind, code, publicUrl, ask?, expiresAt?, reason? }): { subject, text }` với `kind` là `'nhan'`, `'hoi-them'`, `'nhac'`, `'tra-loi'`, `'dong'`. Mỗi thư có mã, dòng `` `Mở câu hỏi: ${publicUrl}/theo-doi?ma=${code}` `` và câu cuối `Nếu không phải bạn gửi câu hỏi này, hãy bỏ qua thư; mở link và bấm "Ngừng nhận email" để không nhận thêm.` Riêng: `hoi-them` có nguyên văn câu hỏi của Sở và các nhãn lựa chọn; `nhac` có ngày hết hạn chờ (dd/mm/yyyy, giờ `Asia/Ho_Chi_Minh`); `dong` có lý do; `tra-loi` không có nội dung câu trả lời. Không thư nào chứa câu hỏi gốc hay tin của người dân.
- Produces: `MAX_MAILS = 10`; `sendOnce({ gw, token, row, kind, wait, mailer, budget, publicUrl, extra, log }): Promise<boolean>`: bỏ qua khi không có `notify_email`, khi `{ kind, wait }` đã có trong `row.mails`, hoặc khi thư giữa chừng (`nhan`, `hoi-them`, `nhac`) đã đủ `MAX_MAILS`; ghi `{ kind, wait }` vào `mails` bằng một lệnh PATCH có điều kiện **trước** khi gửi, để lần chạy khác không gửi lại; gửi lỗi thì log `{ kind, sent: false, errName, errCode }` và trả `false`. Không bao giờ ném lỗi.
- Produces: `setNotifyEmail({ gw, token, code, email })` (chỉ khi câu hỏi chưa đóng, tối đa 3 lần đổi theo `email_changes`, quá thì 429 `Bạn đã đổi địa chỉ quá số lần cho phép`; địa chỉ mới nhận một thư `nhan`) và `clearNotifyEmail({ gw, token, code })`.
- Produces: `submitQuestion` nhận thêm `email`: SMTP tắt thì bỏ qua; SMTP bật mà địa chỉ sai thì `HttpError(400, 'Địa chỉ email không hợp lệ.')` trước khi tạo dòng; hợp lệ thì lưu và gửi thư `nhan`.
- Produces các tuyến: `PUT /public/questions/:code/email` thân `{ email }` và `DELETE /public/questions/:code/email`, cả hai 5 lần mỗi giờ mỗi IP, trả `publicView`. `GET /public/assistant` (hoặc nơi trang đang đọc cờ máy chủ) trả thêm `mailOn`.
- Produces: bộ đếm thư ngày tạo một lần ở `index.js` và truyền cho cả tuyến phiếu lẫn tuyến câu hỏi. Thư `hoi-them` được gửi ngay trong `askCitizen` khi tin là tin đầu của một lần chờ.

- [ ] **Step 1: Viết test hỏng** trong `questionMail.test.js` (transport `jsonTransport` của `nodemailer`): năm mẫu thư, mỗi mẫu kiểm link, câu cuối, và các phần riêng; thư `tra-loi` không chứa chuỗi câu trả lời được truyền vào; `sendOnce` không gửi lần hai cho cùng `{ kind, wait }`; `sendOnce` ghi dấu trước khi gửi (transport ném lỗi thì dấu vẫn có và hàm trả `false`); hết `MAX_MAILS` thì `hoi-them` bị bỏ còn `tra-loi` vẫn gửi; nhật ký thu được không chứa địa chỉ.
- [ ] **Step 2: Viết test hỏng cho tuyến và `submitQuestion`** (Review Focus 5): SMTP tắt thì `email` không được lưu và kết quả công khai có `hasEmail: false`; SMTP bật và địa chỉ `a@b` thì 400 và không có dòng câu hỏi nào được tạo; đổi địa chỉ lần thứ tư thì 429; `DELETE` xoá cột; kết quả của `GET /api/questions/:id` không chứa địa chỉ.
- [ ] **Step 3: Chạy.** Run: `cd app && node --test server/questionMail.test.js server/routes/clarify.test.js server/questions.test.js`. Expected: FAIL.
- [ ] **Step 4: Viết mã.**
- [ ] **Step 5: Chạy lại** cùng `server/mail.test.js server/routes/checklists.test.js`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: let a citizen leave an address and mail them about their question`.

### Task 7: Việc đối soát: đồng hồ, thư cuối, dọn tin

**Files:**
- Create: `app/server/questionSweep.js`
- Modify: `app/server/index.js` (chạy định kỳ theo `QUESTION_SWEEP_SECONDS`), `.env.example`, `scripts/init-env.sh`, `app/compose.yml`, `README.md` (bảng cấu hình)
- Test: `app/server/questionSweep.test.js`

**Interfaces:**
- Consumes: Task 1 (`readVariables`, `activeTaskKey`, đường đồng hồ ghi trong ADR 0033), Task 4 (`expireWait`, `clarifyClock`, `durationMs`), Task 6 (`sendOnce`).
- Produces: `sweepQuestions({ gw, token, mailer, budget, env, publicUrl, now, log }): Promise<{ reminded, expired, finalMails, purged }>`, làm theo thứ tự:
  1. **Nhắc:** với mỗi câu `cho-dan`, khi đã tới lúc nhắc thì `sendOnce({ kind: 'nhac', wait: wait_no })`.
  2. **Hết hạn chờ:** khi đã hết hạn thì `expireWait`.
  3. **Thư cuối:** với mỗi câu `da-tra-loi` hoặc `da-dong` còn `notify_email` (gồm câu gộp đã được trả lời theo câu chính): `sendOnce` thư `tra-loi` hoặc `dong`; gửi được thì xoá địa chỉ; chưa gửi được và đã quá 24 giờ kể từ lúc đóng thì xoá địa chỉ.
  4. **Dọn tin:** xoá tin của các câu đã đóng quá `QUESTION_MESSAGES_TTL_DAYS` ngày.
- "Đã tới lúc" theo đường đồng hồ của ADR 0033: đường `flowable` đọc `remindDue` bằng `readVariables` và coi là hết hạn khi `activeTaskKey` là `lam-ro`; đường `bff` so `now` với `waiting_since` cộng `durationMs` của hai thời lượng, và khi hết hạn thì tự hoàn thành `cho-nguoi-dan`. Chỉ viết đường đã chọn.
- Một câu hỏi lỗi không dừng các câu còn lại; lỗi được log kèm mã câu hỏi, không kèm địa chỉ.

- [ ] **Step 1: Viết test hỏng** trong `questionSweep.test.js`:
  - `a due reminder is mailed once`: chạy hai lần, transport nhận đúng một thư `nhac`.
  - `an expired wait goes back to the officer with the mark`.
  - Review Focus 3: transport ném lỗi ở câu thứ nhất thì câu thứ hai vẫn nhận thư; dựng lại `gw` từ cùng dữ liệu (như sau khi khởi động lại) rồi chạy tiếp không gửi thêm thư nào.
  - Review Focus 1: người dân trả lời giữa bước đọc và bước `expireWait` (mô phỏng bằng cách đổi dòng trong `gw` giả) thì câu hỏi ở `lam-ro`, không có dấu hết hạn.
  - `the last mail goes out and the address is deleted`, cho cả `da-tra-loi` lẫn `da-dong`, và cho một câu gộp khi câu chính đã được trả lời.
  - `an address whose last mail keeps failing is deleted 24 hours after closing`.
  - `messages of a question closed longer than the limit are deleted, the question stays`.
  - `nothing is mailed and nothing breaks without SMTP`.
- [ ] **Step 2: Chạy.** Run: `cd app && node --test server/questionSweep.test.js`. Expected: FAIL.
- [ ] **Step 3: Viết mã, nối vào `index.js`, thêm bốn biến môi trường** vào bốn nơi ở Global Constraints.
- [ ] **Step 4: Chạy lại.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: turn the clock marks into reminders and returns, send the last mail and purge old exchanges`.

### Task 8: Đưa câu hỏi đang mở sang quy trình mới

**Files:**
- Create: `app/server/questionMigrate.js`
- Modify: `app/server/index.js` (chạy một lần sau khi triển khai quy trình xong)
- Test: `app/server/questionMigrate.test.js`

**Interfaces:**
- Consumes: Task 1 (`latestDefinitionId`, `definitionIdOf`), `startProcess`, `deleteProcess`, `findTask`, `completeTask`, `clarifyClock`.
- Produces: `migrateOpenQuestions({ gw, token, env, log }): Promise<{ moved, skipped }>`. Với mỗi câu ở `moi`, `dang-soan`, `cho-dan`, `cho-duyet` có tiến trình chạy trên định nghĩa không phải bản mới nhất: khởi động tiến trình mới, hoàn thành các bước để tới đúng trạng thái (`dang-soan`: `phan-loai` với `draft`; `cho-dan`: `phan-loai` với `clarify` rồi `lam-ro` với `ask` và hai thời lượng, đặt `waiting_since` nếu chưa có và `wait_no` thành 1 nếu đang là 0; `cho-duyet`: `phan-loai` với `draft` rồi `soan` với `next: 'submit'`), ghi `process_instance_id` mới, rồi mới xoá tiến trình cũ. Bản nháp, tin và mọi cột khác không đổi.
- Một câu lỗi được log và bỏ qua, không dừng các câu khác; lần khởi động sau thử lại.

- [ ] **Step 1: Viết test hỏng:** mỗi trạng thái một test kiểm các bước đã hoàn thành và mã tiến trình mới; `a question already on the latest definition is left alone`; Review Focus 4: chạy lần hai trả `moved: 0`; tiến trình mới không khởi động được thì tiến trình cũ còn nguyên và dòng không đổi; một câu `cho-dan` giữ nguyên tin của Sở chưa được trả lời.
- [ ] **Step 2: Chạy.** Run: `cd app && node --test server/questionMigrate.test.js`. Expected: FAIL.
- [ ] **Step 3: Viết mã và nối vào `index.js`.**
- [ ] **Step 4: Chạy lại.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: move open questions onto the new process definition at start`.

### Task 9: Màn của chuyên viên và Lãnh đạo Sở

**Files:**
- Create: `app/web/lib/clarifyView.js`, `app/web/components/so/Exchange.js`, `app/web/app/(so)/so/hang-viec/ClarifyPane.js`
- Modify: `app/web/app/(so)/so/hang-viec/ClassifyPane.js`, `Compose.js`, `Board.js`, `app/web/lib/queue.js`, `app/web/lib/soCounts.js`, `app/web/components/so/QueueTable.js`, `QueueCard.js`, `app/web/app/(so)/so/duyet/page.js`, `app/server/routes/questions.js` (`/api/approvals` trả thêm `messages` và `facts`), `app/web/app/screens/so.css`
- Test: `app/web/lib/clarifyView.test.js`, `app/web/lib/queue.test.js`

**Interfaces:**
- Consumes: các tuyến của Task 4 và 5.
- Produces trong `clarifyView.js`:
  - `SENDER = { so: 'Sở', dan: 'Người dân' }`.
  - `clarifyPrimary({ status, messages, draftText }): 'send' | 'clear'`: `'send'` khi ô soạn có chữ; không thì `'clear'`.
  - `canClose({ status, waitExpired }): boolean`.
  - `waitNote({ status, remindAt, expiresAt, waitExpired })`: câu trạng thái của màn (`Đang chờ người dân trả lời. Nhắc ngày …, hết hạn chờ ngày ….`, `Người dân chưa trả lời trong hạn chờ.`, hoặc `''`).
  - `optionLabels(text): string[]`: tách các lựa chọn chuyên viên gõ, bỏ rỗng và trùng, tối đa 4.
- Produces trong `queue.js`: làn `{ key: 'lam-ro', title: 'Làm rõ', statuses: ['lam-ro', 'cho-dan'] }` đặt giữa "Mới" và "Đang soạn" (làn "Đang soạn" chỉ còn `dang-soan`); `STATUS_FILTER['lam-ro'] = 'Làm rõ'`; `rowNote(row)` trả `'Người dân đã trả lời'`, `'Hết hạn chờ'`, `'Chờ người dân trả lời'` hoặc `''`. `soCounts.OWN_STATUSES` thêm `'lam-ro'`.
- `Exchange({ messages, facts })`: cuộc trao đổi có người gửi, giờ, các lựa chọn của tin, và danh sách dữ kiện; dùng ở `ClarifyPane`, `Compose` và màn duyệt (ở hai nơi sau nằm trong nhóm gập).
- `ClarifyPane({ row, me, onChanged })`: theo thứ tự của spec 6.4: câu hỏi và hạn; chọn thủ tục liên quan; `Exchange`; gợi ý (từ quy tắc với nút "Dùng", nút "AI gợi ý câu hỏi"); ô soạn và ô lựa chọn; các nút "Gửi cho người dân", "Đã rõ, soạn trả lời", "Đóng câu hỏi" (chỉ khi `canClose`, mở hộp nhập lý do). Lãnh đạo Sở chỉ xem. Khi `row.notifies` đúng, màn ghi "Người dân nhận thông báo qua email"; địa chỉ không bao giờ hiện.
- `ClassifyPane`: thêm "Cần làm rõ với người dân" (nút phụ). `Compose`: `lam-ro` và `cho-dan` hiện `ClarifyPane`; ở `dang-soan` nút "Hỏi thêm người dân" và ô hỏi cũ được thay bằng nút "Cần làm rõ" (lưu bản nháp đang gõ trước); sửa nhãn người gửi.
- Hàng việc tự tải lại mỗi 15 giây khi tab đang mở; không tải lại chi tiết của câu đang mở nếu bản nháp có thay đổi chưa lưu.

- [ ] **Step 1: Viết test hỏng** trong `clarifyView.test.js` và `queue.test.js`: các hàm ở trên với giá trị cụ thể (`optionLabels('Có, Không,, Có')` trả `['Có', 'Không']`; làn "Làm rõ" xếp `lam-ro` trước `cho-dan`; `rowNote` cho ba trường hợp).
- [ ] **Step 2: Chạy.** Run: `cd app && node --test web/lib/clarifyView.test.js web/lib/queue.test.js`. Expected: FAIL.
- [ ] **Step 3: Viết thư viện, thành phần, sửa các màn và CSS** (chỉ dùng token có sẵn).
- [ ] **Step 4: Chạy lại**, rồi `cd app && npx eslint web/components/so "web/app/(so)" web/lib/clarifyView.js web/lib/queue.js`. Expected: PASS và eslint thoát 0.
- [ ] **Step 5: Đi qua checklist mục 8 của `DESIGN.md`** bằng cách đọc mã; ghi mục nào cần trình duyệt mới kiểm được.
- [ ] **Step 6: Commit** `feat: give officers a clarification screen and show the exchange to the leader`.

### Task 10: Trang Theo dõi câu hỏi và ô email khi gửi câu hỏi

**Files:**
- Create: `app/web/lib/trackView.js`, `app/web/lib/recentCodes.js`, `app/web/components/track/HolderCard.js`, `TrackSteps.js`, `TrackThread.js`, `TrackMail.js`, `RecentCodes.js`
- Modify: `app/web/app/(main)/theo-doi/page.js`, `app/web/components/answer/OfficerAsk.js`, `app/web/components/ask/Composer.js`, `app/web/lib/polling.js` (nếu cần dừng khi tab ẩn), CSS của trang
- Test: `app/web/lib/trackView.test.js`, `app/web/lib/recentCodes.test.js`

**Interfaces:**
- Consumes: `publicView` của Task 4, các tuyến email của Task 6, cờ `mailOn`.
- Produces trong `trackView.js`:
  - `holderText(view)`: bảy câu của spec 6.5 theo `holder`, cộng `Sở đang làm rõ một câu hỏi giống câu của bạn` cho `gop-lam-ro`; với `so-soan` có thêm `dự kiến trả lời trước <ngày giờ>`.
  - `STEP_LABEL = { 'da-gui': 'Đã gửi', 'lam-ro': 'Làm rõ', soan: 'Chuyên viên Sở soạn', duyet: 'Lãnh đạo Sở duyệt', 'da-tra-loi': 'Đã trả lời', 'da-dong': 'Sở đã đóng câu hỏi' }`.
  - `refreshMs(view, hidden)`: `5000` khi câu hỏi chưa đóng và tab đang hiện; `null` (thôi hỏi lại) khi đã `da-tra-loi` hoặc `da-dong`, hoặc tab ẩn.
  - `newFromSo(before, after)`: số tin mới của Sở giữa hai lần tải, để đọc ra trong vùng `role="status"`.
- Produces trong `recentCodes.js` (khoá `localStorage` `vnegov.hoi-ma`): `rememberCode(code, at, storage)`, `recentCodes(storage): [{ code, at }]` (mới nhất trước, tối đa 5, không trùng), `forgetCodes(storage)`. Chỉ lưu mã và ngày. `storage` hỏng hoặc không có thì trả mảng rỗng, không ném lỗi.
- Trang: thứ tự như hình ở spec 6.5. `HolderCard` chứa câu hỏi của Sở, các nút chọn (gửi `choice`) và ô gõ (gửi `text`); nút "Gửi" ở đây là nút chính duy nhất của trang khi `holder === 'cho-ban'`. `TrackThread` luôn hiện đủ tin và có "Viết thêm cho Sở" khi `canWrite`. `TrackMail` hiện khi `mailOn` và câu hỏi chưa đóng: chưa có địa chỉ thì ô "Nhận email khi Sở trả lời" và nút "Lưu"; đã có thì dòng "Bạn đang nhận email về câu hỏi này" và nút "Ngừng nhận email". `RecentCodes` hiện khi chưa nhập mã. Nút "Sao chép mã". Ô trả lời có câu nhắc `Không ghi số căn cước, số giấy tờ hay số điện thoại.` Câu đã đóng có nút "Gửi câu hỏi mới" dẫn tới `/hoi-dap`.
- `OfficerAsk` và `Composer`: khi `mailOn`, thêm ô "Email (không bắt buộc)" và câu của Task 2; gửi `email` cùng câu hỏi; sau khi gửi gọi `rememberCode`. Mở một mã trên trang Theo dõi cũng gọi `rememberCode`.
- "Lập phiếu chuẩn bị" từ câu trả lời mang theo thủ tục và dữ kiện của câu hỏi (qua `rememberConversation` của `paperSession.js`).

- [ ] **Step 1: Viết test hỏng** trong `trackView.test.js` và `recentCodes.test.js`: `holderText` cho tám giá trị; `refreshMs` cho câu đang mở, câu đã đóng, tab ẩn; `newFromSo`; `recentCodes` giữ 5 mã mới nhất, không trùng, và trả `[]` khi `storage` ném lỗi; dữ liệu lưu không chứa gì ngoài mã và ngày.
- [ ] **Step 2: Chạy.** Run: `cd app && node --test web/lib/trackView.test.js web/lib/recentCodes.test.js`. Expected: FAIL.
- [ ] **Step 3: Viết thư viện, thành phần và trang.**
- [ ] **Step 4: Chạy lại**, rồi `cd app && npx eslint web/components/track "web/app/(main)/theo-doi" web/components/answer web/components/ask web/lib/trackView.js web/lib/recentCodes.js`. Expected: PASS và eslint thoát 0.
- [ ] **Step 5: Đi qua checklist mục 8 của `DESIGN.md`**; ghi mục nào cần trình duyệt.
- [ ] **Step 6: Commit** `feat: show who holds a question, let citizens answer in place and be told by e-mail`.

### Task 11: Theo dõi câu hỏi ở chế độ Chữ lớn

**Files:**
- Modify: `app/web/components/large/LargeTrack.js`, `app/web/app/(main)/theo-doi/page.js` (truyền props), `app/web/app/screens/large.css`

**Interfaces:**
- Consumes: `holderText`, `STEP_LABEL`, các thành phần và hàm gửi của Task 10.
- Các màn theo thứ tự: (1) khung giữ việc; khi Sở chờ thì có câu hỏi, các nút chọn cao 64px, ô trả lời và micro, tin của Sở đọc to được; (2) tiến độ; (3) cuộc trao đổi, có "Viết thêm cho Sở"; (4) câu trả lời hoặc lý do đóng. Mỗi màn một nút chính. Ô email nằm ở màn 2 khi `mailOn`.

- [ ] **Step 1: Sửa `LargeTrack.js`**, dùng lại thành phần của Task 10 khi dùng lại được nguyên vẹn; không chép logic.
- [ ] **Step 2:** `cd app && npx eslint web/components/large "web/app/(main)/theo-doi"`. Expected: thoát 0.
- [ ] **Step 3: Commit** `feat: answer the department and read the exchange in large-text mode`.

### Task 12: e2e, dữ liệu trình diễn, tài liệu, kiểm toàn bộ

**Files:**
- Modify: `e2e/so-vong-tra-loi.spec.mjs`, `e2e/theo-doi.spec.mjs`, `scripts/e2e.sh` (kịch bản 2), `scripts/seed-demo.py`, `scripts/seed-demo.sql`, `scripts/smoke.sh` (nếu nó kiểm tên bước của quy trình)
- Modify: `docs/architecture.md`, `docs/guides/chuyen-vien-so.md`, `docs/guides/lanh-dao-so.md`, `SECURITY.md`, `README.md`, `CHANGELOG.md`, `docs/demo/` (kịch bản hai màn hình của spec 6.8)

- [ ] **Step 1: e2e trình duyệt.** Test mới trong `so-vong-tra-loi.spec.mjs`, chạy được không cần mô hình AI: người dân gửi câu hỏi về `1.004873`; chuyên viên chọn "Cần làm rõ với người dân", bấm "Dùng" ở gợi ý từ quy tắc, "Gửi cho người dân"; trong một context khác trang Theo dõi hiện "Sở đang chờ bạn trả lời" với ba nút, bấm "Đã ly hôn"; hàng việc hiện "Người dân đã trả lời"; màn Làm rõ ghi dữ kiện; "Đã rõ, soạn trả lời" đưa sang màn soạn. Trong `theo-doi.spec.mjs`: khung giữ việc theo trạng thái, cuộc trao đổi hiện đủ khi đang bị hỏi, "Viết thêm cho Sở", danh sách mã gần đây và "Xoá khỏi máy này", không có chữ nào về email khi máy chủ không có SMTP, và một test ở Chữ lớn.
- [ ] **Step 2: `scripts/e2e.sh`:** trong kịch bản 2 thêm đường Làm rõ bằng `curl`: `classify` với `clarify`, `ask-citizen` với `factId`, `reply` với `choice`, kiểm `context.facts` qua `GET /api/questions/:id`, `clear`; `reply` với `choice` lạ trả 400; `close` khi chưa hết hạn chờ trả 409.
- [ ] **Step 3: Dữ liệu trình diễn:** `seed-demo` có một câu đang `cho-dan` với một tin của Sở có lựa chọn.
- [ ] **Step 4: Tài liệu.** `architecture.md`: sơ đồ luồng 2 và mục vòng trả lời theo spec 6.1 và 6.2, các tuyến mới, việc đối soát, việc chuyển câu hỏi cũ. Hai hướng dẫn: cách dùng màn Làm rõ; Lãnh đạo Sở thấy cuộc trao đổi. `SECURITY.md`: địa chỉ email của câu hỏi (chỗ duy nhất hệ thống giữ một địa chỉ, xoá khi đóng, máy chủ SMTP có giữ thư), tin trao đổi xoá sau `QUESTION_MESSAGES_TTL_DAYS` ngày, tin không vào mục tri thức. README: mô tả trang Theo dõi, bốn biến mới, bỏ dòng giới hạn "tin của cán bộ chưa đọc to". Kịch bản demo. `CHANGELOG.md` đủ và không trùng.
- [ ] **Step 5: Chạy bộ đầy đủ**, từng lệnh, ghi kết quả:
  - `cd app && npm test`, `cd app && npm run lint`, `uvx reuse lint`, `cd app && npm run build`
  - `grep -rni ticket app/web app/server docs/guides docs/demo README.md DESIGN.md SECURITY.md CHANGELOG.md` (Expected: chỉ còn các dòng có từ trước nhánh này, nếu có; không dòng mới nào)
  - Trên stack riêng: `test-sql.sh`, `smoke.sh`, các spec trình duyệt không cần mô hình, phần Làm rõ của `e2e.sh` chạy tay nếu `e2e.sh` đầy đủ cần mô hình.
  - Một lần chạy thật chặng Làm rõ với `CLARIFY_REMIND_AFTER=PT1M`, `CLARIFY_WAIT_LIMIT=PT3M` và một hộp nhận thư thử cục bộ: nhận đúng một thư hỏi, một thư nhắc; câu hỏi về chuyên viên kèm "Hết hạn chờ"; đóng thì nhận thư đóng và cột địa chỉ trống; nhật ký không có địa chỉ.
  - Việc chuyển câu hỏi cũ: tạo một câu hỏi trên bản quy trình cũ (triển khai tệp BPMN của `origin/main`, khởi động, rồi triển khai bản mới và khởi động lại `app`), kiểm nó dùng được chặng Làm rõ.
- [ ] **Step 6: Sửa mọi lỗi của Step 5** theo nguyên nhân gốc, chạy lại lệnh đã hỏng. Không làm yếu test. Cùng một cách sửa hỏng hai lần thì dừng và tìm nguyên nhân trước.
- [ ] **Step 7: Commit** `test: cover the clarification stage end to end` và `docs: describe the clarification stage, its mails and what is kept`.
- [ ] **Step 8: Báo người dùng** kết quả từng lệnh, những gì chưa chạy được và vì sao, và việc còn chờ họ: cho phép đẩy nhánh và mở PR.
