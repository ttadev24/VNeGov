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
# M05 Đợt 0 Luồng nhiều bước tuỳ ý: kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Luồng xử lý hồ sơ nhận số bước tuỳ ý (2 đến 12), chạy thật trên Flowable với trả về bước trước, bổ sung, nhánh xác minh, từ chối và đồng hồ hạn.

**Architecture:** Một mô-đun thuần `app/server/flow.js` suy ra hình dạng luồng (bước ký, bước Công chức đầu tiên, bước gắn nhánh, bước tự thêm) và bộ quyết định của từng bước. `layers.js` (kiểm hợp lệ), `designer.js` (sinh BPMN) và `routes/tasks.js` (quyền, quyết định) đều đọc từ đó, thay các bảng ba bước cố định.

**Tech Stack:** Node ESM + Fastify (`app/server`), Flowable REST, Next.js (`app/web`), `node:test`.

**Spec:** `docs/design/2026-11-07-luong-nhieu-buoc-design.md` (ràng buộc; mục 7 là các lựa chọn đã duyệt).

## Global Constraints

- JavaScript ESM, 2 dấu cách, không dấu chấm phẩy, nháy đơn. Định danh tiếng Anh, chữ hiển thị tiếng Việt.
- Mỗi tệp mã mới mở đầu bằng khối header đầy đủ của `CLAUDE.md`, không có chú thích mô tả tệp sau đó. `main` có kiểm header: chạy nó.
- `cd app && npm test`, `npm run lint` và `uvx reuse lint` đạt trước mỗi commit. Commit `<type>: <description>`, không `Co-authored-by`, không dấu vết công cụ AI, không push.
- Không thêm phụ thuộc, không đổi Docker, không đổi Keycloak, không thêm migration.
- Giao diện theo `DESIGN.md`.
- Mã bước: `/^[a-z][a-z0-9-]{0,39}$/`, không dùng `supplement`, `ai-notes`, `issue`, `xac-minh`, `start`, `end-approved`, `end-rejected`.
- Mã quyết định (chữ hiển thị): `chuyen-tiep` (Chuyển bước tiếp theo), `tra-ve` (Trả về bước trước), `tra-lai` (Trả lại để bổ sung), `tu-choi` (Từ chối), `xac-minh` (Cần xác minh), `xong` (Đã xác minh), `duyet` (Duyệt), `da-tra` (Đã trả kết quả).
- Quyết định theo loại bước: bước đầu: `chuyen-tiep`, `tra-lai`. `mot-cua` trước bước ký, không phải bước đầu: `chuyen-tiep`, `tra-ve`, `tra-lai`. `cong-chuc` trước bước ký: `chuyen-tiep`, `tra-ve`, `tra-lai`, `tu-choi`, thêm `xac-minh` ở bước gắn nhánh. `lanh-dao` thường: `chuyen-tiep`, `tra-ve`. Bước ký duyệt: `duyet`, `tra-ve`. Bước `xac-minh`: `xong`. Sau bước ký: `da-tra`.
- Lý do (`comment` đã bỏ khoảng trắng, 1 đến 500 ký tự) bắt buộc với `tra-lai`, `tu-choi`, `tra-ve`, `xong`.
- Biến quy trình do BFF ghi: `flow` (JSON `{ buoc, xacMinh }`), `deadlineAt`, `xac_minh_da_cong`, `supplementFrom` (mã bước), `result`, `signed_by`, `<mã bước>_by`.
- Một người một Docker: mọi lệnh compose có `--env-file .env.<id>`; không đụng stack `vnegov`; không `down -v`.

## Review Focus

Các đầu vào spec ngụ ý nhưng dễ sót; mỗi dòng có test ở tác vụ sở hữu:

1. Mã bước trùng id BPMN có sẵn hoặc bắt đầu bằng số; tên bước có `<&"` (T1, T2).
2. Trường biểu mẫu người dân có id trùng `<mã bước>_by` hoặc `signed_by`, tức giả mạo người xử lý (T1).
3. Luồng không có bước Công chức, bước đầu không phải Một cửa, bước Lãnh đạo nằm sau bước Một cửa trả kết quả, `xac_minh.buoc` trỏ bước Lãnh đạo hoặc bước sau ký (T1).
4. Xưởng lưu lại làm mất luồng 5 bước hoặc mất `x:xacMinh` (T4).
5. Việc của định nghĩa cũ không có biến `flow`: danh sách không vỡ, việc đó không hiện (T3).

---

### Task 1: Hình dạng luồng và luật hợp lệ

**Files:**
- Create: `app/server/flow.js`, `app/server/flow.test.js`
- Modify: `app/server/layers.js` (`flowErrors`, bỏ `SPINE`/`RESULT_STEP`, đường đọc `xac_minh`), `app/server/designer.js` (kiểm id trường), `docs/spec/goi-thu-tuc/luong.schema.json`
- Test: `app/server/layers.test.js`, `app/server/designer.test.js`

**Interfaces:**
- Produces, trong `flow.js` (thuần, không import `layers.js`):
  - `flowShape(buoc, xacMinh) -> { steps, signStep, firstClerkStep, branchStep }`: `steps` là các bước đường chính cộng `{ ma: 'tra-ket-qua', ten: 'Trả kết quả', vai: 'mot-cua', so_gio: 0, added: true }` khi không có bước sau ký; `signStep` là mã bước `lanh-dao` cuối; `firstClerkStep` là mã bước `cong-chuc` đầu; `branchStep` là `xacMinh.buoc ?? firstClerkStep`, hoặc `null` khi không có nhánh. `tra-ket-qua` tự thêm chỉ dùng mã đó khi chưa có trong luồng.
  - `decisionsOf(shape, ma) -> string[]`: đúng bảng Global Constraints; `'xac-minh'` trả `['xong']`; mã lạ trả `[]`.
  - `previousStep(shape, ma) -> string | null`: bước đường chính ngay trước.
  - `stepRole(shape, ma) -> string | null`: vai của bước, `xac-minh` là `cong-chuc`.
  - `isAfterSign(shape, ma) -> boolean`.
  - `export const RESERVED_STEPS`, `STEP_CODE` (regex).
- `flowErrors(flow, processingTime, xacMinh)` giữ chữ ký, áp đủ luật spec mục 3.
- `validateService`: id trường không được trùng `<mã bước>_by`.

- [ ] **Step 1: Viết test hỏng** `flow.test.js`: `flowShape` cho luồng mặc định (tự thêm `tra-ket-qua`), luồng 6 bước có sẵn bước sau ký (không tự thêm), hai bước `lanh-dao` (bước sau là ký); `decisionsOf` đủ bảy loại; nhánh ở bước `cong-chuc` thứ hai; `previousStep` bước đầu là `null`. Trong `layers.test.js`: từ chối 1 bước, 13 bước, bước đầu không phải Một cửa, không có Lãnh đạo, không có Công chức trước bước ký, bước Công chức sau bước ký, mã trùng, mã `1a`, `start`, `xac-minh`, mã có dấu, tên rỗng, tên 81 ký tự; chấp nhận luồng 5 và 12 bước; `xac_minh.buoc` trỏ bước Lãnh đạo, bước sau ký, mã không tồn tại bị từ chối; vắng `buoc` vẫn hợp lệ; luồng ba bước cũ vẫn hợp lệ. Trong `designer.test.js`: trường id `trinh-ky_by` bị từ chối khi luồng có bước `trinh-ky`.
- [ ] **Step 2: Chạy** `cd app && node --test server/flow.test.js server/layers.test.js server/designer.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài `flow.js`**, đổi `flowErrors` và `validateService`, cập nhật JSON Schema nháp (`xac_minh.buoc`, giới hạn số bước, mẫu mã). Đọc `xac_minh` giữ khoá `buoc` qua khứ hồi gói.
- [ ] **Step 4: Chạy** `npm test`, `npm run lint`. Kỳ vọng PASS (test cũ về xương sống cố định đổi theo luật mới, không làm yếu; ghi trong commit).
- [ ] **Step 5: Commit** `feat: accept any number of flow steps`.

---

### Task 2: Sinh BPMN N bước

**Files:**
- Modify: `app/server/designer.js` (`toBpmn`, `DECISION_NAMES`, `RESERVED`: thêm `signed_by`, bỏ `ky_by`)
- Test: `app/server/designer.test.js`

**Interfaces:**
- Consumes: `flowShape`, `decisionsOf`, `previousStep` (T1).
- Produces: `toBpmn(service) -> string`, cùng chữ ký. Id sinh ra có ký tự mà `ma` không thể có, để không trùng: gateway `gw_<ma>`, flow `f_<ma>_<decision>`, `after_<ma>`.
- Luật nối: `start` → bước đầu. Đi tiến vào `firstClerkStep` luôn qua `ai-notes` (timer PT2M như cũ). `tra-ve` đi thẳng tới `previousStep`, không qua `ai-notes`. `tra-lai` → `supplement`. `tu-choi` → `end-rejected`. `xac-minh` → task `xac-minh`, task đó nối thẳng tới bước sau `branchStep`. `duyet` → `issue` (nếu có giấy) rồi bước sau ký đầu tiên; `notIssued` về `signStep`. Bước sau ký nối tiếp nhau bằng `da-tra`, bước cuối → `end-approved`.
- Sau `supplement`: `gwResubmit` có `default` về `ai-notes` (tức `firstClerkStep`), mỗi bước khác có thể yêu cầu bổ sung có một nhánh `${supplementFrom == '<ma>'}` về chính nó.

- [ ] **Step 1: Viết test hỏng** phân tích `sequenceFlow` như `designer.test.js` đang làm, trên luồng 5 bước `nhan`, `kiem-tra`, `tham-dinh`, `trinh-ky`, `ky`: mỗi bước một `userTask` đúng nhóm và đúng tập `decision`; `tra-ve` của `ky` về `trinh-ky`, của `kiem-tra` về `nhan`, không qua `ai-notes`; `nhan` đi tiến qua `ai-notes` tới `kiem-tra`; `gwResubmit` có đích cho `nhan`, `tham-dinh`, `trinh-ky`, mặc định `ai-notes`; nhánh ở `tham-dinh` đi về `trinh-ky`; có giấy thì `issue` giữa `ky` và `tra-ket-qua`, `notIssued` về `ky`; hai bước sau ký nối đúng; luồng ba bước sinh đúng hình M04 với mã quyết định mới; tên bước có `<&"` được thoát.
- [ ] **Step 2: Chạy** `node --test server/designer.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài `toBpmn`**, bỏ các `steps['tiep-nhan']`, `steps.ky` cố định; thêm hàm kiểm trong test rằng mọi `targetRef` tồn tại trong XML.
- [ ] **Step 4: Chạy** `npm test`, `npm run lint`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: generate the BPMN from a flow of any length`.

---

### Task 3: Quyền, quyết định và cấp giấy theo luồng thực tế

**Files:**
- Modify: `app/server/routes/tasks.js` (bỏ `STEPS`, `RESULT`), `app/server/issuing.js` (đọc `signed_by`), `app/server/deadlines.js` (`flowOf` giữ `xacMinh.buoc`)
- Test: `app/server/workflow.test.js`, `app/server/issuing.test.js`, `app/server/deadlines.test.js`

**Interfaces:**
- Consumes: `flowShape`, `decisionsOf`, `previousStep`, `stepRole`, `isAfterSign` (T1).
- Produces:
  - Mỗi tác vụ nhân viên suy `shape` từ biến `flow`. Việc không có biến `flow` hoặc mã không thuộc `shape` bị bỏ khỏi danh sách và trả 403 ở chi tiết/hoàn tất, không lỗi.
  - `/api/tasks`: `visible` khi vai của người dùng gồm `stepRole(shape, key)` và đúng phường. Giờ bước lấy theo `shape`.
  - `/api/tasks/:id` thêm `notesStep: key === shape.firstClerkStep`; `aiNotes` chỉ ở bước đó; `issueError` chỉ ở `signStep`; `returnReason` ở mọi bước nhân viên khi `decision === 'tra-ve'`.
  - `decisionVariables`: kiểm `decisionsOf`; `xac-minh` hợp lệ chỉ ở `branchStep`; `result` theo spec; ở `signStep` + `duyet` ghi thêm `signed_by`; tự ký so `v[`${previousStep(shape, key)}_by`]`, 403 `Không được ký hồ sơ do chính mình xử lý ở bước trước`.
  - `issuing.js`: đọc `signed_by`, lỗi `approver (signed_by) is missing`.

- [ ] **Step 1: Viết test hỏng** (gateway giả) với luồng 5 bước: mỗi vai chỉ thấy và hoàn tất bước của vai và phường mình; quyết định ngoài bộ của bước bị 400 (ví dụ `tu-choi` ở bước `lanh-dao` thường, `tra-ve` ở bước đầu, `tra-ve` sau bước ký, `xac-minh` ở bước không gắn nhánh); `supplementFrom` là mã bước giữa; người hoàn tất bước ngay trước bị 403 khi ký; `signed_by` chỉ ghi ở bước ký; `notesStep` đúng; `returnReason` ở bước giữa; việc không có `flow` không làm hỏng danh sách; tác vụ `tra-ket-qua` tự thêm có vai `mot-cua` và hạn bằng `deadlineAt`. `issuing.test.js`: đọc `signed_by`.
- [ ] **Step 2: Chạy** `node --test server/workflow.test.js server/issuing.test.js server/deadlines.test.js`. Kỳ vọng FAIL.
- [ ] **Step 3: Cài** theo mô tả.
- [ ] **Step 4: Chạy** `npm test`, `npm run lint`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: authorise and decide ward tasks from the case's own flow`.

---

### Task 4: Trang cán bộ và Xưởng

**Files:**
- Modify: `app/web/app/(main)/can-bo/page.js`, `app/web/app/(main)/thiet-ke/page.js` (`FlowList`, đường lưu), `app/server/routes/designer.js` nếu nó bỏ `x:flow` hoặc `x:xacMinh`
- Test: test route của Xưởng trong `app/server/` (nơi test `routes/designer.js` đang sống), `app/web/lib` nếu tách hàm thuần

**Interfaces:**
- Consumes: `/api/tasks/:id` (`notesStep`, `returnReason`, form `decision`).
- Produces: `PRIMARY = ['chuyen-tiep', 'xac-minh', 'xong', 'duyet', 'da-tra']`; ô "Cần xác minh" đổi `xac-minh` với `chuyen-tiep`; bảng "AI lưu ý" theo `notesStep`, không theo mã `tham-dinh`. `FlowList` hiện tên, vai (chữ tiếng Việt) và số giờ từng bước; không có thao tác cấu trúc. `GET /api/designer/services` trả thêm `xacMinh`; lưu nháp gửi lại nguyên `x:flow` và `x:xacMinh`.

- [ ] **Step 1: Viết test hỏng**: `PUT` rồi `GET` giữ nguyên luồng 5 bước và `x:xacMinh`; sửa số giờ một bước không đổi bước khác.
- [ ] **Step 2: Chạy** test đó. Kỳ vọng FAIL nếu đường lưu đang mất dữ liệu; nếu PASS ngay, ghi vào báo cáo.
- [ ] **Step 3: Cài** thay đổi trang và route; dựng bản web theo cách repo đang dùng; kiểm trên trình duyệt ở 390px và 1280px nếu có công cụ (cần stack; chạy một mình, tắt sau; không in mật khẩu), không có thì nói rõ phần chưa kiểm. Chạy checklist cuối `DESIGN.md`.
- [ ] **Step 4: Chạy** `npm test`, `npm run lint`. Kỳ vọng PASS.
- [ ] **Step 5: Commit** `feat: show flows of any length to staff and in the workshop`.

---

### Task 5: Thủ tục mẫu 5 bước, e2e và tài liệu

**Files:**
- Modify: một tệp trong `app/data/services/` (thêm `x:flow` 5 bước), `scripts/e2e.sh`, `README.md`, `CHANGELOG.md`, `docs/architecture.md`, `docs/guides/them-quy-trinh.md` nếu nhắc ba bước cố định
- Add: spec và plan này vào git (đổi trạng thái spec thành đã duyệt và đã thực hiện)

**Interfaces:**
- Consumes: tất cả T1–T4.
- Produces: `e2e.sh` có kịch bản trên luồng 5 bước: đi hết các bước tới kết thúc; trả về từ bước ký về đúng bước trước và `deadlineAt` không đổi; bổ sung ở bước giữa quay đúng bước; nhánh xác minh ở bước Công chức thứ hai (nếu mẫu có nhánh); từ chối; vai sai và phường khác 403. Mọi kiểm tra đổi `tiep-nhan`/`chuyen-ky` sang `chuyen-tiep`. Không có hai bước Lãnh đạo liền nhau (mỗi phường một tài khoản Lãnh đạo).

- [ ] **Step 1: Chọn thủ tục mẫu** (gợi ý 1.004873: có giấy, thời hạn `P3D`, đủ giờ cho 5 bước), giữ nguyên thời hạn và căn cứ; ghi lựa chọn trong báo cáo.
- [ ] **Step 2: Sửa `e2e.sh`** theo mô tả; kiểm tra là phép so thật về mã trạng thái và giá trị.
- [ ] **Step 3: Chạy một mình, tuần tự, có Docker**: kiểm `free -g`, `df -h /`; volume hcm mới; `ENV_FILE=.env.hcm ./scripts/smoke.sh`, `./scripts/test-sql.sh`, `./scripts/e2e.sh`, rồi `./scripts/test-federation.sh`. Kỳ vọng tất cả đạt. Lỗi BPMN trên Flowable thật thì tìm nguyên nhân gốc, sửa kèm test bằng commit `fix:` riêng. Bản cài sạch không cần trừ khi đổi bước cài.
- [ ] **Step 4: Viết tài liệu** (luật luồng, giới hạn, mã quyết định mới) và đưa spec, plan vào git.
- [ ] **Step 5: Kiểm cuối**: `grep -rn "chuyen-ky\|tiep-nhan'" app scripts` chỉ còn mã bước mặc định có chủ đích; `cd app && npm test`, `npm run lint`, `uvx reuse lint`.
- [ ] **Step 6: Commit** `test: run a five-step flow end to end` và `docs: describe flows of any length`.
