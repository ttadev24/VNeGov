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
# Tiến độ hồ sơ theo bước (M08 lát 9) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (người dùng chọn làm inline) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mỗi hồ sơ trong "Hồ sơ của tôi" hiện mẫu Path các bước đã qua, bước đang đứng, bước chưa tới, kèm một câu hạn bằng lời; chế độ người cao tuổi đọc to được câu đó.

**Architecture:** Một mô-đun thuần `app/server/progress.js` biến (luồng của hồ sơ, trạng thái, bước đang đứng, hạn) thành `progress`. `GET /api/requests` tìm bước đang đứng từ tác vụ Flowable đang mở và tác vụ đã xong, rồi gắn `progress` và `progressSpeech` vào mỗi dòng. Web có một thành phần `StepPath` dùng chung: giao diện thường mở rộng tại chỗ, chế độ người cao tuổi điền vào `data-slot="tien-do"`.

**Tech Stack:** Fastify (BFF), PostgREST/Flowable qua `gw`, Next.js (export tĩnh), React, `node --test`, Playwright để kiểm tay.

**Spec:** [2026-11-09-tien-do-ho-so-design.md](2026-11-09-tien-do-ho-so-design.md) (đã duyệt), thiết kế mẹ mục 10. Chỗ chừa: `<div data-slot="tien-do" />` trong `app/web/components/elderly/MineFlow.js`.

## Global Constraints

- Header Apache đầy đủ ở **mọi tệp mới**, kể cả dòng `====` đóng, code theo ngay sau header (CLAUDE.md mục 2); kiểm bằng mắt dòng đóng của từng tệp mới. Không ghi chuỗi SPDX ngoài header.
- Commit: tác giả `toilact <dochithanh268@gmail.com>`, dạng `<type>: <description>`, một thay đổi mỗi commit, **không** `Co-Authored-By`, không dấu vết công cụ AI. Nhánh `feat/tien-do-ho-so` từ `main`; người dùng tự merge PR.
- `DESIGN.md` sửa **trước** code (Task 1); chỉ dùng biến và cặp tương phản đã duyệt; trạng thái luôn có chữ và biểu tượng, không chỉ màu; không cuộn ngang ở 390px; tôn trọng `prefers-reduced-motion`.
- Không migration, không đổi luồng Flowable, `POST /requests`, `POST /tasks/:id`. Không thêm thư viện (`COPYRIGHT.md` không đổi). `web/` và `server/` không import lẫn nhau (ESLint).
- Một hồ sơ có dữ liệu luồng hỏng không được làm hỏng cả danh sách: `progress: null`, ghi log cảnh báo, không ném lỗi.
- `ai-notes` không bao giờ nằm trong `steps`; bước `xac-minh` chỉ nằm trong `steps` khi hồ sơ đang ở đó hoặc biến `xac_minh_da_cong` là `true`.
- Trước mỗi commit: `cd app && npm test` (4 lỗi `packageStore` ở macOS không tính), `cd app && npm run lint`, `uvx --from 'reuse[charset-normalizer]' reuse lint` (3 tài liệu cũ báo nhầm).
- Stack kiểm tay: `COMPOSE_PROJECT_NAME=vnegovtest COMPOSE_FILE=docker-compose.yml:app/compose.yml:compose.no-voice.yml:compose.no-llm.yml docker compose up -d --build`, xong luôn `down -v`. Ảnh lưu `.superpowers/` (đã gitignore). Không in mật khẩu demo.

## Rulings đã định (người viết kế hoạch; người làm ghi vào sổ khi áp dụng)

- **Bước đang đứng** do server suy ra, không lưu thêm: tác vụ đang mở có `taskDefinitionKey` thuộc luồng thì đó là bước; `ai-notes` tính là bước công chức đầu tiên (`firstClerkStep`); `supplement`, hoặc hồ sơ đã kết thúc (từ chối), thì lấy bước thuộc luồng của **tác vụ đã xong gần nhất** (`GET /workflow/history/historic-task-instances?processInstanceId=…&finished=true&sort=endTime&order=desc&size=5`, lấy tác vụ đầu tiên có khóa thuộc luồng hoặc `xac-minh`). Không tìm ra thì `progress: null`. Hồ sơ đã duyệt không cần bước đứng.
- **Đã duyệt** = `status === 'da-duyet'` (biến `result === 'duyet'`), kể cả khi tiến trình còn mở ở bước trả kết quả: mọi bước `done`, không hạn.
- Độ dài "một ngày làm việc" lấy từ `calendar.dayHours` (`loadWorkCalendar`); `remainingHours >= dayHours` thì ghi ngày, làm tròn xuống, như `clockLabel` ở web làm tròn giờ xuống để không hứa nhiều hơn còn lại.
- Giờ dự kiến ghi theo `calendar.tz`, dạng `15:00 ngày 12/11`, dựng bằng `Intl.DateTimeFormat` (không thư viện).

## Review Focus

1. Hồ sơ không có `flow` hoặc `flow` không phải JSON hoặc `deadlineAt` hỏng: danh sách vẫn trả đủ các hồ sơ, hồ sơ đó có `progress: null` (Task 3).
2. Hồ sơ đang ở `ai-notes`: Path không có bước nào tên `ai-notes`, bước công chức đầu tiên là `now` (Task 2, 3).
3. Hồ sơ chưa qua xác minh: Path không có bước xác minh; đang ở xác minh hoặc đã qua: có, đặt ngay sau bước rẽ nhánh (Task 2).
4. Hồ sơ chờ bổ sung: không có hạn, có câu "thời gian chờ không tính vào hạn"; sau khi nộp bổ sung hạn hiện lại (Task 2).
5. Hạn đã qua và hạn sắp tới trong giờ cuối: câu chữ đúng, không số âm, không "Còn 0 giờ" (Task 2).
6. Người dân chỉ thấy hồ sơ của mình; `progress` không chứa tên hoặc vai cán bộ (Task 3).

---

### Task 1: DESIGN.md

**Files:**
- Modify: `DESIGN.md` (mục Progress/Path dòng ~217 và bảng "My cases" dòng ~482)

**Interfaces:**
- Produces: tên lớp và quy tắc mà Task 5 dùng: `.step-path` (danh sách có thứ tự), mỗi mục `.step-path__item[data-state="done|now|todo|stop"]`, con dấu số `.step-path__seal`, nhãn trạng thái bằng chữ `.step-path__state`, dòng hạn `.deadline-line`.

- [ ] **Step 1: Viết quy tắc.** Dưới "Path": bốn trạng thái, mỗi trạng thái có chữ ("Đã xong", "Đang ở đây", "Chưa tới", "Không được duyệt") và biểu tượng (dấu tích, chấm đặc, vòng rỗng, dấu gạch chéo), con dấu số 36px; điện thoại và chế độ người cao tuổi luôn là danh sách dọc (hàng cao tối thiểu 56px, chữ 20px trong chế độ người cao tuổi), từ 768px ở giao diện thường là hàng ngang nối bằng đường cong; bước `now` dùng `--brand-500`, `stop` dùng màu nguy hiểm đã duyệt, `done` dùng `--ink-500`; dòng hạn đặt trên Path, `sap-het` dùng màu cảnh báo, `qua-han` dùng màu nguy hiểm, mỗi cái có chữ riêng. Bảng "My cases": ghi nút "Xem tiến độ" (`aria-expanded`) mở Path tại chỗ, nhiều hồ sơ mở cùng lúc.
- [ ] **Step 2: Commit.** `git add DESIGN.md && git commit -m "docs: describe the step path and the deadline line of my cases"`

---

### Task 2: Mô-đun thuần `progress.js`

**Files:**
- Create: `app/server/progress.js`
- Test: `app/server/progress.test.js`

**Interfaces:**
- Consumes: `flowShape(buoc, xacMinh)` từ `./flow.js` (`steps`, `signStep`, `firstClerkStep`, `branchStep`); `clockOf` từ `./deadlines.js`; `loadWorkCalendar` từ `./workHours.js` (chỉ trong test).
- Produces (Task 3 dùng đúng các tên này):
  - `currentStepOf({ flow, openKey, finishedKeys }) -> string | null`: `flow` là đối tượng `{ buoc, xacMinh }` đã parse; `openKey` là khóa tác vụ đang mở hoặc `null`; `finishedKeys` là khóa các tác vụ đã xong, mới nhất trước. Trả mã bước trong `flowShape(...).steps` hoặc `'xac-minh'`, hoặc `null` khi không xác định.
  - `progressOf({ flow, status, current, passedBranch, deadlineAt, now, cal }) -> { steps: [{ ma, ten, state }], note, clock, text } | null`; `flow` như trên, `status` là một trong `dang-xu-ly | can-bo-sung | da-duyet | tu-choi`, `deadlineAt` là chuỗi ISO, `now` là `Date`, `cal` là lịch làm việc. `note` là `'cho-bo-sung' | 'tu-choi' | null`. `clock` là kết quả `clockOf` hoặc `null`. `text` là câu hạn hoặc `null`.
  - `progressSentence(progress) -> string`: câu đọc to, ví dụ `Hồ sơ của bạn đang ở bước Thẩm định. Còn 5 giờ làm việc.`

- [ ] **Step 1: Viết test thất bại** trong `progress.test.js`, với luồng `tiep-nhan` (mot-cua, 2 giờ), `tham-dinh` (cong-chuc, 3.5), `ky` (lanh-dao, 2) và `xacMinh: { so_gio: 4 }` khi cần; lịch `loadWorkCalendar({})`; `now` là thứ Sáu 06/11/2026 16:00 giờ Việt Nam. Các test (tên và khẳng định):
  - `currentStepOf`: tác vụ mở `tham-dinh` cho `'tham-dinh'`; `ai-notes` cho `'tham-dinh'` (bước công chức đầu tiên); `xac-minh` cho `'xac-minh'`; `supplement` với `finishedKeys: ['ai-notes','tham-dinh']` cho `'tham-dinh'`; `openKey: null` và `finishedKeys: ['ky','ai-notes']` cho `'ky'`; khóa lạ ở mọi nơi cho `null`.
  - Đang xử lý ở `tham-dinh`: `steps` là `[tiep-nhan done, tham-dinh now, ky todo, tra-ket-qua todo]` (bước `tra-ket-qua` do `flowShape` thêm), không có phần tử `ai-notes`, `note` là `null`.
  - Bước xác minh: `passedBranch: false` và `current: 'tham-dinh'` thì không có `xac-minh`; `current: 'xac-minh'` thì có, `now`, ngay sau `tham-dinh` (bước rẽ nhánh khi `xacMinh.buoc` vắng); `passedBranch: true` thì có, `done`.
  - `can-bo-sung`: `note: 'cho-bo-sung'`, `clock` là `null`, `text` chứa `thời gian chờ không tính vào hạn`.
  - `tu-choi` tại `tham-dinh`: `tham-dinh` có `state: 'stop'`, `ky` và `tra-ket-qua` là `todo`, `note: 'tu-choi'`, `clock` và `text` là `null`.
  - `da-duyet`: mọi bước `done`, `clock` và `text` là `null`, kể cả khi `current` là `null`.
  - Hạn: `deadlineAt` sau `now` 5 giờ làm việc thì `text` là `Còn 5 giờ làm việc` kèm `Dự kiến xong trước` và giờ theo múi giờ Việt Nam; còn 10 giờ làm việc (≥ `dayHours` = 8) thì ghi `Còn 1 ngày làm việc`; còn 0,5 giờ thì `state` là `sap-het` và `text` chứa `Sắp tới hạn`; còn 0,2 giờ không ghi `Còn 0 giờ` mà ghi `Còn dưới 1 giờ làm việc`; quá hạn thì `state` là `qua-han` và `text` chứa `Đã quá hạn, cán bộ đang xử lý`, không có số âm.
  - `progressOf` trả `null` khi `flow` thiếu `buoc` hoặc `buoc` rỗng, khi `deadlineAt` không phải ngày hợp lệ mà `status` còn mở, và khi `current` là `null` mà `status` không phải `da-duyet`.
  - `progressSentence`: có bước `now` thì `Hồ sơ của bạn đang ở bước Thẩm định.` rồi `text`; `can-bo-sung` thì `Hồ sơ cần bạn bổ sung thêm.`; `tu-choi` thì `Hồ sơ của bạn chưa được duyệt.`; `da-duyet` thì `Hồ sơ của bạn đã được duyệt.`
- [ ] **Step 2: Chạy, thấy thất bại.** `cd app && node --test server/progress.test.js` — Expected: FAIL, không có `./progress.js`.
- [ ] **Step 3: Cài `progress.js`** theo các chữ ký ở Interfaces; dùng `flowShape`, `clockOf`; tên bước `ten` lấy từ `buoc[i].ten` (luồng mặc định đã có `ten`; bước thiếu `ten` dùng `ma`), bước `xac-minh` có `ten: 'Xác minh'`. Giờ dự kiến bằng `Intl.DateTimeFormat('vi-VN', { timeZone: cal.tz, … })`.
- [ ] **Step 4: Chạy, thấy đạt.** Cùng lệnh — Expected: PASS toàn bộ.
- [ ] **Step 5: Commit.** `git add app/server/progress.js app/server/progress.test.js && git commit -m "feat: derive the progress of a case from its flow, status and deadline"`

---

### Task 3: `GET /api/requests` trả `progress` và `progressSpeech`

**Files:**
- Modify: `app/server/routes/requests.js` (hàm `GET /api/requests`)
- Modify: `app/server/workflow.test.js` (fixture và test mới)

**Interfaces:**
- Consumes: `currentStepOf`, `progressOf`, `progressSentence` (Task 2); `speechFor(text, signer)` đã import; `calendar`, `now` đã có trong tham số tuyến.
- Produces: mỗi dòng của `GET /api/requests` có thêm `progress` (hình dạng ở Task 2, hoặc `null`) và `progressSpeech` (`speechFor(progressSentence(progress), signer)`, hoặc `[]` khi `progress` là `null`).

- [ ] **Step 1: Mở rộng fixture** của `workflow.test.js`: thêm nhánh `if (path.startsWith('/workflow/history/historic-task-instances?')) return { data: state.finishedTasks ?? [] }` đặt **trước** các nhánh `/workflow/history/…` khác; `state.finishedTasks` là mảng `{ taskDefinitionKey }`, mới nhất trước.
- [ ] **Step 2: Viết test thất bại** (mỗi test dùng `fixture` với `requests` và `variablesByProcess`, biến có `flow: flowVar()` và `deadlineAt` sau `NOW`; `NOW` là thứ Sáu 16:00 giờ Việt Nam):
  - `request rows carry the progress path of their own flow`: bước mở `tham-dinh`, trạng thái `dang-xu-ly`; `progress.steps.map(s => [s.ma, s.state])` là `[['tiep-nhan','done'],['tham-dinh','now'],['ky','todo'],['tra-ket-qua','todo']]`; `progressSpeech.length > 0` và mỗi phần tử có `token`.
  - `a case at ai-notes shows no ai-notes step`: bước mở `ai-notes`; không có phần tử nào có `ma === 'ai-notes'` và `tham-dinh` là `now`.
  - `a case waiting for the citizen has no clock and names the step it stopped at`: bước mở `supplement`, `finishedTasks: [{ taskDefinitionKey: 'tham-dinh' }]`; `progress.note === 'cho-bo-sung'`, `progress.clock === null`, `tham-dinh` là `now`.
  - `a rejected case stops at the step that refused it`: `hist = { endTime }`, `result: 'tu-choi'`, `finishedTasks: [{ taskDefinitionKey: 'tham-dinh' }]`; `tham-dinh` là `stop`.
  - `an approved case has every step done`: `result: 'duyet'`; mọi `state` là `done`, `progress.text === null`.
  - `a case with a broken flow has no progress and does not spoil the list`: hai hồ sơ, một có `flow: 'khong-phai-json'`; trả đủ hai dòng, dòng hỏng có `progress === null` và `progressSpeech` là `[]`, dòng kia có `progress`.
  - `the progress names no officer`: `JSON.stringify(row.progress)` không chứa `congchuc`, `assignee` hay tên vai (`cong-chuc`, `lanh-dao`, `mot-cua`).
- [ ] **Step 3: Chạy, thấy thất bại.** `cd app && node --test server/workflow.test.js` — Expected: các test mới FAIL (thiếu `progress`); các test cũ vẫn đạt.
- [ ] **Step 4: Sửa `GET /api/requests`.** Với mỗi dòng: lấy `openKey` từ danh sách tác vụ đang mở (hiện chỉ lấy khi chưa có `status`; nay lấy khi hồ sơ chưa duyệt); khi cần bước đứng mà không có tác vụ mở thuộc luồng (supplement hoặc đã từ chối) thì gọi `historic-task-instances` như ruling; `JSON.parse(v.flow)` trong `try`, lỗi thì `progress: null` và `app.log.warn`; `passedBranch: v.xac_minh_da_cong === true`. Không thêm cuộc gọi cho hồ sơ đã duyệt.
- [ ] **Step 5: Chạy, thấy đạt.** `cd app && node --test server/workflow.test.js && npm test` — Expected: PASS (trừ 4 lỗi `packageStore` cũ).
- [ ] **Step 6: Commit.** `git add app/server/routes/requests.js app/server/workflow.test.js && git commit -m "feat: give each of my cases its progress path and a spoken sentence about it"`

---

### Task 4: Thành phần `StepPath` và logic hiển thị

**Files:**
- Create: `app/web/lib/stepPath.js`, `app/web/lib/stepPath.test.js`, `app/web/components/StepPath.js`
- Modify: `app/web/app/globals.css`

**Interfaces:**
- Consumes: `progress` của Task 3; lớp CSS và quy tắc của Task 1.
- Produces: `STATE_LABEL = { done: 'Đã xong', now: 'Đang ở đây', todo: 'Chưa tới', stop: 'Không được duyệt' }`, `STATE_ICON = { done: '✓', now: '●', todo: '○', stop: '✕' }`, `noteText(note) -> string | null` (`cho-bo-sung` → `Đang chờ bạn bổ sung`; `tu-choi` → `Hồ sơ không được duyệt`; khác → `null`) trong `lib/stepPath.js`; `<StepPath progress={…} />` mặc định xuất (render `null` khi `progress` là `null`), render `<ol className="step-path">`, mỗi mục có con dấu số, tên, nhãn trạng thái bằng chữ và `aria-current="step"` ở bước `now`; dòng hạn `<p className="deadline-line" data-state={progress.clock?.state}>` phía trên khi `progress.text` có.

- [ ] **Step 1: Viết test thất bại** cho `lib/stepPath.js`: mỗi trạng thái có nhãn và biểu tượng khác nhau (không trùng), `noteText` cho ba giá trị trên.
- [ ] **Step 2: Chạy, thấy thất bại.** `cd app && node --test web/lib/stepPath.test.js` — Expected: FAIL.
- [ ] **Step 3: Cài `lib/stepPath.js` và `StepPath.js`; thêm CSS** theo Task 1 (dọc mặc định, ngang từ 768px ở giao diện thường, luôn dọc trong `.elderly`; `prefers-reduced-motion`).
- [ ] **Step 4: Chạy, thấy đạt**, rồi `npm run lint`.
- [ ] **Step 5: Commit.** `git add app/web && git commit -m "feat: add the step path for the progress of a case"`

---

### Task 5: Gắn vào hai giao diện

**Files:**
- Modify: `app/web/app/(main)/ho-so/page.js` (giao diện thường: nút "Xem tiến độ" mở rộng tại chỗ)
- Modify: `app/web/components/elderly/MineFlow.js` (điền `data-slot="tien-do"`, nút Nghe)

**Interfaces:**
- Consumes: `StepPath`, `noteText` (Task 4); `request.progress`, `request.progressSpeech` (Task 3); `Listen`, `useSpeak` đã có.

- [ ] **Step 1: Giao diện thường.** Mỗi `<article>` có `<button type="button" className="link" aria-expanded aria-controls>` "Xem tiến độ" / "Ẩn tiến độ" chỉ khi `r.progress` có; trạng thái mở giữ trong một `Set` id ở `useState`, nhiều hồ sơ mở cùng lúc; vùng mở render `<StepPath progress={r.progress} />` kèm `noteText`.
- [ ] **Step 2: Chế độ người cao tuổi.** Thay `<div data-slot="tien-do" />` bằng `<div data-slot="tien-do"><StepPath … /><Listen speech={request.progressSpeech} speak={speak} /></div>` khi `request.progress` có; bỏ ghi chú "goes here".
- [ ] **Step 3: Chạy** `cd app && npm test && npm run lint` — Expected: PASS (trừ 4 lỗi cũ), lint sạch.
- [ ] **Step 4: Kiểm tay bằng Playwright** ở 390px và 1280px, giao diện thường và chế độ người cao tuổi (`?cao-tuoi=1`), với phiên khách đã nộp một hồ sơ và cán bộ `motcua.saigon` chuyển tiếp một bước: Path đổi theo, không cuộn ngang, chữ trạng thái có đủ, nút Quay lại và Back vẫn đúng. Ghi những gì chưa kiểm được (nghe đọc to).
- [ ] **Step 5: Commit.** `git add app/web && git commit -m "feat: show the step path in my cases, in both layouts"`

---

### Task 6: Tài liệu, e2e và kiểm cuối

**Files:**
- Modify: `scripts/e2e.sh`, `README.md`, `CHANGELOG.md`, `CONTEXT.md` (thêm thuật ngữ Tiến độ hồ sơ), `docs/design/2026-11-08-nguoi-dan-giong-noi-design.md` (đánh dấu lát 9 đã làm)

- [ ] **Step 1: e2e.** Trong `scripts/e2e.sh` thêm kiểm: sau khi người dân nộp hồ sơ, `GET /api/requests` có `progress.steps` bắt đầu bằng bước đầu của luồng ở trạng thái `now`; sau khi cán bộ Một cửa chuyển tiếp, bước đó `done` và bước kế `now`; không có `ai-notes`.
- [ ] **Step 2: Tài liệu.** README (mục tính năng của người dân), `CHANGELOG.md` dưới `[Unreleased]`, `CONTEXT.md`, đánh dấu lát 9 xong ở thiết kế mẹ.
- [ ] **Step 3: Chạy cả bộ.** `cd app && npm test && npm run lint`, `uvx --from 'reuse[charset-normalizer]' reuse lint`, dựng stack kiểm và chạy `./scripts/e2e.sh`, `down -v` sau cùng. Expected: đạt (trừ lỗi cũ đã biết và phần trợ lý cần LLM).
- [ ] **Step 4: Commit.** `git add scripts README.md CHANGELOG.md CONTEXT.md docs && git commit -m "docs: describe the progress path of my cases and check it in e2e"`
