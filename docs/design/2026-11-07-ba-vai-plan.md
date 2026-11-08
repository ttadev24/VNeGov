<!--
============================================================================
VNeGov — Chính Quyền Số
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
# M04 Ba vai và đồng hồ hạn: kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hồ sơ ở phường đi qua ba vai (Một cửa, Công chức, Lãnh đạo) trên luồng sinh từ `luong.yaml`, có nhánh xác minh, vòng trả về và đồng hồ hạn theo giờ làm việc.

**Architecture:** Mô-đun thuần `workHours.js` tính giờ làm việc. `designer.js` sinh BPMN nhiều bước từ `x:flow` thay mẫu một bước. BFF ghi biến `flow`, `deadlineAt` khi nộp hồ sơ và tính hạn lúc đọc `/api/tasks`; vai Keycloak, view SQL, trang `/can-bo` đổi từ `officer` sang ba vai.

**Tech Stack:** Node ESM + Fastify (`app/server`), Flowable REST, Keycloak realm JSON, PostgreSQL (`app/sql`), Next.js (`app/web`), `node:test`.

**Spec:** `docs/design/2026-11-07-ba-vai-design.md` (ràng buộc; mục 9 là các lựa chọn đã duyệt).

## Global Constraints

- JavaScript ESM, 2 dấu cách, không dấu chấm phẩy, nháy đơn. Định danh tiếng Anh, chữ hiển thị tiếng Việt.
- Mỗi tệp mã mới mở đầu bằng khối header của `CLAUDE.md` (đúng cú pháp chú thích của tệp), không có chú thích mô tả tệp sau đó; `.md` mới có khối `<!-- -->` đầy đủ (mẫu: `docs/adr/0012-nextjs.md` dòng 1–21).
- `cd app && npm test` và `uvx reuse lint` đạt trước mỗi commit. Commit `<type>: <description>`, không `Co-authored-by`, không dấu vết công cụ AI, không push.
- Cấu hình chỉ qua `.env`/biến môi trường, có mặc định giữ bản cài sạch chạy được; không đường dẫn tuyệt đối; không thêm phụ thuộc npm hay ảnh Docker.
- Giao diện theo `DESIGN.md` (token, thành phần *Deadline clock*, trợ năng, 390px).
- Ba role đúng chữ: `mot-cua`, `cong-chuc`, `lanh-dao`. Khoá tác vụ Flowable là mã bước: `tiep-nhan`, `tham-dinh`, `xac-minh`, `ky`, `tra-ket-qua`, cộng `supplement`, `ai-notes`, `issue` như cũ.
- Mã quyết định (`decision`): `tiep-nhan`: `tiep-nhan`, `tra-lai`. `tham-dinh`: `chuyen-ky`, `xac-minh`, `tra-lai`, `tu-choi`. `xac-minh`: `xong`. `ky`: `duyet`, `tra-ve`. `tra-ket-qua`: `da-tra`.
- Cần lý do (`comment` 1 đến 500 ký tự sau khi bỏ khoảng trắng đầu cuối): `tra-lai`, `tu-choi`, `tra-ve`, và `xong` (kết quả xác minh).
- Biến quy trình do BFF ghi: `flow` (chuỗi JSON `{ buoc: [{ma,ten,vai,so_gio}], xacMinh: {so_gio} | null }`), `deadlineAt` (ISO), `xac_minh_da_cong` (boolean), `supplementFrom` (mã bước), `result` (`duyet` | `tu-choi`), `<khoá tác vụ>_by`.
- Cấu hình giờ: `WORK_HOURS` mặc định `07:30-11:30,13:30-17:00`, `WORK_DAYS` mặc định `1-5` (1 là thứ Hai), `WORK_TZ` mặc định `Asia/Ho_Chi_Minh`.
- Một người một Docker: các bước dùng Docker chạy tuần tự, mọi lệnh compose có `--env-file .env.<id>`; không đụng stack `vnegov`; không `down -v`.
- Chạy `scripts/e2e.sh` sau mỗi thay đổi lớn ở các tác vụ có Docker.

## Review Focus

Các đầu vào mà spec ngụ ý nhưng ít test sẽ bắt; mỗi dòng có test ở tác vụ sở hữu:

1. Nộp lúc 16:59 thứ Sáu, 17:00 đúng, 06:00 sáng thứ Bảy, giữa trưa (T1).
2. Cán bộ phường A (hoặc có role đúng nhưng claim phường khác) mở/hoàn tất việc của phường B (T6).
3. Luong không có `xac_minh` mà gửi `xac-minh`; lý do rỗng, toàn khoảng trắng, dài 501 ký tự (T6).
4. Chờ bổ sung xuyên cuối tuần: hạn dời đúng giờ làm việc đã chờ, không phải giờ lịch (T5).
5. Hồ sơ cũ có việc khoá `review` / nhóm `officer` còn trong Flowable: danh sách việc không vỡ, việc đó không hiện (T6).

---

### Task 1: Mô-đun giờ làm việc

**Files:**
- Create: `app/server/workHours.js`, `app/server/workHours.test.js`
- Modify: `.env.example` (ba biến, mặc định), `scripts/init-env.sh` chỉ nếu nó liệt kê biến tuỳ chọn khác (đọc trước; không ghi giá trị mới vào `.env` nếu mặc định đủ)

**Interfaces:**
- Produces:
  - `loadWorkCalendar(env = process.env) -> { days: Set<number>, spans: {from:number,to:number}[], tz: string, dayHours: number }` (`from`/`to` là phút trong ngày; ném `Error` có thông báo tiếng Việt khi `WORK_HOURS`/`WORK_DAYS` sai cú pháp, khoảng chồng nhau hoặc `from >= to`).
  - `addWorkingHours(start: Date, hours: number, cal) -> Date`: thời điểm sau `hours` giờ làm việc (bội 0,5, có thể 0; 0 giờ bắt đầu ngoài giờ trả về `start`).
  - `workingHoursBetween(from: Date, to: Date, cal) -> number` (≥ 0; 0 nếu `to <= from`).
  - `remainingWorkingHours(now: Date, due: Date, cal) -> number` (dương còn lại, âm quá hạn).

- [ ] **Step 1: Viết test hỏng** trong `workHours.test.js`, lịch mặc định, múi giờ +07:00. Giá trị cần khẳng định: `addWorkingHours(thứ Sáu 16:30, 1)` = thứ Hai 08:00 (0,5 giờ tới 17:00, 0,5 giờ còn lại tính từ thứ Hai 07:30); bắt đầu 11:30 trưa tiếp tục từ 13:30; bắt đầu thứ Bảy 06:00 tính từ thứ Hai 07:30; `addWorkingHours(x, 7.5)` bằng đúng một ngày làm việc; `addWorkingHours(x, 0)` ngoài giờ trả `x`; 16:59 và đúng 17:00 thứ Sáu; `workingHoursBetween(thứ Sáu 16:00, thứ Hai 08:30)` = 2; `remainingWorkingHours` âm khi quá hạn; `loadWorkCalendar` từ chối `WORK_HOURS=13:30-11:30` và `WORK_DAYS=8`, và `dayHours` mặc định là 7,5.
- [ ] **Step 2: Chạy** `cd app && node --test server/workHours.test.js`. Kỳ vọng: FAIL (chưa có mô-đun).
- [ ] **Step 3: Cài `workHours.js`** theo chữ ký trên. Lấy thành phần ngày/giờ địa phương bằng `Intl.DateTimeFormat` với `WORK_TZ`; `// shortcut: dùng độ lệch múi giờ tại thời điểm bắt đầu cho cả phép tính (múi giờ không có DST như Asia/Ho_Chi_Minh), nâng cấp khi cần múi có DST`. Không thư viện mới.
- [ ] **Step 4: Chạy lại test.** Kỳ vọng PASS; chạy `npm test` đầy đủ.
- [ ] **Step 5: Commit** `feat: add a working-hours calendar for deadlines`.

---

### Task 2: Luong: ngày làm việc, xương sống cố định, nhánh xác minh

**Files:**
- Modify: `app/server/layers.js` (`hoursOf`, `defaultFlow`, `flowErrors`, `provinceFiles`, nơi đọc `luong.yaml` thành `x:flow`), `app/server/ld.js` nếu nó mang `x:flow`, `docs/spec/goi-thu-tuc/luong.schema.json`
- Test: `app/server/layers.test.js`, `app/server/package.test.js` nếu có test luong

**Interfaces:**
- Consumes: `loadWorkCalendar` (T1) cho `dayHours`.
- Produces:
  - `hoursOf(iso, cal = loadWorkCalendar())`: `P1D` trả `cal.dayHours` (7,5), tuần = 5 ngày, `T…H` giữ nguyên.
  - `defaultFlow(iso)` luôn trả ba bước `tiep-nhan`/`mot-cua`, `tham-dinh`/`cong-chuc`, `ky`/`lanh-dao`: chia 1/4–1/2–1/4 làm tròn 0,5 giờ, bước cuối lấy phần dư; thời hạn không quy ra giờ được thì mỗi bước 0 giờ.
  - `service['x:xacMinh']`: `{ vai: 'cong-chuc', so_gio: number }` tuỳ chọn; trong gói là khoá `xac_minh` đầu `luong.yaml` (cạnh `buoc`).
  - `flowErrors`: ba bước đầu đúng mã/vai/thứ tự, `tra-ket-qua` (`mot-cua`) tuỳ chọn ở cuối, `so_gio` bội của 0,5; bước lạ bị từ chối với thông báo tiếng Việt; `xac_minh` đúng `vai: cong-chuc`, `so_gio` bội 0,5 không âm; tổng giờ đường chính ≤ thời hạn (nhánh không tính, `// shortcut: giờ nhánh xác minh không kiểm với thời hạn luật vì chưa có dữ liệu luật riêng, thêm khi nhập dữ liệu thật`).

- [ ] **Step 1: Viết test hỏng**: `hoursOf('P1D') === 7.5`, `hoursOf('P3D') === 22.5`, `hoursOf('PT4H') === 4`; `defaultFlow('P1D')` = 2 / 3,5 / 2 và tổng 7,5; `defaultFlow('invalid')` ba bước 0 giờ; `flowErrors` từ chối thiếu `ky`, sai thứ tự, bước `xu-ly`, `so_gio` 1,3; chấp nhận có/không `tra-ket-qua`; `x:xacMinh` hợp lệ và sai vai; gói dựng rồi đọc lại giữ `xac_minh` (khứ hồi `provinceFiles` → compose/đọc).
- [ ] **Step 2: Chạy** `node --test server/layers.test.js server/package.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài** thay đổi trên; xoá chú thích `shortcut: 1 ngày = 8 giờ`. Cập nhật JSON Schema nháp (`xac_minh`, mã bước) và dòng "1 ngày = 8 giờ" trong comment/tài liệu cùng tệp.
- [ ] **Step 4: Chạy** `npm test` đầy đủ; sửa các test cũ phụ thuộc 8 giờ hoặc bước `xu-ly` (không làm yếu assertion: cập nhật số đúng và giải thích trong commit).
- [ ] **Step 5: Commit** `feat: fix the flow spine, add the verification branch and a 7.5-hour day`.

---

### Task 3: Sinh BPMN nhiều bước từ luong

**Files:**
- Modify: `app/server/designer.js` (`toBpmn`, `RESERVED` nếu liên quan khoá mới), có thể xoá `app/processes/template/ward-service.bpmn20.xml.tpl` và chỗ nạp nó (kiểm `app/Dockerfile` và cách `TEMPLATE` được nạp trước khi xoá)
- Test: `app/server/designer.test.js`, `app/server/workflow.test.js` chỉ phần BPMN nếu có

**Interfaces:**
- Consumes: `service['x:flow']` (hoặc `defaultFlow(service.processingTime)` khi vắng), `service['x:xacMinh']`, `service['x:issuesCertificate']` (T2).
- Produces: `toBpmn(service) -> string` (cùng chữ ký). Thứ tự: `start → tiep-nhan → ai-notes (timer PT2M như cũ) → tham-dinh → [xac-minh] → ky → [issue] → tra-ket-qua → end`. Mỗi bước là `userTask` với `flowable:candidateGroups` = vai bước và `formProperty decision` đúng bộ mã trong Global Constraints, kèm `comment`. Cổng sau `tiep-nhan`: `tra-lai` → `supplement`. Cổng sau `tham-dinh`: `chuyen-ky` → `ky`; `xac-minh` → `xac-minh` (chỉ khi có `x:xacMinh`); `tra-lai` → `supplement`; `tu-choi` → `end-rejected`. Cổng sau `ky`: `duyet` → `issue` (nếu thủ tục cấp giấy; `issue` lỗi quay về `ky`) rồi `tra-ket-qua`, hoặc thẳng `tra-ket-qua` khi không cấp giấy; `tra-ve` → `tham-dinh`. Sau `supplement`: cổng theo `${supplementFrom == 'tiep-nhan'}` về `tiep-nhan`, mặc định về `ai-notes`. Bước `tra-ket-qua` tự thêm nếu luong thiếu. `end-approved` giữ tên cũ (`Đã cấp giấy` khi có giấy, `Đã duyệt` khi không).

- [ ] **Step 1: Viết test hỏng** (phân tích XML bằng regex/chuỗi như `designer.test.js` đang làm): luồng mặc định có 4 `userTask` đúng nhóm; có `xac_minh` thì có `xac-minh` và đường `xac-minh` về `ky`; không có thì không có đường đó; thủ tục có giấy có `issue` giữa `ky` và `tra-ket-qua` và `notIssued` về `ky`; không có `officer` ở đâu trong XML; `supplement` có hai đích theo `supplementFrom`; luong tự thêm `tra-ket-qua`; tên bước có `<&"` được thoát XML.
- [ ] **Step 2: Chạy** `node --test server/designer.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài `toBpmn`** sinh XML trong mã (mở rộng chuỗi mẫu hiện có); giữ `ai-notes`, timer và `supplement` đúng như cũ. Xoá mẫu `.tpl` chỉ khi không còn tham chiếu.
- [ ] **Step 4: Chạy** `npm test`. Kỳ vọng PASS (các test cũ nhắc `review`/`officer` đổi ở T6; ở đây chỉ sửa test BPMN).
- [ ] **Step 5: Commit** `feat: generate the multi-step ward flow from the procedure's flow`.

---

### Task 4: Vai Keycloak, tài khoản thử và view SQL

**Files:**
- Modify: `platform/keycloak/realm-vnegov.json`, `platform/keycloak/realm-dong-nai.json`, `app/sql/003_ledger.sql` (view `document_list`), `app/sql/tests/003_ledger_test.sql`, `scripts/smoke.sh:60`, README (ghi: nâng cấp cần xoá volume dựng lại, theo mục đã có ở README:151)

**Interfaces:**
- Produces: role `mot-cua`, `cong-chuc`, `lanh-dao` (bỏ `officer`); mỗi phường 3 tài khoản: Sài Gòn (`ward_code` 26740) `motcua.saigon`, `congchuc.saigon`, `lanhdao.saigon`; Phú Cường (25747) `motcua.phucuong`, `congchuc.phucuong`, `lanhdao.phucuong`; Đồng Nai (26068) `motcua.dongnai`, `congchuc.dongnai`, `lanhdao.dongnai`. Mật khẩu `${DEMO_USER_PASSWORD}` như `canbo.*` cũ. Bỏ `canbo.*`. `document_list` thấy giấy cùng phường khi role thuộc một trong ba vai.

- [ ] **Step 1: Sửa test SQL hỏng trước**: `003_ledger_test.sql` dùng claim `realm_access.roles` của từng vai; kỳ vọng ba vai thấy giấy cùng phường, vai thiếu (`citizen`, `designer`) và phường khác không thấy.
- [ ] **Step 2: Chạy** `ENV_FILE=.env.hcm ./scripts/test-sql.sh` trên stack mới. Kỳ vọng: test mới FAIL ở view cũ. (Docker; kiểm `free -g`/`df -h /` trước; tắt stack sau.)
- [ ] **Step 3: Sửa view** (một định nghĩa, idempotent) và hai tệp realm; giữ nguyên các thuộc tính khác của người dùng (họ tên, `ward_code`, mật khẩu thay biến).
- [ ] **Step 4: Chạy** `test-sql.sh` trên CSDL mới (dựng lại volume của stack bằng đúng cách README/`test-federation.sh` đã dùng; nếu không thể, ghi rõ). Kỳ vọng PASS. `smoke.sh` lấy token `motcua.saigon` hoặc `congchuc.saigon` đều được; đổi dòng 60 cho khớp.
- [ ] **Step 5: Commit** `feat: replace the officer role with three ward roles`.

---

### Task 5: Hạn hồ sơ khi nộp, nhánh xác minh và dời hạn khi bổ sung

**Files:**
- Create: `app/server/deadlines.js`, `app/server/deadlines.test.js`
- Modify: `app/server/routes/requests.js` (nộp hồ sơ ghi biến; trạng thái người dân), test tương ứng trong `app/server/workflow.test.js`

**Interfaces:**
- Consumes: `loadWorkCalendar`, `addWorkingHours`, `workingHoursBetween` (T1), `defaultFlow` (T2).
- Produces:
  - `flowOf(service) -> { buoc, xacMinh }` (từ `x:flow ?? defaultFlow(...)` và `x:xacMinh ?? null`).
  - `initialDeadline(flow, submittedAt: Date, cal) -> Date` = `addWorkingHours(submittedAt, tổng so_gio các bước, cal)`.
  - `stepDue({ createdAt, hours, deadlineAt }, cal) -> Date` = `min(addWorkingHours(createdAt, hours), deadlineAt)`; bước `tra-ket-qua` có `hours` 0 và hạn `deadlineAt`.
  - `clockOf({ now, due }, cal) -> { due: string, remainingHours: number, state: 'ok'|'sap-het'|'qua-han' }` (`sap-het` khi 0 ≤ còn ≤ 1; `qua-han` khi < 0).
  - `shiftedDeadline(deadlineAt, waitedFrom, now, cal) -> Date` = `deadlineAt` cộng `workingHoursBetween(waitedFrom, now)` giờ làm việc (qua `addWorkingHours`).
  - `addBranchHours(deadlineAt, so_gio, cal) -> Date`.
  - Khi nộp hồ sơ (`requests.js`), thêm biến `flow`, `deadlineAt`, `xac_minh_da_cong=false`; trạng thái người dân suy từ `result` (`da-duyet` khi `result === 'duyet'`, kể cả khi quy trình chưa kết thúc; `tu-choi` khi `result === 'tu-choi'`), `can-bo-sung` khi mở `supplement`, còn lại `dang-xu-ly`.

- [ ] **Step 1: Viết test hỏng** `deadlines.test.js`: `initialDeadline` ba bước 2+3,5+2 từ thứ Sáu 16:00; `stepDue` bị chặn bởi `deadlineAt`; `clockOf` ba trạng thái và ranh giới đúng 1 giờ; `shiftedDeadline` chờ từ thứ Sáu 16:00 đến thứ Hai 09:00 dời đúng `workingHoursBetween` (không phải 65 giờ lịch); `addBranchHours`. Trong `workflow.test.js`: nộp hồ sơ ghi `flow`/`deadlineAt`/`xac_minh_da_cong`; trạng thái `da-duyet` khi `result=duyet`.
- [ ] **Step 2: Chạy** `node --test server/deadlines.test.js server/workflow.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài `deadlines.js`** (hàm thuần, lịch và đồng hồ tiêm qua tham số) và nối vào `requests.js`.
- [ ] **Step 4: Chạy** `npm test`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: record the case deadline when a request is filed`.

---

### Task 6: Quyền và hành động theo vai ở BFF

**Files:**
- Modify: `app/server/routes/tasks.js`; test trong `app/server/workflow.test.js`, `app/server/catalog.test.js` (nếu nhắc `officer`)

**Interfaces:**
- Consumes: `deadlines.js` (T5), vai Keycloak (T4), khoá tác vụ BPMN (T3).
- Produces:
  - `STAFF_STEPS = ['tiep-nhan','tham-dinh','xac-minh','ky','tra-ket-qua']`; tác vụ nhân viên được xử lý khi người dùng có role thuộc `candidateGroups` của tác vụ **và** `ward_code` trùng biến `wardCode` của hồ sơ (kiểm cả ở `GET /api/tasks`, `GET /api/tasks/:id`, `POST /api/tasks/:id`).
  - `GET /api/tasks` gộp việc `supplement` của người dân và việc nhân viên (truy vấn Flowable theo `candidateGroups` = các vai của người dùng; **Kiểm trước:** tên tham số `candidateGroups` trong `/workflow/query/tasks` của Flowable đang chạy, ghi kết quả), lọc lại phía BFF; mỗi dòng thêm `due`, `remainingHours`, `clock` (từ `clockOf`, giờ bước lấy từ biến `flow`, `xac-minh` lấy `xacMinh.so_gio`). Việc có khoá lạ (như `review`) hoặc nhóm `officer` bị bỏ qua, không lỗi.
  - `completeTask`: mã `decision` không thuộc bước → 400; `NEEDS_REASON` mở rộng đúng Global Constraints (1–500 ký tự); `xac-minh` không hợp lệ khi `flow.xacMinh` rỗng → 400; ghi `supplementFrom` khi `tra-lai`; ghi `result` (`duyet` khi `ky`+`duyet`, `tu-choi` khi `tham-dinh`+`tu-choi`); khi `tham-dinh` + `xac-minh` và `xac_minh_da_cong` sai → cộng `addBranchHours` vào `deadlineAt`, đặt cờ; khi hoàn tất `supplement` → `deadlineAt = shiftedDeadline(deadlineAt, task.createTime, now)`; `ky` bị từ chối 403 nếu `tham-dinh_by` bằng người ký; `comment` được xoá khi bước tiến lên không có ý kiến (giữ hành vi cũ cho mọi tác vụ nhân viên).
  - `GET /api/tasks/:id` trả `aiNotes` chỉ ở `tham-dinh`; `issueError` chỉ ở `ky`; `returnReason` (giá trị `comment` khi vòng trả về) hiện ở `tham-dinh`.
  - `officerOnly` của câu hỏi chuyển đến đổi thành chỉ `mot-cua`.

- [ ] **Step 1: Viết test hỏng** (theo mẫu `workflow.test.js`, gateway giả): mỗi vai chỉ thấy/hoàn tất việc của vai mình và phường mình (đúng role sai phường → 403; sai role đúng phường → 403); `decision` ngoài bộ mã bước → 400; lý do rỗng, toàn khoảng trắng, 501 ký tự → 400, 500 ký tự → OK; `xac-minh` khi luong không có nhánh → 400; hoàn tất `tham-dinh`+`xac-minh` cộng giờ đúng một lần (lần hai không cộng); `supplement` dời `deadlineAt`; `ky` do người vừa thẩm định → 403; việc khoá `review`/nhóm `officer` không làm `GET /api/tasks` lỗi và không hiện; `/api/tasks` có `clock`; `referred-questions` chỉ `mot-cua`.
- [ ] **Step 2: Chạy** `node --test server/workflow.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài** theo mô tả; thay mọi `isOfficerOf`/`'officer'` còn lại trong tệp; sửa các test cũ dùng `officer`/`review` (vai và khoá mới, không làm yếu assertion).
- [ ] **Step 4: Chạy** `npm test`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: authorise ward tasks by role and ward and compute their deadlines`.

---

### Task 7: Thu hồi giấy, cấp giấy và `/api/me` theo ba vai

**Files:**
- Modify: `app/server/routes/documents.js` (thu hồi: chỉ `lanh-dao`), `app/server/issuing.js` (đọc `ky_by` thay `review_by`), `app/server/platform.js` nếu có danh sách vai, nơi `/api/me` trả vai, test `documents.test.js`, `issuing.test.js`, `workflow.test.js`

**Interfaces:**
- Produces: `POST /api/documents/:id/revoke` chỉ `lanh-dao` cùng phường (khác → 403, thông báo "Chỉ lãnh đạo được thu hồi giấy"); danh sách giấy cho cả ba vai qua view; `issue` đọc người ký từ `ky_by` và ghi `approved_by` như cũ; thiếu `ky_by` ném lỗi tiếng Anh như hiện nay.

- [ ] **Step 1: Viết test hỏng**: `mot-cua`/`cong-chuc` thu hồi → 403, `lanh-dao` phường khác → 403 (qua view), `lanh-dao` đúng phường → OK; `issuing` với `ky_by` ghi `approved_by`, không còn `review_by`.
- [ ] **Step 2: Chạy** `node --test server/issuing.test.js server/documents.test.js server/workflow.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài** theo mô tả.
- [ ] **Step 4: Chạy** `npm test`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: revoke certificates as the leader and read the signer from the sign step`.

---

### Task 8: Trang `/can-bo`, đồng hồ hạn và điều hướng

**Files:**
- Create: `app/web/lib/clock.js` (+ test theo mẫu test trong `app/web/lib`; nếu thư mục chưa có test thì đặt test nơi `npm test` đang chạy test web và ghi rõ), `app/web/components/DeadlineClock.js`
- Modify: `app/web/app/(main)/can-bo/page.js`, `app/web/components/Shell.js` (`ROLE_LABEL`, nav `/can-bo` cho ba vai), `app/web/app/globals.css` nếu cần lớp mới, `app/web/lib/helpers.js` nếu `durationText` liên quan

**Interfaces:**
- Consumes: `/api/tasks` (`due`, `remainingHours`, `clock`), `/api/tasks/:id` (`name`, `taskDefinitionKey`, `returnReason`, `aiNotes`, `issueError`), vai từ `/api/me`.
- Produces: `clockLabel({ remainingHours, clock }) -> { text, tone }` (`'Còn 5 giờ'` / `'Còn 30 phút'` / `'Quá hạn 1 giờ'`; `tone` = `ok|warn|danger`); `DeadlineClock` thành phần theo mục *Deadline clock* của `DESIGN.md` (số lớn, chip trạng thái, chữ lẫn màu); trang hàng việc liệt kê tên bước, người nộp, đồng hồ; chi tiết hiện đúng nút theo bước (Global Constraints), một nút đỏ chính, ô lý do bắt buộc cho `tra-lai`/`tu-choi`/`tra-ve`/`xong` (không gửi khi rỗng), ô tick "Cần xác minh" ở bước Thẩm định khi luong có nhánh (gửi `decision=xac-minh`); thẻ Câu hỏi chỉ `mot-cua`; thẻ Giấy thấy được cả ba vai, nút thu hồi chỉ `lanh-dao`.

- [ ] **Step 1: Viết test hỏng** cho `clockLabel`: 5 giờ, 0,5 giờ, đúng 0, âm 1 giờ, âm 0,5 giờ; `tone` theo `clock`.
- [ ] **Step 2: Chạy** test web hoặc `npm test`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài** `clock.js`, `DeadlineClock.js` và trang; không sao chép mã, hình, văn bản từ sản phẩm khác. Dựng bản xuất tĩnh (`next build` trong `app/web` theo cách repo đang dùng) không lỗi; kiểm bằng trình duyệt ở 390px và 1280px với ba tài khoản (cần stack chạy; nếu không có công cụ trình duyệt hoặc mật khẩu demo, nói rõ phần chưa kiểm). Chạy checklist cuối `DESIGN.md`.
- [ ] **Step 4: Chạy** `npm test`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: show ward tasks by role with deadline clocks`.

---

### Task 9: Bốn thủ tục mẫu, e2e và các script

**Files:**
- Modify: `app/server/seed.js` (kiểm 4 mẫu đi qua `toBpmn` mới; không đổi dữ liệu nếu đã đúng), `scripts/e2e.sh`, `scripts/smoke.sh`, `scripts/test-federation.sh` (tài khoản `canbo.dongnai` → ba tài khoản; các bước sửa giờ ở Xưởng theo ngày 7,5 giờ và xương sống mới), `app/sql/tests/*` còn nhắc `officer`

**Interfaces:**
- Consumes: tất cả T1–T8.
- Produces: `e2e.sh` có kịch bản: (a) một hồ sơ qua `motcua` → `congchuc` → `lanhdao` → `motcua` trả kết quả, giấy cấp sau `ky`, trạng thái người dân `da-duyet` sau `ky`; (b) hồ sơ đi nhánh xác minh (thủ tục có `xac_minh`, bổ sung nó vào một thủ tục mẫu hoặc tạo qua Xưởng); (c) Lãnh đạo trả về có lý do rồi duyệt, hạn không đặt lại (so `deadlineAt` hai lần đọc); (d) vai sai và phường khác nhận 403; (e) thu hồi giấy chỉ `lanhdao`. Các kiểm tra cũ giữ nguyên số hoặc đổi có lý do.

- [ ] **Step 1: Sửa script/kịch bản** theo mô tả (chưa chạy).
- [ ] **Step 2: Chạy một mình, tuần tự, có Docker**: kiểm `free -g` và `df -h /`; dựng volume mới cho `hcm`; `ENV_FILE=.env.hcm ./scripts/smoke.sh`, `./scripts/test-sql.sh` (trước e2e), `./scripts/e2e.sh`, rồi `./scripts/test-federation.sh` (xoá và dựng lại hai stack demo, đúng như script làm). Kỳ vọng: smoke đạt, test-sql đạt, e2e đạt kèm kịch bản mới, federation PASS.
- [ ] **Step 3: Bản cài sạch** theo đúng README ở bản sao `git archive HEAD` trong project riêng (như lần M03), ghi `smoke.sh` và `e2e.sh`. Dọn volume/bản sao sau khi xong.
- [ ] **Step 4: Commit** `test: run the three-role flow end to end`.

---

### Task 10: Tài liệu và kiểm cuối

**Files:**
- Modify: `README.md` (ba vai, tài khoản thử, biến giờ làm việc, nâng cấp cần xoá volume, giới hạn đã biết), `CHANGELOG.md` (`[Unreleased]`), `docs/architecture.md`, `docs/design/2026-11-06-goi-thu-tuc-va-kho-design.md` (chỗ ghi "M04": nêu đã làm), hướng dẫn tài khoản trong `docs/guides/` nếu nhắc `canbo.*`
- Add: spec và plan này vào git (`docs/design/2026-11-07-ba-vai-design.md`, `…-plan.md`; đổi trạng thái spec thành đã duyệt, đã thực hiện)

- [ ] **Step 1: Viết tài liệu**; mọi lệnh trong tài liệu chạy đúng như viết (lệnh mới đã chạy ở T9).
- [ ] **Step 2: Kiểm cuối**: `grep -rn "officer" app platform scripts README.md docs/architecture.md` chỉ còn tài liệu lịch sử có chủ đích (ghi từng chỗ còn lại); `cd app && npm test`; `uvx reuse lint`; `docker compose --env-file .env.hcm config -q`.
- [ ] **Step 3: Commit** `docs: describe the three ward roles and the deadline clock`.
