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
# Gọi cán bộ (M08 lát 7) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (người dùng chọn làm inline) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người dân ở mọi trang của mình bấm "Gọi cán bộ hỗ trợ" để gửi **Yêu cầu hỗ trợ**; cán bộ Một cửa cùng phường nhận và đóng; người dân xem trạng thái bằng **Mã theo dõi**.

**Architecture:** Bảng mới `api.support_requests` (migration `008`), chỉ BFF (`app_service`) đọc ghi qua `/data/support_requests`, đúng cách `api.referred_questions` đang làm. Route công khai `POST /public/support` và `GET /public/support/:trackCode`; route cán bộ `/api/support-requests*`. Một bộ đếm giờ trong BFF xóa số điện thoại và dòng cũ; worker dọn khách xóa yêu cầu của khách. Web thêm thanh nút cố định, hộp thoại, màn trạng thái và một mục ở `/can-bo`.

**Tech Stack:** Node `node --test`, Fastify, `@fastify/rate-limit`, PostgREST qua `gw`, Next.js (export tĩnh), Postgres.

**Spec:** [2026-11-09-nguoi-cao-tuoi-goi-can-bo-design.md](2026-11-09-nguoi-cao-tuoi-goi-can-bo-design.md), mục 3, 4, 7, 8, 9 (phần lát 1).

## Global Constraints

- Header Apache đầy đủ ở **mọi tệp mới**, kể cả dòng `====` đóng, code theo ngay sau header (CLAUDE.md mục 2). Tệp `.sql` dùng `--`, tệp `.md` dùng khối `<!-- -->`. Không ghi chuỗi SPDX ở chỗ nào ngoài header.
- Commit: tác giả `toilact <dochithanh268@gmail.com>`, dạng `<type>: <description>`, **không** `Co-Authored-By`, không dấu vết công cụ AI.
- Code đi qua nhánh `feat/goi-can-bo` từ `main`; không commit thẳng `main`. Người dùng tự merge PR.
- Cấu hình chỉ qua biến môi trường, có mặc định: `SUPPORT_PER_IP_HOUR` mặc định `60`.
- Không thêm thư viện, ảnh hay mô hình, nên `COPYRIGHT.md` không đổi.
- `web/` và `server/` không import lẫn nhau (ESLint). Tệp test đọc ngoài `app/` phải `skip` khi vắng.
- Giao diện: `DESIGN.md` sửa **trước** code; chỉ dùng biến và cặp tương phản đã duyệt; trạng thái có chữ và biểu tượng; mỗi vùng một nút đỏ; kiểm 390px và 1280px.
- Trước mỗi commit: `cd app && npm test` (4 lỗi `packageStore` sẵn có ở macOS không tính), `cd app && npm run lint`, `uvx --from 'reuse[charset-normalizer]' reuse lint` (3 tài liệu cũ báo nhầm). Test SQL chạy trên Postgres sạch.
- `.env` local trỏ `LLM_URL` tới Ollama đang tắt: phần trợ lý và đọc to của `e2e.sh` hỏng ở máy này, không do lát này.

## Review Focus

Các đầu vào mà thiết kế ngầm đòi nhưng không task nào tự nhiên thử; mỗi dòng có test ở task sở hữu mã:

1. Số điện thoại ghi nhiều kiểu (`+84 912.345.678`, `0912 345 678`, `912345678`, `abc`) → chuẩn về `0912345678` hoặc 400 (Task 2).
2. Hội thoại có emoji hoặc chữ Việt tổ hợp, dài hơn 2.000 ký tự → cắt theo ký tự, không cắt đôi cặp thay thế (Task 2).
3. Hai cán bộ bấm "Đã nhận" cùng lúc → đúng một người thành công, người kia 409 (Task 4).
4. Mã theo dõi dị dạng (rỗng, quá dài, ký tự lạ) hoặc dòng đã bị dọn sau 30 ngày → 404, không 500; web xóa mã khỏi máy khi nhận 404 (Task 3, 7).
5. Bấm "Gửi" hai lần liên tiếp → web khóa nút khi đang gửi; server không lộ lỗi nội bộ (Task 6).
6. Cán bộ `mot-cua` không có `wardCode` → chỉ thấy yêu cầu không gắn phường; phường khác `accept`/`done` → 404 (Task 4).
7. Khách chỉ gửi yêu cầu hỗ trợ trong giờ đầu → không bị dọn sớm; khi khách hết hạn, yêu cầu của khách bị xóa (Task 5).

---

### Task 1: Migration `008_support.sql` và test SQL

**Files:**
- Create: `app/sql/008_support.sql`
- Create: `app/sql/tests/008_support_test.sql`

**Interfaces:**
- Produces: bảng `api.support_requests(id bigserial PK, track_code text UNIQUE NOT NULL, owner text, ward_code text, conversation text NOT NULL, phone text, request_id bigint, status text NOT NULL DEFAULT 'moi' CHECK (status IN ('moi','da-nhan','xong')), created_at timestamptz NOT NULL DEFAULT now(), accepted_at timestamptz, accepted_by text, done_at timestamptz)`; `app_service` có `SELECT, INSERT, UPDATE, DELETE` và `USAGE` trên sequence; `app_user` không có quyền nào. Lấy qua PostgREST là `/data/support_requests`.

- [ ] **Step 1: Viết test SQL** `008_support_test.sql` (mẫu `009_guests_test.sql`: `BEGIN` … `ROLLBACK`, chạy trong giao dịch). Khẳng định: `app_service` chèn được dòng mặc định `status = 'moi'`; chèn `status = 'x'` bị `check_violation`; `track_code` trùng bị `unique_violation`; `app_service` cập nhật và xóa được; `app_user` `SELECT`, `INSERT`, `UPDATE`, `DELETE` đều `insufficient_privilege`.
- [ ] **Step 2: Chạy, thấy lỗi.** `docker compose up -d postgres` (hoặc stack hiện có) rồi `./scripts/test-sql.sh`. Mong đợi: `008_support_test.sql` lỗi vì bảng chưa có.
- [ ] **Step 3: Viết `008_support.sql`.** Chạy lặp được (`CREATE TABLE IF NOT EXISTS`, `GRANT` lặp được), `REVOKE ALL … FROM app_user` như `004_knowledge.sql:80`, `COMMENT ON TABLE` bằng tiếng Việt, cuối cùng `NOTIFY pgrst, 'reload schema'`.
- [ ] **Step 4: Chạy test SQL trên Postgres sạch.** Mong đợi `SQL tests passed`. Chạy lại `008_support.sql` lần hai trên cùng cơ sở dữ liệu: không lỗi.
- [ ] **Step 5: Commit.** `feat: add the table of support requests`

### Task 2: Mô-đun thuần `server/support.js`

**Files:**
- Create: `app/server/support.js`
- Test: `app/server/support.test.js`

**Interfaces:**
- Produces:
  - `supportLimits(env = process.env): { perIpHour: number }` (`SUPPORT_PER_IP_HOUR`, số nguyên dương, mặc định 60; cùng kiểu kiểm với `guestLimits`).
  - `newTrackCode(random = randomBytes): string` — 16 ký tự `[a-z0-9]` (12 byte ngẫu nhiên, 96 bit).
  - `TRACK_CODE = /^[a-z0-9]{16}$/`.
  - `cleanPhone(text: unknown): string | null | undefined` — trả `null` khi rỗng (không có số), chuỗi dạng `0xxxxxxxxx` (10 chữ số) khi hợp lệ, `undefined` khi **sai** (route trả 400). Bỏ khoảng trắng, `.`, `-`; đầu `+84` hoặc `84` đổi thành `0`.
  - `cleanConversation(text: unknown): string` — chuỗi (không phải chuỗi → rỗng), cắt còn **2.000 ký tự cuối** theo `Array.from` (không cắt đôi cặp thay thế).
  - `publicStatus(row): { status, wardName: null, createdAt, acceptedAt, doneAt }` — **chỉ** các trường này; `wardName` do route điền.
  - Hằng `SUPPORT_PHONE_MS = 24 * 3600e3`, `SUPPORT_KEEP_MS = 30 * 24 * 3600e3`.

- [ ] **Step 1: Viết test** trong `support.test.js` (`node:test`, mẫu `guests.test.js`): `supportLimits({})` = `{ perIpHour: 60 }`, `{ SUPPORT_PER_IP_HOUR: '5' }` → 5, `'x'` và `'-1'` → 60; `newTrackCode()` khớp `TRACK_CODE` trong 50 lần và không trùng nhau; `cleanPhone` nhận `'+84 912.345.678'`, `'0912 345 678'` → `'0912345678'`; `''`, `undefined` → `null`; `'912345678'`, `'abc'`, `'09123'`, `'0912345678901'` → `undefined`; `cleanConversation('a'.repeat(2500))` dài 2000; chuỗi 1.999 chữ `a` cộng `'😀'` ghép với 10 chữ khác vẫn không có nửa cặp thay thế (kiểm bằng `[...kq].every(c => c !== '�')` và `kq.isWellFormed()`); `publicStatus` không có khóa `conversation`, `phone`, `owner`.
- [ ] **Step 2: Chạy, thấy lỗi.** `cd app && node --test server/support.test.js` → lỗi import.
- [ ] **Step 3: Implement** theo chữ ký trên, trong `app/server/support.js`.
- [ ] **Step 4: Chạy, thấy đạt.** Cùng lệnh → PASS.
- [ ] **Step 5: Commit.** `feat: add the helpers of support requests`

### Task 3: Route công khai `POST /public/support` và `GET /public/support/:trackCode`

**Files:**
- Create: `app/server/routes/support.js` (cũng sẽ chứa route cán bộ ở Task 4)
- Modify: `app/server/index.js` — import và `app.register(supportRoutes, ctx)` cạnh `guestRoutes`; thêm `supportLimits: deps.supportLimits ?? supportLimits()` vào `ctx` (mẫu `guestLimits`).
- Test: `app/server/routes/support.test.js` (mẫu `assistant.test.js:204`: `buildApp({ logger: false, bffToken, gw, verifyUser })`, `app.inject`)

**Interfaces:**
- Consumes: Task 2 (`cleanPhone`, `cleanConversation`, `newTrackCode`, `TRACK_CODE`, `publicStatus`); `verifyUser` từ `platform.js` (`index.js:76`); `gw`, `bffToken`.
- Produces: `POST /public/support` body `{ conversation?, phone?, wardCode?, requestId? }` → `{ trackCode }`; `GET /public/support/:trackCode` → `publicStatus` cộng `wardName`.

- [ ] **Step 1: Viết test** (stub `gw` ghi lại mọi lời gọi; `/data/areas?code=eq.26740…` trả `[{ code: '26740', name: 'Phường Sài Gòn' }]`):
  - gửi ẩn danh: 200, `trackCode` khớp `TRACK_CODE`; `gw` nhận `POST /data/support_requests` bằng token dịch vụ, `owner` rỗng, `phone` đã chuẩn, `conversation` đã cắt;
  - gửi kèm `Authorization: Bearer ok` (stub `verifyUser` trả `{ username: 'dan.an', token: 't' }`): `owner = 'dan.an'`; kèm `Bearer bad` (stub ném `HttpError(401)`): vẫn 200, `owner` rỗng;
  - `wardCode` không đủ 5 chữ số → 400; đủ 5 chữ số nhưng `/data/areas` trả `[]` → 400; `phone` sai → 400;
  - `requestId` khi ẩn danh → 400; khi đăng nhập mà `gw('t', '/data/requests?id=eq.5&select=id')` trả `[]` (không thuộc người gửi) → 400; trả `[{ id: 5 }]` → lưu `request_id = 5`;
  - quá `perIpHour` (đặt `supportLimits: { perIpHour: 2 }`) → lần thứ 3 là 429;
  - `GET /public/support/<mã hợp lệ>`: trả `status`, `wardName`, ba mốc thời gian, **không** có `conversation`, `phone`, `owner`, `id`; mã dị dạng (`''`, `'x'`, 40 ký tự, `'../etc'`) và mã không có dòng → 404; có `Cache-Control: no-store`; có giới hạn tốc độ (quá hạn mức → 429).
- [ ] **Step 2: Chạy, thấy lỗi.** `cd app && node --test server/routes/support.test.js`.
- [ ] **Step 3: Implement** hai route trong `routes/support.js`. Token tùy chọn: gọi `verifyUser(req.headers.authorization)` trong `try/catch` chỉ khi có header `Authorization`; lỗi thì coi là ẩn danh. Kiểm `wardCode` bằng một lần đọc `/data/areas` với `code=eq.<mã>`. Giới hạn gửi: `config.rateLimit = { max: supportLimits.perIpHour, timeWindow: '1 hour' }`; giới hạn tra cứu: 60 mỗi phút. Thân `POST` giới hạn `bodyLimit: 8192`. Lỗi trả bằng `HttpError` tiếng Việt, theo mẫu `routes/guest.js`.
- [ ] **Step 4: Chạy, thấy đạt**, rồi `cd app && npm test` để chắc không phá gì.
- [ ] **Step 5: Commit.** `feat: let anyone send a support request and follow it`

### Task 4: Route của cán bộ Một cửa

**Files:**
- Create: `app/server/guards.js` — `deskOnly` (chuyển từ `routes/tasks.js:193`, cùng thông báo 403 "Chỉ cán bộ một cửa được xem câu hỏi chuyển đến" đổi thành chữ trung tính "Chỉ cán bộ một cửa được xem mục này").
- Modify: `app/server/routes/tasks.js` — dùng `deskOnly` từ `guards.js`.
- Modify: `app/server/routes/support.js` — thêm ba route.
- Test: `app/server/routes/support.test.js` (thêm), `app/server/workflow.test.js` chạy lại để chắc `tasks.js` không đổi hành vi.

**Interfaces:**
- Consumes: Task 3 (cùng tệp route); `isGuest` từ `guests.js`.
- Produces:
  - `GET /api/support-requests` → mảng `{ id, createdAt, status, wardCode, conversation, phone, requestId, acceptedBy, trial }` (`trial = isGuest(owner)`; **không** trả `owner` hay `trackCode`).
  - `POST /api/support-requests/:id/accept` → `{ ok: true }`; `POST /api/support-requests/:id/done` → `{ ok: true }`.

- [ ] **Step 1: Viết test** (stub `verifyUser` theo `Authorization`, trả `{ username, roles: ['mot-cua'], wardCode: '26740' }` hoặc `roles: ['citizen']`; `gw` giả lập bảng trong bộ nhớ biết lọc `eq`, `is.null`, `or`): người dân thường 403 ở cả ba route; cán bộ `26740` thấy dòng phường `26740` và dòng phường rỗng, không thấy `25747`; cán bộ không `wardCode` chỉ thấy dòng phường rỗng; kết quả không có khóa `owner`/`trackCode`, `trial: true` cho `owner = 'khach-ab12cd34'`; `accept` đổi `moi` → `da-nhan` ghi `accepted_by` và `accepted_at`; `accept` lần hai 409 "Đã có người nhận"; **hai `accept` đồng thời** (`Promise.all`) trả đúng một 200 và một 409; `accept` dòng phường khác hoặc `id` không có hoặc `id` không phải số (`'1;drop'`) → 404; `done` khi `moi` (chưa nhận) → 409; `done` khi `da-nhan` ghi `done_at` và đặt `phone` rỗng.
- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Implement.** Lọc phường ở BFF bằng truy vấn PostgREST: `or=(ward_code.eq.<ward>,ward_code.is.null)` (hoặc `ward_code=is.null` khi không có `wardCode`). `accept` và `done` là `PATCH` **có điều kiện** (`id=eq.N&status=eq.moi` / `status=eq.da-nhan`, kèm lọc phường) với `prefer: 'return=representation'`; kết quả rỗng thì đọc lại dòng (cùng lọc phường) để chọn 404 (không có/không thuộc phường) hay 409 (sai trạng thái). `id` phải khớp `/^\d{1,15}$/`.
- [ ] **Step 4: Chạy `cd app && npm test`**, đạt (kể cả `workflow.test.js`).
- [ ] **Step 5: Commit.** `feat: let the one-stop desk take and close support requests`

### Task 5: Bộ đếm giờ dọn và dọn theo khách

**Files:**
- Modify: `app/server/support.js` — thêm `sweepSupport`.
- Modify: `app/server/workers.js` — `startGuestSweeper(sweep, log, { intervalMs, label })` nhận thêm `label` (mặc định `'guest sweep failed'`) để dùng lại cho bộ dọn yêu cầu hỗ trợ, không nhân đôi hàm.
- Modify: `app/server/index.js` — khởi động bộ dọn này (luôn chạy, không phụ thuộc `guestAdmin`), cạnh dòng `startGuestSweeper` hiện có (`index.js:197`).
- Modify: `app/server/guests.js` — `sweepOne` xóa yêu cầu của khách trước khi xóa người dùng; `filedNothing` đếm cả yêu cầu hỗ trợ.
- Test: `app/server/support.test.js`, `app/server/guests.test.js`.

**Interfaces:**
- Consumes: Task 2 (`SUPPORT_PHONE_MS`, `SUPPORT_KEEP_MS`); Task 1 (bảng).
- Produces: `sweepSupport({ gw, bffToken, now = new Date() }): Promise<{ phonesCleared: number, rowsDeleted: number }>`.

- [ ] **Step 1: Viết test.**
  - `sweepSupport` (stub `gw` ghi lại): gửi một `PATCH /data/support_requests?phone=not.is.null&or=(status.eq.xong,created_at.lt.<now-24h ISO>)` với `{ phone: null }`, rồi `DELETE /data/support_requests?done_at=lt.<now-30d ISO>`; chạy lần hai không lỗi; lỗi của một lệnh không chặn lệnh kia (mỗi lệnh bọc riêng, lỗi được ném lại sau cùng để bộ đếm giờ ghi log).
  - `sweepGuests` (mở rộng bộ test hiện có tại `guests.test.js:161`): khi dọn khách hết hạn, `gw` nhận `DELETE /data/support_requests?owner=eq.khach-…` **trước** `admin.remove`; không bao giờ gửi `DELETE` với `owner` không bắt đầu `khach-`.
  - Khách tạo hơn một giờ, chưa nộp hồ sơ nhưng **có** một yêu cầu hỗ trợ (stub `GET /data/support_requests?owner=eq.khach-…&select=id` trả một dòng) → không bị dọn; không có cả hai → bị dọn như cũ.
- [ ] **Step 2: Chạy, thấy lỗi.**
- [ ] **Step 3: Implement.** `sweepSupport` theo test. Trong `sweepOne` thêm lời gọi xóa theo `owner` (chỉ sau khi `isGuest(user.username)`, như hàm đã bảo vệ phần còn lại). `filedNothing` đọc thêm `/data/support_requests?owner=eq.<user>&select=id&limit=1`. Bộ đếm giờ mới 5 phút một lần.
- [ ] **Step 4: Chạy `cd app && npm test`**, đạt.
- [ ] **Step 5: Commit.** `feat: clear phone numbers and old support requests, and the guests' own`

### Task 6: Giao diện người dân: thanh nút, hộp thoại, màn trạng thái

**Files:**
- Modify: `DESIGN.md` — **trước tiên**, thêm mục "Support bar" ở mục 6 (Components): thanh cố định ở đáy trang người dân, nút phụ có biểu tượng điện thoại (chế độ thường), hộp thoại, ba mốc trạng thái (chữ + biểu tượng). Không cặp tương phản mới.
- Create: `app/web/lib/support.js`, `app/web/lib/support.test.js`
- Create: `app/web/components/SupportBar.js` (nút cố định, hộp thoại gửi, màn trạng thái)
- Modify: `app/web/components/Shell.js` — vẽ `<SupportBar />` sau `<main>`, **chỉ** khi `path` là `/`, `/thu-tuc` hoặc `/ho-so`.
- Modify: `app/web/app/(main)/page.js` (Hỏi đáp) — đặt ngữ cảnh: lời người dân đã hỏi và `wardCode` khi có.
- Modify: `app/web/app/(main)/thu-tuc/page.js` — đặt `wardCode` khi người dân chọn phường.
- Modify: `app/web/app/globals.css` — kiểu cho thanh, hộp thoại, mốc trạng thái, theo mẫu `.guest-box` (không có lớp `.card` chung).

**Interfaces:**
- Produces trong `lib/support.js`:
  - `SUPPORT_KEY = 'vnegov.support'`.
  - `loadTrackCode(storage = globalThis.localStorage): string | null`, `saveTrackCode(code, storage?)`, `clearTrackCode(storage?)` — bọc try/catch, storage bị chặn thì trả `null` và không ném (mẫu `lib/guest.js`).
  - `setSupportContext({ conversation?, wardCode?, requestId? })`, `getSupportContext(): { conversation: string, wardCode: string | null, requestId: number | null }` — bộ nhớ trong module, không lưu đĩa.
  - `SUPPORT_STEPS = [{ status: 'moi', label: 'Đã gửi' }, { status: 'da-nhan', label: 'Cán bộ đã nhận' }, { status: 'xong', label: 'Đã xong' }]`.
  - `supportBody(context, { phone, wardCode }): { conversation, phone?, wardCode?, requestId? }` — bỏ khóa rỗng.

- [ ] **Step 1: Sửa `DESIGN.md`** như trên.
- [ ] **Step 2: Viết test** `support.test.js` (mẫu `guest.test.js`): lưu và đọc mã; storage bị chặn không ném; `clearTrackCode` xóa; `getSupportContext` ban đầu `{ conversation: '', wardCode: null, requestId: null }` và `setSupportContext` gộp từng phần; `supportBody` bỏ khóa rỗng và giữ `requestId` số.
- [ ] **Step 3: Chạy, thấy lỗi.** `cd app && node --test web/lib/support.test.js`.
- [ ] **Step 4: Implement `lib/support.js`.**
- [ ] **Step 5: Implement `SupportBar.js` và nối vào `Shell.js`, `page.js`, `thu-tuc/page.js`.** Hành vi theo thiết kế mục 4.3: (a) nút "Gọi cán bộ hỗ trợ", hoặc "Xem yêu cầu hỗ trợ của bạn" khi `loadTrackCode()` có mã; (b) hộp thoại `role="dialog"` nhốt tiêu điểm và trả tiêu điểm khi đóng, có dòng "Cán bộ sẽ xem đoạn trò chuyện gần đây của bạn.", ô điện thoại `inputMode="tel"`, danh sách phường điền sẵn từ `getSupportContext().wardCode` (lấy từ `publicApi('/areas')`, có lựa chọn bỏ qua), nút "Gửi" **bị khóa khi đang gửi** (chống bấm đôi); (c) gửi bằng `fetch` tới `/public/support`, kèm `Authorization` khi `kc.authenticated` (token qua `kc.updateToken(30)`); lỗi 429/503 hiện lời server nói; (d) màn trạng thái hiện ba mốc `SUPPORT_STEPS` bằng chữ và biểu tượng, mã theo dõi, tự hỏi `GET /public/support/:code` mỗi 30 giây khi đang mở, **404 thì `clearTrackCode()` và báo "Yêu cầu này không còn"**; `xong` thì xóa mã khi người dân đóng màn.
- [ ] **Step 6: Chạy `cd app && npm test && npm run lint`**, rồi dựng `cd app/web && npm run build` (xuất tĩnh không lỗi).
- [ ] **Step 7: Commit.** `feat: add the support bar and its dialog for citizens`

### Task 7: Mục "Yêu cầu hỗ trợ" ở `/can-bo`

**Files:**
- Modify: `app/web/app/(main)/can-bo/page.js` — thêm vào `TABS` (`page.js:30`) `{ name: 'support', label: 'Yêu cầu hỗ trợ', role: 'mot-cua' }`, nạp `GET /support-requests` trong `show()`, hai nút "Đã nhận" và "Xong".
- Modify: `app/web/app/globals.css` — thẻ yêu cầu theo mẫu `.guest-box`.

**Interfaces:**
- Consumes: Task 4 (`/api/support-requests`, `/accept`, `/done`).

- [ ] **Step 1: Cài mục.** Mỗi thẻ: giờ gửi (`fmtDate`), trạng thái bằng chữ và biểu tượng, phường, đoạn hội thoại, số điện thoại là liên kết `tel:` (chỉ khi còn số), chip `DỮ LIỆU THỬ` khi `trial`, nút chính theo trạng thái ("Đã nhận" khi `moi`, "Xong" khi `da-nhan`, không nút khi `xong`); sau mỗi thao tác nạp lại danh sách; 409 hiện lời server nói. Có trạng thái đang tải, trống ("Chưa có yêu cầu hỗ trợ") và lỗi, theo checklist `DESIGN.md`.
- [ ] **Step 2: Chạy `cd app && npm run lint && cd web && npm run build`**; mở trang thử bằng Playwright ở 390px và 1280px, ảnh lưu `.superpowers/`.
- [ ] **Step 3: Commit.** `feat: show support requests to the one-stop desk`

### Task 8: Tài liệu, cấu hình, e2e

**Files:**
- Modify: `.env.example` — thêm `# SUPPORT_PER_IP_HOUR=60` cạnh khối `GUEST_*` (dòng 101).
- Modify: `README.md` — mục mô tả tính năng Gọi cán bộ (người dân bấm, cán bộ xử lý, số điện thoại xóa khi xong hoặc sau 24 giờ), một hàng bảng cấu hình cho `SUPPORT_PER_IP_HOUR` (cạnh dòng 209), một dòng "giới hạn đã biết": yêu cầu không gắn phường hiện cho mọi Một cửa của instance.
- Modify: `CHANGELOG.md` — dưới `[Unreleased]`.
- Modify: `scripts/e2e.sh` — thêm phần "support" cạnh phần khách (sau dòng ~430): người dân gửi yêu cầu có phường; Một cửa cùng phường thấy, nhận, xong; Một cửa phường khác không thấy; `GET /public/support/<mã>` có trạng thái `xong`; số điện thoại đã xóa sau `xong`. Bash 3.2 trên macOS: không dùng `mapfile`, `${var,,}`, mảng kết hợp.

- [ ] **Step 1: Viết các thay đổi trên**, mọi lệnh trong tài liệu chạy đúng như viết.
- [ ] **Step 2: Chạy** `bash -n scripts/e2e.sh`; dựng stack (`docker compose up -d --build`, hoặc project `vnegovtest` với compose override tạm như ghi chú handoff) và chạy `./scripts/e2e.sh`; phần support mong đợi toàn `ok`. Phần trợ lý và đọc to có thể hỏng vì Ollama tắt (đã biết). Xóa override và `down -v` project test khi xong.
- [ ] **Step 3: Commit** (tài liệu và script cùng lát code, nên đi cùng nhánh): `docs: describe the support call, its limit and its e2e check`

### Task 9: Kiểm toàn nhánh, review, PR

**Files:** không đổi code, trừ sửa lỗi review.

- [ ] **Step 1: Tự kiểm.** `cd app && npm test` (chỉ 4 lỗi `packageStore` cũ), `npm run lint`, `uvx --from 'reuse[charset-normalizer]' reuse lint` (chỉ 3 tài liệu cũ), `./scripts/test-sql.sh` trên Postgres sạch. Mở từng tệp mới và kiểm **dòng `====` đóng header** bằng mắt (`check-header.sh` từng bỏ sót ở tệp `.sh` có shebang).
- [ ] **Step 2: Kiểm giao diện** 390px và 1280px: thanh nút không che nội dung, hộp thoại dùng được bằng bàn phím, không cuộn ngang, vùng chạm ≥ 44px; ảnh vào `.superpowers/`.
- [ ] **Step 3: Review toàn nhánh** bằng một reviewer mạnh nhất (opus), so với thiết kế mục 3, 4, 7, 8. Chỉ sửa lỗi Critical và Important; mỗi lỗi có test hỏng trước.
- [ ] **Step 4: Mở PR** bằng `superpowers:finishing-a-development-branch`: push `feat/goi-can-bo`, `gh pr create` (mô tả không có dòng tự sinh), chờ CI xanh. **Không merge**; người dùng tự merge.
